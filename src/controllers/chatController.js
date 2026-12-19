const { ok, sendError } = require("../utils");
const chatService = require("../services/chatService");

// POST /api/chat { messages: [{role,content}] } — AI when a key is configured,
// otherwise a curated general-information fallback. Keys stay server-side.
async function chat(req, res) {
  try {
    const data = await chatService.getReply(req.body || {});
    ok(res, data);
  } catch (e) {
    sendError(res, e, "Chatbot is temporarily unavailable. Please try again later.");
  }
}

module.exports = { chat };
