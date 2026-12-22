const donationModel = require("../models/donationModel");
const userModel = require("../models/userModel");
const { isValidId } = require("../validators/common");
const {
  validateDonationBody, validateDonationUpdateBody, validateStatusUpdate, validateBloodGroupFilter,
} = require("../validators/donationValidator");
const { ApiError, DONATION_STATUSES } = require("../utils");

const isManager = (user) => ["admin", "volunteer"].includes(user.role);

const VALID_ROLES = ["donor", "volunteer", "admin"];

// The requester's ACTUAL role from the database (never client-supplied).
// App profiles (`users`) are authoritative, but legacy accounts may only
// have a role on their BetterAuth record (`user`) — fall back to that so
// donor detection does not silently fail for them.
async function resolveUserRole(email) {
  if (!email) return null;
  const appUser = await userModel.findAppUserByEmail(email).catch(() => null);
  if (appUser && VALID_ROLES.includes(appUser.role)) return appUser.role;
  const baUser = await userModel.findBaUserByEmail(email).catch(() => null);
  return baUser && VALID_ROLES.includes(baUser.role) ? baUser.role : null;
}

// Donor display enrichment (listing/detail consistency): fill a missing
// donorName from the assigned donor's user record when only donorEmail was
// stored (legacy documents), and do the same for cancellation-history
// entries. Response copies only — stored documents are never mutated here.
async function withDonorNames(docs) {
  const list = Array.isArray(docs) ? docs : [docs];
  const emails = new Set();
  for (const d of list) {
    if (!d) continue;
    if (d.donorEmail) emails.add(d.donorEmail);
    for (const h of d.cancellationHistory || []) if (h?.donorEmail) emails.add(h.donorEmail);
  }
  if (!emails.size) return docs;
  const users = await donationModel.findAppUsersByEmails([...emails]);
  const nameByEmail = new Map(users.map((u) => [u.email, u.name || ""]));
  const enrich = (d) => {
    if (!d) return d;
    const out = { ...d };
    if (!out.donorName && out.donorEmail) out.donorName = nameByEmail.get(out.donorEmail) || "";
    if (Array.isArray(out.cancellationHistory)) {
      out.cancellationHistory = out.cancellationHistory.map((h) => (
        h && !h.donorName && h.donorEmail ? { ...h, donorName: nameByEmail.get(h.donorEmail) || "" } : h
      ));
    }
    return out;
  };
  return Array.isArray(docs) ? list.map(enrich) : enrich(docs);
}

async function listFeatured() {
  return donationModel.findMany({ status: "pending" }, { sort: { createdAt: -1 }, limit: 6 });
}

async function listPublic(query, { skip, limit }) {
  const filter = { status: "pending" };
  if (query.bloodGroup) {
    const { error } = validateBloodGroupFilter(query.bloodGroup);
    if (error) throw new ApiError(400, error);
    filter.bloodGroup = query.bloodGroup;
  }
  const [total, requests] = await Promise.all([
    donationModel.count(filter),
    donationModel.findMany(filter, { sort: { createdAt: -1 }, skip, limit }),
  ]);
  return { requests, total };
}

async function createRequest(user, body) {
  // Assignment 10 §4.3: volunteers view/filter and update status only —
  // they may not create requests (enforced here, not just in the UI).
  if (user.role === "volunteer") throw new ApiError(403, "Volunteers cannot create donation requests.");
  const { value, error } = validateDonationBody(body);
  if (error) throw new ApiError(400, error);

  // Duplicate protection: same requester + recipient + hospital + slot already open.
  const duplicate = await donationModel.findOne({
    requesterEmail: user.email,
    recipientName: value.recipientName,
    hospitalName: value.hospitalName,
    donationDate: value.donationDate,
    donationTime: value.donationTime,
    status: { $in: ["pending", "inprogress"] },
  });
  if (duplicate) throw new ApiError(409, "You already have an open request for this recipient, hospital and time.");

  const now = new Date();
  return donationModel.create({
    ...value,
    status: "pending",
    requesterName: user.name || "",
    requesterEmail: user.email,
    donorName: "",
    donorEmail: "",
    createdAt: now,
    updatedAt: now,
  });
}

async function listMine(user, query, { skip, limit }) {
  const filter = { requesterEmail: user.email };
  if (query.status && DONATION_STATUSES.includes(query.status)) filter.status = query.status;
  const [total, requests] = await Promise.all([
    donationModel.count(filter),
    donationModel.findMany(filter, { sort: { createdAt: -1 }, skip, limit }),
  ]);
  return { requests: await withDonorNames(requests), total };
}

