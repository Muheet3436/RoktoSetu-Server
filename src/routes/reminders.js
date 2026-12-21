const express = require("express");
const { timingSafeEqual } = require("crypto");
const reminderService = require("../services/reminderService");

const router = express.Router();

function secretOk(req) {
  const expected = (process.env.CRON_SECRET || "").trim();
  if (!expected) return false;
  const provided = String(req.get("authorization") || "").replace(/^Bearer\s+/i, "") || String(req.get("x-cron-secret") || "");
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Scheduled entry point (Vercel Cron via the client proxy route, or any
// external scheduler). GET and POST both accepted; secret-gated; disabled
// (503) until CRON_SECRET is configured. Sends at most once per request
// per Dhaka date (reminderForDate dedupe in reminderService).
async function handler(req, res) {
  if (!(process.env.CRON_SECRET || "").trim()) {
    return res.status(503).json({ success: false, message: "Reminder cron is not configured (CRON_SECRET missing)." });
  }
  if (!secretOk(req)) {
    return res.status(401).json({ success: false, message: "Unauthorized." });
  }
  try {
    const summary = await reminderService.runDueReminders();
    return res.json({ success: true, ...summary });
  } catch (e) {
    console.error("[reminder] cron run failed:", e.message);
    return res.status(500).json({ success: false, message: "Reminder run failed." });
  }
}

router.get("/cron/donation-reminders", handler);
router.post("/cron/donation-reminders", handler);

module.exports = router;
