require("../dashboard.js");
const fs = require("fs");
const path = require("path");
const {
  Client,
  GatewayIntentBits,
  Partials,
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ChannelType,
  PermissionsBitField,
  MessageFlags
} = require("discord.js");
const config = require("./config");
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
} = require("./db");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages
  ],
  partials: [Partials.Channel]
});

const ephemeralReply = { flags: MessageFlags.Ephemeral };

// إعدادات الصورة الخاصة بالواجهة الصوتية المؤقتة (يدعم ملفاً محلياً أو رابطاً مباشراً عبر متغير البيئة)
const VOICE_PANEL_IMAGE_URL = process.env.VOICE_PANEL_IMAGE_URL || "";
const LOCAL_PANEL_IMAGE_PATH = path.join(__dirname, "../assets/panel.png");

// الرتب المتوفرة في متجر الكوينز وأسعارها
const ROLE_SHOP_ITEMS = [
  { key: "vip", label: "VIP", roleId: "1580842661361881178", price: 15 },
  { key: "vip_plus", label: "VIP+", roleId: "1581008415122260009", price: 25 },
  { key: "vip_plus_plus", label: "VIP++", roleId: "1581009945099374622", price: 55 },
  { key: "master_vip", label: "MASTER | VIP", roleId: "1581010133386006629", price: 77 },
  { key: "juster", label: "JUSTER", roleId: "1581010402047819889", price: 105 }
];

function buildRoleShopPayload(guildId, userId) {
  const wallet = getCoins(guildId, userId);
  const lines = ROLE_SHOP_ITEMS.map(
    (r, i) => `**${i + 1}.** <@&${r.roleId}> — السعر: **${r.price}** Coins`
  ).join("\n");

  const embed = new EmbedBuilder()
    .setTitle("💎 JUST BOT — متجر الرتب بالكوينز")
    .setDescription(
      `${lines}\n\n💰 رصيدك الحالي: **${wallet.balance}** Coins\nاضغط على الزر لشراء الرتبة فوراً.`
    )
    .setColor(0xa855f7);

  const row1 = new ActionRowBuilder().addComponents(
    ROLE_SHOP_ITEMS.slice(0, 3).map((r) =>
      new ButtonBuilder()
        .setCustomId(`buy_role_${r.key}`)
        .setLabel(`${r.label} (${r.price})`)
        .setStyle(ButtonStyle.Secondary)
    )
  );

  const row2 = new ActionRowBuilder().addComponents(
    ROLE_SHOP_ITEMS.slice(3).map((r) =>
      new ButtonBuilder()
        .setCustomId(`buy_role_${r.key}`)
        .setLabel(`${r.label} (${r.price})`)
        .setStyle(ButtonStyle.Primary)
    )
  );

  return { embeds: [embed], components: [row1, row2] };
}

async function handleBuyRole(interaction, roleKey) {
  const item = ROLE_SHOP_ITEMS.find((r) => r.key === roleKey);
  if (!item) {
    return interaction.reply({ content: "الرتبة غير موجودة.", ...ephemeralReply });
  }

  const guild = interaction.guild;
  const member = await guild.members.fetch(interaction.user.id).catch(() => null);
  if (!member) {
    return interaction.reply({ content: "تعذر العثور على عضويتك في السيرفر.", ...ephemeralReply });
  }

  if (member.roles.cache.has(item.roleId)) {
    return interaction.reply({ content: `لديك رتبة **${item.label}** بالفعل.`, ...ephemeralReply });
  }

  const wallet = getCoins(guild.id, interaction.user.id);
  if (wallet.balance < item.price) {
    return interaction.reply({
      content: `رصيدك غير كافٍ. سعر **${item.label}** هو **${item.price}** Coins ورصيدك **${wallet.balance}** Coins.`,
      ...ephemeralReply
    });
  }

  const role =
    guild.roles.cache.get(item.roleId) ||
    (await guild.roles.fetch(item.roleId).catch(() => null));
  if (!role) {
    return interaction.reply({ content: "الرتبة غير موجودة في السيرفر حالياً.", ...ephemeralReply });
  }

  const me = guild.members.me || (await guild.members.fetchMe().catch(() => null));
  if (!me || me.roles.highest.position <= role.position) {
    return interaction.reply({
      content: "رتبة البوت أقل من أو تساوي رتبة الشراء؛ ارفع رتبة البوت أعلى منها في السيرفر.",
      ...ephemeralReply
    });
  }

  const newBalance = addCoins(guild.id, interaction.user.id, -item.price);
  await member.roles.add(role, `شراء رتبة ${item.label} بالكوينز`);
  audit(guild.id, interaction.user.id, role.id, "ROLE_SHOP_BUY", `role=${item.label} price=${item.price}`);

  return interaction.reply({
    content: `✅ تم شراؤك لرتبة **${item.label}** مقابل **${item.price}** Coins! رصيدك المتبقي: **${newBalance}** Coins.`,
    ...ephemeralReply
  });
}

function isAdminMember(interaction, cfg) {
  if (!interaction.memberPermissions) return false;
  if (interaction.memberPermissions.has(PermissionsBitField.Flags.Administrator)) return true;
  const memberRoles = interaction.member?.roles?.cache;
  if (!memberRoles || !Array.isArray(cfg.admin_role_ids)) return false;
  return cfg.admin_role_ids.some((id) => memberRoles.has(id));
}

