const { ObjectId } = require("mongodb");
const userModel = require("../models/userModel");
const { validateProfileUpdate, validateAdminUserQuery, validateDonorSearchQuery } = require("../validators/userValidator");
const { isValidId } = require("../validators/common");
const { ApiError, BLOOD_GROUPS, VALID_ROLES } = require("../utils");

const rank = (role) => (role === "admin" ? 2 : role === "volunteer" ? 1 : 0);

// Sync BetterAuth identity doc into app `users`. Never auto-downgrade a
// promotion recorded in either collection; new accounts default to donor.
async function syncAppUser(baUser) {
  if (!baUser?.email) return null;
  const existing = await userModel.findAppUserByEmail(baUser.email);
  const appRole = VALID_ROLES.includes(existing?.role) ? existing.role : null;
  const baRole = VALID_ROLES.includes(baUser.role) ? baUser.role : null;
  let resolvedRole = "donor";
  if (existing) resolvedRole = rank(appRole) >= rank(baRole) ? (appRole || "donor") : baRole;
  const status = existing?.status === "blocked" || baUser.status === "blocked" || existing?.isDisabled === true ? "blocked" : "active";
  const now = new Date();
  const doc = {
    email: baUser.email,
    name: baUser.name || existing?.name || "",
    image: baUser.image || existing?.image || "",
    role: resolvedRole,
    status,
    isDisabled: status === "blocked",
    bloodGroup: existing?.bloodGroup || baUser.bloodGroup || "",
    district: existing?.district || baUser.district || "",
    upazila: existing?.upazila || baUser.upazila || "",
    createdAt: existing?.createdAt || baUser.createdAt || now,
    updatedAt: now,
  };
  if (existing) {
    await userModel.updateAppUserById(existing._id, doc);
    if (baUser.role !== doc.role || baUser.status !== doc.status) {
      await userModel.updateBaUserByEmail(baUser.email, {
        role: doc.role, status: doc.status, isDisabled: doc.isDisabled,
        bloodGroup: doc.bloodGroup, district: doc.district, upazila: doc.upazila,
      });
    }
    return { ...existing, ...doc, _id: existing._id };
  }
  const _id = baUser._id instanceof ObjectId ? baUser._id : new ObjectId();
  try {
    await userModel.insertAppUser({ _id, ...doc });
  } catch (error) {
    // Two concurrent first requests for the same new user can both reach the
    // insert (same BetterAuth _id). The winner's row now exists; re-run the
    // sync so the loser updates/returns it instead of failing authentication.
    if (error?.code === 11000) return syncAppUser(baUser);
    throw error;
  }
  await userModel.updateBaUserByEmail(baUser.email, {
    role: doc.role, status: doc.status, bloodGroup: doc.bloodGroup, district: doc.district, upazila: doc.upazila,
  }).catch(() => {});
  return { _id, ...doc };
}

// Resolve a BetterAuth JWT subject into the trusted app user (creating/refreshing
// the app profile on first login). Role/status always come from the database.
async function resolveAppUser(email) {
  const baUser = await userModel.findBaUserByEmail(email);
  if (!baUser) return null;
  return syncAppUser(baUser);
}

// Trusted changes only (profile / admin actions) written to both collections.
async function updateUserEverywhere(email, fields) {
  await userModel.updateAppUserByEmail(email, { ...fields, updatedAt: new Date() }, { upsert: true });
  const baFields = {};
  for (const k of ["name", "image", "role", "status", "isDisabled", "bloodGroup", "district", "upazila"]) {
    if (k in fields) baFields[k] = fields[k];
  }
  if (Object.keys(baFields).length) await userModel.updateBaUserByEmail(email, baFields);
}

async function updateProfile(email, body) {
  const { value, error } = validateProfileUpdate(body);
  if (error) throw new ApiError(400, error);
  await updateUserEverywhere(email, value);
  return userModel.findAppUserByEmail(email);
}

async function searchDonors(query) {
  const { value: filters, error } = validateDonorSearchQuery(query);
  if (error) throw new ApiError(400, error);
  const filter = { role: "donor", status: { $ne: "blocked" }, isDisabled: { $ne: true }, bloodGroup: { $in: BLOOD_GROUPS }, ...filters };
  const donors = await userModel.findUsers(filter, { sort: { name: 1 }, limit: 100 });
  return { donors, total: donors.length };
}

async function listUsers(query, { skip, limit }) {
  const { value: filters, error } = validateAdminUserQuery(query);
  if (error) throw new ApiError(400, error);
  const [total, users] = await Promise.all([
    userModel.countUsers(filters),
    userModel.findUsers(filters, { sort: { createdAt: -1 }, skip, limit }),
  ]);
  return { users, total };
}

async function applyAdminAction(actor, id, apply, message) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid user ID.");
  const target = await userModel.findAppUserById(id);
  if (!target) throw new ApiError(404, "User not found.");
  if (target.email === actor.email) throw new ApiError(400, "You cannot perform this action on your own account.");
  const fields = apply(target);
  if (fields.error) throw new ApiError(400, fields.error);
  await updateUserEverywhere(target.email, fields);
  // Blocking immediately terminates the user's BetterAuth sessions.
  if (fields.status === "blocked") await userModel.deleteSessionsForUser(target._id);
  const fresh = await userModel.findAppUserById(target._id);
  return { message: message || "User updated successfully.", user: fresh };
}

const blockUser = (actor, id) => applyAdminAction(
  actor, id, () => ({ status: "blocked", isDisabled: true }), "User blocked successfully."
);

const unblockUser = (actor, id) => applyAdminAction(
  actor, id, () => ({ status: "active", isDisabled: false }), "User unblocked successfully."
);

const promoteUser = (actor, id, role) => applyAdminAction(actor, id, (target) => {
  if (target.status === "blocked") return { error: "Unblock this user before changing their role." };
  if (role === "volunteer" && target.role === "donor") return { role: "volunteer" };
  if (role === "admin" && ["donor", "volunteer"].includes(target.role)) return { role: "admin" };
  return { error: "Invalid role promotion. Donor can become volunteer; donor/volunteer can become admin." };
}, "User role updated successfully.");

module.exports = {
  syncAppUser,
  resolveAppUser,
  updateProfile,
  searchDonors,
  listUsers,
  blockUser,
  unblockUser,
  promoteUser,
};
