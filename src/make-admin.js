// Promote a user to admin manually: node src/make-admin.js <email>
require("dotenv").config();
const { MongoClient } = require("mongodb");
(async () => {
  const email = process.argv[2];
  if (!email) { console.error("Usage: node src/make-admin.js <email>"); process.exit(1); }
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db(process.env.DB_NAME || "roktoSetu");
  const filter = { email: email.trim().toLowerCase() };
  const user = await db.collection("users").findOne(filter);
  if (!user) { console.log("No app user found for", email, "— log in once first so the account syncs, then re-run."); await client.close(); process.exit(0); }
  await Promise.all([
    db.collection("users").updateOne(filter, { $set: { role: "admin", status: "active", isDisabled: false, updatedAt: new Date() } }),
    db.collection("user").updateOne(filter, { $set: { role: "admin", status: "active", isDisabled: false } }),
  ]);
  console.log(`Promoted ${email} to admin.`);
  await client.close();
})().catch((e) => { console.error(e); process.exit(1); });
