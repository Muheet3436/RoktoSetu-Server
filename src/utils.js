const { ObjectId } = require("mongodb");

const isValidId = (id) => typeof id === "string" && ObjectId.isValid(id);
const escapeRegex = (v) => String(v).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const validText = (v) => typeof v === "string" && v.trim().length > 0;
const errorResponse = (res, status, message) => res.status(status).json({ success: false, message });
const ok = (res, data, status = 200) => res.status(status).json({ success: true, ...data });

function parsePagination(query) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(query.limit, 10) || 9));
  return { page, limit, skip: (page - 1) * limit };
}

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const DONATION_STATUSES = ["pending", "inprogress", "done", "canceled"];

function publicUser(u) {
  if (!u) return u;
  return {
    _id: u._id, id: u._id, name: u.name || "", email: u.email, image: u.image || "",
    role: u.role || "donor", status: u.status === "blocked" ? "blocked" : "active",
    bloodGroup: u.bloodGroup || "", district: u.district || "", upazila: u.upazila || "",
    createdAt: u.createdAt,
  };
}

// Minimal public donor card — never passwords/auth internals.
function publicDonor(u) {
  return { _id: u._id, name: u.name || "", email: u.email || "", image: u.image || "", bloodGroup: u.bloodGroup || "", district: u.district || "", upazila: u.upazila || "" };
}

function validateDonationBody(body, { partial = false } = {}) {
  const fields = ["recipientName", "recipientDistrict", "recipientUpazila", "hospitalName", "address", "bloodGroup", "donationDate", "donationTime", "requestMessage"];
  const out = {};
  for (const f of fields) {
    if (body[f] !== undefined) {
      if (!validText(body[f])) return { error: `${f} is required.` };
      out[f] = body[f].trim();
    } else if (!partial) return { error: `${f} is required.` };
  }
  if (out.bloodGroup !== undefined && !BLOOD_GROUPS.includes(out.bloodGroup)) return { error: "Invalid blood group." };
  if (out.donationDate !== undefined && Number.isNaN(Date.parse(out.donationDate))) return { error: "Invalid donation date." };
  if (out.donationTime !== undefined && !/^\d{1,2}:\d{2}/.test(out.donationTime)) return { error: "Invalid donation time (use HH:MM)." };
  return { value: out };
}

module.exports = { isValidId, escapeRegex, validText, errorResponse, ok, parsePagination, publicUser, publicDonor, BLOOD_GROUPS, DONATION_STATUSES, validateDonationBody };
