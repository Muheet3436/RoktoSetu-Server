const { ObjectId } = require("mongodb");

const isValidId = (id) => typeof id === "string" && ObjectId.isValid(id);
const escapeRegex = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const validText = (v) => typeof v === "string" && v.trim().length > 0;
const textWithin = (v, max) => typeof v === "string" && v.trim().length > 0 && v.trim().length <= max;
const errorResponse = (res, status, message) => res.status(status).json({ success: false, message });
const ok = (res, data, status = 200) => res.status(status).json({ success: true, ...data });

function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 9));
  return { page, limit, skip: (page - 1) * limit };
}

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const DONATION_STATUSES = ["pending", "inprogress", "done", "canceled"];
const VALID_ROLES = ["donor", "volunteer", "admin"];
const VALID_USER_STATUSES = ["active", "blocked"];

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

const REQUEST_FIELD_LIMITS = {
  recipientName: 120, recipientDistrict: 80, recipientUpazila: 80, hospitalName: 160,
  address: 300, bloodGroup: 4, donationDate: 40, donationTime: 20, requestMessage: 1500,
};

function validateDonationBody(body, { partial = false } = {}) {
  const fields = ["recipientName", "recipientDistrict", "recipientUpazila", "hospitalName", "address", "bloodGroup", "donationDate", "donationTime", "requestMessage"];
  const out = {};
  for (const f of fields) {
    if (body[f] !== undefined) {
      if (!validText(body[f])) return { error: `${f} is required.` };
      const trimmed = body[f].trim();
      if (trimmed.length > REQUEST_FIELD_LIMITS[f]) return { error: `${f} must be at most ${REQUEST_FIELD_LIMITS[f]} characters.` };
      out[f] = trimmed;
    } else if (!partial) return { error: `${f} is required.` };
  }
  if (out.bloodGroup !== undefined && !BLOOD_GROUPS.includes(out.bloodGroup)) return { error: "Invalid blood group." };
  if (out.donationDate !== undefined) {
    const ts = Date.parse(out.donationDate);
    if (Number.isNaN(ts)) return { error: "Invalid donation date." };
    // Reject absurd dates and dates more than a year in the past (typos / stale submissions).
    const oneYearAgo = Date.now() - 366 * 24 * 60 * 60 * 1000;
    if (ts < oneYearAgo) return { error: "Donation date cannot be more than one year in the past." };
  }
  if (out.donationTime !== undefined && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(out.donationTime)) return { error: "Invalid donation time (use HH:MM)." };
  return { value: out };
}

module.exports = {
  isValidId, escapeRegex, validText, textWithin, errorResponse, ok, parsePagination,
  publicUser, publicDonor, publicRequestSummary, BLOOD_GROUPS, DONATION_STATUSES,
  VALID_ROLES, VALID_USER_STATUSES, validateDonationBody,
};
