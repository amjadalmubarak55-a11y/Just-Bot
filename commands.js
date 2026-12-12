const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const {
  ROLE_SHOP_ITEMS,
  getUserCoins,
  purchaseRoleWithCoins
} = require("./roleShop");

const shopCommand = {
  data: new SlashCommandBuilder()
    .setName("shop")
    .setDescription("متجر شراء الرتب بالكوينز")
    .addStringOption((opt) =>
      opt
        .setName("role")
        .setDescription("اختر رتبة للشراء المباشر (اختياري)")
        .setRequired(false)
        .addChoices(
          ...ROLE_SHOP_ITEMS.map((r) => ({
            name: `${r.label || r.name} — ${r.price} Coins`,
            value: r.key
          }))
        )
    ),

  async execute(interaction) {
    const selectedRole = interaction.options.getString("role");
    const balance = getUserCoins(interaction.guild.id, interaction.user.id);

    if (selectedRole) {
      await interaction.deferReply({ ephemeral: true });
      const result = await purchaseRoleWithCoins(
        interaction.guild,
        interaction.user.id,
        selectedRole
      );
      if (!result.ok) {
        return interaction.editReply({ content: `❌ ${result.error}` });
      }
      return interaction.editReply({
        content: `✅ مبروك! تم شراؤك لرتبة **${result.item.label || result.item.name}** مقابل **${result.price}** كوينز. رصيدك المتبقي: **${result.newBalance}** كوينز.`
      });
    }

    const lines = ROLE_SHOP_ITEMS.map(
      (r, idx) => `**${idx + 1}.** <@&${r.roleId}> — السعر: **${r.price}** كوينز`
    ).join("\n");

    const embed = new EmbedBuilder()
      .setTitle("💎 JUST BOT — متجر الرتب بالكوينز")
      .setDescription(
        `${lines}\n\n💰 رصيدك الحالي: **${balance}** كوينز\nاضغط على الزر المناسب لشراء الرتبة مباشرة.`
      )
      .setColor(0xa855f7);

    const row1 = new ActionRowBuilder().addComponents(
      ROLE_SHOP_ITEMS.slice(0, 3).map((r) =>
        new ButtonBuilder()
          .setCustomId(`buy_role_${r.key}`)
          .setLabel(`${r.label || r.name} (${r.price})`)
          .setStyle(ButtonStyle.Secondary)
      )
    );

    const row2 = new ActionRowBuilder().addComponents(
      ROLE_SHOP_ITEMS.slice(3).map((r) =>
        new ButtonBuilder()
          .setCustomId(`buy_role_${r.key}`)
          .setLabel(`${r.label || r.name} (${r.price})`)
          .setStyle(ButtonStyle.Primary)
      )
    );

    await interaction.reply({
      embeds: [embed],
      components: [row1, row2]
    });
  }
};

async function handleRoleShopButton(interaction) {
  if (!interaction.isButton() || !interaction.customId.startsWith("buy_role_")) {
    return false;
  }

  const roleKey = interaction.customId.replace("buy_role_", "");
  await interaction.deferReply({ ephemeral: true });

  const result = await purchaseRoleWithCoins(
    interaction.guild,
    interaction.user.id,
    roleKey
  );

  if (!result.ok) {
    await interaction.editReply({ content: `❌ ${result.error}` });
    return true;
  }

  await interaction.editReply({
    content: `✅ تم منحك رتبة **${result.item.label || result.item.name}** بنجاح! رصيدك المتبقي: **${result.newBalance}** كوينز.`
  });
  return true;
}

module.exports = {
  commands: [shopCommand],
  shopCommand,
  handleRoleShopButton
};