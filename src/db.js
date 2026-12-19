const { MongoClient, ObjectId } = require("mongodb");

// RoktoSetu database (dedicated `roktoSetu` database).
const DB_NAME = process.env.DB_NAME || "roktoSetu";
const client = new MongoClient(process.env.MONGODB_URI);
let db, usersCollection, baUsersCollection, requestsCollection, fundingCollection, contactsCollection;

async function connectDB() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing from .env");
  await client.connect();
  db = client.db(DB_NAME);
  usersCollection = db.collection("users");
  baUsersCollection = db.collection("user"); // BetterAuth internal collection
  requestsCollection = db.collection("donationRequests");
  fundingCollection = db.collection("funding");
  contactsCollection = db.collection("contacts");

  await usersCollection.createIndex({ email: 1 }, { unique: true, sparse: true });
  await usersCollection.createIndex({ role: 1, status: 1 });
  await usersCollection.createIndex({ bloodGroup: 1, district: 1, upazila: 1 });
  await requestsCollection.createIndex({ status: 1, donationDate: 1 });
  await requestsCollection.createIndex({ status: 1, bloodGroup: 1 });
  await requestsCollection.createIndex({ requesterEmail: 1, status: 1, createdAt: -1 });
  await requestsCollection.createIndex({ requesterEmail: 1, createdAt: -1 });
  await requestsCollection.createIndex({ createdAt: -1 });
  try { await fundingCollection.createIndex({ stripeSessionId: 1 }, { unique: true, sparse: true }); } catch (e) { console.warn(e.message); }
  console.log("Application: RoktoSetu");
  console.log(`Connected Database: ${DB_NAME}`);
}

const VALID_ROLES = ["donor", "volunteer", "admin"];
const rank = (r) => (r === "admin" ? 2 : r === "volunteer" ? 1 : 0);

// Sync BetterAuth identity doc into app `users`. Never auto-downgrade a
// promotion recorded in either collection; new accounts default to donor.
async function syncAppUser(baUser) {
  if (!baUser?.email) return null;
  const existing = await usersCollection.findOne({ email: baUser.email });
  const appRole = VALID_ROLES.includes(existing?.role) ? existing.role : null;
  const baRole = VALID_ROLES.includes(baUser.role) ? baUser.role : null;
  let resolvedRole = "donor";
  if (existing) resolvedRole = rank(appRole) >= rank(baRole) ? (appRole || "donor") : baRole;
  const status = existing?.status === "blocked" || baUser.status === "blocked" || existing?.isDisabled === true ? "blocked" : "active";
  const now = new Date();
  const doc = {
    email: baUser.email,
    name: baUser.name || existing?.name || "",
    image: baUser.image || existing?.image || "",
    role: resolvedRole,
    status,
    isDisabled: status === "blocked",
    bloodGroup: existing?.bloodGroup || baUser.bloodGroup || "",
    district: existing?.district || baUser.district || "",
    upazila: existing?.upazila || baUser.upazila || "",
    createdAt: existing?.createdAt || baUser.createdAt || now,
    updatedAt: now,
  };
  if (existing) {
    await usersCollection.updateOne({ _id: existing._id }, { $set: doc });
    if (baUser.role !== doc.role || baUser.status !== doc.status) {
      await baUsersCollection.updateOne({ email: baUser.email }, { $set: { role: doc.role, status: doc.status, isDisabled: doc.isDisabled, bloodGroup: doc.bloodGroup, district: doc.district, upazila: doc.upazila } });
    }
    return { ...existing, ...doc, _id: existing._id };
  }
  const _id = baUser._id instanceof ObjectId ? baUser._id : new ObjectId();
  await usersCollection.insertOne({ _id, ...doc });
  await baUsersCollection.updateOne({ email: baUser.email }, { $set: { role: doc.role, status: doc.status, bloodGroup: doc.bloodGroup, district: doc.district, upazila: doc.upazila } }).catch(() => {});
  return { _id, ...doc };
}

// Trusted changes only (profile / admin actions) written to both collections.
async function updateUserEverywhere(email, fields) {
  await usersCollection.updateOne({ email }, { $set: { ...fields, updatedAt: new Date() } }, { upsert: true });
  const baFields = {};
  for (const k of ["name", "image", "role", "status", "isDisabled", "bloodGroup", "district", "upazila"]) if (k in fields) baFields[k] = fields[k];
  if (Object.keys(baFields).length) await baUsersCollection.updateOne({ email }, { $set: baFields });
}

module.exports = {
  connectDB, client, ObjectId, syncAppUser, updateUserEverywhere, DB_NAME,
  get users() { return usersCollection; },
  get baUsers() { return baUsersCollection; },
  get requests() { return requestsCollection; },
  get donationRequests() { return requestsCollection; },
  get funding() { return fundingCollection; },
  get contacts() { return contactsCollection; },
  get db() { return db; },
};