function buildApplyModal(cfg) {
  const questions = cfg.questions?.length ? cfg.questions : DEFAULT_QUESTIONS;
  const modal = new ModalBuilder()
    .setCustomId("staff_apply_modal")
    .setTitle("تقديم الإدارة - SPECIAL STAFF");

  questions.slice(0, 5).forEach((q, idx) => {
    const input = new TextInputBuilder()
      .setCustomId(`q_${idx}`)
      .setLabel(q.slice(0, 45))
      .setPlaceholder(q.slice(0, 100))
      .setStyle(idx === 1 || idx === 4 ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(true);
    modal.addComponents(new ActionRowBuilder().addComponents(input));
  });

  return modal;
}

// بناء 15 زراً مقسمة على 3 صفوف (5 أزرار لكل صف) بإيموجي فقط دون نصوص وبنمط ButtonStyle.Secondary
function buildVoicePanelComponents() {
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("tv_btn_name").setEmoji("✏️").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_limit").setEmoji("👥").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_privacy").setEmoji("🔒").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_waiting").setEmoji("⏳").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_chat").setEmoji("💬").setStyle(ButtonStyle.Secondary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("tv_btn_trust").setEmoji("➕").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_untrust").setEmoji("➖").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_invite").setEmoji("📞").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_kick").setEmoji("👢").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_region").setEmoji("🌐").setStyle(ButtonStyle.Secondary)
  );

  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("tv_btn_block").setEmoji("🚫").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_unblock").setEmoji("🔓").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_claim").setEmoji("👑").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_transfer").setEmoji("🔁").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("tv_btn_delete").setEmoji("🗑️").setStyle(ButtonStyle.Secondary)
  );

  return [row1, row2, row3];
}

function buildVoicePanelPayload() {
  const embed = new EmbedBuilder()
    .setTitle("TempVoice Interface")
    .setDescription(
      "This **interface** can be used to manage temporary voice channels.\n" +
      "More options are available with `/voice` commands."
    )
    .setColor(0x2b2d31)
    .setFooter({ text: "Press the buttons below to use the interface" });

  const files = [];
  if (fs.existsSync(LOCAL_PANEL_IMAGE_PATH)) {
    embed.setImage("attachment://panel.png");
    files.push({ attachment: LOCAL_PANEL_IMAGE_PATH, name: "panel.png" });
  } else if (VOICE_PANEL_IMAGE_URL && /^https?:\/\//i.test(VOICE_PANEL_IMAGE_URL)) {
    embed.setImage(VOICE_PANEL_IMAGE_URL);
  }

  return {
    embeds: [embed],
    files,
    components: buildVoicePanelComponents()
  };
}

client.once("clientReady", () => {
  console.log(`Logged in as ${client.user.tag}`);
});

client.on("voiceStateUpdate", async (oldState, newState) => {
  try {
    const guild = newState.guild || oldState.guild;
    if (!guild) return;
    const cfg = getConfig(guild.id);

    if (
      cfg.temp_voice_channel_id &&
      newState.channelId === cfg.temp_voice_channel_id &&
      newState.member
    ) {
      const parentId = cfg.temp_voice_category_id || newState.channel?.parentId || null;
      const tempChannel = await guild.channels.create({
        name: `🔊・${newState.member.user.username}`,
        type: ChannelType.GuildVoice,
        parent: parentId,
        permissionOverwrites: [
          {
            id: guild.roles.everyone.id,
            allow: [PermissionsBitField.Flags.Connect, PermissionsBitField.Flags.ViewChannel]
          },
          {
            id: newState.member.id,
            allow: [
              PermissionsBitField.Flags.Connect,
              PermissionsBitField.Flags.ViewChannel,
              PermissionsBitField.Flags.ManageChannels,
              PermissionsBitField.Flags.MoveMembers
            ]
          }
        ]
      });

      db.prepare(
        "INSERT OR REPLACE INTO temp_voices(channel_id, guild_id, owner_id, created_at) VALUES(?, ?, ?, ?)"
      ).run(tempChannel.id, guild.id, newState.member.id, now());

      await newState.member.voice.setChannel(tempChannel).catch(() => {});
    }

    if (oldState.channelId && oldState.channelId !== newState.channelId) {
      const row = db
        .prepare("SELECT * FROM temp_voices WHERE channel_id = ?")
        .get(oldState.channelId);
      if (row) {
        const ch = guild.channels.cache.get(oldState.channelId);
        if (ch && ch.members.size === 0) {
          await ch.delete("Temporary voice channel empty").catch(() => {});
        }
        if (!ch || ch.members.size === 0) {
          db.prepare("DELETE FROM temp_voices WHERE channel_id = ?").run(oldState.channelId);
        }
      }
    }
  } catch (err) {
    console.error("voiceStateUpdate error:", err);
  }
});

