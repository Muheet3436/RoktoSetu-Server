const { ok, sendError, errorResponse, parsePagination } = require("../utils");
const { ApiError } = require("../utils");
const fundingService = require("../services/fundingService");

// Webhook FIRST with raw body (mounted before express.json).
async function webhook(req, res) {
  try {
    await fundingService.handleWebhook(req.body, req.headers["stripe-signature"]);
    res.json({ received: true });
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(res, e.status, e.message);
    console.error("Funding webhook error:", e.message);
    return errorResponse(res, 500, "Webhook processing failed.");
  }
}

// Public list of successful contributions.
async function list(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { contributions, total, totalFunding, totals } = await fundingService.listContributions({ skip, limit });
    ok(res, {
      contributions: contributions.map((r) => ({ _id: r._id, contributorName: r.contributorName, amount: r.amount, currency: r.currency, fundedAt: r.fundedAt, createdAt: r.createdAt })),
      total, page, limit, pages: Math.max(1, Math.ceil(total / limit)), totalFunding, totals,
    });
  } catch (e) {
    sendError(res, e, "Failed to fetch funding records.");
  }
}

// Create checkout session (amount validated server-side).
async function createCheckout(req, res) {
  try {
    const { url, sessionId } = await fundingService.createCheckout(req.appUser, req.body || {});
    ok(res, { url, sessionId }, 201);
  } catch (e) {
    sendError(res, e, "Failed to create checkout session.");
  }
}

// Server-side verification after redirect (complement to webhook; idempotent).
async function verify(req, res) {
  try {
    const payment = await fundingService.verifySession(req.appUser, req.body || {});
    ok(res, { message: "Contribution recorded successfully. Thank you!", payment });
  } catch (e) {
    if (e instanceof ApiError) return errorResponse(res, e.status, e.message);
    console.error("Funding verify error:", e.message);
    return errorResponse(res, 400, e.message || "Payment verification failed.");
  }
}

module.exports = { webhook, list, createCheckout, verify };
