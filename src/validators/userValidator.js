const { textWithin } = require("./common");
const { BLOOD_GROUPS, VALID_ROLES, VALID_USER_STATUSES } = require("../utils");

function validateProfileUpdate(body = {}) {
  const fields = {};
  if (body.name !== undefined) {
    if (!textWithin(body.name, 100)) return { error: "Name is required and must be at most 100 characters." };
    fields.name = body.name.trim();
  }
  if (body.image !== undefined) {
    if (typeof body.image !== "string") return { error: "Invalid image URL." };
    const image = body.image.trim();
    if (image && (image.length > 600 || !/^https?:\/\//i.test(image))) return { error: "Image must be a valid http(s) URL." };
    fields.image = image;
  }
  for (const k of ["district", "upazila"]) {
    if (body[k] !== undefined) {
      if (typeof body[k] !== "string" || body[k].trim().length > 80) return { error: `Invalid ${k}.` };
      fields[k] = body[k].trim();
    }
  }
  if (body.bloodGroup !== undefined) {
    if (body.bloodGroup !== "" && !BLOOD_GROUPS.includes(body.bloodGroup)) return { error: "Invalid blood group." };
    fields.bloodGroup = body.bloodGroup;
  }
  if (!Object.keys(fields).length) return { error: "No valid profile fields provided." };
  return { value: fields };
}

function validateAdminUserQuery(query = {}) {
  const filters = {};
  if (query.role) {
    if (!VALID_ROLES.includes(query.role)) return { error: "Invalid role filter." };
    filters.role = query.role;
  }
  if (query.status) {
    if (!VALID_USER_STATUSES.includes(query.status)) return { error: "Invalid status filter." };
    filters.status = query.status;
  }
  return { value: filters };
}

function validateDonorSearchQuery(query = {}) {
  const filters = {};
  if (query.bloodGroup) {
    if (!BLOOD_GROUPS.includes(query.bloodGroup)) return { error: "Invalid blood group." };
    filters.bloodGroup = query.bloodGroup;
  }
  if (typeof query.district === "string" && query.district.trim()) filters.district = query.district.trim().slice(0, 80);
  if (typeof query.upazila === "string" && query.upazila.trim()) filters.upazila = query.upazila.trim().slice(0, 80);
  return { value: filters };
}

module.exports = { validateProfileUpdate, validateAdminUserQuery, validateDonorSearchQuery };
