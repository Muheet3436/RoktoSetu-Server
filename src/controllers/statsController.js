const { ok, sendError } = require("../utils");
const statsService = require("../services/statsService");

// Dashboard statistics (role-aware aggregates).
async function dashboard(req, res) {
  try {
    const stats = await statsService.dashboardStats(req.appUser);
    ok(res, { stats });
  } catch (e) {
    sendError(res, e, "Failed to fetch dashboard statistics.");
  }
}

// Public stats for homepage.
async function publicStats(req, res) {
  try {
    const stats = await statsService.publicStats();
    ok(res, { stats });
  } catch (e) {
    sendError(res, e, "Failed to fetch stats.");
  }
}

module.exports = { dashboard, publicStats };
