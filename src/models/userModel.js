const { ObjectId } = require("mongodb");
const db = require("../config/db");

// Pure data-access helpers for app users (profiles/roles) and the BetterAuth
// `user`/`session` collections. Business rules live in userService.
const toObjectId = (id) => (id instanceof ObjectId ? id : new ObjectId(id));

const findAppUserByEmail = (email) => db.users.findOne({ email });
const findAppUserById = (id) => db.users.findOne({ _id: toObjectId(id) });
const findBaUserByEmail = (email) => db.baUsers.findOne({ email });

async function insertAppUser(doc) {
  await db.users.insertOne(doc);
  return doc;
}

const updateAppUserByEmail = (email, fields, { upsert = false } = {}) =>
  db.users.updateOne({ email }, { $set: fields }, { upsert });

const updateAppUserById = (id, fields) =>
  db.users.updateOne({ _id: toObjectId(id) }, { $set: fields });

const updateBaUserByEmail = (email, fields) =>
  db.baUsers.updateOne({ email }, { $set: fields });

// Blocking a user must terminate their BetterAuth sessions immediately.
const deleteSessionsForUser = (id) =>
  db.sessions.deleteMany({ userId: { $in: [id, String(id)] } });

const countUsers = (filter = {}) => db.users.countDocuments(filter);

function findUsers(filter = {}, { sort = { name: 1 }, skip = 0, limit } = {}) {
  const cursor = db.users.find(filter).sort(sort).skip(skip);
  if (limit != null) return cursor.limit(limit).toArray();
  return cursor.toArray();
}

// Used by the standalone make-admin script.
async function promoteToAdmin(email) {
  const now = new Date();
  await Promise.all([
    db.users.updateOne({ email }, { $set: { role: "admin", status: "active", isDisabled: false, updatedAt: now } }),
    db.baUsers.updateOne({ email }, { $set: { role: "admin", status: "active", isDisabled: false } }),
  ]);
}

module.exports = {
  toObjectId,
  findAppUserByEmail,
  findAppUserById,
  findBaUserByEmail,
  insertAppUser,
  updateAppUserByEmail,
  updateAppUserById,
  updateBaUserByEmail,
  deleteSessionsForUser,
  countUsers,
  findUsers,
  promoteToAdmin,
};
