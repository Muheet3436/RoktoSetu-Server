const { stripe, stripeWebhookSecret, clientOrigin } = require("../config/stripe");
const fundingModel = require("../models/fundingModel");
const userModel = require("../models/userModel");
const { validateCheckoutBody, validateVerifySessionBody } = require("../validators/fundingValidator");
const { ApiError } = require("../utils");

// Idempotently persist a paid Stripe Checkout session as a contribution.
async function recordFromSession(session) {
  const email = session.metadata?.userEmail;
  const amount = session.amount_total != null ? session.amount_total / 100 : Number(session.metadata?.amount || 0);
  const currency = (session.currency || "usd").toLowerCase();
  // Both legacy USD and current BDT sessions are recordable; the stored
  // amount/currency always come from the verified Stripe session itself.
  if (!email || !(amount > 0) || !["usd", "bdt"].includes(currency)) throw new Error("Invalid payment session.");
  if (session.amount_total != null && session.metadata?.amount) {
    const expectedMinor = Math.round(Number(session.metadata.amount) * 100);
    if (expectedMinor > 0 && session.amount_total !== expectedMinor) {
      throw new Error("Payment amount does not match the checkout amount.");
    }
  }
  const existing = await fundingModel.findBySessionId(session.id);
  if (existing) return existing;
  const user = await userModel.findAppUserByEmail(email);
  const doc = {
    contributorName: user?.name || session.metadata?.userName || email,
    contributorEmail: email, amount, currency, paymentStatus: "paid",
    transactionId: session.payment_intent || session.id, stripeSessionId: session.id,
    fundedAt: new Date(), createdAt: new Date(),
  };
  try {
    return await fundingModel.create(doc);
  } catch (e) {
    // Unique index on stripeSessionId: another webhook/verify won the race.
    if (e.code === 11000) return fundingModel.findBySessionId(session.id);
    throw e;
  }
}

async function listContributions({ skip, limit }) {
  const [total, rows, totals] = await Promise.all([
    fundingModel.countPaid(),
    fundingModel.findPaid({ sort: { fundedAt: -1 }, skip, limit }),
    fundingModel.totalsByCurrency(),
  ]);
  // totalFunding kept (USD legacy total) for older clients; `totals` is authoritative.
  return { contributions: rows, total, totalFunding: totals.usd, totals };
}

async function createCheckout(user, body) {
  if (!stripe) throw new ApiError(503, "Stripe is not configured on the server.");
  const { value, error } = validateCheckoutBody(body);
  if (error) throw new ApiError(400, error);
  const origin = clientOrigin();
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    // BDT charge: Stripe minor units are poisha (100 per taka), so
    // 500 BDT -> unit_amount 50000. No USD conversion anywhere in the flow.
    line_items: [{ price_data: { currency: "bdt", unit_amount: Math.round(value.amount) * 100, product_data: { name: "RoktoSetu Contribution" } }, quantity: 1 }],
    customer_email: user.email,
    success_url: `${origin}${value.returnTo}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}${value.returnTo}?payment=cancelled`,
    metadata: { purpose: "funding", userEmail: user.email, userName: user.name || "", amount: String(value.amount), currency: "bdt" },
  });
  return { url: session.url, sessionId: session.id };
}

// Server-side verification after redirect (complement to webhook; idempotent).
async function verifySession(user, body) {
  if (!stripe) throw new ApiError(503, "Stripe is not configured on the server.");
  const { value: sessionId, error } = validateVerifySessionBody(body);
  if (error) throw new ApiError(400, error);

  let session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch (e) {
    // Keep the provider message visible, as the API has always done (HTTP 400).
    throw new ApiError(400, e.message || "Payment verification failed.");
  }
  if (session.metadata?.userEmail !== user.email || session.metadata?.purpose !== "funding") {
    throw new ApiError(403, "Checkout session does not belong to this user.");
  }
  if (session.payment_status !== "paid") throw new ApiError(400, "Payment is not completed yet.");
  try {
    return await recordFromSession(session);
  } catch (e) {
    throw new ApiError(400, e.message || "Payment verification failed.");
  }
}

// Verify the Stripe signature and record completed funding checkouts.
async function handleWebhook(payload, signature) {
  if (!stripe || !stripeWebhookSecret) throw new ApiError(503, "Stripe webhook is not configured.");
  let event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, stripeWebhookSecret);
  } catch {
    throw new ApiError(400, "Webhook signature verification failed.");
  }
  if (event.type === "checkout.session.completed") {
    const session = await stripe.checkout.sessions.retrieve(event.data.object.id);
    if (session.payment_status === "paid" && session.metadata?.purpose === "funding") {
      await recordFromSession(session);
    }
  }
}

module.exports = { listContributions, createCheckout, verifySession, handleWebhook };
