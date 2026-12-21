const donationModel = require("../models/donationModel");
const userModel = require("../models/userModel");

// Donation-day email reminders (Resend REST API — no SDK dependency).
// Scheduling is external (Vercel Cron daily 02:00 UTC = 08:00 Asia/Dhaka
// hits GET /api/cron/donation-reminders; see client vercel.json + proxy
// route). No long-running timer lives in this process, so it stays
// compatible with serverless/paused hosting.
//
// Privacy: emails contain only the donor's first name, the scheduled date
// and time, and a link to My Accepted Donations — never patient names,
// hospital details beyond what the donor already sees, or phone numbers.
//
// Eligibility (all enforced here, server-side):
//  - status === "inprogress" and an assigned donorEmail exists
//  - donationDate (stored YYYY-MM-DD Dhaka wall date) === today in Dhaka
//  - donor's BetterAuth record has emailVerified === true
//    (Google accounts are verified by the provider; note this app currently
//    has no Google provider and email sign-ups start unverified, so in
//    practice few/no recipients qualify until verification is enabled)
//  - not already reminded for that date (reminderForDate dedupe, persisted)
//
// When RESEND_API_KEY / REMINDER_FROM_EMAIL are unset the service runs in
// dry-run mode: it reports who WOULD be emailed but marks nothing sent, so
// configuring the keys later still delivers that day's reminders on the
// next cron run (or via the accept-time catch-up below).

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

function dhakaToday(nowMs = Date.now()) {
  const d = new Date(nowMs + DHAKA_OFFSET_MS);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

function isEmailConfigured() {
  return Boolean((process.env.RESEND_API_KEY || "").trim() && (process.env.REMINDER_FROM_EMAIL || "").trim());
}

function appLink() {
  const origin = (process.env.CLIENT_ORIGIN || "http://localhost:3000").split(",")[0].trim().replace(/\/+$/, "");
  return `${origin}/dashboard/my-accepted-donations`;
}

function reminderEmail(request, donorName) {
  const firstName = String(donorName || "").trim().split(/\s+/)[0] || "there";
  const link = appLink();
  const subject = "Reminder: Your blood donation is scheduled for today";
  const text = [
    `Hi ${firstName},`,
    "",
    `This is a gentle reminder that you are scheduled to donate blood today, ${request.donationDate} at ${request.donationTime || ""} (Asia/Dhaka).`,
    "",
    `Please arrive on time and follow the donation centre's guidance. You can view and manage this donation here:`,
    link,
    "",
    "If anything has changed, please update the request status from My Accepted Donations.",
    "",
    "— RoktoSetu",
  ].join("\n");
  const html = `<div style="font-family:Arial,sans-serif;color:#202938;max-width:560px">`
    + `<h2 style="color:#172B45">Hi ${firstName},</h2>`
    + `<p>This is a gentle reminder that you are scheduled to donate blood <strong>today, ${request.donationDate} at ${request.donationTime || ""}</strong> (Asia/Dhaka).</p>`
    + `<p><a href="${link}" style="display:inline-block;background:#8D263D;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Open My Accepted Donations</a></p>`
    + `<p>If anything has changed, please update the request status from that page.</p>`
    + `<p style="color:#596579">— RoktoSetu</p></div>`;
  return { subject, text, html };
}

async function sendEmail(to, { subject, text, html }) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${(process.env.RESEND_API_KEY || "").trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: (process.env.REMINDER_FROM_EMAIL || "").trim(), to: [to], subject, text, html }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Resend responded ${res.status}: ${detail.slice(0, 200)}`);
  }
  return res.json().catch(() => ({}));
}

// Send (or dry-run) the reminder for ONE already-fetched inprogress request.
// Returns "sent" | "dry-run" | "skipped-unverified" | "skipped-no-donor".
async function sendReminderForRequest(request, { nowMs = Date.now() } = {}) {
  if (!request?.donorEmail) return "skipped-no-donor";
  const today = dhakaToday(nowMs);
  if (request.reminderForDate === today && request.reminderSentAt) return "skipped-duplicate";
  const donor = await userModel.findBaUserByEmail(request.donorEmail);
  if (!donor || donor.emailVerified !== true) return "skipped-unverified";
  if (!isEmailConfigured()) return "dry-run";
  await sendEmail(request.donorEmail, reminderEmail(request, donor.name));
  await donationModel.updateById(request._id, {
    reminderSentAt: new Date(nowMs),
    reminderForDate: today,
    updatedAt: new Date(nowMs),
  });
  return "sent";
}

// Daily cron entry point: every due inprogress donation for today (Dhaka).
async function runDueReminders({ nowMs = Date.now() } = {}) {
  const today = dhakaToday(nowMs);
  const candidates = await donationModel.findMany(
    { status: "inprogress", donationDate: today, donorEmail: { $nin: ["", null] }, reminderForDate: { $ne: today } },
    { sort: { donationTime: 1 }, limit: 500 }
  );
  const summary = { date: today, dryRun: !isEmailConfigured(), candidates: candidates.length, sent: 0, dryRunWouldSend: 0, skippedUnverified: 0, skippedNoDonor: 0, failed: 0 };
  for (const request of candidates) {
    try {
      const outcome = await sendReminderForRequest(request, { nowMs });
      if (outcome === "sent") summary.sent += 1;
      else if (outcome === "dry-run") summary.dryRunWouldSend += 1;
      else if (outcome === "skipped-unverified") summary.skippedUnverified += 1;
      else if (outcome === "skipped-no-donor") summary.skippedNoDonor += 1;
    } catch (e) {
      summary.failed += 1;
      console.error(`[reminder] failed for request ${request._id}: ${e.message}`);
    }
  }
  return summary;
}

// Catch-up: a donation accepted later on its scheduled day (after the 8 AM
// cron) still gets exactly one reminder, sent at acceptance time.
async function maybeSendOnAccept(updatedRequest) {
  try {
    if (!updatedRequest || updatedRequest.status !== "inprogress") return;
    if (updatedRequest.donationDate !== dhakaToday()) return;
    await sendReminderForRequest(updatedRequest);
  } catch (e) {
    console.error(`[reminder] accept catch-up failed for request ${updatedRequest?._id}: ${e.message}`);
  }
}

module.exports = { dhakaToday, isEmailConfigured, sendReminderForRequest, runDueReminders, maybeSendOnAccept };
