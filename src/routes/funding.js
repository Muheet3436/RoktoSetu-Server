const express = require("express");
const { verifyToken, requireActive } = require("../middlewares/auth");
const controller = require("../controllers/fundingController");

const router = express.Router();

// Webhook FIRST with raw body (mounted before express.json)
router.post("/funding/webhook", express.raw({ type: "application/json" }), controller.webhook);

router.use(express.json({ limit: "1mb" }));

// Public list of successful contributions
router.get("/funding", controller.list);

// Create checkout session (amount validated server-side)
router.post("/funding/create-checkout-session", verifyToken, requireActive, controller.createCheckout);

// Server-side verification after redirect (complement to webhook; idempotent)
router.post("/funding/verify-session", verifyToken, controller.verify);

module.exports = router;
