const express = require("express");
const Stripe = require("stripe");
const db = require("../db");
const { verifyToken, requireActive } = require("../middleware");
const { errorResponse, ok, parsePagination } = require("../utils");

const router = express.Router();
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
const clientOrigin = () => (process.env.CLIENT_ORIGIN || process.env.CLIENT_URL || "http://localhost:3000").split(",")[0].trim().replace(/\/+$/, "");

async function recordFromSession(session) {
  const email = session.metadata?.userEmail;
  const amount = session.amount_total != null ? session.amount_total / 100 : Number(session.metadata?.amount || 0);
  const currency = (session.currency || "usd").toLowerCase();
  if (!email || !(amount > 0) || currency !== "usd") throw new Error("Invalid payment session.");
  const existing = await db.funding.findOne({ stripeSessionId: session.id });
  if (existing) return existing;
  const user = await db.users.findOne({ email });
  const doc = {
    contributorName: user?.name || session.metadata?.userName || email,
    contributorEmail: email, amount, currency, paymentStatus: "paid",
    transactionId: session.payment_intent || session.id, stripeSessionId: session.id,
    fundedAt: new Date(), createdAt: new Date(),
  };
  try { const r = await db.funding.insertOne(doc); doc._id = r.insertedId; return doc; }
  catch (e) { if (e.code === 11000) return db.funding.findOne({ stripeSessionId: session.id }); throw e; }
}

// Webhook FIRST with raw body (mounted before express.json)
router.post("/funding/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) return errorResponse(res, 503, "Stripe webhook is not configured.");
  let event;
  try { event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"], process.env.STRIPE_WEBHOOK_SECRET); }
  catch { return errorResponse(res, 400, "Webhook signature verification failed."); }
  try {
    if (event.type === "checkout.session.completed") {
      const session = await stripe.checkout.sessions.retrieve(event.data.object.id);
      if (session.payment_status === "paid" && session.metadata?.purpose === "funding") await recordFromSession(session);
    }
    res.json({ received: true });
  } catch (e) { console.error("Funding webhook error:", e.message); errorResponse(res, 500, "Webhook processing failed."); }
});

router.use(express.json({ limit: "1mb" }));

// Public list of successful contributions
router.get("/funding", async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const [total, rows, agg] = await Promise.all([
      db.funding.countDocuments({ paymentStatus: "paid" }),
      db.funding.find({ paymentStatus: "paid" }).sort({ fundedAt: -1 }).skip(skip).limit(limit).toArray(),
      db.funding.aggregate([{ $match: { paymentStatus: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
    ]);
    ok(res, { contributions: rows.map((r) => ({ _id: r._id, contributorName: r.contributorName, amount: r.amount, currency: r.currency, fundedAt: r.fundedAt, createdAt: r.createdAt })), total, page, limit, pages: Math.max(1, Math.ceil(total / limit)), totalFunding: agg[0]?.total || 0 });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch funding records."); }
});

// Create checkout session (amount validated server-side)
router.post("/funding/create-checkout-session", verifyToken, requireActive, async (req, res) => {
  try {
    if (!stripe) return errorResponse(res, 503, "Stripe is not configured on the server.");
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount < 1 || amount > 10000 || !Number.isInteger(amount)) return errorResponse(res, 400, "Amount must be a whole number between 1 and 10000 USD.");
    const origin = clientOrigin();
    // Keep the user inside the dashboard funding layout if checkout started there.
    const returnTo = req.body?.returnTo === "/dashboard/funding" ? "/dashboard/funding" : "/funding";
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [{ price_data: { currency: "usd", unit_amount: amount * 100, product_data: { name: "RoktoSetu Contribution" } }, quantity: 1 }],
      customer_email: req.appUser.email,
      success_url: `${origin}${returnTo}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}${returnTo}?payment=cancelled`,
      metadata: { purpose: "funding", userEmail: req.appUser.email, userName: req.appUser.name || "", amount: String(amount) },
    });
    ok(res, { url: session.url, sessionId: session.id }, 201);
  } catch (e) { console.error("Funding checkout error:", e.message); errorResponse(res, 500, "Failed to create checkout session."); }
});

// Server-side verification after redirect (complement to webhook; idempotent)
router.post("/funding/verify-session", verifyToken, async (req, res) => {
  try {
    if (!stripe) return errorResponse(res, 503, "Stripe is not configured on the server.");
    const { sessionId } = req.body || {};
    if (!sessionId || typeof sessionId !== "string") return errorResponse(res, 400, "sessionId is required.");
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.metadata?.userEmail !== req.appUser.email || session.metadata?.purpose !== "funding") return errorResponse(res, 403, "Checkout session does not belong to this user.");
    if (session.payment_status !== "paid") return errorResponse(res, 400, "Payment is not completed yet.");
    const payment = await recordFromSession(session);
    ok(res, { message: "Contribution recorded successfully. Thank you!", payment });
  } catch (e) { console.error("Funding verify error:", e.message); errorResponse(res, 400, e.message || "Payment verification failed."); }
});

module.exports = router;
