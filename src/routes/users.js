const express = require("express");
const db = require("../db");
const { verifyToken, verifyAdmin, requireActive } = require("../middleware");
const { isValidId, validText, errorResponse, ok, publicUser, publicDonor, BLOOD_GROUPS, parsePagination } = require("../utils");
const { ObjectId } = require("mongodb");

const router = express.Router();

// Current user
router.get("/me", verifyToken, async (req, res) => ok(res, { user: publicUser(req.appUser) }));

// Update own profile (email/role/status never accepted)
router.patch("/me", verifyToken, requireActive, async (req, res) => {
  try {
    const fields = {};
    for (const k of ["name", "image", "district", "upazila"]) {
      if (req.body[k] !== undefined) {
        if (k !== "image" && !validText(req.body[k])) return errorResponse(res, 400, `${k} cannot be empty.`);
        fields[k] = typeof req.body[k] === "string" ? req.body[k].trim() : "";
      }
    }
    if (req.body.bloodGroup !== undefined) {
      if (!BLOOD_GROUPS.includes(req.body.bloodGroup)) return errorResponse(res, 400, "Invalid blood group.");
      fields.bloodGroup = req.body.bloodGroup;
    }
    if (!Object.keys(fields).length) return errorResponse(res, 400, "No valid profile fields provided.");
    await db.updateUserEverywhere(req.appUser.email, fields);
    const fresh = await db.users.findOne({ email: req.appUser.email });
    ok(res, { message: "Profile updated successfully.", user: publicUser(fresh) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to update profile."); }
});

// Donor search — active donors only (any authenticated user)
router.get("/donors/search", verifyToken, async (req, res) => {
  try {
    const q = {};
    if (req.query.bloodGroup) {
      if (!BLOOD_GROUPS.includes(req.query.bloodGroup)) return errorResponse(res, 400, "Invalid blood group.");
      q.bloodGroup = req.query.bloodGroup;
    }
    if (req.query.district) q.district = req.query.district;
    if (req.query.upazila) q.upazila = req.query.upazila;
    const donors = await db.users.find({ ...q, role: "donor", status: { $ne: "blocked" }, isDisabled: { $ne: true } })
      .project({ password: 0, accounts: 0 }).sort({ name: 1 }).limit(100).toArray();
    ok(res, { donors: donors.map(publicDonor), total: donors.length });
  } catch (e) { console.error(e); errorResponse(res, 500, "Donor search failed."); }
});

// ---- Admin: user management ----
router.get("/admin/users", verifyAdmin, async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.role) filter.role = req.query.role;
    if (req.query.status) filter.status = req.query.status;
    const [total, users] = await Promise.all([
      db.users.countDocuments(filter),
      db.users.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    ]);
    ok(res, { users: users.map(publicUser), total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch users."); }
});

async function adminUserAction(req, res, apply) {
  try {
    if (!isValidId(req.params.id)) return errorResponse(res, 400, "Invalid user ID.");
    const target = await db.users.findOne({ _id: new ObjectId(req.params.id) });
    if (!target) return errorResponse(res, 404, "User not found.");
    if (target.email === req.appUser.email) return errorResponse(res, 400, "You cannot perform this action on your own account.");
    const fields = apply(target);
    if (fields.error) return errorResponse(res, 400, fields.error);
    await db.updateUserEverywhere(target.email, fields);
    const fresh = await db.users.findOne({ _id: target._id });
    ok(res, { message: "User updated successfully.", user: publicUser(fresh) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to update user."); }
}

router.post("/admin/users/:id/block", verifyAdmin, (req, res) => adminUserAction(req, res, () => ({ status: "blocked", isDisabled: true })));
router.post("/admin/users/:id/unblock", verifyAdmin, (req, res) => adminUserAction(req, res, () => ({ status: "active", isDisabled: false })));
router.post("/admin/users/:id/promote", verifyAdmin, (req, res) => adminUserAction(req, res, (t) => {
  const role = req.body?.role;
  if (role === "volunteer" && t.role === "donor") return { role: "volunteer" };
  if (role === "admin" && ["donor", "volunteer"].includes(t.role)) return { role: "admin" };
  return { error: "Invalid role promotion. Donor can become volunteer; donor/volunteer can become admin." };
}));

// Public stats for homepage
router.get("/public/stats", async (req, res) => {
  try {
    const [donors, requests, pending, fundingAgg] = await Promise.all([
      db.users.countDocuments({ role: "donor", status: { $ne: "blocked" } }),
      db.requests.countDocuments({}),
      db.requests.countDocuments({ status: "pending" }),
      db.funding.aggregate([{ $match: { paymentStatus: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
    ]);
    ok(res, { stats: { totalDonors: donors, totalRequests: requests, pendingRequests: pending, totalFunding: fundingAgg[0]?.total || 0 } });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch stats."); }
});

module.exports = router;
