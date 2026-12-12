const {
  db,
  now,
  audit,
  addCoins
} = require("./db");

const ROLE_SHOP_ITEMS = [
  {
    key: "vip",
    label: "VIP",
    roleId: "1580842661361881178",
    price: 15
  },
  {
    key: "vip_plus",
    label: "VIP+",
    roleId: "1581008415122260009",
    price: 25
  },
  {
    key: "vip_plus_plus",
    label: "VIP++",
    roleId: "1581009945099374622",
    price: 55
  },
  {
    key: "master_vip",
    label: "MASTER | VIP",
    roleId: "1581010133386006629",
    price: 77
  },
  {
    key: "juster",
    label: "JUSTER",
    roleId: "1581010402047819889",
    price: 105
  }
];

// قراءة رصيد الكوينز للعضو (مع إنشاء السجل إن لم يكن موجوداً)
function getUserCoins(guildId, userId) {
  db.prepare(
    "INSERT OR IGNORE INTO coins(guild_id, user_id, balance) VALUES(?, ?, 0)"
  ).run(guildId, userId);

  const row = db
    .prepare("SELECT balance FROM coins WHERE guild_id=? AND user_id=?")
    .get(guildId, userId);

  return row ? Number(row.balance) : 0;
}

function getRoleItemByKeyOrId(roleKeyOrId) {
  return ROLE_SHOP_ITEMS.find(
    (item) => item.key === roleKeyOrId || item.roleId === roleKeyOrId
  );
}

/**
 * تنفيذ عملية شراء رتبة بالكوينز
 * @param {import('discord.js').Guild} guild
 * @param {string} userId
 * @param {string} roleKeyOrId
 */
async function purchaseRoleWithCoins(guild, userId, roleKeyOrId) {
  const item = getRoleItemByKeyOrId(roleKeyOrId);
  if (!item) {
    return { ok: false, error: "الرتبة المختارة غير موجودة في المتجر." };
  }

  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) {
    return { ok: false, error: "لم يتم العثور على العضو داخل السيرفر." };
  }

  if (member.roles.cache.has(item.roleId)) {
    return { ok: false, error: `لديك رتبة **${item.label}** بالفعل.` };
  }

  const currentBalance = getUserCoins(guild.id, userId);
  if (currentBalance < item.price) {
    return {
      ok: false,
      error: `رصيدك غير كافٍ. سعر رتبة **${item.label}** هو **${item.price}** كوينز، ورصيدك الحالي **${currentBalance}** كوينز.`
    };
  }

  const role = guild.roles.cache.get(item.roleId) || (await guild.roles.fetch(item.roleId).catch(() => null));
  if (!role) {
    return { ok: false, error: "الرتبة غير موجودة في إعدادات السيرفر حالياً." };
  }

  const botMember = guild.members.me || (await guild.members.fetchMe().catch(() => null));
  if (!botMember || botMember.roles.highest.position <= role.position) {
    return {
      ok: false,
      error: "رتبة البوت أقل من أو تساوي رتبة الشراء؛ ارفع رتبة البوت أعلى من رتبة الشراء في السيرفر."
    };
  }

  // خصم الكوينز ومنح الرتبة
  const newBalance = addCoins(guild.id, userId, -item.price);
  await member.roles.add(role, `شراء رتبة ${item.label} بالكوينز (${item.price})`);

  audit(
    guild.id,
    userId,
    role.id,
    "ROLE_SHOP_BUY",
    `role=${item.label} (${item.roleId}) price=${item.price} newBalance=${newBalance}`
  );

  return {
    ok: true,
    item,
    price: item.price,
    newBalance
  };
}

module.exports = {
  ROLE_SHOP_ITEMS,
  getUserCoins,
  getRoleItemByKeyOrId,
  purchaseRoleWithCoins
};