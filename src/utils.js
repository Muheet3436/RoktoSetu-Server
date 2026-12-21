const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const DONATION_STATUSES = ["pending", "inprogress", "done", "canceled"];
const VALID_ROLES = ["donor", "volunteer", "admin"];
const VALID_USER_STATUSES = ["active", "blocked"];

// Expected (non-500) API error. Services throw this; controllers turn it into
// the same JSON error shape the API has always returned.
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const errorResponse = (res, status, message) => res.status(status).json({ success: false, message });
const ok = (res, data, status = 200) => res.status(status).json({ success: true, ...data });

// Shared controller error boundary: expected ApiErrors keep their status and
// message; unexpected failures are logged and returned as a generic 500.
function sendError(res, error, fallbackMessage = "Internal server error.") {
  if (error instanceof ApiError) return errorResponse(res, error.status, error.message);
  console.error(error);
  return errorResponse(res, 500, fallbackMessage);
}

const PAGE_LIMITS = [5, 10, 20, 50];

function parsePagination(query = {}, { allowedLimits = null } = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  let limit;
  if (allowedLimits) {
    // Listing endpoints: default 5; only sanctioned page sizes are honoured.
    const requested = parseInt(query.limit, 10);
    limit = allowedLimits.includes(requested) ? requested : allowedLimits[0];
  } else {
    limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 9));
  }
  return { page, limit, skip: (page - 1) * limit };
}

// Standard paginated response envelope (legacy keys kept for compatibility).
function pagedOk(res, rows, total, page, limit, key = "requests", extra = {}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return ok(res, {
    ...extra,
    [key]: rows,
    data: rows,
    total, totalItems: total,
    page, currentPage: page,
    limit, pageSize: limit,
    pages: totalPages, totalPages,
  });
}

// Whitelisted account view — never exposes password hashes, tokens or auth internals.
function publicUser(u) {
  if (!u) return u;
  return {
    _id: u._id, id: u._id, name: u.name || "", email: u.email, image: u.image || "",
    role: VALID_ROLES.includes(u.role) ? u.role : "donor",
    status: u.status === "blocked" || u.isDisabled === true ? "blocked" : "active",
    bloodGroup: u.bloodGroup || "", district: u.district || "", upazila: u.upazila || "",
    createdAt: u.createdAt,
  };
}

// Minimal donor card for search results. Contact email is only included for
// signed-in viewers (the public endpoint calls this with includeEmail: false).
function publicDonor(u, { includeEmail = false } = {}) {
  const out = {
    _id: u._id, name: u.name || "", image: u.image || "", bloodGroup: u.bloodGroup || "",
    district: u.district || "", upazila: u.upazila || "",
  };
  if (includeEmail) out.email = u.email || "";
  return out;
}

// Public donation request card (list views) — no requester/donor personal data.
function publicRequestSummary(r) {
  return {
    _id: r._id, recipientName: r.recipientName || "", recipientDistrict: r.recipientDistrict || "",
    recipientUpazila: r.recipientUpazila || "", hospitalName: r.hospitalName || "",
    bloodGroup: r.bloodGroup || "", donationDate: r.donationDate || "",
    donationTime: r.donationTime || "", status: r.status || "pending", createdAt: r.createdAt,
  };
}

module.exports = {
  ApiError, errorResponse, ok, sendError, parsePagination, pagedOk, PAGE_LIMITS,
  publicUser, publicDonor, publicRequestSummary,
  BLOOD_GROUPS, DONATION_STATUSES, VALID_ROLES, VALID_USER_STATUSES,
};
