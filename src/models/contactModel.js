const db = require("../config/db");

// Pure data-access helpers for the `contacts` collection.
async function create(doc) {
  const result = await db.contacts.insertOne(doc);
  return { ...doc, _id: result.insertedId };
}

module.exports = { create };
