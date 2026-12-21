const { ok, sendError, publicUser, publicDonor, parsePagination, pagedOk, PAGE_LIMITS } = require("../utils");
const userService = require("../services/userService");

// Current user — readable even when blocked so the UI can show the blocked state.
async function me(req, res) {
  return ok(res, { user: publicUser(req.appUser) });
}

// Update own profile (email/role/status never accepted).
async function updateMe(req, res) {
  try {
    const user = await userService.updateProfile(req.appUser.email, req.body || {});
    ok(res, { message: "Profile updated successfully.", user: publicUser(user) });
  } catch (e) {
    sendError(res, e, "Failed to update profile.");
  }
}

// Public donor search — active, eligible donors only. Contact email is shown
// only to authenticated viewers; anonymous callers get name/group/location.
async function searchDonors(req, res) {
  try {
    const { donors, total } = await userService.searchDonors(req.query);
    const authenticated = Boolean(req.appUser);
    ok(res, { donors: donors.map((d) => publicDonor(d, { includeEmail: authenticated })), total, authenticated });
  } catch (e) {
    sendError(res, e, "Donor search failed.");
  }
}

async function listUsers(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, { allowedLimits: PAGE_LIMITS });
    const { users, total } = await userService.listUsers(req.query, { skip, limit });
    pagedOk(res, users.map(publicUser), total, page, limit, "users");
  } catch (e) {
    sendError(res, e, "Failed to fetch users.");
  }
}

async function blockUser(req, res) {
  try {
    const { message, user } = await userService.blockUser(req.appUser, req.params.id);
    ok(res, { message, user: publicUser(user) });
  } catch (e) {
    sendError(res, e, "Failed to update user.");
  }
}

async function unblockUser(req, res) {
  try {
    const { message, user } = await userService.unblockUser(req.appUser, req.params.id);
    ok(res, { message, user: publicUser(user) });
  } catch (e) {
    sendError(res, e, "Failed to update user.");
  }
}

async function promoteUser(req, res) {
  try {
    const { message, user } = await userService.promoteUser(req.appUser, req.params.id, req.body?.role);
    ok(res, { message, user: publicUser(user) });
  } catch (e) {
    sendError(res, e, "Failed to update user.");
  }
}

module.exports = { me, updateMe, searchDonors, listUsers, blockUser, unblockUser, promoteUser };
