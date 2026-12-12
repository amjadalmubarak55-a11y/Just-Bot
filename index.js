const {
const { sendTicketPanel, handleTicketInteraction } = require("./ticketSystem");
const TICKET_CONFIG = {
  staffRoleId: "1580916236450009118",
  ticketCategoryId: "1580908970699264151",
  ticketBannerUrl: "https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif?ex=6b1ed73c&is=6b1d85bc&hm=f94854369f8454635877b854638d9d0650f879a30f3a3b31c7fce07c920af711&"
};
  Client,
  GatewayIntentBits,
  Partials,
  SlashCommandBuilder,
  REST,
  Routes,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const config = require("./config");
const dbModule = require("./db");
const { sendTicketPanel, handleTicketInteraction } = require("./ticketSystem");
const TICKET_CONFIG = {
  staffRoleId: "1580916236450009118",
  ticketCategoryId: "1580908970699264151",
  ticketBannerUrl: "https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif?ex=6b1ed73c&is=6b1d85bc&hm=f94854369f8454635877b854638d9d0650f879a30f3a3b31c7fce07c920af711&"
};

// تشغيل الداشبورد والـ API المدمج إن كان موجوداً في الجذر
try {
  require("../dashboard.js");
} catch (err) {
  console.warn("Dashboard module skipped or already loaded:", err.message);
}

const {
const { sendTicketPanel, handleTicketInteraction } = require("./ticketSystem");
const TICKET_CONFIG = {
  staffRoleId: "1580916236450009118",
  ticketCategoryId: "1580908970699264151",
  ticketBannerUrl: "https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif?ex=6b1ed73c&is=6b1d85bc&hm=f94854369f8454635877b854638d9d0650f879a30f3a3b31c7fce07c920af711&"
};
  db,
  now,
  getConfig,
  audit,
  getCoins,
  addCoins,
  DEFAULT_TRIAL_ROLE_ID,
  DEFAULT_REJECTED_ROLE_ID,
  DEFAULT_QUESTIONS
} = dbModule;

const ROLE_SHOP_ITEMS = [
const { sendTicketPanel, handleTicketInteraction } = require("./ticketSystem");
const TICKET_CONFIG = {
  staffRoleId: "1580916236450009118",
  ticketCategoryId: "1580908970699264151",
  ticketBannerUrl: "https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif?ex=6b1ed73c&is=6b1d85bc&hm=f94854369f8454635877b854638d9d0650f879a30f3a3b31c7fce07c920af711&"
};
  { key: "vip", name: "VIP", roleId: "1580842661361881178", price: 15 },
  { key: "vip_plus", name: "VIP+", roleId: "1581008415122260009", price: 25 },
  { key: "vip_plus_plus", name: "VIP++", roleId: "1581009945099374622", price: 55 },
  { key: "master_vip", name: "MASTER | VIP", roleId: "1581010133386006629", price: 77 },
  { key: "juster", name: "JUSTER", roleId: "1581010402047819889", price: 105 }
];

const client = new Client({
const { sendTicketPanel, handleTicketInteraction } = require("./ticketSystem");
const TICKET_CONFIG = {
  staffRoleId: "1580916236450009118",
  ticketCategoryId: "1580908970699264151",
  ticketBannerUrl: "https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif?ex=6b1ed73c&is=6b1d85bc&hm=f94854369f8454635877b854638d9d0650f879a30f3a3b31c7fce07c920af711&"
};
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildVoiceStates
  ],
  partials: [Partials.Channel, Partials.Message, Partials.User]
});

// جلسات التقديم الجارية عبر الرسائل الخاصة: key = `${guildId}:${userId}`
const activeDmApplications = new Map();
const { sendTicketPanel, handleTicketInteraction } = require("./ticketSystem");
const TICKET_CONFIG = {
  staffRoleId: "1580916236450009118",
  ticketCategoryId: "1580908970699264151",
  ticketBannerUrl: "https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif?ex=6b1ed73c&is=6b1d85bc&hm=f94854369f8454635877b854638d9d0650f879a30f3a3b31c7fce07c920af711&"
};

