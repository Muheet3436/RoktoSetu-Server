require("./env");
const { MongoClient } = require("mongodb");

// RoktoSetu database (dedicated `roktoSetu` database).
const DB_NAME = process.env.DB_NAME || "roktoSetu";
const client = new MongoClient(process.env.MONGODB_URI);
let db;
let usersCollection;
let baUsersCollection;
let requestsCollection;
let fundingCollection;
let contactsCollection;
let sessionsCollection;

async function connectDB() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is missing from .env");
  await client.connect();
  db = client.db(DB_NAME);
  usersCollection = db.collection("users");
  baUsersCollection = db.collection("user"); // BetterAuth internal collection
  requestsCollection = db.collection("donationRequests");
  fundingCollection = db.collection("funding");
  contactsCollection = db.collection("contactMessages");
  sessionsCollection = db.collection("session");

  await usersCollection.createIndex({ email: 1 }, { unique: true, sparse: true });
  await usersCollection.createIndex({ role: 1, status: 1 });
  await usersCollection.createIndex({ bloodGroup: 1, district: 1, upazila: 1 });
  await requestsCollection.createIndex({ status: 1, donationDate: 1 });
  await requestsCollection.createIndex({ status: 1, bloodGroup: 1 });
  await requestsCollection.createIndex({ requesterEmail: 1, status: 1, createdAt: -1 });
  await requestsCollection.createIndex({ requesterEmail: 1, createdAt: -1 });
  await requestsCollection.createIndex({ createdAt: -1 });
  await contactsCollection.createIndex({ status: 1, createdAt: -1 });
  try {
    await fundingCollection.createIndex({ stripeSessionId: 1 }, { unique: true, sparse: true });
  } catch (e) {
    console.warn(e.message);
  }
  console.log("Application: RoktoSetu");
  console.log(`Connected Database: ${DB_NAME}`);
}

module.exports = {
  connectDB, client, DB_NAME,
  get db() { return db; },
  get users() { return usersCollection; },
  get baUsers() { return baUsersCollection; },
  get requests() { return requestsCollection; },
  get funding() { return fundingCollection; },
  get contacts() { return contactsCollection; },
  get sessions() { return sessionsCollection; },
};
