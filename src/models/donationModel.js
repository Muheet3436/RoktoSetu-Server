const { ObjectId } = require("mongodb");
const db = require("../config/db");

// Pure data-access helpers for the `donationRequests` collection.
const toObjectId = (id) => (id instanceof ObjectId ? id : new ObjectId(id));

const findById = (id) => db.requests.findOne({ _id: toObjectId(id) });
const findOne = (filter) => db.requests.findOne(filter);
const count = (filter = {}) => db.requests.countDocuments(filter);

function findMany(filter = {}, { sort = { createdAt: -1 }, skip = 0, limit } = {}) {
  const cursor = db.requests.find(filter).sort(sort).skip(skip);
  if (limit != null) return cursor.limit(limit).toArray();
  return cursor.toArray();
}

async function create(doc) {
  const result = await db.requests.insertOne(doc);
  return { ...doc, _id: result.insertedId };
}

const updateById = (id, fields) =>
  db.requests.updateOne({ _id: toObjectId(id) }, { $set: fields });

const removeById = (id) => db.requests.deleteOne({ _id: toObjectId(id) });

const findOneAndUpdate = (filter, update) =>
  db.requests.findOneAndUpdate(filter, update, { returnDocument: "after" });

const aggregate = (pipeline) => db.requests.aggregate(pipeline).toArray();

// Batch lookup of app-user display names by email (donor name fallback for
// legacy documents that carry donorEmail but no donorName).
async function findAppUsersByEmails(emails) {
  const unique = [...new Set((emails || []).filter(Boolean))];
  if (!unique.length) return [];
  return db.users.find({ email: { $in: unique } }).project({ name: 1, email: 1 }).toArray();
}

module.exports = {
  toObjectId,
  findById,
  findOne,
  count,
  findMany,
  create,
  updateById,
  removeById,
  findOneAndUpdate,
  aggregate,
  findAppUsersByEmails,
};