// التأكد من وجود جدول التقديمات إذا لم يكن موجوداً مسبقاً
function ensureApplicationsTable() {
  if (!db) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      answers TEXT NOT NULL,
      status TEXT DEFAULT 'PENDING',
      review_reason TEXT,
      created_at INTEGER NOT NULL
    )
  `);
}

function getGuildQuestions(guildId) {
  const cfg = typeof getConfig === "function" ? getConfig(guildId) : {};
  if (Array.isArray(cfg?.questions) && cfg.questions.length > 0) {
    return cfg.questions;
  }
  if (typeof cfg?.questions === "string" && cfg.questions.trim()) {
    try {
      const parsed = JSON.parse(cfg.questions);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch {
      const lines = cfg.questions
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      if (lines.length > 0) return lines;
    }
  }
  if (Array.isArray(DEFAULT_QUESTIONS) && DEFAULT_QUESTIONS.length > 0) {
    return DEFAULT_QUESTIONS;
  }
  return [
    "ما هو اسمك وعمرك؟",
    "كم ساعة يمكنك التواجد يومياً في السيرفر؟",
    "ما هي خبراتك السابقة في الإدارة أو التنظيم؟",
    "لماذا ترغب بالانضمام إلى فريق JUST BOT؟"
  ];
}

function getUserBalanceSafe(guildId, userId) {
  if (typeof getCoins === "function") {
    const wallet = getCoins(guildId, userId);
    if (typeof wallet === "number") return wallet;
    if (wallet && typeof wallet.balance === "number") return wallet.balance;
  }
  if (db) {
    const row = db
      .prepare("SELECT balance FROM user_coins WHERE guild_id=? AND user_id=?")
      .get(guildId, userId);
    return row?.balance ?? 0;
  }
  return 0;
}

function adjustUserBalanceSafe(guildId, userId, delta) {
  if (typeof addCoins === "function") {
    const res = addCoins(guildId, userId, delta);
    if (typeof res === "number") return res;
    if (res && typeof res.balance === "number") return res.balance;
  }
  return getUserBalanceSafe(guildId, userId);
}

function logAuditSafe(guildId, actorId, targetId, action, details) {
  if (typeof audit === "function") {
    audit(guildId, actorId, targetId, action, details);
  }
}

async function purchaseRoleInternal(guild, userId, roleKey) {
  const item = ROLE_SHOP_ITEMS.find((r) => r.key === roleKey);
  if (!item) {
    return { ok: false, error: "الرتبة غير موجودة في المتجر." };
  }

  const currentBalance = getUserBalanceSafe(guild.id, userId);
  if (currentBalance < item.price) {
    return {
      ok: false,
      error: `رصيدك غير كافٍ. سعر رتبة **${item.name}** هو **${item.price}** Coins ورصيدك الحالي **${currentBalance}** Coins.`
    };
  }

  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) {
    return { ok: false, error: "لم يتم العثور على حسابك داخل السيرفر." };
  }

  const role = guild.roles.cache.get(item.roleId) || (await guild.roles.fetch(item.roleId).catch(() => null));
  if (!role) {
    return { ok: false, error: "الرتبة غير موجودة في إعدادات السيرفر حالياً." };
  }

  await member.roles.add(role, `JUST BOT Role Shop: ${item.name} (${item.price} Coins)`);
  const newBalance = adjustUserBalanceSafe(guild.id, userId, -item.price);
  logAuditSafe(
    guild.id,
    userId,
    userId,
    "ROLE_SHOP_BUY",
    `role=${item.name} (${item.roleId}) price=-${item.price} Coins balance=${newBalance}`
  );

  return { ok: true, item, price: item.price, newBalance };
}

// بدء التقديم عبر الرسائل الخاصة (DM)
async function startDmApplication(guild, user) {
  const sessionKey = `${guild.id}:${user.id}`;
  if (activeDmApplications.has(sessionKey)) {
    return {
      ok: false,
      message: "لديك جلسة تقديم مفتوحة بالفعل في الرسائل الخاصة! أجب على السؤال الحالي أو اكتب `إلغاء` لإيقافها."
    };
  }

  const questions = getGuildQuestions(guild.id);
  let dmChannel;
  try {
    dmChannel = await user.createDM();
    await dmChannel.send({
      embeds: [
        new EmbedBuilder()
          .setTitle(`📋 تقديم الإدارة — ${guild.name}`)
          .setDescription(
            `مرحباً **${user.username}**! سيتم إرسال **${questions.length}** أسئلة لك هنا في الخاص.\n` +
              `أجب على كل سؤال برسالة مستقلة (أو اكتب \`إلغاء\` في أي وقت لإلغاء التقديم).`
          )
          .setColor(0xa855f7)
      ]
    });
  } catch {
    return {
      ok: false,
      message:
        "تعذر إرسال رسالة خاصة لك! تأكد من تفعيل **Allow direct messages from server members** في إعدادات الخصوصية في Discord ثم حاول مرة أخرى."
    };
  }

  activeDmApplications.set(sessionKey, {
    guildId: guild.id,
    guildName: guild.name,
    userId: user.id,
    questions,
    answers: [],
    currentIndex: 0,
    startedAt: Date.now()
  });

  await dmChannel.send({
    embeds: [
      new EmbedBuilder()
        .setTitle(`السؤال 1 من ${questions.length}`)
        .setDescription(questions[0])
        .setColor(0x5865f2)
    ]
  });

  return {
    ok: true,
    message: "تم بدء التقديم! راجع رسائلك الخاصة (DM) للإجابة على الأسئلة."
  };
}

