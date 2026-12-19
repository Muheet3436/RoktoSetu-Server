const express = require("express");
const { verifyToken, verifyTokenAllowBlocked, verifyAdmin, requireActive, optionalAuth } = require("../middlewares/auth");
const controller = require("../controllers/userController");

const router = express.Router();

// Current user — readable even when blocked so the UI can show the blocked state.
router.get("/me", verifyTokenAllowBlocked, controller.me);

// Update own profile (email/role/status never accepted)
router.patch("/me", verifyToken, requireActive, controller.updateMe);

// Public donor search — active, eligible donors only. Contact email is shown
// only to authenticated viewers; anonymous callers get name/group/location.
router.get("/donors/search", optionalAuth, controller.searchDonors);

// ---- Admin: user management ----
router.get("/admin/users", verifyAdmin, controller.listUsers);
router.post("/admin/users/:id/block", verifyAdmin, controller.blockUser);
router.post("/admin/users/:id/unblock", verifyAdmin, controller.unblockUser);
router.post("/admin/users/:id/promote", verifyAdmin, controller.promoteUser);

module.exports = router;
