const express = require("express");
const crypto = require("crypto");
const config = require("./src/config");
const {
  db,
  now,
  getConfig,
  setConfig,
  audit,
  getCoins,
  addCoins,
  DEFAULT_TRIAL_ROLE_ID,
  DEFAULT_REJECTED_ROLE_ID,
  DEFAULT_QUESTIONS
} = require("./src/db");

const app = express();
const PORT = Number.parseInt(process.env.PORT || process.env.SERVER_PORT || "8080", 10);
const DISCORD_API = "https://discord.com/api/v10";

const ROLE_SHOP_ITEMS = [
  { key: "vip", name: "VIP", roleId: "1580842661361881178", price: 15 },
  { key: "vip_plus", name: "VIP+", roleId: "1581008415122260009", price: 25 },
  { key: "vip_plus_plus", name: "VIP++", roleId: "1581009945099374622", price: 55 },
  { key: "master_vip", name: "MASTER | VIP", roleId: "1581010133386006629", price: 77 },
  { key: "juster", name: "JUSTER", roleId: "1581010402047819889", price: 105 }
];

const DASHBOARD_TOKEN =
  process.env.DASHBOARD_TOKEN ||
  process.env.ADMIN_PANEL_TOKEN ||
  config.dashboardToken ||
  "";

app.use(express.json({ limit: "1mb" }));

// دعم CORS للوحة التحكم على Netlify أو أي نطاق خارجي
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  } else {
    res.setHeader("Access-Control-Allow-Origin", "*");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type,Authorization,X-Dashboard-Token,X-Access-Code"
  );

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  next();
});

