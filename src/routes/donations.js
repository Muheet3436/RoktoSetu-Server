const express = require("express");
const { verifyToken, requireActive } = require("../middlewares/auth");
const controller = require("../controllers/donationController");

const router = express.Router();

// Featured pending requests for homepage (limited public fields)
router.get("/public/requests/featured", controller.featured);

// Public pending donation requests list (pending only; no private requester data)
router.get("/public/requests", controller.publicList);

// Create (active authenticated users only; status forced pending)
router.post("/donation-requests", verifyToken, requireActive, controller.create);

// My requests (donor) with pagination + status filter
router.get("/donation-requests/mine", verifyToken, controller.mine);

// Recent 3 own requests (dashboard home)
router.get("/donation-requests/mine/recent", verifyToken, controller.mineRecent);

// Requests accepted by the logged-in donor (My Accepted Donations)
router.get("/donation-requests/accepted", verifyToken, controller.accepted);

// All requests — admin/volunteer manage; donors only see pending public requests
router.get("/donation-requests", verifyToken, controller.listAll);

// Detail (private): owner, assigned donor, admin, volunteer, or pending request for authenticated donors
router.get("/donation-requests/:id", verifyToken, controller.detail);

// Update (owner edits; admin edits any; volunteer NEVER edits content)
router.put("/donation-requests/:id", verifyToken, requireActive, controller.update);

// Delete (owner or admin only; volunteers cannot delete)
router.delete("/donation-requests/:id", verifyToken, requireActive, controller.remove);

// Accept donation — atomic pending -> inprogress (prevents duplicate/conflicting donations)
router.post("/donation-requests/:id/accept", verifyToken, requireActive, controller.accept);

// Status update: inprogress -> done/canceled only. Allowed: owner, assigned donor, admin, volunteer.
router.patch("/donation-requests/:id/status", verifyToken, requireActive, controller.updateStatus);

// Contact reveal: assigned donor (inprogress only) / requester / admin (service-enforced).
router.get("/donation-requests/:id/contact", verifyToken, controller.contact);

// Reopen: canceled -> pending. Owner or admin only (enforced in service).
router.post("/donation-requests/:id/reopen", verifyToken, requireActive, controller.reopen);

module.exports = router;
