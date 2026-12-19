require("./env");
const Stripe = require("stripe");

// Stripe client is created once per process. The secret key stays server-side.
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;
const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";

function clientOrigin() {
  return (process.env.CLIENT_ORIGIN || process.env.CLIENT_URL || "http://localhost:3000")
    .split(",")[0]
    .trim()
    .replace(/\/+$/, "");
}

module.exports = { stripe, stripeWebhookSecret, clientOrigin };
