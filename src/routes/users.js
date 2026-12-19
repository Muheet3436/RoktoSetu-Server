const express = require("express");
const db = require("../db");
const { verifyToken, verifyTokenAllowBlocked, verifyAdmin, requireActive, optionalAuth } = require("../middleware");
const { isValidId, textWithin, errorResponse, ok, publicUser, publicDonor, BLOOD_GROUPS, VALID_ROLES, VALID_USER_STATUSES, parsePagination } = require("../utils");
const { ObjectId } = require("mongodb");

const router = express.Router();

// Current user — readable even when blocked so the UI can show the blocked state.
router.get("/me", verifyTokenAllowBlocked, async (req, res) => ok(res, { user: publicUser(req.appUser) }));

// Update own profile (email/role/status never accepted)
router.patch("/me", verifyToken, requireActive, async (req, res) => {
  try {
    const body = req.body || {};
    const fields = {};
    if (body.name !== undefined) {
      if (!textWithin(body.name, 100)) return errorResponse(res, 400, "Name is required and must be at most 100 characters.");
      fields.name = body.name.trim();
    }
    if (body.image !== undefined) {
      if (typeof body.image !== "string") return errorResponse(res, 400, "Invalid image URL.");
      const image = body.image.trim();
      if (image && (image.length > 600 || !/^https?:\/\//i.test(image))) return errorResponse(res, 400, "Image must be a valid http(s) URL.");
      fields.image = image;
    }
    for (const k of ["district", "upazila"]) {
      if (body[k] !== undefined) {
        if (typeof body[k] !== "string" || body[k].trim().length > 80) return errorResponse(res, 400, `Invalid ${k}.`);
        fields[k] = body[k].trim();
      }
    }
    if (body.bloodGroup !== undefined) {
      if (body.bloodGroup !== "" && !BLOOD_GROUPS.includes(body.bloodGroup)) return errorResponse(res, 400, "Invalid blood group.");
      fields.bloodGroup = body.bloodGroup;
    }
    if (!Object.keys(fields).length) return errorResponse(res, 400, "No valid profile fields provided.");
    await db.updateUserEverywhere(req.appUser.email, fields);
    const fresh = await db.users.findOne({ email: req.appUser.email });
    ok(res, { message: "Profile updated successfully.", user: publicUser(fresh) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to update profile."); }
});

// Public donor search — active, eligible donors only. Contact email is shown
// only to authenticated viewers; anonymous callers get name/group/location.
router.get("/donors/search", optionalAuth, async (req, res) => {
  try {
    const q = { role: "donor", status: { $ne: "blocked" }, isDisabled: { $ne: true }, bloodGroup: { $in: BLOOD_GROUPS } };
    if (req.query.bloodGroup) {
      if (!BLOOD_GROUPS.includes(req.query.bloodGroup)) return errorResponse(res, 400, "Invalid blood group.");
      q.bloodGroup = req.query.bloodGroup;
    }
    if (typeof req.query.district === "string" && req.query.district.trim()) q.district = req.query.district.trim().slice(0, 80);
    if (typeof req.query.upazila === "string" && req.query.upazila.trim()) q.upazila = req.query.upazila.trim().slice(0, 80);
    const donors = await db.users.find(q).sort({ name: 1 }).limit(100).toArray();
    const authenticated = Boolean(req.appUser);
    ok(res, { donors: donors.map((d) => publicDonor(d, { includeEmail: authenticated })), total: donors.length, authenticated });
  } catch (e) { console.error(e); errorResponse(res, 500, "Donor search failed."); }
});

// ---- Admin: user management ----
router.get("/admin/users", verifyAdmin, async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.role) {
      if (!VALID_ROLES.includes(req.query.role)) return errorResponse(res, 400, "Invalid role filter.");
      filter.role = req.query.role;
    }
    if (req.query.status) {
      if (!VALID_USER_STATUSES.includes(req.query.status)) return errorResponse(res, 400, "Invalid status filter.");
      filter.status = req.query.status;
    }
    const [total, users] = await Promise.all([
      db.users.countDocuments(filter),
      db.users.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    ]);
    ok(res, { users: users.map(publicUser), total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch users."); }
});

async function adminUserAction(req, res, apply, message) {
  try {
    if (!isValidId(req.params.id)) return errorResponse(res, 400, "Invalid user ID.");
    const target = await db.users.findOne({ _id: new ObjectId(req.params.id) });
    if (!target) return errorResponse(res, 404, "User not found.");
    if (target.email === req.appUser.email) return errorResponse(res, 400, "You cannot perform this action on your own account.");
    const fields = apply(target);
    if (fields.error) return errorResponse(res, 400, fields.error);
    await db.updateUserEverywhere(target.email, fields);
    // Blocking immediately terminates the user's BetterAuth sessions.
    if (fields.status === "blocked") {
      await db.db.collection("session").deleteMany({ userId: { $in: [target._id, String(target._id)] } });
    }
    const fresh = await db.users.findOne({ _id: target._id });
    ok(res, { message: message || "User updated successfully.", user: publicUser(fresh) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to update user."); }
}

router.post("/admin/users/:id/block", verifyAdmin, (req, res) => adminUserAction(
  req, res, () => ({ status: "blocked", isDisabled: true }), "User blocked successfully."
));
router.post("/admin/users/:id/unblock", verifyAdmin, (req, res) => adminUserAction(
  req, res, () => ({ status: "active", isDisabled: false }), "User unblocked successfully."
));
router.post("/admin/users/:id/promote", verifyAdmin, (req, res) => adminUserAction(req, res, (t) => {
  const role = req.body?.role;
  if (t.status === "blocked") return { error: "Unblock this user before changing their role." };
  if (role === "volunteer" && t.role === "donor") return { role: "volunteer" };
  if (role === "admin" && ["donor", "volunteer"].includes(t.role)) return { role: "admin" };
  return { error: "Invalid role promotion. Donor can become volunteer; donor/volunteer can become admin." };
}, "User role updated successfully."));

// Public stats for homepage
router.get("/public/stats", async (req, res) => {
  try {
    const [donors, requests, pending, fundingAgg] = await Promise.all([
      db.users.countDocuments({ role: "donor", status: { $ne: "blocked" }, isDisabled: { $ne: true } }),
      db.requests.countDocuments({}),
      db.requests.countDocuments({ status: "pending" }),
      db.funding.aggregate([{ $match: { paymentStatus: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
    ]);
    ok(res, { stats: { totalDonors: donors, totalRequests: requests, pendingRequests: pending, totalFunding: fundingAgg[0]?.total || 0 } });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch stats."); }
});

module.exports = router;
