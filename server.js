require("dotenv").config();

for (const key of ["STRIPE_SECRET_KEY", "IMGBB_API_KEY", "CLIENT_ORIGIN", "BETTER_AUTH_URL"]) {
  if (!process.env[key]) console.warn(`Warning: ${key} is not set; related features may be unavailable.`);
}
if (!process.env.GEMINI_API_KEY && !process.env.OPENAI_API_KEY) console.warn("Warning: neither GEMINI_API_KEY nor OPENAI_API_KEY is set; the chatbot will use its curated FAQ fallback.");
const express = require("express");
const cors = require("cors");
const db = require("./src/db");

const app = express();
const PORT = process.env.PORT || 5000;
const allowedOrigins = [...new Set([
  "http://localhost:3000",
  ...(process.env.CLIENT_ORIGIN || process.env.CLIENT_URL || "").split(",").map((o) => o.trim()).filter(Boolean),
])];

const corsOptions = {
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};
app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

// Funding router first: its webhook route uses a raw body parser before JSON parsing.
app.use("/api", require("./src/routes/funding"));
app.use(express.json({ limit: "1mb" }));
app.use("/api", require("./src/routes/donations"));
app.use("/api", require("./src/routes/users"));
app.use("/api", require("./src/routes/upload"));
app.use("/api", require("./src/routes/chat"));

app.get("/", (req, res) => res.send("RoktoSetu API — Connecting Lives. Inspiring Hope."));
app.get("/api/health", (req, res) => res.json({ success: true, message: "RoktoSetu Server is Running" }));

app.use((req, res) => res.status(404).json({ success: false, message: "API route not found." }));
app.use((error, req, res, next) => {
  console.error("Server error:", error);
  if (res.headersSent) return next(error);
  res.status(500).json({ success: false, message: "Internal server error." });
});

db.connectDB()
  .then(() => {
    const httpServer = app.listen(PORT, () => console.log(`RoktoSetu Server running at http://localhost:${PORT}`));
    const shutdown = (signal) => {
      console.log(`${signal} received, shutting down...`);
      httpServer.close(async () => {
        try { await db.client.close(); } catch { /* already closed */ }
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 10000).unref();
    };
    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  })
  .catch((error) => { console.error("Server startup failed:", error); process.exit(1); });
