const express = require("express");
const { verifyToken } = require("../middlewares/auth");
const { chatRateLimit } = require("../middlewares/chatRateLimit");
const controller = require("../controllers/chatController");

const router = express.Router();

// POST /api/chat/stream { messages: [{role, content}] }
// SSE streaming reply (genuine progressive AI output; curated FAQ fallback when
// the AI provider is not configured or temporarily unavailable).
router.post("/chat/stream", verifyToken, chatRateLimit, controller.stream);

// POST /api/chat { messages: [{role, content}] }
// Nonstreaming reply, kept as the reliable fallback/compatibility endpoint.
router.post("/chat", verifyToken, chatRateLimit, controller.chat);

module.exports = router;