function extractToken(req) {
  const accessCode = req.headers["x-access-code"];
  if (typeof accessCode === "string" && accessCode.trim()) {
    return accessCode.trim();
  }
  const headerToken = req.headers["x-dashboard-token"];
  if (typeof headerToken === "string" && headerToken.trim()) {
    return headerToken.trim();
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  if (typeof req.query?.token === "string" && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return "";
}

function safeEqual(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requireAuth(req, res, next) {
  if (!DASHBOARD_TOKEN) {
    return res.status(503).json({
      ok: false,
      error: "DASHBOARD_TOKEN غير مضبوط في متغيرات البيئة على الخادم."
    });
  }
  const provided = extractToken(req);
  if (!safeEqual(provided, DASHBOARD_TOKEN)) {
    return res.status(401).json({
      ok: false,
      error: "رمز الدخول غير صحيح أو مفقود."
    });
  }
  next();
}

async function discordFetch(endpoint, options = {}) {
  if (!config.token) {
    throw new Error("DISCORD_TOKEN غير مضبوط في إعدادات البوت.");
  }
  const response = await fetch(`${DISCORD_API}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bot ${config.token}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    const msg =
      typeof data === "object" && data?.message
        ? `${data.message} (HTTP ${response.status})`
        : `Discord API error (HTTP ${response.status})`;
    throw new Error(msg);
  }

  return data;
}

// صفحة الويب لإرسال لوحة التذاكر مباشرة من الموقع
app.get("/", (req, res) => {
  res.type("html").send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>JUST BOT — لوحة إرسال التذاكر</title>
  <style>
    body {
      margin: 0;
      padding: 24px;
      background: #09090b;
      color: #f4f4f5;
      font-family: system-ui, -apple-system, sans-serif;
      display: flex;
      justify-content: center;
    }
    .card {
      width: 100%;
      max-width: 680px;
      background: #18181b;
      border: 1px solid #27272a;
      border-radius: 14px;
      padding: 22px;
    }
    h1 { margin: 0 0 6px; font-size: 1.3rem; color: #c084fc; }
    p.sub { margin: 0 0 18px; color: #a1a1aa; font-size: 0.92rem; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .full { grid-column: 1 / -1; }
    label { display: block; font-size: 0.85rem; margin-bottom: 6px; color: #d4d4d8; }
    input, select, textarea {
      width: 100%;
      box-sizing: border-box;
      background: #09090b;
      border: 1px solid #3f3f46;
      border-radius: 8px;
      padding: 10px 12px;
      color: #fafafa;
      font-size: 0.92rem;
    }
    input:focus, select:focus, textarea:focus { outline: none; border-color: #a855f7; }
    .preview {
      background: #111214;
      border-right: 4px solid #a855f7;
      border-radius: 8px;
      padding: 12px;
      margin-top: 14px;
      font-size: 0.88rem;
    }
    .preview img { max-width: 100%; border-radius: 8px; margin-top: 8px; display: block; }
    .actions { display: flex; align-items: center; gap: 12px; margin-top: 16px; flex-wrap: wrap; }
    button {
      background: linear-gradient(135deg, #9333ea, #6366f1);
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 11px 20px;
      font-weight: 600;
      cursor: pointer;
    }
    button:disabled { opacity: 0.6; cursor: not-allowed; }
    @media (max-width: 600px) { .grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <div class="card">
    <h1>🎫 إرسال وإدارة لوحة التذاكر</h1>
    <p class="sub">أرسل لوحة فتح التذاكر مباشرة إلى أي روم مع خيارات المنشن وتخصيص البانر.</p>
    <div class="grid">
      <div class="full">
        <label>رمز الدخول (DASHBOARD_TOKEN)</label>
        <input id="tpToken" type="password" placeholder="أدخل رمز لوحة التحكم" oninput="saveToken()" />
      </div>
      <div>
        <label>آيدي الروم (Channel ID) *</label>
        <input id="tpChannelId" type="text" placeholder="مثال: 1580900248924979211" />
      </div>
      <div>
        <label>نوع المنشن</label>
        <select id="tpMentionType" onchange="toggleRoleInput(); updatePreview();">
          <option value="none">بدون منشن</option>
          <option value="everyone">@everyone</option>
          <option value="here">@here</option>
          <option value="role">منشن رتبة محددة (Role ID)</option>
        </select>
      </div>
      <div class="full" id="tpRoleWrap" style="display:none;">
        <label>آيدي الرتبة للمنشن (Role ID)</label>
        <input id="tpMentionRoleId" type="text" placeholder="ضع آيدي الرتبة هنا" oninput="updatePreview()" />
      </div>
      <div class="full">
        <label>رسالة إضافية قبل اللوحة (اختياري)</label>
        <textarea id="tpCustomMessage" rows="2" placeholder="مثال: لفتح تذكرة دعم فني اختر القسم المناسب بالأسفل 👇" oninput="updatePreview()"></textarea>
      </div>
      <div class="full">
        <label>رابط صورة البانر (Banner URL)</label>
        <input id="tpBannerUrl" type="url" value="https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif" oninput="updatePreview()" />
      </div>
    </div>
    <div class="preview">
      <strong style="color:#c084fc;">معاينة قبل الإرسال:</strong>
      <div id="tpPreviewText" style="margin-top:6px; white-space:pre-line; color:#e4e4e7;">سيتم إرسال لوحة التذاكر مباشرة بدون رسالة إضافية.</div>
      <img id="tpPreviewImg" src="https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif" alt="Ticket Banner" />
    </div>
    <div class="actions">
      <button id="tpSendBtn" onclick="sendPanel()">🚀 إرسال لوحة التذاكر</button>
      <span id="tpStatus"></span>
    </div>
  </div>
  <script>
    const savedToken = sessionStorage.getItem("just_dash_token") || "";
    if (savedToken) document.getElementById("tpToken").value = savedToken;
    function saveToken() {
      sessionStorage.setItem("just_dash_token", document.getElementById("tpToken").value.trim());
    }
    function toggleRoleInput() {
      const t = document.getElementById("tpMentionType").value;
      document.getElementById("tpRoleWrap").style.display = t === "role" ? "block" : "none";
    }
    function updatePreview() {
      const t = document.getElementById("tpMentionType").value;
      const r = document.getElementById("tpMentionRoleId").value.trim();
      const m = document.getElementById("tpCustomMessage").value.trim();
      const b = document.getElementById("tpBannerUrl").value.trim();
      let mention = "";
      if (t === "everyone") mention = "@everyone";
      else if (t === "here") mention = "@here";
      else if (t === "role" && r) mention = "<@&" + r + ">";
      const combined = [mention, m].filter(Boolean).join("\\n");
      document.getElementById("tpPreviewText").textContent = combined || "سيتم إرسال لوحة التذاكر مباشرة بدون رسالة إضافية.";
      const img = document.getElementById("tpPreviewImg");
      if (b) { img.src = b; img.style.display = "block"; } else { img.style.display = "none"; }
    }
    async function sendPanel() {
      const btn = document.getElementById("tpSendBtn");
      const status = document.getElementById("tpStatus");
      const token = document.getElementById("tpToken").value.trim();
      const payload = {
        channelId: document.getElementById("tpChannelId").value.trim(),
        mentionType: document.getElementById("tpMentionType").value,
        mentionRoleId: document.getElementById("tpMentionRoleId").value.trim(),
        customMessage: document.getElementById("tpCustomMessage").value.trim(),
        bannerUrl: document.getElementById("tpBannerUrl").value.trim()
      };
      if (!payload.channelId) {
        status.style.color = "#f87171";
        status.textContent = "❌ اكتب آيدي الروم أولاً.";
        return;
      }
      btn.disabled = true;
      status.style.color = "#a1a1aa";
      status.textContent = "⏳ جاري الإرسال...";
      try {
        const res = await fetch("/api/ticket-panel", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Dashboard-Token": token
          },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.ok) {
          status.style.color = "#4ade80";
          status.textContent = "✅ " + data.message;
        } else {
          status.style.color = "#f87171";
          status.textContent = "❌ " + (data.error || "فشل الإرسال");
        }
      } catch {
        status.style.color = "#f87171";
        status.textContent = "❌ تعذر الاتصال بالسيرفر.";
      } finally {
        btn.disabled = false;
      }
    }
  </script>
</body>
</html>`);
});

// إرسال لوحة التذاكر من الموقع مع دعم المنشن والرسالة الإضافية والبانر
app.post("/api/ticket-panel", requireAuth, async (req, res) => {
  try {
    const runtime = globalThis.justBotRuntime;
    if (!runtime?.client || !runtime?.sendTicketPanel) {
      return res.status(503).json({
        ok: false,
        error: "البوت غير متصل أو لم يجهز بعد لإرسال لوحة التذاكر."
      });
    }

    const { channelId, mentionType, mentionRoleId, customMessage, bannerUrl } = req.body || {};
    const cleanChannelId = String(channelId || "").trim();

    if (!cleanChannelId) {
      return res.status(400).json({
        ok: false,
        error: "يرجى إدخال آيدي الروم (Channel ID)."
      });
    }

    const channel = await runtime.client.channels.fetch(cleanChannelId).catch(() => null);
    if (!channel || !channel.isTextBased()) {
      return res.status(404).json({
        ok: false,
        error: "الروم غير موجود أو لا يدعم إرسال الرسائل النصية."
      });
    }

    let mentionText = "";
    if (mentionType === "everyone") {
      mentionText = "@everyone";
    } else if (mentionType === "here") {
      mentionText = "@here";
    } else if (mentionType === "role") {
      const cleanRoleId = String(mentionRoleId || "").trim();
      if (!cleanRoleId) {
        return res.status(400).json({
          ok: false,
          error: "يرجى إدخال آيدي الرتبة (Role ID) عند اختيار منشن رتبة."
        });
      }
      mentionText = `<@&${cleanRoleId}>`;
    }

    const extraContent = [mentionText, String(customMessage || "").trim()]
      .filter(Boolean)
      .join("\n");

    if (extraContent) {
      await channel.send({
        content: extraContent,
        allowedMentions: { parse: ["everyone", "roles", "users"] }
      });
    }

    const finalBannerUrl =
      String(bannerUrl || "").trim() || runtime.ticketConfig?.ticketBannerUrl || "";

    await runtime.sendTicketPanel(channel, finalBannerUrl);

    if (channel.guildId && typeof audit === "function") {
      audit(
        channel.guildId,
        "DASHBOARD",
        null,
        "TICKET_PANEL_SEND",
        `channel=${cleanChannelId} mention=${mentionType || "none"}`
      );
    }

    return res.json({
      ok: true,
      message: `تم إرسال لوحة التذاكر إلى #${channel.name || channel.id} بنجاح.`
    });
  } catch (err) {
    console.error("Dashboard /api/ticket-panel error:", err);
    return res.status(500).json({
      ok: false,
      error: err?.message || "حدث خطأ غير متوقع أثناء إرسال لوحة التذاكر."
    });
  }
});

// فحص صحة الخادم
app.get("/api/health", (req, res) => {
  const dbCheck = db.prepare("SELECT 1 AS ok").get();
  res.json({
    ok: true,
    service: "JUST BOT Dashboard API",
    dbConnected: dbCheck?.ok === 1,
    authConfigured: Boolean(DASHBOARD_TOKEN),
    timestamp: now()
  });
});

// التحقق من رمز الدخول
app.get("/api/auth/verify", requireAuth, (req, res) => {
  res.json({ ok: true, authenticated: true });
});

// معلومات البوت وحالة لوحة التحكم
app.get("/api/bot-info", requireAuth, async (req, res) => {
  try {
    const botUser = await discordFetch("/users/@me").catch(() => null);
    const guilds = await discordFetch("/users/@me/guilds").catch(() => []);
    const dbCheck = db.prepare("SELECT 1 AS ok").get();

    res.json({
      ok: true,
      service: "JUST BOT Dashboard API",
      dbConnected: dbCheck?.ok === 1,
      bot: botUser
        ? {
            id: botUser.id,
            username: botUser.username,
            discriminator: botUser.discriminator,
            tag:
              botUser.discriminator && botUser.discriminator !== "0"
                ? `${botUser.username}#${botUser.discriminator}`
                : botUser.username,
            avatar: botUser.avatar
              ? `https://cdn.discordapp.com/avatars/${botUser.id}/${botUser.avatar}.${
                  botUser.avatar.startsWith("a_") ? "gif" : "png"
                }?size=128`
              : null
          }
        : null,
      guildsCount: Array.isArray(guilds) ? guilds.length : 0,
      roleShopItems: ROLE_SHOP_ITEMS
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// جلب قائمة السيرفرات التي يتواجد فيها البوت
app.get("/api/guilds", requireAuth, async (req, res) => {
  try {
    const guilds = await discordFetch("/users/@me/guilds");
    const list = Array.isArray(guilds)
      ? guilds.map((g) => ({
          id: g.id,
          name: g.name,
          icon: g.icon
            ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.${
                g.icon.startsWith("a_") ? "gif" : "png"
              }?size=128`
            : null,
          owner: Boolean(g.owner)
        }))
      : [];
    res.json({ ok: true, guilds: list });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// جلب تفاصيل سيرفر محدد (الرومات الكتابية والصوتية + الإعدادات + الإحصائيات + التقديمات والفعاليات)
app.get("/api/guilds/:guildId/details", requireAuth, async (req, res) => {
  try {
    const { guildId } = req.params;
    const cfg = getConfig(guildId);

    const channels = await discordFetch(`/guilds/${guildId}/channels`).catch(() => []);
    const textChannels = Array.isArray(channels)
      ? channels
          .filter((c) => c.type === 0 || c.type === 5)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
          .map((c) => ({ id: c.id, name: c.name, type: c.type }))
      : [];

    const voiceChannels = Array.isArray(channels)
      ? channels
          .filter((c) => c.type === 2)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
          .map((c) => ({ id: c.id, name: c.name }))
      : [];

    const appsCount =
      db.prepare("SELECT COUNT(*) AS c FROM applications WHERE guild_id=?").get(guildId)?.c || 0;
    const warnsCount =
      db
        .prepare("SELECT COUNT(*) AS c FROM warnings WHERE guild_id=? AND active=1")
        .get(guildId)?.c || 0;
    const staffCount =
      db
        .prepare("SELECT COUNT(*) AS c FROM staff WHERE guild_id=? AND status='ACTIVE'")
        .get(guildId)?.c || 0;
    const eventsCount =
      db.prepare("SELECT COUNT(*) AS c FROM events WHERE guild_id=?").get(guildId)?.c || 0;

    const recentApplications = db
      .prepare(
        "SELECT id, user_id, status, review_reason, created_at FROM applications WHERE guild_id=? ORDER BY id DESC LIMIT 15"
      )
      .all(guildId);

    const recentEvents = db
      .prepare(
        "SELECT id, channel_id, message_id, title, prize, host_id, participants, status, created_at FROM events WHERE guild_id=? ORDER BY id DESC LIMIT 15"
      )
      .all(guildId)
      .map((ev) => {
        let count = 0;
        try {
          const parsed = JSON.parse(ev.participants || "[]");
          if (Array.isArray(parsed)) count = parsed.length;
        } catch {
          count = 0;
        }
        return { ...ev, participantsCount: count };
      });

    const topCoins = db
      .prepare("SELECT user_id, balance, last_daily FROM user_coins WHERE guild_id=? ORDER BY balance DESC LIMIT 15")
      .all(guildId);

    const recentAudit = db
      .prepare("SELECT id, actor_id, target_id, action, details, created_at FROM audit_logs WHERE guild_id=? ORDER BY id DESC LIMIT 20")
      .all(guildId);

    res.json({
      ok: true,
      config: {
        ...cfg,
        defaultTrialRoleId: DEFAULT_TRIAL_ROLE_ID,
        defaultRejectedRoleId: DEFAULT_REJECTED_ROLE_ID,
        defaultQuestions: DEFAULT_QUESTIONS
      },
      textChannels,
      voiceChannels,
      stats: {
        appsCount,
        warnsCount,
        staffCount,
        eventsCount
      },
      recentApplications,
      recentEvents,
      topCoins,
      recentAudit,
      roleShopItems: ROLE_SHOP_ITEMS
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// تحديث إعدادات السيرفر
app.post("/api/guilds/:guildId/config", requireAuth, (req, res) => {
  try {
    const { guildId } = req.params;
    const updates = req.body || {};
    const allowedKeys = [
      "temp_voice_channel_id",
      "temp_voice_category_id",
      "application_channel_id",
      "review_channel_id",
      "special_role_id",
      "rejected_role_id",
      "questions",
      "admin_role_ids"
    ];

    for (const key of allowedKeys) {
      if (Object.prototype.hasOwnProperty.call(updates, key)) {
        setConfig(guildId, key, updates[key]);
      }
    }

    audit(guildId, "DASHBOARD", null, "DASHBOARD_CONFIG_UPDATE", JSON.stringify(Object.keys(updates)));
    res.json({ ok: true, config: getConfig(guildId) });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// إرسال رسالة عادية أو Embed إلى روم محدد
app.post("/api/send-message", requireAuth, async (req, res) => {
  try {
    const { channelId, content, embedTitle, embedDescription, embedColor } = req.body;
    if (!channelId) {
      return res.status(400).json({ ok: false, error: "اختر الروم أولاً." });
    }

    const payload = {};
    if (content && String(content).trim()) {
      payload.content = String(content).trim();
    }

    if ((embedTitle && String(embedTitle).trim()) || (embedDescription && String(embedDescription).trim())) {
      let colorInt = 0xa855f7;
      if (typeof embedColor === "string" && embedColor.trim()) {
        const cleaned = embedColor.trim().replace(/^#/, "");
        const parsed = Number.parseInt(cleaned, 16);
        if (!Number.isNaN(parsed)) colorInt = parsed;
      }

      payload.embeds = [
        {
          ...(embedTitle ? { title: String(embedTitle).trim() } : {}),
          ...(embedDescription ? { description: String(embedDescription).trim() } : {}),
          color: colorInt
        }
      ];
    }

    if (!payload.content && !payload.embeds) {
      return res.status(400).json({ ok: false, error: "أدخل نص الرسالة أو بيانات الـ Embed." });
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

// إرسال لوحة التقديم الإداري
app.post("/api/send-application-panel", requireAuth, async (req, res) => {
  try {
    const { channelId } = req.body;
    if (!channelId) {
      return res.status(400).json({ ok: false, error: "اختر الروم أولاً." });
    }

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

// إرسال لوحة TempVoice (15 زر موزعة على 3 صفوف)
app.post("/api/send-voice-panel", requireAuth, async (req, res) => {
  try {
    const { channelId } = req.body;
    if (!channelId) {
      return res.status(400).json({ ok: false, error: "اختر الروم أولاً." });
    }

    const makeRow = (emojisAndIds) => ({
      type: 1,
      components: emojisAndIds.map(([custom_id, emoji]) => ({
        type: 2,
        custom_id,
        emoji: { name: emoji },
        style: 2
      }))
    });

    const row1 = makeRow([
      ["tv_btn_name", "✏️"],
      ["tv_btn_limit", "👥"],
      ["tv_btn_privacy", "🔒"],
      ["tv_btn_waiting", "⏳"],
      ["tv_btn_chat", "💬"]
    ]);

    const row2 = makeRow([
      ["tv_btn_trust", "➕"],
      ["tv_btn_untrust", "➖"],
      ["tv_btn_invite", "📞"],
      ["tv_btn_kick", "👢"],
      ["tv_btn_region", "🌐"]
    ]);

    const row3 = makeRow([
      ["tv_btn_block", "🚫"],
      ["tv_btn_unblock", "🔓"],
      ["tv_btn_claim", "👑"],
      ["tv_btn_transfer", "🔁"],
      ["tv_btn_delete", "🗑️"]
    ]);

    await discordFetch(`/channels/${channelId}/messages`, {
      method: "POST",
      body: JSON.stringify({
        embeds: [
          {
            title: "TempVoice Interface",
            description:
              "This **interface** can be used to manage temporary voice channels.\n" +
              "More options are available with `/voice` commands.",
            color: 0x2b2d31,
            footer: { text: "Press the buttons below to use the interface" }
          }
        ],
        components: [row1, row2, row3]
      })
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// نشر فعالية جديدة
app.post("/api/events/create", requireAuth, async (req, res) => {
  try {
    const { guildId, channelId, title, description, prize } = req.body;
    if (!guildId || !channelId || !title || !description) {
      return res.status(400).json({ ok: false, error: "أدخل السيرفر والروم والعنوان والوصف." });
    }

    const prizeText = prize && String(prize).trim() ? String(prize).trim() : "بدون جائزة محددة";

    const msg = await discordFetch(`/channels/${channelId}/messages`, {
      method: "POST",
      body: JSON.stringify({
        embeds: [
          {
            title: `🎉 فعالية: ${String(title).trim()}`,
            description: String(description).trim(),
            color: 0xa855f7,
            fields: [
              { name: "الجائزة", value: prizeText, inline: true },
              { name: "المنظم", value: "Dashboard", inline: true },
              { name: "المشاركون", value: "0", inline: true }
            ]
          }
        ],
        components: [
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
        ]
      })
    });

    const info = db
      .prepare(
        "INSERT INTO events(guild_id, channel_id, message_id, title, description, prize, host_id, participants, status, created_at) VALUES(?, ?, ?, ?, ?, ?, 'DASHBOARD', '[]', 'OPEN', ?)"
      )
      .run(guildId, channelId, msg.id, String(title).trim(), String(description).trim(), prizeText, now());

    audit(guildId, "DASHBOARD", null, "EVENT_CREATE", `#${info.lastInsertRowid} ${title}`);
    res.json({ ok: true, id: info.lastInsertRowid });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// تغيير حالة فعالية (OPEN / CLOSED)
app.post("/api/events/:eventId/status", requireAuth, (req, res) => {
  try {
    const eventId = Number.parseInt(req.params.eventId, 10);
    const { status } = req.body;
    if (!["OPEN", "CLOSED"].includes(status)) {
      return res.status(400).json({ ok: false, error: "الحالة يجب أن تكون OPEN أو CLOSED." });
    }
    const ev = db.prepare("SELECT * FROM events WHERE id=?").get(eventId);
    if (!ev) {
      return res.status(404).json({ ok: false, error: "الفعالية غير موجودة." });
    }

    db.prepare("UPDATE events SET status=? WHERE id=?").run(status, eventId);
    audit(ev.guild_id, "DASHBOARD", null, "EVENT_STATUS", `#${eventId} -> ${status}`);
    res.json({ ok: true, status });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// مراجعة تقديم إداري (قبول / رفض)
app.post("/api/applications/:appId/review", requireAuth, async (req, res) => {
  try {
    const appId = Number.parseInt(req.params.appId, 10);
    const { decision, reason } = req.body;
    if (!["ACCEPTED", "REJECTED"].includes(decision)) {
      return res.status(400).json({ ok: false, error: "القرار يجب أن يكون ACCEPTED أو REJECTED." });
    }

    const application = db.prepare("SELECT * FROM applications WHERE id=?").get(appId);
    if (!application) {
      return res.status(404).json({ ok: false, error: "التقديم غير موجود." });
    }

    const reviewReason = reason && String(reason).trim() ? String(reason).trim() : null;
    db.prepare("UPDATE applications SET status=?, review_reason=? WHERE id=?").run(
      decision,
      reviewReason,
      appId
    );

    const cfg = getConfig(application.guild_id);
    if (decision === "ACCEPTED") {
      const trialRoleId = cfg.special_role_id || DEFAULT_TRIAL_ROLE_ID;
      if (trialRoleId) {
        await discordFetch(
          `/guilds/${application.guild_id}/members/${application.user_id}/roles/${trialRoleId}`,
          { method: "PUT" }
        ).catch(() => {});
      }
      db.prepare(
        "INSERT OR REPLACE INTO staff(guild_id, user_id, status, created_at) VALUES(?, ?, 'ACTIVE', ?)"
      ).run(application.guild_id, application.user_id, now());
    } else if (decision === "REJECTED") {
      const rejectedRoleId = cfg.rejected_role_id || DEFAULT_REJECTED_ROLE_ID;
      if (rejectedRoleId) {
        await discordFetch(
          `/guilds/${application.guild_id}/members/${application.user_id}/roles/${rejectedRoleId}`,
          { method: "PUT" }
        ).catch(() => {});
      }
    }

    audit(
      application.guild_id,
      "DASHBOARD",
      application.user_id,
      `APPLICATION_${decision}`,
      `#${appId}${reviewReason ? `: ${reviewReason}` : ""}`
    );

    res.json({ ok: true, status: decision });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// إدارة الكوينز (إضافة أو خصم)
app.post("/api/coins/adjust", requireAuth, (req, res) => {
  try {
    const { guildId, userId, amount } = req.body;
    const numericAmount = Number.parseInt(amount, 10);
    if (!guildId || !userId || Number.isNaN(numericAmount) || numericAmount === 0) {
      return res.status(400).json({ ok: false, error: "أدخل guildId و userId ومبلغاً صحيحاً غير صفر." });
    }

    const newBalance = addCoins(guildId, userId, numericAmount);
    audit(guildId, "DASHBOARD", userId, "COINS_ADJUST", `${numericAmount > 0 ? "+" : ""}${numericAmount}`);
    res.json({ ok: true, balance: newBalance });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// إعطاء تحذير لعضو
app.post("/api/warnings/add", requireAuth, (req, res) => {
  try {
    const { guildId, userId, reason, severity, evidenceUrl } = req.body;
    if (!guildId || !userId || !reason || !String(reason).trim()) {
      return res.status(400).json({ ok: false, error: "أدخل guildId و userId وسبب التحذير." });
    }

    const sev = ["LOW", "MEDIUM", "HIGH"].includes(severity) ? severity : "LOW";
    const info = db
      .prepare(
        "INSERT INTO warnings(guild_id, user_id, moderator_id, reason, severity, evidence_url, active, created_at) VALUES(?, ?, 'DASHBOARD', ?, ?, ?, 1, ?)"
      )
      .run(
        guildId,
        userId,
        String(reason).trim(),
        sev,
        evidenceUrl && String(evidenceUrl).trim() ? String(evidenceUrl).trim() : null,
        now()
      );

    audit(guildId, "DASHBOARD", userId, "WARN_ADD", `#${info.lastInsertRowid} [${sev}]: ${reason}`);
    res.json({ ok: true, id: info.lastInsertRowid });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// متجر الرتب بالكوينز: جلب قائمة الرتب والأسعار
app.get("/api/role-shop", requireAuth, (req, res) => {
  res.json({ ok: true, items: ROLE_SHOP_ITEMS });
});

// متجر الرتب بالكوينز: تنفيذ الشراء وخصم الكوينز ومنح الرتبة وتوثيق العملية
app.post("/api/role-shop/buy", requireAuth, async (req, res) => {
  try {
    const { guildId, userId, roleKey } = req.body;
    if (!guildId || !userId || !roleKey) {
      return res.status(400).json({
        ok: false,
        error: "الحقول guildId و userId و roleKey مطلوبة."
      });
    }

    const item = ROLE_SHOP_ITEMS.find((r) => r.key === roleKey);
    if (!item) {
      return res.status(404).json({
        ok: false,
        error: "الرتبة المختارة غير موجودة في متجر الرتب."
      });
    }

    const wallet = getCoins(guildId, userId);
    if (wallet.balance < item.price) {
      return res.status(400).json({
        ok: false,
        error: `رصيد العضو غير كافٍ. سعر رتبة ${item.name} هو ${item.price} Coins والرصيد الحالي ${wallet.balance} Coins.`
      });
    }

    await discordFetch(`/guilds/${guildId}/members/${userId}/roles/${item.roleId}`, {
      method: "PUT",
      body: JSON.stringify({
        reason: `Role Shop purchase: ${item.name} (${item.price} Coins)`
      })
    });

    const newBalance = addCoins(guildId, userId, -item.price);
    audit(
      guildId,
      "DASHBOARD",
      userId,
      "ROLE_SHOP_BUY",
      `role=${item.name} (${item.roleId}) price=-${item.price} Coins balance=${newBalance}`
    );

    res.json({
      ok: true,
      item,
      newBalance
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// متجر الرتب بالكوينز: إرسال بانل المتجر مع الأزرار الخمس إلى روم ديسكورد
app.post("/api/send-role-shop-panel", requireAuth, async (req, res) => {
  try {
    const { channelId } = req.body;
    if (!channelId) {
      return res.status(400).json({ ok: false, error: "اختر الروم الكتابي أولاً." });
    }

    const descriptionLines = [
      "اختر الرتبة التي ترغب بشرائها باستخدام **Coins** عبر الأزرار بالأسفل:",
      "",
      ...ROLE_SHOP_ITEMS.map(
        (r, index) => `**${index + 1}.** **${r.name}** (<@&${r.roleId}>) — **${r.price}** Coins`
      )
    ].join("\n");

    const row1 = {
      type: 1,
      components: ROLE_SHOP_ITEMS.slice(0, 3).map((r) => ({
        type: 2,
        custom_id: `buy_role_${r.key}`,
        label: `${r.name} (${r.price})`,
        style: 2
      }))
    };

    const row2 = {
      type: 1,
      components: ROLE_SHOP_ITEMS.slice(3).map((r) => ({
        type: 2,
        custom_id: `buy_role_${r.key}`,
        label: `${r.name} (${r.price})`,
        style: 1
      }))
    };

    await discordFetch(`/channels/${channelId}/messages`, {
      method: "POST",
      body: JSON.stringify({
        embeds: [
          {
            title: "💎 JUST BOT — متجر الرتب بالكوينز",
            description: descriptionLines,
            color: 0xa855f7,
            footer: { text: "Neon Obsidian Role Shop • اضغط على رتبتك للشراء الفوري" }
          }
        ],
        components: [row1, row2]
      })
    });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`Dashboard API running on 0.0.0.0:${PORT}`);
});
if (typeof server !== 'undefined' && server && server.on) { server.on('error', (err) => { if (err.code === 'EADDRINUSE') console.error('Port already in use, skipping duplicate listen:', err.port || ''); else console.error(err); }); }
```[cite: 3]

### ملاحظة سريعة
* تأكد من وجود `DASHBOARD_TOKEN` في متغيرات البيئة على Render، لأن مسار `POST /api/ticket-panel` محمي بـ `requireAuth` (والواجهة في `/` تحفظ الرمز في `sessionStorage` وترسله في هيدر `X-Dashboard-Token`)[cite: 3].
* ارفع `dashboard.js` المحدّث إلى مستودع GitHub (`Just-Bot`) مع `src/index.js` المحدّث ليقوم Render بإعادة النشر وتشغيل البوت والداشبورد معاً.