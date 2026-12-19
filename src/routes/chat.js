const express = require("express");
const { verifyToken } = require("../middlewares/auth");
const controller = require("../controllers/chatController");

const router = express.Router();

// POST /api/chat { messages: [{role,content}] } — AI when a key is configured,
// otherwise a curated general-information fallback. Keys stay server-side.
router.post("/chat", verifyToken, controller.chat);

module.exports = router;
