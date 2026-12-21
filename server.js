const { PORT, allowedOrigins, warnMissingEnv } = require("./src/config/env");

warnMissingEnv();

const express = require("express");
const cors = require("cors");
const db = require("./src/config/db");
const { notFound, errorHandler } = require("./src/middlewares/errorHandler");

const app = express();

const corsOptions = {
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.includes(origin)),
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};
app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

// Lazily establish the Mongo connection exactly once per process. On
// long-running hosts (Render: `node server.js`) startup also awaits it
// below; on Vercel serverless the exported app connects on first request
// and reuses the warm connection/module afterwards.
let dbReady = null;
const ensureDb = () => {
  if (!dbReady) {
    dbReady = db.connectDB().catch((error) => { dbReady = null; throw error; });
  }
  return dbReady;
};
app.use((req, res, next) => { ensureDb().then(() => next(), next); });

// Funding router first: its webhook route uses a raw body parser before JSON parsing.
app.use("/api", require("./src/routes/funding"));
app.use(express.json({ limit: "1mb" }));
app.use("/api", require("./src/routes/donations"));
app.use("/api", require("./src/routes/users"));
app.use("/api", require("./src/routes/stats"));
app.use("/api", require("./src/routes/contact"));
app.use("/api", require("./src/routes/upload"));
app.use("/api", require("./src/routes/chat"));
app.use("/api", require("./src/routes/reminders"));

app.get("/", (req, res) => res.send("RoktoSetu API — Connecting Lives. Inspiring Hope."));
app.get("/api/health", (req, res) => res.json({ success: true, message: "RoktoSetu Server is Running" }));

app.use(notFound);
app.use(errorHandler);

// Dual-mode entry: `node server.js` (Render/local) listens as before.
// Imported as a module (Vercel serverless via vercel.json rewrites), only
// the Express app is exported — no listen() call.
if (require.main === module) {
  ensureDb()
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
}

module.exports = app;