// إنهاء التقديم وحفظه وإرساله إلى روم المراجعة
async function finalizeDmApplication(session, dmChannel) {
  ensureApplicationsTable();
  const timestamp = typeof now === "function" ? now() : Date.now();
  let appId = null;

  if (db) {
    const info = db
      .prepare(
        "INSERT INTO applications(guild_id, user_id, answers, status, review_reason, created_at) VALUES(?, ?, ?, 'PENDING', NULL, ?)"
      )
      .run(session.guildId, session.userId, JSON.stringify(session.answers), timestamp);
    appId = info.lastInsertRowid;
  }

  logAuditSafe(
    session.guildId,
    session.userId,
    session.userId,
    "APPLICATION_SUBMIT_DM",
    `#${appId ?? "N/A"} answers=${session.answers.length}`
  );

  const guild = client.guilds.cache.get(session.guildId) || (await client.guilds.fetch(session.guildId).catch(() => null));
  const cfg = typeof getConfig === "function" ? getConfig(session.guildId) : {};
  const reviewChannelId = cfg?.review_channel_id;

  const qaText = session.questions
    .map((q, idx) => `**${idx + 1}. ${q}**\n> ${session.answers[idx] || "—"}`)
    .join("\n\n");

  const reviewEmbed = new EmbedBuilder()
    .setTitle(`📥 تقديم إداري جديد${appId ? ` #${appId}` : ""}`)
    .setDescription(
      `**المتقدم:** <@${session.userId}> (\`${session.userId}\`)\n` +
        `**السيرفر:** ${session.guildName}\n\n` +
        qaText
    )
    .setColor(0xf59e0b)
    .setTimestamp();

  const reviewRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`app_accept_${appId || 0}_${session.userId}`)
      .setLabel("قبول")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`app_reject_${appId || 0}_${session.userId}`)
      .setLabel("رفض")
      .setStyle(ButtonStyle.Danger)
  );

  let sentToReview = false;
  if (guild && reviewChannelId) {
    const reviewChannel =
      guild.channels.cache.get(reviewChannelId) ||
      (await guild.channels.fetch(reviewChannelId).catch(() => null));
    if (reviewChannel && reviewChannel.isTextBased()) {
      await reviewChannel.send({
        embeds: [reviewEmbed],
        components: [reviewRow]
      });
      sentToReview = true;
    }
  }

  await dmChannel.send({
    embeds: [
      new EmbedBuilder()
        .setTitle("✅ تم إرسال تقديمك بنجاح")
        .setDescription(
          sentToReview
            ? `تم تسجيل تقديمك${appId ? ` رقم **#${appId}**` : ""} وإرساله إلى فريق المراجعة في **${session.guildName}**. سيتم إشعارك هنا فور صدور القرار.`
            : `تم حفظ تقديمك${appId ? ` رقم **#${appId}**` : ""} في قاعدة البيانات، وسيتم مراجعته من الإدارة.`
        )
        .setColor(0x22c55e)
    ]
  });
}

