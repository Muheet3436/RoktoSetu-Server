const geoData = require("./bangladesh-geo.json");

// Source: https://github.com/nuhil/bangladesh-geocode (stored locally, IDs preserved).
// IDs are strings in the source; compare with String(id) to tolerate numeric IDs.
// The app stores district/upazila NAMES (existing records + search filters).
const districtsByName = new Map(geoData.districts.map((d) => [d.name, d]));
const districtsById = new Map(geoData.districts.map((d) => [String(d.id), d]));
const upazilaNamesByDistrictId = new Map();
for (const u of geoData.upazilas) {
  const key = String(u.district_id);
  if (!upazilaNamesByDistrictId.has(key)) upazilaNamesByDistrictId.set(key, new Set());
  upazilaNamesByDistrictId.get(key).add(u.name);
}

function getDistrict(district) {
  if (district === undefined || district === null || district === "") return null;
  return districtsByName.get(String(district).trim()) || districtsById.get(String(district).trim()) || null;
}

function isValidDistrict(district) {
  return Boolean(getDistrict(district));
}

function isValidUpazila(district, upazila) {
  const d = getDistrict(district);
  if (!d) return false;
  return upazilaNamesByDistrictId.get(String(d.id))?.has(String(upazila || "").trim()) || false;
}

// Returns an error message, or null when the pair is valid.
// allowEmpty: both-empty is valid; a half-filled pair never is.
function validateLocation(district, upazila, { allowEmpty = false } = {}) {
  const d = String(district || "").trim();
  const u = String(upazila || "").trim();
  if (allowEmpty && !d && !u) return null;
  if (!d) return "A valid district is required.";
  if (!isValidDistrict(d)) return "Invalid district.";
  if (!u) return "A valid upazila is required.";
  if (!isValidUpazila(d, u)) return "Invalid district/upazila combination.";
  return null;
}

const DISTRICT_NAMES = geoData.districts.map((d) => d.name).sort((a, b) => a.localeCompare(b));

module.exports = { DISTRICT_NAMES, getDistrict, isValidDistrict, isValidUpazila, validateLocation };
