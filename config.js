require("dotenv").config();

const required = ["DISCORD_TOKEN", "CLIENT_ID"];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`[CONFIG] Missing ${key}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
}

module.exports = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.CLIENT_ID,
  guildId: process.env.GUILD_ID || null,
  ownerIds: (process.env.BOT_OWNER_IDS || "").split(",").map(x => x.trim()).filter(Boolean),
  databasePath: process.env.DATABASE_PATH || "./data/bot.sqlite"
};
