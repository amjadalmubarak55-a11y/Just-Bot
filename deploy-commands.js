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
} = require("./db");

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

const BOT_TOKEN = process.env.DISCORD_TOKEN || "PUT_YOUR_BOT_TOKEN_HERE";
const ACCESS_CODE = "SHAMS IS 3MY";
const PORT = Number.parseInt(process.env.DASHBOARD_PORT || "3000", 10);
const DISCORD_API = "https://discord.com/api/v10";

// دالة الاتصال المباشر بـ Discord API باسم البوت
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

// 2. جلب الرومات والرتب والإحصائيات لسيرفر محدد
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
          color: embedColor ? parseInt(embedColor.replace("#", ""), 16) : 0x7c5cff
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

    if (process.env.VOICE_PANEL_IMAGE_URL) {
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

// 5. نظام إدارة الفعاليات المتكامل (إنشاء/ضبط التشانل Private أو Open + إرسال رسالة الفعالية + إنشاء Scheduled Event)
app.post("/api/events/manage", requireAuth, async (req, res) => {
  try {
    const {
      guildId,
      channelId,
      title,
      description,
      prize,
      introMessage,
      channelMode, // "PRIVATE" أو "OPEN" أو "KEEP"
      createScheduledEvent,
      startTimeMinutes
    } = req.body;

    if (!guildId || !channelId) {
      return res.status(400).json({ ok: false, error: "يجب تحديد السيرفر وتشانل الإيفنتس." });
    }

    // أ) تعديل صلاحيات التشانل (Private أو Open) لرتبة @everyone (والتي ID الخاص بها يساوي guildId)
    if (channelMode === "PRIVATE") {
      await discordFetch(`/channels/${channelId}/permissions/${guildId}`, {
        method: "PUT",
        body: JSON.stringify({
          type: 0, // Role
          allow: "0",
          deny: "3072" // VIEW_CHANNEL (1024) + SEND_MESSAGES (2048)
        })
      });
    } else if (channelMode === "OPEN") {
      await discordFetch(`/channels/${channelId}/permissions/${guildId}`, {
        method: "PUT",
        body: JSON.stringify({
          type: 0, // Role
          allow: "1024", // VIEW_CHANNEL
          deny: "0"
        })
      });
    }

    // ب) إرسال الرسالة التمهيدية إذا كُتبت (مثل "أول شيء...")
    if (introMessage && introMessage.trim()) {
      await discordFetch(`/channels/${channelId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: introMessage.trim() })
      });
    }

    // ج) نشر رسالة الفعالية التفاعلية بزر الانضمام وتسجيلها في قاعدة البيانات
    let msgId = null;
    if (title && description) {
      const finalPrize = prize || "بدون جائزة محددة";
      const embed = {
        title: `🎉 فعالية: ${title}`,
        description,
        color: 0x5865f2,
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
              style: 3 // Success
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

    // د) إنشاء فعالية رسمية في قائمة Events الخاصة بالسيرفر (Guild Scheduled Event) إذا طُلب
    if (createScheduledEvent && title) {
      const mins = Math.max(2, Number(startTimeMinutes) || 5);
      const startIso = new Date(Date.now() + mins * 60 * 1000).toISOString();
      const endIso = new Date(Date.now() + (mins + 120) * 60 * 1000).toISOString();

      await discordFetch(`/guilds/${guildId}/scheduled-events`, {
        method: "POST",
        body: JSON.stringify({
          name: title.slice(0, 100),
          privacy_level: 2, // GUILD_ONLY
          scheduled_start_time: startIso,
          scheduled_end_time: endIso,
          description: (description || "فعالية جديدة في السيرفر").slice(0, 1000),
          entity_type: 3, // EXTERNAL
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
            color: 0x57f287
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
                style: 1 // Primary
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

const server = app.listen(PORT, () => {
  console.log(`Dashboard API running on port ${PORT}`);
});
if (typeof server !== 'undefined' && server && server.on) { server.on('error', (err) => { if (err.code === 'EADDRINUSE') console.error('Port already in use, skipping duplicate listen:', err.port || ''); else console.error(err); }); }
