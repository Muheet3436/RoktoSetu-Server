const express = require("express");
const db = require("../db");
const { verifyToken, requireActive } = require("../middleware");
const { isValidId, errorResponse, ok, parsePagination, validateDonationBody, publicRequestSummary, BLOOD_GROUPS, DONATION_STATUSES } = require("../utils");
const { ObjectId } = require("mongodb");

const router = express.Router();
const pub = (r) => r && { ...r, _id: String(r._id) };

// Featured pending requests for homepage (limited public fields)
router.get("/public/requests/featured", async (req, res) => {
  try {
    const rows = await db.requests.find({ status: "pending" }).sort({ createdAt: -1 }).limit(6).toArray();
    ok(res, { requests: rows.map(publicRequestSummary) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch requests."); }
});

// Public pending donation requests list (pending only; no private requester data)
router.get("/public/requests", async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { status: "pending" };
    if (req.query.bloodGroup) {
      if (!BLOOD_GROUPS.includes(req.query.bloodGroup)) return errorResponse(res, 400, "Invalid blood group.");
      filter.bloodGroup = req.query.bloodGroup;
    }
    const [total, rows] = await Promise.all([
      db.requests.countDocuments(filter),
      db.requests.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    ]);
    ok(res, {
      requests: rows.map(publicRequestSummary),
      total, page, limit, pages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch donation requests."); }
});

// Contact form
router.post("/contact", async (req, res) => {
  try {
    const { name, email, message } = req.body || {};
    if (!name?.trim() || !email?.trim() || !message?.trim()) return errorResponse(res, 400, "Name, email and message are required.");
    if (name.trim().length > 120 || email.trim().length > 200 || message.trim().length > 3000) return errorResponse(res, 400, "Input is too long.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return errorResponse(res, 400, "Invalid email address.");
    await db.contacts.insertOne({ name: name.trim(), email: email.trim(), message: message.trim(), createdAt: new Date() });
    ok(res, { message: "Message sent successfully. We will get back to you soon." }, 201);
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to send message."); }
});

// Create (active authenticated users only; status forced pending)
router.post("/donation-requests", verifyToken, requireActive, async (req, res) => {
  try {
    const { value, error } = validateDonationBody(req.body || {});
    if (error) return errorResponse(res, 400, error);

    // Duplicate protection: same requester + recipient + hospital + slot already open.
    const duplicate = await db.requests.findOne({
      requesterEmail: req.appUser.email,
      recipientName: value.recipientName,
      hospitalName: value.hospitalName,
      donationDate: value.donationDate,
      donationTime: value.donationTime,
      status: { $in: ["pending", "inprogress"] },
    });
    if (duplicate) return errorResponse(res, 409, "You already have an open request for this recipient, hospital and time.");

    const doc = {
      ...value, status: "pending",
      requesterName: req.appUser.name || "", requesterEmail: req.appUser.email,
      donorName: "", donorEmail: "", createdAt: new Date(), updatedAt: new Date(),
    };
    const r = await db.requests.insertOne(doc);
    ok(res, { message: "Donation request created successfully.", request: pub({ ...doc, _id: r.insertedId }) }, 201);
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to create donation request."); }
});

// My requests (donor) with pagination + status filter
router.get("/donation-requests/mine", verifyToken, async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { requesterEmail: req.appUser.email };
    if (req.query.status && DONATION_STATUSES.includes(req.query.status)) filter.status = req.query.status;
    const [total, requests] = await Promise.all([
      db.requests.countDocuments(filter),
      db.requests.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    ]);
    ok(res, { requests: requests.map(pub), total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch your requests."); }
});

// Recent 3 own requests (dashboard home)
router.get("/donation-requests/mine/recent", verifyToken, async (req, res) => {
  try {
    const requests = await db.requests.find({ requesterEmail: req.appUser.email }).sort({ createdAt: -1 }).limit(3).toArray();
    ok(res, { requests: requests.map(pub) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch recent requests."); }
});

// All requests — admin/volunteer manage; donors only see pending public requests
router.get("/donation-requests", verifyToken, async (req, res) => {
  try {
    const isManager = ["admin", "volunteer"].includes(req.appUser.role);
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (!isManager) filter.status = "pending";
    if (req.query.status && DONATION_STATUSES.includes(req.query.status)) {
      if (!isManager && req.query.status !== "pending") return errorResponse(res, 403, "Donors can view pending donation requests only.");
      filter.status = req.query.status;
    }
    if (req.query.bloodGroup) {
      if (!BLOOD_GROUPS.includes(req.query.bloodGroup)) return errorResponse(res, 400, "Invalid blood group.");
      filter.bloodGroup = req.query.bloodGroup;
    }
    const [total, requests] = await Promise.all([
      db.requests.countDocuments(filter),
      db.requests.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    ]);
    ok(res, { requests: requests.map(pub), total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch donation requests."); }
});

// Dashboard statistics (role-aware aggregates)
router.get("/dashboard/stats", verifyToken, async (req, res) => {
  try {
    const [
      totalUsers, totalDonors, activeDonors, blockedUsers,
      totalRequests, pending, inprogress, done, canceled,
      fundingAgg, fundingCount, byStatus, mine, myByStatusAgg,
    ] = await Promise.all([
      db.users.countDocuments({}),
      db.users.countDocuments({ role: "donor" }),
      db.users.countDocuments({ role: "donor", status: "active", isDisabled: { $ne: true } }),
      db.users.countDocuments({ status: "blocked" }),
      db.requests.countDocuments({}),
      db.requests.countDocuments({ status: "pending" }),
      db.requests.countDocuments({ status: "inprogress" }),
      db.requests.countDocuments({ status: "done" }),
      db.requests.countDocuments({ status: "canceled" }),
      db.funding.aggregate([{ $match: { paymentStatus: "paid" } }, { $group: { _id: null, total: { $sum: "$amount" } } }]).toArray(),
      db.funding.countDocuments({ paymentStatus: "paid" }),
      db.requests.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
      db.requests.countDocuments({ requesterEmail: req.appUser.email }),
      db.requests.aggregate([
        { $match: { requesterEmail: req.appUser.email } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]).toArray(),
    ]);
    const myByStatus = { pending: 0, inprogress: 0, done: 0, canceled: 0 };
    for (const row of myByStatusAgg) if (row._id in myByStatus) myByStatus[row._id] = row.count;
    ok(res, {
      stats: {
        totalUsers, totalDonors, activeDonors, blockedUsers, totalRequests,
        totalFunding: fundingAgg[0]?.total || 0, fundingCount,
        pending, inprogress, done, canceled, myRequests: mine, myByStatus, byStatus,
      },
    });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch dashboard statistics."); }
});

// Detail (private): owner, assigned donor, admin, volunteer, or pending request for authenticated donors
router.get("/donation-requests/:id", verifyToken, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return errorResponse(res, 400, "Invalid request ID.");
    const r = await db.requests.findOne({ _id: new ObjectId(req.params.id) });
    if (!r) return errorResponse(res, 404, "Donation request not found.");
    const u = req.appUser;
    const allowed = u.role === "admin" || u.role === "volunteer" || r.requesterEmail === u.email || r.donorEmail === u.email || r.status === "pending";
    if (!allowed) return errorResponse(res, 403, "Access denied.");
    ok(res, { request: pub(r) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to fetch donation request."); }
});

// Update (owner edits; admin edits any; volunteer NEVER edits content)
router.put("/donation-requests/:id", verifyToken, requireActive, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return errorResponse(res, 400, "Invalid request ID.");
    const r = await db.requests.findOne({ _id: new ObjectId(req.params.id) });
    if (!r) return errorResponse(res, 404, "Donation request not found.");
    const u = req.appUser;
    if (!(u.role === "admin" || r.requesterEmail === u.email)) return errorResponse(res, 403, "Only the request owner or an admin can edit this request.");
    const { value, error } = validateDonationBody(req.body || {}, { partial: true });
    if (error) return errorResponse(res, 400, error);
    if (!Object.keys(value).length) return errorResponse(res, 400, "No valid fields provided.");
    // status/donor/requester fields are never mass-assignable here
    await db.requests.updateOne({ _id: r._id }, { $set: { ...value, updatedAt: new Date() } });
    ok(res, { message: "Donation request updated successfully.", request: pub(await db.requests.findOne({ _id: r._id })) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to update donation request."); }
});

// Delete (owner or admin only; volunteers cannot delete)
router.delete("/donation-requests/:id", verifyToken, requireActive, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return errorResponse(res, 400, "Invalid request ID.");
    const r = await db.requests.findOne({ _id: new ObjectId(req.params.id) });
    if (!r) return errorResponse(res, 404, "Donation request not found.");
    const u = req.appUser;
    if (!(u.role === "admin" || r.requesterEmail === u.email)) return errorResponse(res, 403, "Only the request owner or an admin can delete this request.");
    await db.requests.deleteOne({ _id: r._id });
    ok(res, { message: "Donation request deleted successfully." });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to delete donation request."); }
});

// Accept donation — atomic pending -> inprogress (prevents duplicate/conflicting donations)
router.post("/donation-requests/:id/accept", verifyToken, requireActive, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return errorResponse(res, 400, "Invalid request ID.");
    if (req.appUser.role !== "donor") return errorResponse(res, 403, "Only donors can accept a donation request.");
    const id = new ObjectId(req.params.id);
    const existing = await db.requests.findOne({ _id: id });
    if (!existing) return errorResponse(res, 404, "Donation request not found.");
    if (existing.requesterEmail === req.appUser.email) return errorResponse(res, 403, "You cannot accept your own donation request.");
    if (existing.status !== "pending") return errorResponse(res, 409, "This request has already been accepted or is no longer pending.");
    // Atomic guard: only one donor can win the pending -> inprogress transition.
    const updated = await db.requests.findOneAndUpdate(
      { _id: id, status: "pending" },
      { $set: { status: "inprogress", donorName: req.appUser.name || "", donorEmail: req.appUser.email, acceptedAt: new Date(), updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!updated) return errorResponse(res, 409, "This request has already been accepted or is no longer pending.");
    ok(res, { message: "Thank you! You have accepted this donation request.", request: pub(updated) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to accept donation request."); }
});

// Status update: inprogress -> done/canceled only. Allowed: owner, assigned donor, admin, volunteer.
router.patch("/donation-requests/:id/status", verifyToken, requireActive, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) return errorResponse(res, 400, "Invalid request ID.");
    const { status } = req.body || {};
    if (!["done", "canceled"].includes(status)) return errorResponse(res, 400, "Status must be done or canceled.");
    const r = await db.requests.findOne({ _id: new ObjectId(req.params.id) });
    if (!r) return errorResponse(res, 404, "Donation request not found.");
    const u = req.appUser;
    const allowed = u.role === "admin" || u.role === "volunteer" || r.requesterEmail === u.email || r.donorEmail === u.email;
    if (!allowed) return errorResponse(res, 403, "Access denied.");
    if (r.status !== "inprogress") return errorResponse(res, 409, "Only an inprogress request can be marked done or canceled.");
    const updated = await db.requests.findOneAndUpdate(
      { _id: r._id, status: "inprogress" },
      { $set: { status, completedAt: new Date(), updatedAt: new Date() } },
      { returnDocument: "after" }
    );
    if (!updated) return errorResponse(res, 409, "Only an inprogress request can be marked done or canceled.");
    ok(res, { message: `Request marked as ${status}.`, request: pub(updated) });
  } catch (e) { console.error(e); errorResponse(res, 500, "Failed to update status."); }
});

module.exports = router;