// Requests the logged-in user ACCEPTED as donor (assigned via donorEmail).
// Cancelled ones keep matching through cancellationHistory because the
// active donor assignment is cleared on cancel (history is preserved).
// Optional ?status=inprogress|done|canceled filters one tab; counts always
// cover all three accepted states for the tab badges.
async function listAccepted(user, query, { skip, limit }) {
  const acceptedMatch = {
    $or: [
      { donorEmail: user.email },
      { cancellationHistory: { $elemMatch: { donorEmail: user.email } } },
    ],
  };
  const statuses = ["inprogress", "done", "canceled"];
  const filter = { ...acceptedMatch, status: { $in: statuses } };
  if (query.status) {
    if (!statuses.includes(query.status)) throw new ApiError(400, "Invalid accepted-donations status filter.");
    filter.status = query.status;
  }
  const [total, requests, countAgg] = await Promise.all([
    donationModel.count(filter),
    donationModel.findMany(filter, { sort: { updatedAt: -1 }, skip, limit }),
    donationModel.aggregate([
      { $match: { ...acceptedMatch, status: { $in: statuses } } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);
  const counts = { inprogress: 0, done: 0, canceled: 0 };
  for (const row of countAgg) if (row._id in counts) counts[row._id] = row.count;
  return { requests: await withDonorNames(requests), total, counts };
}

async function listMineRecent(user) {
  const rows = await donationModel.findMany({ requesterEmail: user.email }, { sort: { createdAt: -1 }, limit: 3 });
  return withDonorNames(rows);
}

async function listAll(user, query, { skip, limit }) {
  const manager = isManager(user);
  const filter = {};
  if (!manager) filter.status = "pending";
  if (query.status && DONATION_STATUSES.includes(query.status)) {
    if (!manager && query.status !== "pending") throw new ApiError(403, "Donors can view pending donation requests only.");
    filter.status = query.status;
  }
  if (query.bloodGroup) {
    const { error } = validateBloodGroupFilter(query.bloodGroup);
    if (error) throw new ApiError(400, error);
    filter.bloodGroup = query.bloodGroup;
  }
  const [total, requests] = await Promise.all([
    donationModel.count(filter),
    donationModel.findMany(filter, { sort: { createdAt: -1 }, skip, limit }),
  ]);
  return { requests: await withDonorNames(requests), total };
}

async function getRequest(user, id) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid request ID.");
  const request = await donationModel.findById(id);
  if (!request) throw new ApiError(404, "Donation request not found.");
  const allowed = user.role === "admin" || user.role === "volunteer" ||
    request.requesterEmail === user.email || request.donorEmail === user.email || request.status === "pending";
  if (!allowed) throw new ApiError(403, "Access denied.");
  const enriched = await withDonorNames(request);
  // Expose the requester's current role so the UI can apply the admin-donate
  // rule (admins may donate only to donor-created requests) — the backend
  // re-verifies it in acceptRequest regardless.
  const requesterRole = await resolveUserRole(request.requesterEmail);
  return { ...enriched, requesterRole };
}

async function updateRequest(user, id, body) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid request ID.");
  const request = await donationModel.findById(id);
  if (!request) throw new ApiError(404, "Donation request not found.");
  if (!(user.role === "admin" || request.requesterEmail === user.email)) {
    throw new ApiError(403, "Only the request owner or an admin can edit this request.");
  }
  // status/donor/requester fields are never mass-assignable here.
  const { value, error } = validateDonationUpdateBody(body);
  if (error) throw new ApiError(400, error);
  await donationModel.updateById(request._id, { ...value, updatedAt: new Date() });
  return donationModel.findById(request._id);
}

async function deleteRequest(user, id) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid request ID.");
  const request = await donationModel.findById(id);
  if (!request) throw new ApiError(404, "Donation request not found.");
  if (!(user.role === "admin" || request.requesterEmail === user.email)) {
    throw new ApiError(403, "Only the request owner or an admin can delete this request.");
  }
  await donationModel.removeById(request._id);
}

// Atomic pending -> inprogress (prevents duplicate/conflicting donations).
// Actors: registered donors (any pending request but their own), plus admins
// donating to requests created by registered donors only. The donor identity
// saved always comes from the authenticated DB user (`user`), never input.
async function acceptRequest(user, id) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid request ID.");
  const isAdmin = user.role === "admin";
  if (!isAdmin && user.role !== "donor") throw new ApiError(403, "Only donors or an admin can accept a donation request.");
  const requestId = donationModel.toObjectId(id);
  const existing = await donationModel.findById(requestId);
  if (!existing) throw new ApiError(404, "Donation request not found.");
  if (existing.requesterEmail === user.email) throw new ApiError(403, "You cannot accept your own donation request.");
  if (isAdmin) {
    const requesterRole = await resolveUserRole(existing.requesterEmail);
    if (requesterRole !== "donor") {
      throw new ApiError(403, "Admins can donate only to requests created by registered donors.");
    }
  }
  if (existing.status !== "pending") {
    throw new ApiError(409, "This request has already been accepted or is no longer pending.");
  }
  const updated = await donationModel.findOneAndUpdate(
    { _id: requestId, status: "pending" },
    { $set: { status: "inprogress", donorName: user.name || "", donorEmail: user.email, acceptedAt: new Date(), updatedAt: new Date() } }
  );
  if (!updated) throw new ApiError(409, "This request has already been accepted or is no longer pending.");
  // Same-day catch-up: if the 8 AM reminder run already passed, send this
  // donation's reminder now (once — deduped by reminderForDate).
  try {
    const { maybeSendOnAccept } = require("./reminderService");
    await maybeSendOnAccept(updated);
  } catch (e) {
    console.error(`[reminder] accept catch-up failed for request ${updated._id}: ${e.message}`);
  }
  return updated;
}

