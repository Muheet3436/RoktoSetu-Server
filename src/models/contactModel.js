const { ObjectId } = require("mongodb");
const db = require("../config/db");

// Pure data-access helpers for the `contactMessages` collection.
const toObjectId = (id) => (id instanceof ObjectId ? id : new ObjectId(id));

async function create(doc) {
  const result = await db.contacts.insertOne(doc);
  return { ...doc, _id: result.insertedId };
}

const findById = (id) => db.contacts.findOne({ _id: toObjectId(id) });
const count = (filter = {}) => db.contacts.countDocuments(filter);

function findMany(filter = {}, { sort = { createdAt: -1 }, skip = 0, limit } = {}) {
  const cursor = db.contacts.find(filter).sort(sort).skip(skip);
  if (limit != null) return cursor.limit(limit).toArray();
  return cursor.toArray();
}

const aggregate = (pipeline) => db.contacts.aggregate(pipeline).toArray();

const updateById = (id, fields) =>
  db.contacts.updateOne({ _id: toObjectId(id) }, { $set: fields });

const removeById = (id) => db.contacts.deleteOne({ _id: toObjectId(id) });

module.exports = { create, findById, count, findMany, aggregate, updateById, removeById };
