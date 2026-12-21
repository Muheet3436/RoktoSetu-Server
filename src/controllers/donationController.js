const { ok, sendError, parsePagination, pagedOk, PAGE_LIMITS, publicRequestSummary } = require("../utils");
const donationService = require("../services/donationService");

// Privacy: contactPhone is NEVER returned by general list/detail payloads.
// Only a boolean hasContactPhone is exposed; the number itself is served
// solely by GET /:id/contact after server-side authorization. Exception:
// the requester (own data) and admins (existing full-access policy) may see
// their own/admin-visible value in detail/list payloads for edit forms.
const pub = (r, user) => {
  if (!r) return r;
  const { contactPhone, ...rest } = r;
  const maySeeOwn = Boolean(user && (user.role === "admin" || r.requesterEmail === user.email));
  return {
    ...rest,
    _id: String(r._id),
    hasContactPhone: Boolean(contactPhone),
    ...(maySeeOwn && contactPhone ? { contactPhone } : {}),
  };
};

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
    const { page, limit, skip } = parsePagination(req.query, { allowedLimits: PAGE_LIMITS });
    const { requests, total } = await donationService.listPublic(req.query, { skip, limit });
    pagedOk(res, requests.map(publicRequestSummary), total, page, limit);
  } catch (e) {
    sendError(res, e, "Failed to fetch donation requests.");
  }
}

// Create (active authenticated users only; status forced pending).
async function create(req, res) {
  try {
    const request = await donationService.createRequest(req.appUser, req.body || {});
    ok(res, { message: "Donation request created successfully.", request: pub(request, req.appUser) }, 201);
  } catch (e) {
    sendError(res, e, "Failed to create donation request.");
  }
}

// My requests (donor) with pagination + status filter.
async function mine(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, { allowedLimits: PAGE_LIMITS });
    const { requests, total } = await donationService.listMine(req.appUser, req.query, { skip, limit });
    pagedOk(res, requests.map((r) => pub(r, req.appUser)), total, page, limit);
  } catch (e) {
    sendError(res, e, "Failed to fetch your requests.");
  }
}

// Requests accepted by the logged-in donor (My Accepted Donations page).
async function accepted(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, { allowedLimits: PAGE_LIMITS });
    const { requests, total, counts } = await donationService.listAccepted(req.appUser, req.query, { skip, limit });
    pagedOk(res, requests.map((r) => pub(r, req.appUser)), total, page, limit, "requests", { counts });
  } catch (e) {
    sendError(res, e, "Failed to fetch your accepted donations.");
  }
}

// Recent 3 own requests (dashboard home).
async function mineRecent(req, res) {
  try {
    const requests = await donationService.listMineRecent(req.appUser);
    ok(res, { requests: requests.map((r) => pub(r, req.appUser)) });
  } catch (e) {
    sendError(res, e, "Failed to fetch recent requests.");
  }
}

// All requests — admin/volunteer manage; donors only see pending public requests.
async function listAll(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, { allowedLimits: PAGE_LIMITS });
    const { requests, total } = await donationService.listAll(req.appUser, req.query, { skip, limit });
    pagedOk(res, requests.map((r) => pub(r, req.appUser)), total, page, limit);
  } catch (e) {
    sendError(res, e, "Failed to fetch donation requests.");
  }
}

// Detail (private): owner, assigned donor, admin, volunteer, or pending request.
async function detail(req, res) {
  try {
    const request = await donationService.getRequest(req.appUser, req.params.id);
    ok(res, { request: pub(request, req.appUser) });
  } catch (e) {
    sendError(res, e, "Failed to fetch donation request.");
  }
}

// Update (owner edits; admin edits any; volunteer NEVER edits content).
async function update(req, res) {
  try {
    const request = await donationService.updateRequest(req.appUser, req.params.id, req.body || {});
    ok(res, { message: "Donation request updated successfully.", request: pub(request, req.appUser) });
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
    ok(res, { message: "Thank you! You have accepted this donation request.", request: pub(request, req.appUser) });
  } catch (e) {
    sendError(res, e, "Failed to accept donation request.");
  }
}

// Reopen: canceled -> pending. Owner or admin only (enforced in service).
async function reopen(req, res) {
  try {
    const request = await donationService.reopenRequest(req.appUser, req.params.id);
    ok(res, { message: "Donation request reopened successfully.", request: pub(request, req.appUser) });
  } catch (e) {
    sendError(res, e, "Failed to reopen donation request.");
  }
}

// Status update: inprogress -> done/canceled only.
async function updateStatus(req, res) {
  try {
    const { request, status } = await donationService.updateStatus(req.appUser, req.params.id, req.body || {});
    ok(res, { message: `Request marked as ${status}.`, request: pub(request, req.appUser) });
  } catch (e) {
    sendError(res, e, "Failed to update status.");
  }
}

// Contact reveal: assigned donor (inprogress only), requester, or admin.
async function contact(req, res) {
  try {
    const data = await donationService.getContactPhone(req.appUser, req.params.id);
    ok(res, data);
  } catch (e) {
    sendError(res, e, "Failed to fetch contact number.");
  }
}

module.exports = {
  featured, publicList, create, mine, accepted, mineRecent, listAll, detail, update, remove, accept, updateStatus, reopen, contact,
};
