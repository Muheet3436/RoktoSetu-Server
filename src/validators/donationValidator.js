const { BLOOD_GROUPS } = require("../utils");
const { validText } = require("./common");
const { validateLocation } = require("../data/geo");

const REQUEST_FIELD_LIMITS = {
  recipientName: 120, recipientDistrict: 80, recipientUpazila: 80, hospitalName: 160,
  address: 300, bloodGroup: 4, donationDate: 40, donationTime: 20, requestMessage: 1500,
};

// Bangladesh mobile numbers only. Accepts 01XXXXXXXXX, 8801XXXXXXXXX,
// +8801XXXXXXXXX (and 00880…), ignoring spaces/dashes/parentheses.
// Canonical stored format: +8801XXXXXXXXX. Empty string = no number given.
function normalizeBdPhone(raw) {
  if (typeof raw !== "string") return { error: "Invalid contact phone number." };
  const trimmed = raw.trim();
  if (!trimmed) return { value: "" };
  if (trimmed.length > 20) return { error: "Invalid contact phone number." };
  const compact = trimmed.replace(/[\s()-]/g, "");
  const match = compact.match(/^(?:\+?880|00880|0)?(1[3-9]\d{8})$/);
  if (!match) return { error: "Invalid contact phone number. Use a valid Bangladesh mobile number (e.g. 01712345678)." };
  return { value: `+880${match[1]}` };
}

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
  // District + upazila must be a real pair from the Bangladesh geocode dataset.
  // On partial updates the client always sends both fields together.
  if (out.recipientDistrict !== undefined || out.recipientUpazila !== undefined) {
    if (out.recipientDistrict === undefined || out.recipientUpazila === undefined) {
      return { error: "Recipient district and upazila must be provided together." };
    }
    const locationError = validateLocation(out.recipientDistrict, out.recipientUpazila);
    if (locationError) return { error: `Invalid recipient location: ${locationError}` };
  }
  if (out.donationDate !== undefined) {
    const ts = Date.parse(out.donationDate);
    if (Number.isNaN(ts)) return { error: "Invalid donation date." };
    // Reject absurd dates and dates more than a year in the past (typos / stale submissions).
    const oneYearAgo = Date.now() - 366 * 24 * 60 * 60 * 1000;
    if (ts < oneYearAgo) return { error: "Donation date cannot be more than one year in the past." };
  }
  if (out.donationTime !== undefined && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(out.donationTime)) return { error: "Invalid donation time (use HH:MM)." };
  // Contact number: required by the creation FORM (frontend validation);
  // the API validates + normalizes whenever a number is provided, and
  // tolerates omission so pre-existing Assignment 10 API clients and
  // requests that predate this field remain compatible.
  if (body.contactPhone !== undefined) {
    const phone = normalizeBdPhone(body.contactPhone);
    if (phone.error) return { error: phone.error };
    out.contactPhone = phone.value;
  } else if (!partial) {
    out.contactPhone = "";
  }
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
  validateDonationBody, validateDonationUpdateBody, validateStatusUpdate, validateBloodGroupFilter, normalizeBdPhone,
};
