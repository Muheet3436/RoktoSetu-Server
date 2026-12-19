const { BLOOD_GROUPS } = require("../utils");
const { validText } = require("./common");

const REQUEST_FIELD_LIMITS = {
  recipientName: 120, recipientDistrict: 80, recipientUpazila: 80, hospitalName: 160,
  address: 300, bloodGroup: 4, donationDate: 40, donationTime: 20, requestMessage: 1500,
};

function validateDonationBody(body = {}, { partial = false } = {}) {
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

function validateDonationUpdateBody(body = {}) {
  const { value, error } = validateDonationBody(body, { partial: true });
  if (error) return { error };
  if (!Object.keys(value).length) return { error: "No valid fields provided." };
  return { value };
}

function validateStatusUpdate(body = {}) {
  const status = body?.status;
  if (!["done", "canceled"].includes(status)) return { error: "Status must be done or canceled." };
  return { value: status };
}

function validateBloodGroupFilter(value) {
  if (value && !BLOOD_GROUPS.includes(value)) return { error: "Invalid blood group." };
  return { value };
}

module.exports = {
  validateDonationBody, validateDonationUpdateBody, validateStatusUpdate, validateBloodGroupFilter,
};
