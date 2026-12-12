const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const { databasePath } = require("./config");

const dir = path.dirname(databasePath);
if (dir && dir !== ".") fs.mkdirSync(dir, { recursive: true });

const sqlite = new DatabaseSync(databasePath);
sqlite.exec("PRAGMA journal_mode = WAL;");
sqlite.exec("PRAGMA foreign_keys = ON;");

// غلاف متوافق مع استدعاءات better-sqlite3 في باقي ملفات البوت
const db = {
  exec(sql) {
    return sqlite.exec(sql);
  },
  pragma(str) {
    return sqlite.exec(`PRAGMA ${str};`);
  },
  prepare(sql) {
    const stmt = sqlite.prepare(sql);
    return {
      get(...params) {
        return stmt.get(...params);
      },
      all(...params) {
        return stmt.all(...params);
      },
      run(...params) {
        const res = stmt.run(...params);
        return {
          changes: Number(res?.changes ?? 0),
          lastInsertRowid: res?.lastInsertRowid ?? 0
        };
      }
    };
  },
  close() {
    sqlite.close();
  }
};

const DEFAULT_TRIAL_ROLE_ID = "1580949111572795422";
const DEFAULT_REJECTED_ROLE_ID = "1580950401094651988";
const DEFAULT_QUESTIONS = [
  "ما اسمك ؟",
  "قلي خبراتك مثلا وش معنى كوماند /tempban",
  "كم الوقت الي تقدر تجليس فيه في السيرفر ؟",
  "كم عمرك؟",
  "كيف تتعامل مع هكر ؟؟"
];

db.exec(`
CREATE TABLE IF NOT EXISTS guild_config (
  guild_id TEXT PRIMARY KEY,
  application_channel_id TEXT,
  review_channel_id TEXT,
  application_log_channel_id TEXT,
  warning_log_channel_id TEXT,
  staff_log_channel_id TEXT,
  special_role_id TEXT,
  staff_role_id TEXT,
  rejected_role_id TEXT,
  temp_voice_channel_id TEXT,
  temp_voice_category_id TEXT,
  admin_role_ids TEXT NOT NULL DEFAULT '[]',
  warning_thresholds TEXT NOT NULL DEFAULT '{"2":"notify","3":"timeout:10","5":"timeout:60"}',
  questions TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  answers TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  reviewer_id TEXT,
  review_reason TEXT,
  review_message_id TEXT,
  created_at TEXT NOT NULL,
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_apps_guild_user_status ON applications(guild_id,user_id,status);

CREATE TABLE IF NOT EXISTS warnings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  moderator_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'LOW',
  evidence_url TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  revoked_by TEXT,
  revoke_reason TEXT,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_warnings_member ON warnings(guild_id,user_id,active);

CREATE TABLE IF NOT EXISTS staff (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  added_by TEXT NOT NULL,
  reason TEXT,
  created_at TEXT NOT NULL,
  removed_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  actor_id TEXT,
  target_id TEXT,
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_coins (
  guild_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  balance INTEGER NOT NULL DEFAULT 0,
  last_daily TEXT,
  PRIMARY KEY (guild_id, user_id)
);

CREATE TABLE IF NOT EXISTS temp_voices (
  channel_id TEXT PRIMARY KEY,
  guild_id TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  guild_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  message_id TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  prize TEXT,
  host_id TEXT NOT NULL,
  participants TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'OPEN',
  created_at TEXT NOT NULL
);
`);

const cols = db.prepare("PRAGMA table_info(guild_config)").all().map(c => c.name);
if (!cols.includes("rejected_role_id")) db.exec("ALTER TABLE guild_config ADD COLUMN rejected_role_id TEXT;");
if (!cols.includes("temp_voice_channel_id")) db.exec("ALTER TABLE guild_config ADD COLUMN temp_voice_channel_id TEXT;");
if (!cols.includes("temp_voice_category_id")) db.exec("ALTER TABLE guild_config ADD COLUMN temp_voice_category_id TEXT;");

const now = () => new Date().toISOString();

const getConfig = guildId => {
  let row = db.prepare("SELECT * FROM guild_config WHERE guild_id=?").get(guildId);
  if (!row) {
    db.prepare(`
      INSERT INTO guild_config(guild_id, special_role_id, rejected_role_id, questions, updated_at)
      VALUES(?, ?, ?, ?, ?)
    `).run(guildId, DEFAULT_TRIAL_ROLE_ID, DEFAULT_REJECTED_ROLE_ID, JSON.stringify(DEFAULT_QUESTIONS), now());
    row = db.prepare("SELECT * FROM guild_config WHERE guild_id=?").get(guildId);
  }
  const parsedQuestions = JSON.parse(row.questions || "[]");
  return {
    ...row,
    special_role_id: row.special_role_id || DEFAULT_TRIAL_ROLE_ID,
    rejected_role_id: row.rejected_role_id || DEFAULT_REJECTED_ROLE_ID,
    admin_role_ids: JSON.parse(row.admin_role_ids || "[]"),
    warning_thresholds: JSON.parse(row.warning_thresholds || "{}"),
    questions: parsedQuestions.length ? parsedQuestions : DEFAULT_QUESTIONS
  };
};

const setConfig = (guildId, key, value) => {
  getConfig(guildId);
  const allowed = new Set([
    "application_channel_id",
    "review_channel_id",
    "application_log_channel_id",
    "warning_log_channel_id",
    "staff_log_channel_id",
    "special_role_id",
    "staff_role_id",
    "rejected_role_id",
    "temp_voice_channel_id",
    "temp_voice_category_id",
    "admin_role_ids",
    "warning_thresholds",
    "questions"
  ]);
  if (!allowed.has(key)) throw new Error("Unsupported configuration key");
  const v = typeof value === "object" ? JSON.stringify(value) : value;
  db.prepare(`UPDATE guild_config SET ${key}=?, updated_at=? WHERE guild_id=?`).run(v, now(), guildId);
};

const audit = (guildId, actorId, targetId, action, details = "") =>
  db.prepare("INSERT INTO audit_logs(guild_id,actor_id,target_id,action,details,created_at) VALUES(?,?,?,?,?,?)")
    .run(guildId, actorId || null, targetId || null, action, details, now());

function getCoins(guildId, userId) {
  let row = db.prepare("SELECT * FROM user_coins WHERE guild_id=? AND user_id=?").get(guildId, userId);
  if (!row) {
    db.prepare("INSERT INTO user_coins(guild_id,user_id,balance) VALUES(?,?,0)").run(guildId, userId);
    row = { guild_id: guildId, user_id: userId, balance: 0, last_daily: null };
  }
  return row;
}

function addCoins(guildId, userId, amount) {
  getCoins(guildId, userId);
  db.prepare("UPDATE user_coins SET balance = MAX(0, balance + ?) WHERE guild_id=? AND user_id=?").run(amount, guildId, userId);
  return getCoins(guildId, userId).balance;
}

module.exports = {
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
};