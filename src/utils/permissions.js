const { ownerIds } = require("../config");
const { getConfig } = require("../db");

function isOwner(userId) { return ownerIds.includes(userId); }
function hasRole(member, roleId) { return !!roleId && !!member?.roles?.cache?.has(roleId); }
function isAdmin(member, guildId) {
  if (!member) return false;
  const cfg = getConfig(guildId);
  return member.permissions.has("Administrator") ||
    cfg.admin_role_ids.some(id => hasRole(member, id));
}
function isSpecial(member, guildId) {
  const cfg = getConfig(guildId);
  return isAdmin(member, guildId) || hasRole(member, cfg.special_role_id);
}
function canModerate(member, guildId) {
  const cfg = getConfig(guildId);
  return isAdmin(member, guildId) || hasRole(member, cfg.staff_role_id) || hasRole(member, cfg.special_role_id);
}
module.exports = { isOwner, isAdmin, isSpecial, canModerate };
