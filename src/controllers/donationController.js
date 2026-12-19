const { ok, sendError, parsePagination, publicRequestSummary } = require("../utils");
const donationService = require("../services/donationService");

const pub = (r) => r && { ...r, _id: String(r._id) };

// Featured pending requests for homepage (limited public fields).
async function featured(req, res) {
  try {
    const requests = await donationService.listFeatured();
    ok(res, { requests: requests.map(publicRequestSummary) });
  } catch (e) {
    sendError(res, e, "Failed to fetch requests.");
  }
}

// Public pending donation requests list (pending only; no private requester data).
async function publicList(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { requests, total } = await donationService.listPublic(req.query, { skip, limit });
    ok(res, {
      requests: requests.map(publicRequestSummary),
      total, page, limit, pages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (e) {
    sendError(res, e, "Failed to fetch donation requests.");
  }
}

// Create (active authenticated users only; status forced pending).
async function create(req, res) {
  try {
    const request = await donationService.createRequest(req.appUser, req.body || {});
    ok(res, { message: "Donation request created successfully.", request: pub(request) }, 201);
  } catch (e) {
    sendError(res, e, "Failed to create donation request.");
  }
}

// My requests (donor) with pagination + status filter.
async function mine(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { requests, total } = await donationService.listMine(req.appUser, req.query, { skip, limit });
    ok(res, { requests: requests.map(pub), total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) {
    sendError(res, e, "Failed to fetch your requests.");
  }
}

// Recent 3 own requests (dashboard home).
async function mineRecent(req, res) {
  try {
    const requests = await donationService.listMineRecent(req.appUser);
    ok(res, { requests: requests.map(pub) });
  } catch (e) {
    sendError(res, e, "Failed to fetch recent requests.");
  }
}

// All requests — admin/volunteer manage; donors only see pending public requests.
async function listAll(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const { requests, total } = await donationService.listAll(req.appUser, req.query, { skip, limit });
    ok(res, { requests: requests.map(pub), total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
  } catch (e) {
    sendError(res, e, "Failed to fetch donation requests.");
  }
}

// Detail (private): owner, assigned donor, admin, volunteer, or pending request.
async function detail(req, res) {
  try {
    const request = await donationService.getRequest(req.appUser, req.params.id);
    ok(res, { request: pub(request) });
  } catch (e) {
    sendError(res, e, "Failed to fetch donation request.");
  }
}

// Update (owner edits; admin edits any; volunteer NEVER edits content).
async function update(req, res) {
  try {
    const request = await donationService.updateRequest(req.appUser, req.params.id, req.body || {});
    ok(res, { message: "Donation request updated successfully.", request: pub(request) });
  } catch (e) {
    sendError(res, e, "Failed to update donation request.");
  }
}

// Delete (owner or admin only; volunteers cannot delete).
async function remove(req, res) {
  try {
    await donationService.deleteRequest(req.appUser, req.params.id);
    ok(res, { message: "Donation request deleted successfully." });
  } catch (e) {
    sendError(res, e, "Failed to delete donation request.");
  }
}

// Accept donation — atomic pending -> inprogress (prevents duplicate/conflicting donations).
async function accept(req, res) {
  try {
    const request = await donationService.acceptRequest(req.appUser, req.params.id);
    ok(res, { message: "Thank you! You have accepted this donation request.", request: pub(request) });
  } catch (e) {
    sendError(res, e, "Failed to accept donation request.");
  }
}

// Status update: inprogress -> done/canceled only.
async function updateStatus(req, res) {
  try {
    const { request, status } = await donationService.updateStatus(req.appUser, req.params.id, req.body || {});
    ok(res, { message: `Request marked as ${status}.`, request: pub(request) });
  } catch (e) {
    sendError(res, e, "Failed to update status.");
  }
}

module.exports = {
  featured, publicList, create, mine, mineRecent, listAll, detail, update, remove, accept, updateStatus,
};
