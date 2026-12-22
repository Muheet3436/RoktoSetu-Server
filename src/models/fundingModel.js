const db = require("../config/db");

// Pure data-access helpers for the `funding` collection.
const findBySessionId = (sessionId) => db.funding.findOne({ stripeSessionId: sessionId });

async function create(doc) {
  const result = await db.funding.insertOne(doc);
  return { ...doc, _id: result.insertedId };
}

const countPaid = () => db.funding.countDocuments({ paymentStatus: "paid" });

function findPaid({ sort = { fundedAt: -1 }, skip = 0, limit } = {}) {
  const cursor = db.funding.find({ paymentStatus: "paid" }).sort(sort).skip(skip);
  if (limit != null) return cursor.limit(limit).toArray();
  return cursor.toArray();
}

const aggregate = (pipeline) => db.funding.aggregate(pipeline).toArray();

async function totalPaid() {
  const rows = await aggregate([
    { $match: { paymentStatus: "paid" } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  return rows[0]?.total || 0;
}

// Per-currency paid totals. Documents without a currency field are legacy
// USD records and are grouped as usd; currencies are never summed together.
async function totalsByCurrency() {
  const rows = await aggregate([
    { $match: { paymentStatus: "paid" } },
    { $group: { _id: { $ifNull: ["$currency", "usd"] }, total: { $sum: "$amount" } } },
  ]);
  const totals = { usd: 0, bdt: 0 };
  for (const row of rows) {
    const key = String(row._id || "usd").toLowerCase();
    if (key in totals) totals[key] = row.total || 0;
  }
  return totals;
}

module.exports = { findBySessionId, create, countPaid, findPaid, aggregate, totalPaid, totalsByCurrency };
