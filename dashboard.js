const express = require("express");
const path = require("path");
const fs = require("fs");
const {
  db,
  now,
  getConfig,
  setConfig,
  audit,
  addCoins
} = require("./src/db");
const {
  ROLE_SHOP_ITEMS,
  purchaseRoleWithCoins
} = require("./src/roleShop");

const app = express();
app.use(express.json());

// تفعيل CORS للسماح لموقع Netlify بالاتصال بخادم البوت
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, x-access-code");
  if (req.method === "OPTIONS") return res.sendStatus(200);
  next();
});

// ضع توكن البوت هنا إذا لم يكن موجوداً في متغيرات البيئة
const BOT_TOKEN = process.env.DISCORD_TOKEN || "PUT_YOUR_BOT_TOKEN_HERE";
const ACCESS_CODE = "SHAMS IS 3MY";
const PORT = process.env.SERVER_PORT || process.env.PORT || process.env.DASHBOARD_PORT || 25566;
const DISCORD_API = "https://discord.com/api/v10";

async function discordFetch(endpoint, options = {}) {
  if (!BOT_TOKEN || BOT_TOKEN === "PUT_YOUR_BOT_TOKEN_HERE") {
    throw new Error("لم يتم وضع توكن البوت في DISCORD_TOKEN أو داخل dashboard.js.");
  }
  const res = await fetch(`${DISCORD_API}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bot ${BOT_TOKEN}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord API (${res.status}): ${text}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

function requireAuth(req, res, next) {
  const code = req.headers["x-access-code"] || req.query.code;
  if (code !== ACCESS_CODE) {
    return res.status(401).json({ ok: false, error: "كلمة الدخول غير صحيحة." });
  }
  next();
}

function getVoicePanelComponentsPayload() {
  const makeBtn = (id, emoji) => ({
    type: 2,
    custom_id: id,
    emoji: { name: emoji },
    style: 2 // Secondary
  });

  return [
    {
      type: 1,
      components: [
        makeBtn("tv_btn_name", "🏷️"),
        makeBtn("tv_btn_limit", "👥"),
        makeBtn("tv_btn_privacy", "🛡️"),
        makeBtn("tv_btn_waiting", "🕒"),
        makeBtn("tv_btn_chat", "💬")
      ]
    },
    {
      type: 1,
      components: [
        makeBtn("tv_btn_trust", "➕"),
        makeBtn("tv_btn_untrust", "➖"),
        makeBtn("tv_btn_invite", "📲"),
        makeBtn("tv_btn_kick", "📵"),
        makeBtn("tv_btn_region", "🌐")
      ]
    },
    {
      type: 1,
      components: [
        makeBtn("tv_btn_block", "⛔"),
        makeBtn("tv_btn_unblock", "⭕"),
        makeBtn("tv_btn_claim", "👑"),
        makeBtn("tv_btn_transfer", "👑"),
        makeBtn("tv_btn_delete", "🗑️")
      ]
    }
  ];
}

// 1. جلب معلومات البوت والسيرفرات
app.get("/api/bot-info", requireAuth, async (req, res) => {
  try {
    const [bot, guilds] = await Promise.all([
      discordFetch("/users/@me"),
      discordFetch("/users/@me/guilds")
    ]);
    res.json({ ok: true, bot, guilds });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 2. جلب الرومات والرتب والإحصائيات والفعاليات لسيرفر محدد
app.get("/api/guilds/:guildId/details", requireAuth, async (req, res) => {
  try {
    const { guildId } = req.params;
    const [allChannels, roles] = await Promise.all([
      discordFetch(`/guilds/${guildId}/channels`),
      discordFetch(`/guilds/${guildId}/roles`)
    ]);
    const textChannels = allChannels.filter((c) => c.type === 0 || c.type === 5);
    const categories = allChannels.filter((c) => c.type === 4);
    const voiceChannels = allChannels.filter((c) => c.type === 2);

    const cfg = getConfig(guildId);
    const appsCount = db.prepare("SELECT COUNT(*) AS c FROM applications WHERE guild_id=?").get(guildId).c;
    const warnsCount = db.prepare("SELECT COUNT(*) AS c FROM warnings WHERE guild_id=? AND active=1").get(guildId).c;
    const eventsList = db.prepare("SELECT * FROM events WHERE guild_id=? ORDER BY id DESC LIMIT 10").all(guildId);

    res.json({
      ok: true,
      textChannels,
      categories,
      voiceChannels,
      roles,
      cfg,
      stats: { appsCount, warnsCount },
      eventsList
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 3. إرسال رسالة نصية أو Embed من البوت نفسه
app.post("/api/send-message", requireAuth, async (req, res) => {
  try {
    const { channelId, content, embedTitle, embedDesc, embedColor } = req.body;
    if (!channelId) return res.status(400).json({ ok: false, error: "يجب تحديد الروم." });
    if (!content && !embedTitle && !embedDesc) {
      return res.status(400).json({ ok: false, error: "اكتب نص الرسالة أو بيانات الـ Embed." });
    }

    const payload = {};
    if (content) payload.content = content;
    if (embedTitle || embedDesc) {
      payload.embeds = [
        {
          title: embedTitle || undefined,
          description: embedDesc || undefined,
          color: embedColor ? parseInt(embedColor.replace("#", ""), 16) : 0x7c3aed
        }
      ];
    }

    await discordFetch(`/channels/${channelId}/messages`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 4. إرسال لوحة TempVoice (15 زر)
app.post("/api/send-voice-panel", requireAuth, async (req, res) => {
  try {
    const { channelId } = req.body;
    if (!channelId) return res.status(400).json({ ok: false, error: "اختر الروم أولاً." });

    const embed = {
      title: "TempVoice Interface",
      description:
        "This **interface** can be used to manage temporary voice channels.\n" +
        "More options are available with `/voice` commands.",
      color: 0x2b2d31,
      footer: { text: "Press the buttons below to use the interface" }
    };

    const localImg = path.join(__dirname, "../assets/panel.png");
    if (fs.existsSync(localImg) && process.env.VOICE_PANEL_IMAGE_URL) {
      embed.image = { url: process.env.VOICE_PANEL_IMAGE_URL };
    } else if (process.env.VOICE_PANEL_IMAGE_URL) {
      embed.image = { url: process.env.VOICE_PANEL_IMAGE_URL };
    }

    await discordFetch(`/channels/${channelId}/messages`, {
      method: "POST",
      body: JSON.stringify({
        embeds: [embed],
        components: getVoicePanelComponentsPayload()
      })
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 5. إدارة الفعاليات وتشانل Events (Private / Open + رسالة افتتاحية + نشر فعالية + Scheduled Event)
app.post("/api/events/manage", requireAuth, async (req, res) => {
  try {
    const {
      guildId,
      channelId,
      title,
      description,
      prize,
      introMessage,
      channelMode,
      createScheduledEvent,
      startTimeMinutes
    } = req.body;

    if (!guildId || !channelId) {
      return res.status(400).json({ ok: false, error: "يجب تحديد السيرفر وتشانل الإيفنتس." });
    }

    if (channelMode === "PRIVATE") {
      await discordFetch(`/channels/${channelId}/permissions/${guildId}`, {
        method: "PUT",
        body: JSON.stringify({
          type: 0,
          allow: "0",
          deny: "3072"
        })
      });
    } else if (channelMode === "OPEN") {
      await discordFetch(`/channels/${channelId}/permissions/${guildId}`, {
        method: "PUT",
        body: JSON.stringify({
          type: 0,
          allow: "1024",
          deny: "0"
        })
      });
    }

    if (introMessage && introMessage.trim()) {
      await discordFetch(`/channels/${channelId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: introMessage.trim() })
      });
    }

    let msgId = null;
    if (title && description) {
      const finalPrize = prize || "بدون جائزة محددة";
      const embed = {
        title: `🎉 فعالية: ${title}`,
        description,
        color: 0x7c3aed,
        fields: [
          { name: "الجائزة", value: finalPrize, inline: true },
          { name: "المنظم", value: "JUST BOT (الإدارة)", inline: true },
          { name: "المشاركون", value: "0", inline: true }
        ]
      };
      const components = [
        {
          type: 1,
          components: [
            {
              type: 2,
              custom_id: "event_join_btn",
              label: "انضمام للفعالية",
              style: 3
            }
          ]
        }
      ];

      const sentMsg = await discordFetch(`/channels/${channelId}/messages`, {
        method: "POST",
        body: JSON.stringify({ embeds: [embed], components })
      });
      msgId = sentMsg.id;

      db.prepare(
        "INSERT INTO events(guild_id, channel_id, message_id, title, description, prize, host_id, participants, status, created_at) VALUES(?, ?, ?, ?, ?, ?, 'DASHBOARD', '[]', 'OPEN', ?)"
      ).run(guildId, channelId, msgId, title, description, finalPrize, now());
    }

    if (createScheduledEvent && title) {
      const mins = Math.max(2, Number(startTimeMinutes) || 5);
      const startIso = new Date(Date.now() + mins * 60 * 1000).toISOString();
      const endIso = new Date(Date.now() + (mins + 120) * 60 * 1000).toISOString();

      await discordFetch(`/guilds/${guildId}/scheduled-events`, {
        method: "POST",
        body: JSON.stringify({
          name: title.slice(0, 100),
          privacy_level: 2,
          scheduled_start_time: startIso,
          scheduled_end_time: endIso,
          description: (description || "فعالية جديدة في السيرفر").slice(0, 1000),
          entity_type: 3,
          entity_metadata: { location: `تشانل الفعاليات <#${channelId}>` }
        })
      });
    }

    audit(guildId, "DASHBOARD", channelId, "EVENT_MANAGE", `mode=${channelMode} title=${title || "none"}`);
    res.json({ ok: true, messageId: msgId });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 6. إرسال لوحة التقديم الإداري
