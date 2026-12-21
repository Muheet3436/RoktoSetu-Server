require("dotenv").config();

const PORT = process.env.PORT || 5000;

// BetterAuth mints JWTs at this origin; the Express API verifies them against
// the same origin's JWKS endpoint. Keep the same normalization as before.
const authBaseUrl = (process.env.BETTER_AUTH_URL || "http://localhost:3000")
  .trim()
  .replace(/\/+$/, "")
  .replace(/\/api\/auth$/, "");

const allowedOrigins = [...new Set([
  "http://localhost:3000",
  ...(process.env.CLIENT_ORIGIN || process.env.CLIENT_URL || "").split(",").map((o) => o.trim()).filter(Boolean),
])];

function warnMissingEnv() {
  for (const key of ["STRIPE_SECRET_KEY", "IMGBB_API_KEY", "CLIENT_ORIGIN", "BETTER_AUTH_URL"]) {
    if (!process.env[key]) console.warn(`Warning: ${key} is not set; related features may be unavailable.`);
  }
  if (!process.env.GEMINI_API_KEY) {
    console.warn("Warning: GEMINI_API_KEY is not set; the chatbot will use its curated FAQ fallback.");
  } else if (!process.env.GEMINI_AI_MODEL) {
    console.warn("Warning: GEMINI_AI_MODEL is not set; the chatbot will use its curated FAQ fallback.");
  }
}

module.exports = { PORT, authBaseUrl, allowedOrigins, warnMissingEnv };
