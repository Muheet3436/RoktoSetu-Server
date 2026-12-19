// Promote a user to admin manually: node src/make-admin.js <email>
const { connectDB, client } = require("./config/db");
const userModel = require("./models/userModel");

(async () => {
  const email = process.argv[2];
  if (!email) { console.error("Usage: node src/make-admin.js <email>"); process.exit(1); }
  await connectDB();
  const filter = { email: email.trim().toLowerCase() };
  const user = await userModel.findAppUserByEmail(filter.email);
  if (!user) {
    console.log("No app user found for", email, "— log in once first so the account syncs, then re-run.");
    await client.close();
    process.exit(0);
  }
  await userModel.promoteToAdmin(filter.email);
  console.log(`Promoted ${email} to admin.`);
  await client.close();
})().catch((e) => { console.error(e); process.exit(1); });