app.post("/api/send-apply-panel", requireAuth, async (req, res) => {
  try {
    const { channelId } = req.body;
    if (!channelId) return res.status(400).json({ ok: false, error: "اختر الروم أولاً." });

    await discordFetch(`/channels/${channelId}/messages`, {
      method: "POST",
      body: JSON.stringify({
        embeds: [
          {
            title: "📋 التقديم على الإدارة",
            description: "اضغط على زر **تقديم الآن** لفتح نموذج التقديم والإجابة على الأسئلة.",
            color: 0x7c3aed
          }
        ],
        components: [
          {
            type: 1,
            components: [
              {
                type: 2,
                custom_id: "open_apply_modal_btn",
                label: "تقديم الآن",
                style: 1
              }
            ]
          }
        ]
      })
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 7. تحديث إعدادات السيرفر
app.post("/api/setup", requireAuth, (req, res) => {
  try {
    const { guildId, setting, value } = req.body;
    if (!guildId || !setting || !value) {
      return res.status(400).json({ ok: false, error: "جميع الحقول مطلوبة." });
    }
    setConfig(guildId, setting, value);
    audit(guildId, "DASHBOARD", null, "SETUP_UPDATE", `${setting}=${value}`);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 8. منح Coins
app.post("/api/give-coins", requireAuth, (req, res) => {
  try {
    const { guildId, userId, amount } = req.body;
    if (!guildId || !userId || !Number.isInteger(amount)) {
      return res.status(400).json({ ok: false, error: "بيانات غير صحيحة." });
    }
    const balance = addCoins(guildId, userId, amount);
    audit(guildId, "DASHBOARD", userId, "GIVE_COINS", `+${amount}`);
    res.json({ ok: true, balance });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 9. إصدار تحذير
app.post("/api/warn", requireAuth, (req, res) => {
  try {
    const { guildId, userId, reason } = req.body;
    if (!guildId || !userId || !reason) {
      return res.status(400).json({ ok: false, error: "أدخل آيدي العضو والسبب." });
    }
    db.prepare(
      "INSERT INTO warnings(guild_id, user_id, moderator_id, reason, severity, evidence_url, active, created_at) VALUES(?, ?, 'DASHBOARD', ?, 'LOW', NULL, 1, ?)"
    ).run(guildId, userId, reason, now());
    audit(guildId, "DASHBOARD", userId, "WARN_ADD", reason);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 10. جلب قائمة الرتب المتاحة في متجر الكوينز
app.get("/api/role-shop", requireAuth, (req, res) => {
  res.json({ ok: true, roles: ROLE_SHOP_ITEMS });
});

// 11. شراء/منح رتبة بالكوينز لعضو محدد عبر الـ API
app.post("/api/role-shop/buy", requireAuth, async (req, res) => {
  try {
    const { guildId, userId, roleKey } = req.body;
    if (!guildId || !userId || !roleKey) {
      return res.status(400).json({ ok: false, error: "أدخل guildId و userId و roleKey." });
    }

    const item = ROLE_SHOP_ITEMS.find((r) => r.key === roleKey || r.roleId === roleKey);
    if (!item) {
      return res.status(404).json({ ok: false, error: "الرتبة المختارة غير موجودة في المتجر." });
    }

    // التحقق من رصيد العضو وخصم الكوينز وتسجيل العملية عبر Discord API
    const member = await discordFetch(`/guilds/${guildId}/members/${userId}`);
    if (!member) {
      return res.status(404).json({ ok: false, error: "العضو غير موجود في السيرفر." });
    }

    if (Array.isArray(member.roles) && member.roles.includes(item.roleId)) {
      return res.status(400).json({ ok: false, error: `العضو يملك رتبة ${item.label} بالفعل.` });
    }

    db.prepare("INSERT OR IGNORE INTO coins(guild_id, user_id, balance) VALUES(?, ?, 0)").run(guildId, userId);
    const currentRow = db.prepare("SELECT balance FROM coins WHERE guild_id=? AND user_id=?").get(guildId, userId);
    const currentBalance = currentRow ? Number(currentRow.balance) : 0;

    if (currentBalance < item.price) {
      return res.status(400).json({
        ok: false,
        error: `الرصيد غير كافٍ. السعر ${item.price} كوينز والرصيد الحالي ${currentBalance} كوينز.`
      });
    }

    await discordFetch(`/guilds/${guildId}/members/${userId}/roles/${item.roleId}`, {
      method: "PUT"
    });

    const newBalance = addCoins(guildId, userId, -item.price);
    audit(
      guildId,
      "DASHBOARD",
      userId,
      "ROLE_SHOP_BUY",
      `role=${item.label} (${item.roleId}) price=${item.price} newBalance=${newBalance}`
    );

    res.json({ ok: true, item, price: item.price, newBalance });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Dashboard API running on 0.0.0.0:${PORT}`);
});