client.on("interactionCreate", async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      const { commandName, guildId, member, user } = interaction;
      if (!guildId) {
        return interaction.reply({ content: "هذا الأمر يعمل داخل السيرفر فقط.", ...ephemeralReply });
      }
      const cfg = getConfig(guildId);

      if (commandName === "shop") {
        const selected = interaction.options.getString("role");
        if (selected) {
          return handleBuyRole(interaction, selected);
        }
        return interaction.reply(buildRoleShopPayload(guildId, user.id));
      }

      if (commandName === "setup") {
        if (!isAdminMember(interaction, cfg)) {
          return interaction.reply({ content: "هذا الأمر مخصص للإدارة فقط.", ...ephemeralReply });
        }
        const setting = interaction.options.getString("setting");
        const targetId = interaction.options.getString("id")?.trim();

        if (!setting) {
          const fmt = (v) => (v ? `<#${v}> (\`${v}\`)` : "غير محدد");
          const fmtRole = (v) => (v ? `<@&${v}> (\`${v}\`)` : "غير محدد");
          const embed = new EmbedBuilder()
            .setTitle("⚙️ إعدادات السيرفر الحالية")
            .addFields(
              { name: "Temp Voice Channel", value: fmt(cfg.temp_voice_channel_id), inline: false },
              {
                name: "Temp Voice Category",
                value: cfg.temp_voice_category_id ? `\`${cfg.temp_voice_category_id}\`` : "غير محدد",
                inline: false
              },
              { name: "Application Channel", value: fmt(cfg.application_channel_id), inline: true },
              { name: "Review Channel", value: fmt(cfg.review_channel_id), inline: true },
              { name: "Trial Role", value: fmtRole(cfg.special_role_id), inline: true },
              { name: "Rejected Role", value: fmtRole(cfg.rejected_role_id), inline: true }
            )
            .setColor(0x5865f2);
          return interaction.reply({ embeds: [embed], ...ephemeralReply });
        }

        if (!targetId) {
          return interaction.reply({ content: "اكتب الـ ID في خيار `id`.", ...ephemeralReply });
        }

        setConfig(guildId, setting, targetId);
        audit(guildId, user.id, null, "SETUP_UPDATE", `${setting}=${targetId}`);
        return interaction.reply({
          content: `تم تحديث \`${setting}\` إلى \`${targetId}\` بنجاح.`,
          ...ephemeralReply
        });
      }

      if (commandName === "help") {
        return interaction.reply({
          content:
            "**الأوامر المتاحة:**\n" +
            "`/setup` `/help` `/status` `/stats` `/shop`\n" +
            "`/apply` `/application-panel` `/application-questions` `/application-list` `/application-status` `/application-cancel` `/staff-list`\n" +
            "`/warn` `/warnings` `/warning-remove`\n" +
            "`/coins` `/daily` `/give-coins` `/leaderboard` `/coinflip` `/rps` `/guess`\n" +
            "`/event` `/voice` `/voice-panel`",
          ...ephemeralReply
        });
      }

      if (commandName === "status") {
        const dbCheck = db.prepare("SELECT 1 AS ok").get();
        return interaction.reply({
          content: `البوت متصل (${client.user.tag}) | قاعدة البيانات: ${
            dbCheck?.ok === 1 ? "متصلة (node:sqlite)" : "مشكلة"
          }`,
          ...ephemeralReply
        });
      }

      if (commandName === "stats") {
        const appsCount = db.prepare("SELECT COUNT(*) AS c FROM applications WHERE guild_id=?").get(guildId).c;
        const warnsCount = db
          .prepare("SELECT COUNT(*) AS c FROM warnings WHERE guild_id=? AND active=1")
          .get(guildId).c;
        const staffCount = db
          .prepare("SELECT COUNT(*) AS c FROM staff WHERE guild_id=? AND status='ACTIVE'")
          .get(guildId).c;
        return interaction.reply({
          content: `📊 إحصائيات السيرفر:\n• التقديمات: **${appsCount}**\n• التحذيرات النشطة: **${warnsCount}**\n• طاقم الإدارة النشط: **${staffCount}**`,
          ...ephemeralReply
        });
      }

      if (commandName === "apply") {
        return interaction.showModal(buildApplyModal(cfg));
      }

      if (commandName === "application-panel") {
        if (!isAdminMember(interaction, cfg)) {
          return interaction.reply({ content: "هذا الأمر مخصص للإدارة فقط.", ...ephemeralReply });
        }
        const embed = new EmbedBuilder()
          .setTitle("📋 التقديم على الإدارة")
          .setDescription("اضغط على زر **تقديم الآن** لفتح نموذج التقديم والإجابة على الأسئلة.")
          .setColor(0x57f287);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("open_apply_modal_btn")
            .setLabel("تقديم الآن")
            .setStyle(ButtonStyle.Primary)
        );
        await interaction.channel.send({ embeds: [embed], components: [row] });
        return interaction.reply({ content: "تم إرسال لوحة التقديم.", ...ephemeralReply });
      }

      if (commandName === "application-questions") {
        const raw = interaction.options.getString("questions");
        if (!raw) {
          const qs = cfg.questions?.length ? cfg.questions : DEFAULT_QUESTIONS;
          return interaction.reply({
            content: "الأسئلة الحالية:\n" + qs.map((q, i) => `${i + 1}. ${q}`).join("\n"),
            ...ephemeralReply
          });
        }
        if (!isAdminMember(interaction, cfg)) {
          return interaction.reply({ content: "هذا الأمر مخصص للإدارة فقط.", ...ephemeralReply });
        }
        const parsed = raw
          .split("||")
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 5);
        if (!parsed.length) {
          return interaction.reply({ content: "أدخل سؤالاً واحداً على الأقل مفصولاً بـ `||`.", ...ephemeralReply });
        }
        setConfig(guildId, "questions", parsed);
        return interaction.reply({ content: `تم تحديث الأسئلة (${parsed.length} أسئلة).`, ...ephemeralReply });
      }

      if (commandName === "application-list") {
        if (!isAdminMember(interaction, cfg)) {
          return interaction.reply({ content: "هذا الأمر مخصص للإدارة فقط.", ...ephemeralReply });
        }
        const rows = db
          .prepare("SELECT id, user_id, status, created_at FROM applications WHERE guild_id=? ORDER BY id DESC LIMIT 10")
          .all(guildId);
        if (!rows.length) return interaction.reply({ content: "لا توجد تقديمات مسجلة.", ...ephemeralReply });
        return interaction.reply({
          content: rows.map((r) => `#${r.id} | <@${r.user_id}> | **${r.status}**`).join("\n"),
          ...ephemeralReply
        });
      }

      if (commandName === "application-status") {
        const row = db
          .prepare(
            "SELECT id, status, review_reason, created_at FROM applications WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT 1"
          )
          .get(guildId, user.id);
        if (!row) return interaction.reply({ content: "لا يوجد لديك تقديم مسجل.", ...ephemeralReply });
        return interaction.reply({
          content: `آخر تقديم لك (#${row.id}): الحالة **${row.status}**${
            row.review_reason ? ` — السبب: ${row.review_reason}` : ""
          }`,
          ...ephemeralReply
        });
      }

      if (commandName === "application-cancel") {
        const res = db
          .prepare(
            "UPDATE applications SET status='CANCELLED' WHERE guild_id=? AND user_id=? AND status='PENDING'"
          )
          .run(guildId, user.id);
        return interaction.reply({
          content: res.changes > 0 ? "تم إلغاء تقديمك المعلق." : "لا يوجد لديك تقديم معلق لإلغائه.",
          ...ephemeralReply
        });
      }

      if (commandName === "warn") {
        if (
          !member.permissions.has(PermissionsBitField.Flags.ModerateMembers) &&
          !isAdminMember(interaction, cfg)
        ) {
          return interaction.reply({ content: "تحتاج صلاحية لإعطاء التحذيرات.", ...ephemeralReply });
        }
        const target = interaction.options.getUser("member", true);
        const reason = interaction.options.getString("reason", true);
        const severity = interaction.options.getString("severity") || "LOW";
        const evidence = interaction.options.getString("evidence") || null;

        const info = db
          .prepare(
            "INSERT INTO warnings(guild_id, user_id, moderator_id, reason, severity, evidence_url, active, created_at) VALUES(?, ?, ?, ?, ?, ?, 1, ?)"
          )
          .run(guildId, target.id, user.id, reason, severity, evidence, now());

        audit(guildId, user.id, target.id, "WARN_ADD", `#${info.lastInsertRowid} [${severity}]: ${reason}`);
        const activeCount = db
          .prepare("SELECT COUNT(*) AS cnt FROM warnings WHERE guild_id=? AND user_id=? AND active=1")
          .get(guildId, target.id).cnt;

        return interaction.reply({
          content: `تم تحذير <@${target.id}> (#${info.lastInsertRowid} | ${severity}) — السبب: ${reason}\nإجمالي التحذيرات النشطة: **${activeCount}**`
        });
      }

      if (commandName === "warnings") {
        const target = interaction.options.getUser("member", true);
        const rows = db
          .prepare(
            "SELECT id, reason, severity, active FROM warnings WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT 10"
          )
          .all(guildId, target.id);
        if (!rows.length) {
          return interaction.reply({ content: `لا توجد تحذيرات مسجلة على <@${target.id}>.`, ...ephemeralReply });
        }
        return interaction.reply({
          content:
            `سجل تحذيرات <@${target.id}>:\n` +
            rows.map((r) => `#${r.id} [${r.severity}] ${r.active ? "نشط" : "ملغى"} — ${r.reason}`).join("\n"),
          ...ephemeralReply
        });
      }

      if (commandName === "warning-remove") {
        if (
          !member.permissions.has(PermissionsBitField.Flags.ModerateMembers) &&
          !isAdminMember(interaction, cfg)
        ) {
          return interaction.reply({ content: "تحتاج صلاحية لإلغاء التحذيرات.", ...ephemeralReply });
        }
        const warnId = interaction.options.getInteger("warning_id", true);
        const reason = interaction.options.getString("reason", true);
        const res = db
          .prepare(
            "UPDATE warnings SET active=0, revoked_by=?, revoke_reason=?, revoked_at=? WHERE id=? AND guild_id=? AND active=1"
          )
          .run(user.id, reason, now(), warnId, guildId);
        if (!res.changes) {
          return interaction.reply({ content: "لم يتم العثور على تحذير نشط بهذا الرقم.", ...ephemeralReply });
        }
        audit(guildId, user.id, null, "WARN_REVOKE", `#${warnId}: ${reason}`);
        return interaction.reply({ content: `تم إلغاء التحذير #${warnId}.` });
      }

      if (commandName === "staff-list") {
        const rows = db
          .prepare("SELECT user_id, created_at FROM staff WHERE guild_id=? AND status='ACTIVE' ORDER BY id ASC")
          .all(guildId);
        if (!rows.length) {
          return interaction.reply({ content: "لا يوجد أعضاء إدارة مسجلون كـ ACTIVE حالياً.", ...ephemeralReply });
        }
        return interaction.reply({
          content: "طاقم الإدارة النشط:\n" + rows.map((r, i) => `${i + 1}. <@${r.user_id}>`).join("\n"),
          ...ephemeralReply
        });
      }

      if (commandName === "coins") {
        const target = interaction.options.getUser("member") || user;
        const wallet = getCoins(guildId, target.id);
        return interaction.reply({ content: `رصيد <@${target.id}> هو **${wallet.balance}** Coins.` });
      }

      if (commandName === "daily") {
        const wallet = getCoins(guildId, user.id);
        const today = new Date().toISOString().slice(0, 10);
        if (wallet.last_daily === today) {
          return interaction.reply({ content: "لقد استلمت مكافأتك اليومية اليوم بالفعل.", ...ephemeralReply });
        }
        const reward = 100;
        const balance = addCoins(guildId, user.id, reward);
        db.prepare("UPDATE user_coins SET last_daily=? WHERE guild_id=? AND user_id=?").run(
          today,
          guildId,
          user.id
        );
        return interaction.reply({ content: `حصلت على **+${reward} Coins**! رصيدك الآن: **${balance}** Coins.` });
      }

      if (commandName === "give-coins") {
        if (!isAdminMember(interaction, cfg)) {
          return interaction.reply({ content: "هذا الأمر مخصص للإدارة فقط.", ...ephemeralReply });
        }
        const target = interaction.options.getUser("member", true);
        const amount = interaction.options.getInteger("amount", true);
        const balance = addCoins(guildId, target.id, amount);
        audit(guildId, user.id, target.id, "GIVE_COINS", `+${amount}`);
        return interaction.reply({ content: `تم منح <@${target.id}> **+${amount} Coins** (الرصيد: **${balance}**).` });
      }

      if (commandName === "leaderboard") {
        const rows = db
          .prepare("SELECT user_id, balance FROM user_coins WHERE guild_id=? ORDER BY balance DESC LIMIT 10")
          .all(guildId);
        if (!rows.length) {
          return interaction.reply({ content: "لا يوجد رصيد مسجل لأي عضو بعد.", ...ephemeralReply });
        }
        return interaction.reply({
          content:
            "🏆 **أعلى 10 أعضاء في Coins:**\n" +
            rows.map((r, i) => `${i + 1}. <@${r.user_id}> — **${r.balance}** Coins`).join("\n")
        });
      }

      if (commandName === "coinflip") {
        const side = interaction.options.getString("side", true);
        const bet = interaction.options.getInteger("bet", true);
        const wallet = getCoins(guildId, user.id);
        if (wallet.balance < bet) {
          return interaction.reply({
            content: `رصيدك غير كافٍ (رصيدك الحالي: **${wallet.balance}**).`,
            ...ephemeralReply
          });
        }
        const result = Math.random() < 0.5 ? "heads" : "tails";
        const won = result === side;
        const balance = addCoins(guildId, user.id, won ? bet : -bet);
        return interaction.reply({
          content: `النتيجة: **${result === "heads" ? "وجه (Heads)" : "كتابة (Tails)"}** — ${
            won ? `ربحت **+${bet} Coins**!` : `خسرت **-${bet} Coins**.`
          } رصيدك: **${balance}**`
        });
      }

      if (commandName === "rps") {
        const choice = interaction.options.getString("choice", true);
        const moves = ["rock", "paper", "scissors"];
        const botMove = moves[Math.floor(Math.random() * moves.length)];
        const labels = { rock: "Rock 🪨", paper: "Paper 📄", scissors: "Scissors ✂️" };
        if (choice === botMove) {
          return interaction.reply({ content: `تعادل! كلاكما اختار **${labels[choice]}**.` });
        }
        const win =
          (choice === "rock" && botMove === "scissors") ||
          (choice === "paper" && botMove === "rock") ||
          (choice === "scissors" && botMove === "paper");
        const balance = win ? addCoins(guildId, user.id, 50) : getCoins(guildId, user.id).balance;
        return interaction.reply({
          content: `اختيارك: **${labels[choice]}** | اختيار البوت: **${labels[botMove]}**\n${
            win ? `فزت وحصلت على **+50 Coins**! رصيدك: **${balance}**` : "خسرت الجولة."
          }`
        });
      }

      if (commandName === "guess") {
        const guessNum = interaction.options.getInteger("number", true);
        const secret = Math.floor(Math.random() * 10) + 1;
        if (guessNum === secret) {
          const balance = addCoins(guildId, user.id, 150);
          return interaction.reply({
            content: `🎉 تخمين صحيح! الرقم كان **${secret}** وربحت **+150 Coins** (الرصيد: **${balance}**).`
          });
        }
        return interaction.reply({ content: `تخمين خاطئ، الرقم الصحيح كان **${secret}**.` });
      }

      if (commandName === "event") {
        const title = interaction.options.getString("title", true);
        const description = interaction.options.getString("description", true);
        const prize = interaction.options.getString("prize") || "بدون جائزة محددة";

        const embed = new EmbedBuilder()
          .setTitle(`🎉 فعالية: ${title}`)
          .setDescription(description)
          .addFields(
            { name: "الجائزة", value: prize, inline: true },
            { name: "المنظم", value: `<@${user.id}>`, inline: true },
            { name: "المشاركون", value: "0", inline: true }
          )
          .setColor(0x5865f2);

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("event_join_btn")
            .setLabel("انضمام للفعالية")
            .setStyle(ButtonStyle.Success)
        );

        const msg = await interaction.channel.send({ embeds: [embed], components: [row] });
        db.prepare(
          "INSERT INTO events(guild_id, channel_id, message_id, title, description, prize, host_id, participants, status, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, '[]', 'OPEN', ?)"
        ).run(guildId, interaction.channelId, msg.id, title, description, prize, user.id, now());

        return interaction.reply({ content: "تم نشر الفعالية بنجاح.", ...ephemeralReply });
      }

      if (commandName === "voice") {
        const voiceChannel = member.voice?.channel;
        if (!voiceChannel) {
          return interaction.reply({ content: "يجب أن تكون داخل روم صوتي أولاً.", ...ephemeralReply });
        }
        const tempRow = db.prepare("SELECT * FROM temp_voices WHERE channel_id=?").get(voiceChannel.id);
        if (!tempRow || tempRow.owner_id !== user.id) {
          return interaction.reply({ content: "هذا الروم الصوتي المؤقت لا يخصك.", ...ephemeralReply });
        }

        const action = interaction.options.getString("action", true);
        const value = interaction.options.getString("value");

        if (action === "lock") {
          await voiceChannel.permissionOverwrites.edit(guildId, { Connect: false });
          return interaction.reply({ content: "تم قفل الروم الصوتي.", ...ephemeralReply });
        }
        if (action === "unlock") {
          await voiceChannel.permissionOverwrites.edit(guildId, { Connect: null });
          return interaction.reply({ content: "تم فتح الروم الصوتي.", ...ephemeralReply });
        }
        if (action === "rename") {
          if (!value) return interaction.reply({ content: "اكتب الاسم الجديد في خيار value.", ...ephemeralReply });
          await voiceChannel.setName(value.slice(0, 100));
          return interaction.reply({ content: `تم تغيير اسم الروم إلى: **${value}**`, ...ephemeralReply });
        }
        if (action === "limit") {
          const num = Number.parseInt(value || "0", 10);
          if (Number.isNaN(num) || num < 0 || num > 99) {
            return interaction.reply({ content: "أدخل رقماً صحيحاً بين 0 و 99.", ...ephemeralReply });
          }
          await voiceChannel.setUserLimit(num);
          return interaction.reply({ content: `تم تحديد حد الأعضاء إلى: **${num}**`, ...ephemeralReply });
        }
      }

      if (commandName === "voice-panel") {
        if (!isAdminMember(interaction, cfg)) {
          return interaction.reply({ content: "هذا الأمر مخصص للإدارة فقط.", ...ephemeralReply });
        }

        await interaction.channel.send(buildVoicePanelPayload());
        return interaction.reply({ content: "تم إرسال لوحة التحكم بالرومات الصوتية.", ...ephemeralReply });
      }
    }

    if (interaction.isButton()) {
      if (interaction.customId.startsWith("buy_role_")) {
        const roleKey = interaction.customId.replace("buy_role_", "");
        return handleBuyRole(interaction, roleKey);
      }

      if (interaction.customId === "open_apply_modal_btn") {
        const cfg = getConfig(interaction.guildId);
        return interaction.showModal(buildApplyModal(cfg));
      }

      if (interaction.customId === "event_join_btn") {
        const ev = db
          .prepare("SELECT * FROM events WHERE message_id=? AND status='OPEN'")
          .get(interaction.message.id);
        if (!ev) {
          return interaction.reply({ content: "هذه الفعالية مغلقة أو غير متاحة.", ...ephemeralReply });
        }
        let participants = [];
        try {
          participants = JSON.parse(ev.participants || "[]");
        } catch {
          participants = [];
        }
        if (participants.includes(interaction.user.id)) {
          return interaction.reply({ content: "أنت منضم لهذه الفعالية بالفعل.", ...ephemeralReply });
        }
        participants.push(interaction.user.id);
        db.prepare("UPDATE events SET participants=? WHERE id=?").run(JSON.stringify(participants), ev.id);

        const oldEmbed = interaction.message.embeds[0];
        if (oldEmbed) {
          const updated = EmbedBuilder.from(oldEmbed).setFields(
            { name: "الجائزة", value: ev.prize || "بدون جائزة محددة", inline: true },
            { name: "المنظم", value: `<@${ev.host_id}>`, inline: true },
            { name: "المشاركون", value: `${participants.length}`, inline: true }
          );
          await interaction.message.edit({ embeds: [updated] }).catch(() => {});
        }
        return interaction.reply({ content: "تم تسجيل انضمامك للفعالية بنجاح!", ...ephemeralReply });
      }

      if (interaction.customId.startsWith("tv_btn_")) {
        const voiceChannel = interaction.member?.voice?.channel;
        const tempRow = voiceChannel
          ? db.prepare("SELECT * FROM temp_voices WHERE channel_id=?").get(voiceChannel.id)
          : null;

        if (interaction.customId === "tv_btn_claim") {
          if (!voiceChannel) {
            return interaction.reply({ content: "يجب أن تكون داخل روم صوتي أولاً.", ...ephemeralReply });
          }
          const currentRow = db.prepare("SELECT * FROM temp_voices WHERE channel_id=?").get(voiceChannel.id);
          if (!currentRow) {
            return interaction.reply({ content: "هذا ليس روماً صوتياً مؤقتاً.", ...ephemeralReply });
          }
          const ownerStillHere = voiceChannel.members.has(currentRow.owner_id);
          if (ownerStillHere) {
            return interaction.reply({ content: "صاحب الروم ما زال موجوداً داخل الروم.", ...ephemeralReply });
          }
          db.prepare("UPDATE temp_voices SET owner_id=? WHERE channel_id=?").run(
            interaction.user.id,
            voiceChannel.id
          );
          await voiceChannel.permissionOverwrites.edit(interaction.user.id, {
            Connect: true,
            ViewChannel: true,
            ManageChannels: true,
            MoveMembers: true
          });
          return interaction.reply({ content: "أصبحت الآن المالك الجديد للروم الصوتي.", ...ephemeralReply });
        }

        if (!voiceChannel) {
          return interaction.reply({ content: "يجب أن تكون داخل روم صوتي أولاً.", ...ephemeralReply });
        }
        if (!tempRow || tempRow.owner_id !== interaction.user.id) {
          return interaction.reply({ content: "هذا الروم الصوتي المؤقت لا يخصك.", ...ephemeralReply });
        }

        if (interaction.customId === "tv_btn_name") {
          const modal = new ModalBuilder()
            .setCustomId(`tv_modal_name_${voiceChannel.id}`)
            .setTitle("تغيير اسم الروم الصوتي");
          const input = new TextInputBuilder()
            .setCustomId("tv_name_input")
            .setLabel("الاسم الجديد")
            .setStyle(TextInputStyle.Short)
            .setRequired(true);
          modal.addComponents(new ActionRowBuilder().addComponents(input));
          return interaction.showModal(modal);
        }

        if (interaction.customId === "tv_btn_limit") {
          const modal = new ModalBuilder()
            .setCustomId(`tv_modal_limit_${voiceChannel.id}`)
            .setTitle("تحديد حد الأعضاء (0 - 99)");
          const input = new TextInputBuilder()
            .setCustomId("tv_limit_input")
            .setLabel("العدد (0 لإلغاء الحد)")
            .setStyle(TextInputStyle.Short)
            .setRequired(true);
          modal.addComponents(new ActionRowBuilder().addComponents(input));
          return interaction.showModal(modal);
        }

        if (interaction.customId === "tv_btn_privacy") {
          const everyonePerms = voiceChannel.permissionOverwrites.cache.get(interaction.guildId);
          const isLocked = everyonePerms?.deny?.has(PermissionsBitField.Flags.Connect);
          await voiceChannel.permissionOverwrites.edit(interaction.guildId, {
            Connect: isLocked ? null : false
          });
          return interaction.reply({
            content: isLocked ? "تم فتح الروم للجميع (Public)." : "تم إغلاق الروم (Private).",
            ...ephemeralReply
          });
        }

        if (interaction.customId === "tv_btn_waiting") {
          return interaction.reply({
            content: "تم تفعيل وضع الانتظار للتحكم بالداخلين.",
            ...ephemeralReply
          });
        }

        if (interaction.customId === "tv_btn_chat") {
          const everyonePerms = voiceChannel.permissionOverwrites.cache.get(interaction.guildId);
          const isChatLocked = everyonePerms?.deny?.has(PermissionsBitField.Flags.SendMessages);
          await voiceChannel.permissionOverwrites.edit(interaction.guildId, {
            SendMessages: isChatLocked ? null : false
          });
          return interaction.reply({
            content: isChatLocked ? "تم فتح شات الروم الصوتي." : "تم قفل شات الروم الصوتي.",
            ...ephemeralReply
          });
        }

        if (
          interaction.customId === "tv_btn_trust" ||
          interaction.customId === "tv_btn_untrust" ||
          interaction.customId === "tv_btn_invite" ||
          interaction.customId === "tv_btn_kick" ||
          interaction.customId === "tv_btn_block" ||
          interaction.customId === "tv_btn_unblock" ||
          interaction.customId === "tv_btn_transfer"
        ) {
          const actionKey = interaction.customId.replace("tv_btn_", "");
          const modal = new ModalBuilder()
            .setCustomId(`tv_modal_user_${actionKey}_${voiceChannel.id}`)
            .setTitle(`إجراء ${actionKey.toUpperCase()} على عضو`);
          const input = new TextInputBuilder()
            .setCustomId("tv_user_id_input")
            .setLabel("آيدي العضو (User ID)")
            .setStyle(TextInputStyle.Short)
            .setRequired(true);
          modal.addComponents(new ActionRowBuilder().addComponents(input));
          return interaction.showModal(modal);
        }

        if (interaction.customId === "tv_btn_region") {
          await voiceChannel.setRTCRegion(null).catch(() => {});
          return interaction.reply({
            content: "تم ضبط منطقة الصوت تلقائياً (Automatic).",
            ...ephemeralReply
          });
        }

        if (interaction.customId === "tv_btn_delete") {
          db.prepare("DELETE FROM temp_voices WHERE channel_id=?").run(voiceChannel.id);
          await voiceChannel.delete("Deleted via TempVoice panel").catch(() => {});
          return interaction.reply({ content: "تم حذف الروم الصوتي المؤقت.", ...ephemeralReply });
        }
      }
    }

    if (interaction.isModalSubmit()) {
      if (interaction.customId === "staff_apply_modal") {
        const cfg = getConfig(interaction.guildId);
        const questions = cfg.questions?.length ? cfg.questions : DEFAULT_QUESTIONS;
        const answers = questions.slice(0, 5).map((q, idx) => ({
          q,
          a: interaction.fields.getTextInputValue(`q_${idx}`)
        }));

        const info = db
          .prepare(
            "INSERT INTO applications(guild_id, user_id, answers_json, status, created_at) VALUES(?, ?, ?, 'PENDING', ?)"
          )
          .run(interaction.guildId, interaction.user.id, JSON.stringify(answers), now());

        if (cfg.review_channel_id) {
          const revCh = interaction.guild.channels.cache.get(cfg.review_channel_id);
          if (revCh) {
            const embed = new EmbedBuilder()
              .setTitle(`📋 تقديم جديد #${info.lastInsertRowid}`)
              .setDescription(`المتقدم: <@${interaction.user.id}> (\`${interaction.user.id}\`)`)
              .addFields(
                answers.map((item, i) => ({
                  name: `${i + 1}. ${item.q.slice(0, 100)}`,
                  value: item.a.slice(0, 1024) || "—"
                }))
              )
              .setColor(0x5865f2);
            await revCh.send({ embeds: [embed] }).catch(() => {});
          }
        }

        return interaction.reply({
          content: `✅ تم استلام تقديمك بنجاح (#${info.lastInsertRowid}).`,
          ...ephemeralReply
        });
      }

      if (interaction.customId.startsWith("tv_modal_name_")) {
        const chId = interaction.customId.replace("tv_modal_name_", "");
        const ch = interaction.guild.channels.cache.get(chId);
        const newName = interaction.fields.getTextInputValue("tv_name_input").trim();
        if (ch && newName) {
          await ch.setName(newName.slice(0, 100)).catch(() => {});
        }
        return interaction.reply({ content: `تم تحديث اسم الروم إلى: **${newName}**`, ...ephemeralReply });
      }

      if (interaction.customId.startsWith("tv_modal_limit_")) {
        const chId = interaction.customId.replace("tv_modal_limit_", "");
        const ch = interaction.guild.channels.cache.get(chId);
        const num = Number.parseInt(interaction.fields.getTextInputValue("tv_limit_input"), 10);
        if (ch && !Number.isNaN(num) && num >= 0 && num <= 99) {
          await ch.setUserLimit(num).catch(() => {});
          return interaction.reply({ content: `تم تحديد حد الأعضاء إلى: **${num}**`, ...ephemeralReply });
        }
        return interaction.reply({ content: "أدخل رقماً صحيحاً بين 0 و 99.", ...ephemeralReply });
      }

      if (interaction.customId.startsWith("tv_modal_user_")) {
        const parts = interaction.customId.replace("tv_modal_user_", "").split("_");
        const chId = parts.pop();
        const actionKey = parts.join("_");
        const targetId = interaction.fields.getTextInputValue("tv_user_id_input").trim();
        const ch = interaction.guild.channels.cache.get(chId);
        if (!ch) {
          return interaction.reply({ content: "الروم الصوتي غير موجود.", ...ephemeralReply });
        }

        if (actionKey === "trust") {
          await ch.permissionOverwrites.edit(targetId, { Connect: true, ViewChannel: true }).catch(() => {});
        } else if (actionKey === "untrust") {
          await ch.permissionOverwrites.delete(targetId).catch(() => {});
        } else if (actionKey === "block") {
          await ch.permissionOverwrites.edit(targetId, { Connect: false }).catch(() => {});
          const targetMember = ch.members.get(targetId);
          if (targetMember) await targetMember.voice.disconnect().catch(() => {});
        } else if (actionKey === "unblock") {
          await ch.permissionOverwrites.delete(targetId).catch(() => {});
        } else if (actionKey === "kick") {
          const targetMember = ch.members.get(targetId);
          if (targetMember) await targetMember.voice.disconnect().catch(() => {});
        } else if (actionKey === "invite") {
          const invite = await ch.createInvite({ maxAge: 86400, maxUses: 1 }).catch(() => null);
          if (invite) {
            const targetUser = await client.users.fetch(targetId).catch(() => null);
            if (targetUser) await targetUser.send(`دعوة للانضمام للروم الصوتي: ${invite.url}`).catch(() => {});
          }
        } else if (actionKey === "transfer") {
          db.prepare("UPDATE temp_voices SET owner_id=? WHERE channel_id=?").run(targetId, ch.id);
          await ch.permissionOverwrites.edit(targetId, {
            Connect: true,
            ViewChannel: true,
            ManageChannels: true,
            MoveMembers: true
          }).catch(() => {});
        }

        return interaction.reply({
          content: `تم تنفيذ إجراء **${actionKey}** على العضو \`${targetId}\`.`,
          ...ephemeralReply
        });
      }
    }
  } catch (err) {
    console.error("interactionCreate error:", err);
  }
});

client.login(config.token);