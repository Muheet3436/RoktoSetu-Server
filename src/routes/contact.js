const express = require("express");
const { verifyAdmin } = require("../middlewares/auth");
const controller = require("../controllers/contactController");

const router = express.Router();

// Public submission (no login required).
router.post("/contact", controller.create);

// Admin inbox: verifyAdmin = valid JWT + admin role (enforced server-side).
router.get("/contact-messages", verifyAdmin, controller.list);
router.get("/contact-messages/:id", verifyAdmin, controller.detail);
router.patch("/contact-messages/:id/status", verifyAdmin, controller.updateStatus);
router.delete("/contact-messages/:id", verifyAdmin, controller.remove);

module.exports = router;
