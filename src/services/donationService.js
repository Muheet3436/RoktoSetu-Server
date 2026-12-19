const donationModel = require("../models/donationModel");
const { isValidId } = require("../validators/common");
const {
  validateDonationBody, validateDonationUpdateBody, validateStatusUpdate, validateBloodGroupFilter,
} = require("../validators/donationValidator");
const { ApiError, DONATION_STATUSES } = require("../utils");

const isManager = (user) => ["admin", "volunteer"].includes(user.role);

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
  return { requests, total };
}

async function listMineRecent(user) {
  return donationModel.findMany({ requesterEmail: user.email }, { sort: { createdAt: -1 }, limit: 3 });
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
  return { requests, total };
}

async function getRequest(user, id) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid request ID.");
  const request = await donationModel.findById(id);
  if (!request) throw new ApiError(404, "Donation request not found.");
  const allowed = user.role === "admin" || user.role === "volunteer" ||
    request.requesterEmail === user.email || request.donorEmail === user.email || request.status === "pending";
  if (!allowed) throw new ApiError(403, "Access denied.");
  return request;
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
async function acceptRequest(user, id) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid request ID.");
  if (user.role !== "donor") throw new ApiError(403, "Only donors can accept a donation request.");
  const requestId = donationModel.toObjectId(id);
  const existing = await donationModel.findById(requestId);
  if (!existing) throw new ApiError(404, "Donation request not found.");
  if (existing.requesterEmail === user.email) throw new ApiError(403, "You cannot accept your own donation request.");
  if (existing.status !== "pending") {
    throw new ApiError(409, "This request has already been accepted or is no longer pending.");
  }
  const updated = await donationModel.findOneAndUpdate(
    { _id: requestId, status: "pending" },
    { $set: { status: "inprogress", donorName: user.name || "", donorEmail: user.email, acceptedAt: new Date(), updatedAt: new Date() } }
  );
  if (!updated) throw new ApiError(409, "This request has already been accepted or is no longer pending.");
  return updated;
}

// inprogress -> done/canceled only. Allowed: owner, assigned donor, admin, volunteer.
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
  const updated = await donationModel.findOneAndUpdate(
    { _id: request._id, status: "inprogress" },
    { $set: { status, completedAt: new Date(), updatedAt: new Date() } }
  );
  if (!updated) throw new ApiError(409, "Only an inprogress request can be marked done or canceled.");
  return { request: updated, status };
}

module.exports = {
  listFeatured,
  listPublic,
  createRequest,
  listMine,
  listMineRecent,
  listAll,
  getRequest,
  updateRequest,
  deleteRequest,
  acceptRequest,
  updateStatus,
};
