const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ChannelType,
  PermissionsBitField
} = require("discord.js");

let ticketCounter = 100;

async function sendTicketPanel(channel, bannerUrl) {
  const embed = new EmbedBuilder()
    .setTitle("🎫 JUST SERVER — نظام الدعم الفني والتذاكر")
    .setDescription(
      "اختر القسم المناسب من القائمة بالأسفل لفتح تذكرة جديدة والتواصل مع فريق الإدارة:\n\n" +
      "🛠️ **دعم فني / استفسار**\n" +
      "🛒 **شراء / طلبات**\n" +
      "📋 **أخرى / استفسار**"
    )
    .setColor(0xa855f7)
    .setFooter({ text: "JUST SERVER • Your request matters to us" });

  if (bannerUrl) embed.setImage(bannerUrl);

  const menu = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId("open_ticket_select")
      .setPlaceholder("اختر نوع التذكرة لفتحها...")
      .addOptions([
        { label: "Support — دعم فني", value: "Support", emoji: "🛠️" },
        { label: "Orders — طلبات وشراء", value: "Orders", emoji: "🛒" },
        { label: "Other — أخرى / استفسار", value: "Other", emoji: "📋" }
      ])
  );

  await channel.send({ embeds: [embed], components: [menu] });
}

async function handleTicketInteraction(interaction, config = {}) {
  const staffRoleId = config.staffRoleId || process.env.STAFF_ROLE_ID || "1580916236450009118";
  const categoryId  = config.ticketCategoryId || process.env.TICKET_CATEGORY_ID || "1580908970699264151";
  const bannerUrl   = config.ticketBannerUrl || process.env.TICKET_BANNER_URL || "https://cdn.discordapp.com/attachments/1580900248924979211/1581363725070241822/TICKET.gif?ex=6b1ed73c&is=6b1d85bc&hm=f94854369f8454635877b854638d9d0650f879a30f3a3b31c7fce07c920af711&";

  if (interaction.isStringSelectMenu() && interaction.customId === "open_ticket_select") {
    await interaction.deferReply({ ephemeral: true });
    const categoryName = interaction.values[0];
    ticketCounter += 1;
    const ticketId = ticketCounter;

    const permissionOverwrites = [
      {
        id: interaction.guild.id,
        deny: [PermissionsBitField.Flags.ViewChannel]
      },
      {
        id: interaction.user.id,
        allow: [
          PermissionsBitField.Flags.ViewChannel,
          PermissionsBitField.Flags.SendMessages,
          PermissionsBitField.Flags.AttachFiles,
          PermissionsBitField.Flags.ReadMessageHistory
        ]
      }
    ];

    if (staffRoleId) {
      permissionOverwrites.push({
        id: staffRoleId,
        allow: [
          PermissionsBitField.Flags.ViewChannel,
          PermissionsBitField.Flags.SendMessages,
          PermissionsBitField.Flags.AttachFiles,
          PermissionsBitField.Flags.ReadMessageHistory
        ]
      });
    }

    const ticketChannel = await interaction.guild.channels.create({
      name: `ticket-${ticketId}`,
      type: ChannelType.GuildText,
      parent: categoryId,
      permissionOverwrites
    });

    const openedTimestamp = Math.floor(Date.now() / 1000);
    const staffMention = staffRoleId ? `<@&${staffRoleId}>` : "@Staff";

    const ticketEmbed = new EmbedBuilder()
      .setAuthor({
        name: `${interaction.guild.name} Support`,
        iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined
      })
      .setTitle(`📋 ${categoryName} — Ticket #${ticketId}`)
      .setThumbnail(interaction.guild.iconURL({ dynamic: true }) || null)
      .setDescription(
        `Hey ${interaction.user}! 👋 Thanks for reaching out.\n\n` +
        `💬 **Describe your issue clearly in this channel.**\n` +
        `📸 **Attach screenshots if relevant** — they help us resolve faster.\n` +
        `✅ A staff member will be with you shortly.\n\n` +
        `📢 ${staffMention} has been notified and will be with you soon.`
      )
      .addFields(
        { name: "👤 Customer", value: `${interaction.user}`, inline: true },
        { name: "📁 Category", value: `📋 ${categoryName}`, inline: true },
        { name: "⏰ Opened", value: `<t:${openedTimestamp}:R>`, inline: true },
        { name: "🎫 Ticket ID", value: `#${ticketId}`, inline: true },
        { name: "⚡ Status", value: "🟡 Open — Awaiting staff", inline: true },
        { name: "🏪 Server", value: `${interaction.guild.name}`, inline: true }
      )
      .setColor(0x9b1c31)
      .setFooter({
        text: `${interaction.guild.name} • Your order matters to us`,
        iconURL: interaction.guild.iconURL({ dynamic: true }) || undefined
      })
      .setTimestamp();

    if (bannerUrl) {
      ticketEmbed.setImage(bannerUrl);
    }

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("ticket_claim")
        .setLabel("Claim Ticket")
        .setEmoji("✋")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId("ticket_close")
        .setLabel("Close Ticket")
        .setEmoji("🔒")
        .setStyle(ButtonStyle.Danger)
    );

    await ticketChannel.send({
      content: `${interaction.user} ${staffMention}`,
      embeds: [ticketEmbed],
      components: [buttons]
    });

    return interaction.editReply({
      content: `✅ تم فتح تذكرتك بنجاح: ${ticketChannel}`
    });
  }

  if (interaction.isButton() && interaction.customId === "ticket_claim") {
    if (staffRoleId && !interaction.member.roles.cache.has(staffRoleId)) {
      return interaction.reply({ content: "❌ هذا الزر مخصص للإدارة فقط.", ephemeral: true });
    }

    const oldEmbed = interaction.message.embeds[0];
    const updatedEmbed = EmbedBuilder.from(oldEmbed).spliceFields(4, 1, {
      name: "⚡ Status",
      value: `🟢 Claimed by ${interaction.user}`,
      inline: true
    });

    const disabledClaimRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("ticket_claim")
        .setLabel(`Claimed by ${interaction.user.username}`)
        .setEmoji("✅")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(true),
      new ButtonBuilder()
        .setCustomId("ticket_close")
        .setLabel("Close Ticket")
        .setEmoji("🔒")
        .setStyle(ButtonStyle.Danger)
    );

    await interaction.update({ embeds: [updatedEmbed], components: [disabledClaimRow] });
    return interaction.followUp({
      content: `✋ تم استلام التذكرة بواسطة ${interaction.user}.`
    });
  }

  if (interaction.isButton() && interaction.customId === "ticket_close") {
    await interaction.reply({
      content: "🔒 جاري إغلاق وحذف التذكرة خلال 5 ثوانٍ..."
    });
    setTimeout(() => {
      interaction.channel.delete().catch(() => {});
    }, 5000);
    return true;
  }

  return false;
}

module.exports = {
  sendTicketPanel,
  handleTicketInteraction
};