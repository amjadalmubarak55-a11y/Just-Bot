const { EmbedBuilder } = require("discord.js");
const BRAND = "SPECIAL STAFF BOT";
const colors = { primary: 0x5865F2, success: 0x57F287, danger: 0xED4245, warning: 0xFEE75C, neutral: 0x2B2D31 };
function embed(title, description, color="primary") {
  return new EmbedBuilder().setColor(colors[color] || colors.primary).setTitle(title)
    .setDescription(description || null).setFooter({ text: BRAND }).setTimestamp();
}
function clip(value, max=1000) {
  const s = String(value ?? "—");
  return s.length > max ? s.slice(0, max - 3) + "..." : s;
}
module.exports = { embed, clip, colors };