// inprogress -> done/canceled only. Allowed: owner, assigned donor, admin, volunteer.
// Cancel NEVER reopens the request by itself (Assignment 10 lifecycle):
// inprogress -> canceled, the active donor assignment is cleared, and the
// previous donor is preserved in cancellationHistory so the requester/admin
// may later explicitly reopen it (see reopenRequest).
async function updateStatus(user, id, body) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid request ID.");
  const { value: status, error } = validateStatusUpdate(body);
  if (error) throw new ApiError(400, error);
  const request = await donationModel.findById(id);
  if (!request) throw new ApiError(404, "Donation request not found.");
  const allowed = user.role === "admin" || user.role === "volunteer" ||
    request.requesterEmail === user.email || request.donorEmail === user.email;
  if (!allowed) throw new ApiError(403, "Access denied.");
  if (request.status !== "inprogress") {
    throw new ApiError(409, "Only an inprogress request can be marked done or canceled.");
  }
  const now = new Date();
  const update = status === "canceled"
    ? {
        $set: {
          status, completedAt: now, canceledAt: now, updatedAt: now,
          donorName: "", donorEmail: "", acceptedAt: null,
        },
        $push: {
          cancellationHistory: {
            donorName: request.donorName || "",
            donorEmail: request.donorEmail || "",
            canceledBy: user.email,
            canceledByRole: user.role,
            previousStatus: "inprogress",
            canceledAt: now,
          },
        },
      }
    : { $set: { status, completedAt: now, updatedAt: now } };
  const updated = await donationModel.findOneAndUpdate(
    { _id: request._id, status: "inprogress" },
    update
  );
  if (!updated) throw new ApiError(409, "Only an inprogress request can be marked done or canceled.");
  return { request: updated, status };
}

// Reopen a canceled request: canceled -> pending (Assignment 10 extension).
// Only the original requester (own requests) or an admin may reopen.
// Volunteers and the previously assigned donor may NOT reopen.
// Active donor assignment is cleared; cancellationHistory is preserved.
async function reopenRequest(user, id) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid request ID.");
  const request = await donationModel.findById(id);
  if (!request) throw new ApiError(404, "Donation request not found.");
  const allowed = user.role === "admin" || request.requesterEmail === user.email;
  if (!allowed) throw new ApiError(403, "Only the request owner or an admin can reopen a canceled request.");
  if (request.status !== "canceled") {
    throw new ApiError(409, "Only a canceled request can be reopened.");
  }
  const now = new Date();
  const updated = await donationModel.findOneAndUpdate(
    { _id: request._id, status: "canceled" },
    {
      $set: {
        status: "pending",
        donorName: "",
        donorEmail: "",
        reopenedAt: now,
        reopenedBy: user.email,
        updatedAt: now,
      },
      $unset: { acceptedAt: "", completedAt: "", canceledAt: "" },
      $push: { reopenHistory: { reopenedBy: user.email, reopenedByRole: user.role, reopenedAt: now } },
    }
  );
  if (!updated) throw new ApiError(409, "Only a canceled request can be reopened.");
  return updated;
}

// Privacy-protected contact reveal. The number is returned ONLY when:
//  - the user is the currently assigned donor AND status is inprogress, or
//  - the user is the requester (own data, any status), or an admin.
// Everyone else (public, unassigned donors, volunteers, ex-donors after
// cancel/done) gets 403. This is the ONLY endpoint that serves the number
// to a donor; general payloads strip it (see controller pub()).
async function getContactPhone(user, id) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid request ID.");
  const request = await donationModel.findById(id);
  if (!request) throw new ApiError(404, "Donation request not found.");
  const isRequester = request.requesterEmail === user.email;
  const isAdmin = user.role === "admin";
  const isAssignedDonor = request.donorEmail === user.email && request.status === "inprogress";
  if (!(isRequester || isAdmin || isAssignedDonor)) {
    throw new ApiError(403, "Contact number is only available to the assigned donor while the donation is in progress.");
  }
  if (!request.contactPhone) throw new ApiError(404, "No contact number was provided for this request.");
  return { contactPhone: request.contactPhone, requestId: String(request._id) };
}

module.exports = {
  listFeatured,
  listPublic,
  createRequest,
  listMine,
  listAccepted,
  listMineRecent,
  listAll,
  getRequest,
  updateRequest,
  deleteRequest,
  acceptRequest,
  updateStatus,
  reopenRequest,
  getContactPhone,
};