// معالجة ردود العضو في الرسائل الخاصة أثناء التقديم
client.on("messageCreate", async (message) => {
  if (message.author.bot || message.guild) return;

  for (const [key, session] of activeDmApplications.entries()) {
    if (session.userId !== message.author.id) continue;

    const content = message.content.trim();
    if (!content) return;

    if (["إلغاء", "الغاء", "cancel"].includes(content.toLowerCase())) {
      activeDmApplications.delete(key);
      await message.reply("❌ تم إلغاء جلسة التقديم بنجاح.");
      return;
    }

    session.answers.push(content);
    session.currentIndex += 1;

    if (session.currentIndex < session.questions.length) {
      const nextQ = session.questions[session.currentIndex];
      await message.reply({
        embeds: [
          new EmbedBuilder()
            .setTitle(`السؤال ${session.currentIndex + 1} من ${session.questions.length}`)
            .setDescription(nextQ)
            .setColor(0x5865f2)
        ]
      });
    } else {
      activeDmApplications.delete(key);
      await finalizeDmApplication(session, message.channel);
    }
    break;
  }
});

// تعريف جميع أوامر السلاش المدمجة في JUST BOT
const slashCommands = [
const { sendTicketPanel, handleTicketInteraction } = require("./ticketSystem");
const TICKET_CONFIG = {
  staffRoleId: "1580916236450009118",
  ticketCategoryId: "1580908970699264151",
  ticketBannerUrl: "https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif?ex=6b1ed73c&is=6b1d85bc&hm=f94854369f8454635877b854638d9d0650f879a30f3a3b31c7fce07c920af711&"
};
  new SlashCommandBuilder()
    .setName("apply")
    .setDescription("بدء التقديم على الإدارة عبر الرسائل الخاصة (DM)"),

  new SlashCommandBuilder()
    .setName("shop")
    .setDescription("متجر شراء الرتب بالكوينز (VIP إلى JUSTER)")
    .addStringOption((opt) =>
      opt
        .setName("role")
        .setDescription("شراء رتبة مباشرة (اختياري)")
        .setRequired(false)
        .addChoices(
          ...ROLE_SHOP_ITEMS.map((r) => ({
            name: `${r.name} — ${r.price} Coins`,
            value: r.key
          }))
        )
    ),

  new SlashCommandBuilder()
    .setName("profile")
    .setDescription("عرض رصيد الكوينز ومعلوماتك في السيرفر")
    .addUserOption((opt) =>
      opt.setName("user").setDescription("عضو محدد (اختياري)").setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("leaderboard")
    .setDescription("عرض ترتيب الأعضاء الأعلى رصيداً في الكوينز"),

  new SlashCommandBuilder()
    .setName("coins")
    .setDescription("إدارة كوينز الأعضاء (إضافة / خصم / رصيد)")
    .addSubcommand((sub) =>
      sub
        .setName("balance")
        .setDescription("معرفة رصيد عضو")
        .addUserOption((opt) =>
          opt.setName("user").setDescription("العضو").setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("add")
        .setDescription("إضافة أو خصم كوينز لعضو")
        .addUserOption((opt) =>
          opt.setName("user").setDescription("العضو").setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName("amount")
            .setDescription("المبلغ (موجب للإضافة أو سالب للخصم)")
            .setRequired(true)
        )
    ),

  new SlashCommandBuilder()
    .setName("warn")
    .setDescription("إصدار تحذير إداري لعضو")
    .addUserOption((opt) =>
      opt.setName("user").setDescription("العضو المخالف").setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName("reason").setDescription("سبب التحذير").setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("severity")
        .setDescription("درجة التحذير")
        .setRequired(false)
        .addChoices(
          { name: "LOW", value: "LOW" },
          { name: "MEDIUM", value: "MEDIUM" },
          { name: "HIGH", value: "HIGH" }
        )
    ),

  new SlashCommandBuilder()
    .setName("event")
    .setDescription("نشر فعالية جديدة مع زر انضمام")
    .addStringOption((opt) =>
      opt.setName("title").setDescription("عنوان الفعالية").setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName("description").setDescription("وصف الفعالية").setRequired(true)
    )
    .addStringOption((opt) =>
      opt.setName("prize").setDescription("الجائزة (اختياري)").setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("voice")
    .setDescription("إرسال لوحة التحكم بالرومات الصوتية المؤقتة (TempVoice)")
];

async function syncSlashCommands(clientInstance) {
  const token = process.env.DISCORD_TOKEN || config.token;
  const clientId =
    process.env.CLIENT_ID ||
    process.env.APPLICATION_ID ||
    config.clientId ||
    clientInstance.user?.id;

  if (!token || !clientId) {
    console.warn("Skipping slash sync: missing DISCORD_TOKEN or CLIENT_ID.");
    return;
  }

  const rest = new REST({ version: "10" }).setToken(token);
  const body = slashCommands.map((c) => c.toJSON());

  try {
    await rest.put(Routes.applicationCommands(clientId), { body });
    console.log(`Synced ${body.length} global slash commands.`);

    if (process.env.GUILD_ID) {
      await rest.put(Routes.applicationGuildCommands(clientId, process.env.GUILD_ID), { body });
      console.log(`Synced ${body.length} guild slash commands to ${process.env.GUILD_ID}.`);
    }
  } catch (err) {
    console.error("Failed to register slash commands:", err.message);
  }
}

client.once("ready", async () => {
  ensureApplicationsTable();
  console.log(`Logged in as ${client.user.tag}`);
  await syncSlashCommands(client);
});

client.on("interactionCreate", async (interaction) => {
  try {
    // 1. أوامر السلاش
        const handledTicket = await handleTicketInteraction(interaction, TICKET_CONFIG);
    if (handledTicket) return;
if (interaction.isChatInputCommand()) {
      const { commandName } = interaction;

      if (commandName === "apply") {
        if (!interaction.guild) {
          return interaction.reply({ content: "هذا الأمر يعمل داخل السيرفرات فقط.", ephemeral: true });
        }
        const res = await startDmApplication(interaction.guild, interaction.user);
        return interaction.reply({
          content: res.ok ? `✅ ${res.message}` : `❌ ${res.message}`,
          ephemeral: true
        });
      }

      if (commandName === "shop") {
        if (!interaction.guild) {
          return interaction.reply({ content: "هذا الأمر يعمل داخل السيرفرات فقط.", ephemeral: true });
        }
        const selectedKey = interaction.options.getString("role");
        const balance = getUserBalanceSafe(interaction.guild.id, interaction.user.id);

        if (selectedKey) {
          await interaction.deferReply({ ephemeral: true });
          const bought = await purchaseRoleInternal(interaction.guild, interaction.user.id, selectedKey);
          if (!bought.ok) {
            return interaction.editReply({ content: `❌ ${bought.error}` });
          }
          return interaction.editReply({
            content: `✅ مبروك! تم منحك رتبة **${bought.item.name}** مقابل **${bought.price}** Coins. رصيدك المتبقي: **${bought.newBalance}** Coins.`
          });
        }

        const lines = ROLE_SHOP_ITEMS.map(
          (r, i) => `**${i + 1}.** <@&${r.roleId}> — **${r.price}** Coins`
        ).join("\n");

        const row1 = new ActionRowBuilder().addComponents(
          ROLE_SHOP_ITEMS.slice(0, 3).map((r) =>
            new ButtonBuilder()
              .setCustomId(`buy_role_${r.key}`)
              .setLabel(`${r.name} (${r.price})`)
              .setStyle(ButtonStyle.Secondary)
          )
        );

        const row2 = new ActionRowBuilder().addComponents(
          ROLE_SHOP_ITEMS.slice(3).map((r) =>
            new ButtonBuilder()
              .setCustomId(`buy_role_${r.key}`)
              .setLabel(`${r.name} (${r.price})`)
              .setStyle(ButtonStyle.Primary)
          )
        );

        return interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setTitle("💎 JUST BOT — متجر الرتب بالكوينز")
              .setDescription(`${lines}\n\n💰 رصيدك الحالي: **${balance}** Coins`)
              .setColor(0xa855f7)
          ],
          components: [row1, row2]
        });
      }

      if (commandName === "profile") {
        if (!interaction.guild) {
          return interaction.reply({ content: "هذا الأمر يعمل داخل السيرفرات فقط.", ephemeral: true });
        }
        const targetUser = interaction.options.getUser("user") || interaction.user;
        const balance = getUserBalanceSafe(interaction.guild.id, targetUser.id);
        const warnsCount =
          db
            ?.prepare("SELECT COUNT(*) AS c FROM warnings WHERE guild_id=? AND user_id=? AND active=1")
            .get(interaction.guild.id, targetUser.id)?.c ?? 0;

        return interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setTitle(`🪪 ملف العضو: ${targetUser.username}`)
              .setThumbnail(targetUser.displayAvatarURL())
              .addFields(
                { name: "💰 رصيد الكوينز", value: `${balance} Coins`, inline: true },
                { name: "⚠️ التحذيرات النشطة", value: `${warnsCount}`, inline: true }
              )
              .setColor(0x38bdf8)
          ]
        });
      }

      if (commandName === "leaderboard") {
        if (!interaction.guild) {
          return interaction.reply({ content: "هذا الأمر يعمل داخل السيرفرات فقط.", ephemeral: true });
        }
        const rows =
          db
            ?.prepare(
              "SELECT user_id, balance FROM user_coins WHERE guild_id=? ORDER BY balance DESC LIMIT 10"
            )
            .all(interaction.guild.id) || [];

        const desc =
          rows.length > 0
            ? rows
                .map((r, i) => `**${i + 1}.** <@${r.user_id}> — **${r.balance}** Coins`)
                .join("\n")
            : "لا توجد بيانات كوينز مسجلة بعد في هذا السيرفر.";

        return interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setTitle("🏆 لوحة متصدري الكوينز")
              .setDescription(desc)
              .setColor(0xfacc15)
          ]
        });
      }

      if (commandName === "coins") {
        if (!interaction.guild) {
          return interaction.reply({ content: "هذا الأمر يعمل داخل السيرفرات فقط.", ephemeral: true });
        }
        const sub = interaction.options.getSubcommand();
        const target = interaction.options.getUser("user");

        if (sub === "balance") {
          const bal = getUserBalanceSafe(interaction.guild.id, target.id);
          return interaction.reply({
            content: `💰 رصيد <@${target.id}> هو **${bal}** Coins.`,
            ephemeral: true
          });
        }

        if (sub === "add") {
          const amount = interaction.options.getInteger("amount");
          if (!amount) {
            return interaction.reply({ content: "أدخل مبلغاً غير صفر.", ephemeral: true });
          }
          const updated = adjustUserBalanceSafe(interaction.guild.id, target.id, amount);
          logAuditSafe(
            interaction.guild.id,
            interaction.user.id,
            target.id,
            "COINS_ADJUST_CMD",
            `${amount > 0 ? "+" : ""}${amount} -> ${updated}`
          );
          return interaction.reply({
            content: `✅ تم تعديل رصيد <@${target.id}> (${amount > 0 ? "+" : ""}${amount}). الرصيد الجديد: **${updated}** Coins.`
          });
        }
      }

      if (commandName === "warn") {
        if (!interaction.guild) {
          return interaction.reply({ content: "هذا الأمر يعمل داخل السيرفرات فقط.", ephemeral: true });
        }
        const target = interaction.options.getUser("user");
        const reason = interaction.options.getString("reason");
        const severity = interaction.options.getString("severity") || "LOW";
        const ts = typeof now === "function" ? now() : Date.now();

        const info = db
          ?.prepare(
            "INSERT INTO warnings(guild_id, user_id, moderator_id, reason, severity, evidence_url, active, created_at) VALUES(?, ?, ?, ?, ?, NULL, 1, ?)"
          )
          .run(interaction.guild.id, target.id, interaction.user.id, reason, severity, ts);

        logAuditSafe(
          interaction.guild.id,
          interaction.user.id,
          target.id,
          "WARN_ADD_CMD",
          `#${info?.lastInsertRowid ?? "N/A"} [${severity}]: ${reason}`
        );

        return interaction.reply({
          content: `⚠️ تم تسجيل تحذير [${severity}] للعضو <@${target.id}> — السبب: **${reason}**.`
        });
      }

      if (commandName === "event") {
        if (!interaction.guild) {
          return interaction.reply({ content: "هذا الأمر يعمل داخل السيرفرات فقط.", ephemeral: true });
        }
        const title = interaction.options.getString("title");
        const description = interaction.options.getString("description");
        const prize = interaction.options.getString("prize") || "بدون جائزة محددة";
        const ts = typeof now === "function" ? now() : Date.now();

        const msg = await interaction.reply({
          fetchReply: true,
          embeds: [
            new EmbedBuilder()
              .setTitle(`🎉 فعالية: ${title}`)
              .setDescription(description)
              .addFields(
                { name: "الجائزة", value: prize, inline: true },
                { name: "المنظم", value: `<@${interaction.user.id}>`, inline: true },
                { name: "المشاركون", value: "0", inline: true }
              )
              .setColor(0xa855f7)
          ],
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("event_join_btn")
                .setLabel("انضمام للفعالية")
                .setStyle(ButtonStyle.Success)
            )
          ]
        });

        db?.prepare(
          "INSERT INTO events(guild_id, channel_id, message_id, title, description, prize, host_id, participants, status, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, '[]', 'OPEN', ?)"
        ).run(
          interaction.guild.id,
          interaction.channel.id,
          msg.id,
          title,
          description,
          prize,
          interaction.user.id,
          ts
        );
      }

      if (commandName === "voice") {
        const makeRow = (items) =>
          new ActionRowBuilder().addComponents(
            items.map(([customId, emoji]) =>
              new ButtonBuilder().setCustomId(customId).setEmoji(emoji).setStyle(ButtonStyle.Secondary)
            )
          );

        await interaction.reply({
          embeds: [
            new EmbedBuilder()
              .setTitle("TempVoice Interface")
              .setDescription(
                "This **interface** can be used to manage temporary voice channels.\n" +
                  "More options are available with `/voice` commands."
              )
              .setColor(0x2b2d31)
              .setFooter({ text: "Press the buttons below to use the interface" })
          ],
          components: [
            makeRow([
              ["tv_btn_name", "✏️"],
              ["tv_btn_limit", "👥"],
              ["tv_btn_privacy", "🔒"],
              ["tv_btn_waiting", "⏳"],
              ["tv_btn_chat", "💬"]
            ]),
            makeRow([
              ["tv_btn_trust", "➕"],
              ["tv_btn_untrust", "➖"],
              ["tv_btn_invite", "📞"],
              ["tv_btn_kick", "👢"],
              ["tv_btn_region", "🌐"]
            ]),
            makeRow([
              ["tv_btn_block", "🚫"],
              ["tv_btn_unblock", "🔓"],
              ["tv_btn_claim", "👑"],
              ["tv_btn_transfer", "🔁"],
              ["tv_btn_delete", "🗑️"]
            ])
          ]
        });
      }
      return;
    }

    // 2. الأزرار التفاعلية
    if (interaction.isButton()) {
      const id = interaction.customId;

      // زر فتح التقديم عبر الرسائل الخاصة (DM)
      if (id === "open_apply_modal_btn" || id === "start_dm_apply_btn") {
        if (!interaction.guild) return;
        const res = await startDmApplication(interaction.guild, interaction.user);
        return interaction.reply({
          content: res.ok ? `✅ ${res.message}` : `❌ ${res.message}`,
          ephemeral: true
        });
      }

      // أزرار شراء الرتب بالكوينز
      if (id.startsWith("buy_role_")) {
        if (!interaction.guild) return;
        const roleKey = id.replace("buy_role_", "");
        await interaction.deferReply({ ephemeral: true });
        const bought = await purchaseRoleInternal(interaction.guild, interaction.user.id, roleKey);
        if (!bought.ok) {
          return interaction.editReply({ content: `❌ ${bought.error}` });
        }
        return interaction.editReply({
          content: `✅ تم منحك رتبة **${bought.item.name}** مقابل **${bought.price}** Coins. رصيدك المتبقي: **${bought.newBalance}** Coins.`
        });
      }

      // أزرار قبول أو رفض التقديم في روم المراجعة
      if (id.startsWith("app_accept_") || id.startsWith("app_reject_")) {
        if (!interaction.guild) return;
        const isAccept = id.startsWith("app_accept_");
        const parts = id.split("_");
        const appId = Number.parseInt(parts[2], 10);
        const applicantId = parts[3];

        await interaction.deferReply({ ephemeral: true });

        const decision = isAccept ? "ACCEPTED" : "REJECTED";
        if (db && appId) {
          db.prepare("UPDATE applications SET status=? WHERE id=?").run(decision, appId);
        }

        const cfg = typeof getConfig === "function" ? getConfig(interaction.guild.id) : {};
        const targetMember = await interaction.guild.members.fetch(applicantId).catch(() => null);

        if (isAccept) {
          const trialRoleId = cfg?.special_role_id || DEFAULT_TRIAL_ROLE_ID;
          if (targetMember && trialRoleId) {
            await targetMember.roles.add(trialRoleId).catch(() => {});
          }
          db?.prepare(
            "INSERT OR REPLACE INTO staff(guild_id, user_id, status, created_at) VALUES(?, ?, 'ACTIVE', ?)"
          ).run(interaction.guild.id, applicantId, typeof now === "function" ? now() : Date.now());
        } else {
          const rejectedRoleId = cfg?.rejected_role_id || DEFAULT_REJECTED_ROLE_ID;
          if (targetMember && rejectedRoleId) {
            await targetMember.roles.add(rejectedRoleId).catch(() => {});
          }
        }

        logAuditSafe(
          interaction.guild.id,
          interaction.user.id,
          applicantId,
          `APPLICATION_${decision}`,
          `#${appId || "N/A"}`
        );

        const applicantUser = await client.users.fetch(applicantId).catch(() => null);
        if (applicantUser) {
          await applicantUser
            .send({
              embeds: [
                new EmbedBuilder()
                  .setTitle(isAccept ? "🎉 تم قبول تقديمك!" : "❌ نعتذر، تم رفض تقديمك")
                  .setDescription(
                    isAccept
                      ? `مبروك! تم قبول تقديمك الإداري في سيرفر **${interaction.guild.name}**.`
                      : `تمت مراجعة تقديمك الإداري في سيرفر **${interaction.guild.name}** ولم يتم قبوله في الوقت الحالي.`
                  )
                  .setColor(isAccept ? 0x22c55e : 0xef4444)
              ]
            })
            .catch(() => {});
        }

        if (interaction.message?.editable) {
          const updatedEmbed = EmbedBuilder.from(interaction.message.embeds[0] || new EmbedBuilder())
            .setColor(isAccept ? 0x22c55e : 0xef4444)
            .addFields({
              name: "حالة المراجعة",
              value: `${isAccept ? "✅ مقبول" : "❌ مرفوض"} بواسطة <@${interaction.user.id}>`
            });

          await interaction.message.edit({
            embeds: [updatedEmbed],
            components: []
          });
        }

        return interaction.editReply({
          content: isAccept ? "✅ تم قبول المتقدم ومنحه رتبة الإدارة." : "❌ تم رفض المتقدم وإشعاره."
        });
      }

      // زر الانضمام للفعالية
      if (id === "event_join_btn") {
        if (!interaction.guild || !db) return;
        const ev = db
          .prepare("SELECT * FROM events WHERE guild_id=? AND message_id=?")
          .get(interaction.guild.id, interaction.message.id);

        if (!ev || ev.status !== "OPEN") {
          return interaction.reply({ content: "هذه الفعالية مغلقة حالياً.", ephemeral: true });
        }

        let list = [];
        try {
          list = JSON.parse(ev.participants || "[]");
          if (!Array.isArray(list)) list = [];
        } catch {
          list = [];
        }

        if (list.includes(interaction.user.id)) {
          return interaction.reply({ content: "أنت مسجل بالفعل في هذه الفعالية!", ephemeral: true });
        }

        list.push(interaction.user.id);
        db.prepare("UPDATE events SET participants=? WHERE id=?").run(JSON.stringify(list), ev.id);

        if (interaction.message?.editable && interaction.message.embeds[0]) {
          const emb = EmbedBuilder.from(interaction.message.embeds[0]);
          const fields = (emb.data.fields || []).map((f) =>
            f.name === "المشاركون" ? { ...f, value: `${list.length}` } : f
          );
          emb.setFields(fields);
          await interaction.message.edit({ embeds: [emb] }).catch(() => {});
        }

        return interaction.reply({
          content: `🎉 تم تسجيل انضمامك للفعالية! إجمالي المشاركين: **${list.length}**.`,
          ephemeral: true
        });
      }
    }
  } catch (err) {
    console.error("Interaction error:", err);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: "❌ حدث خطأ أثناء تنفيذ الطلب.", ephemeral: true }).catch(() => {});
    }
  }
});

const botToken = process.env.DISCORD_TOKEN || config.token;
const { sendTicketPanel, handleTicketInteraction } = require("./ticketSystem");
const TICKET_CONFIG = {
  staffRoleId: "1580916236450009118",
  ticketCategoryId: "1580908970699264151",
  ticketBannerUrl: "https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif?ex=6b1ed73c&is=6b1d85bc&hm=f94854369f8454635877b854638d9d0650f879a30f3a3b31c7fce07c920af711&"
};
if (!botToken) {
  console.error("DISCORD_TOKEN is missing!");
} else {
  client.login(botToken);
}
// أمر إرسال لوحة التذاكر
if (interaction.isChatInputCommand() && interaction.commandName === "ticket-panel") {
  await sendTicketPanel(interaction.channel, TICKET_CONFIG.ticketBannerUrl);
  return interaction.reply({ content: "✅ تم إرسال لوحة التذاكر.", ephemeral: true });
}