const { EmbedBuilder } = require("discord.js");
const { getConfig, audit } = require("../db");
async function log(client, guildId, type, actorId, targetId, details="") {
  audit(guildId, actorId, targetId, type, details);
  const cfg = getConfig(guildId);
  const channelId = type.startsWith("WARNING") ? cfg.warning_log_channel_id :
    type.startsWith("APPLICATION") ? (cfg.application_log_channel_id || cfg.review_channel_id) :
    cfg.staff_log_channel_id;
  if (!channelId) return;
  try {
    const channel = await client.channels.fetch(channelId);
    if (!channel?.isTextBased()) return;
    const e = new EmbedBuilder().setColor(0x5865F2).setTitle(type.replaceAll("_"," "))
      .setDescription(details || "No additional details.")
      .addFields(
        { name: "Actor", value: actorId ? `<@${actorId}>` : "System", inline: true },
        { name: "Target", value: targetId ? `<@${targetId}>` : "—", inline: true }
      ).setFooter({ text: "SPECIAL STAFF BOT" }).setTimestamp();
    await channel.send({ embeds: [e], allowedMentions: { parse: [] } });
  } catch (err) { console.error("[LOG CHANNEL]", err.message); }
}
module.exports = { log };
