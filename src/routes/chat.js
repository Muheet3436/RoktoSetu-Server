const express = require("express");
const { verifyToken } = require("../middleware");
const { errorResponse, ok } = require("../utils");

const router = express.Router();
const SYSTEM = "You are the RoktoSetu assistant, a helpful guide about blood donation. Answer questions about donor eligibility, preparation before donation, the donation process, aftercare, and common FAQs. Be concise, friendly and accurate. Always include a disclaimer that this is general information only and users should consult qualified healthcare professionals for personal medical advice. Never claim to diagnose or give personal medical advice.";

async function askGemini(messages) {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  const contents = messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data?.error?.message || "AI provider error.");
  return data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
}

async function askOpenAI(messages) {
  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({ model: process.env.OPENAI_MODEL || "gpt-4o-mini", messages: [{ role: "system", content: SYSTEM }, ...messages] }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(data?.error?.message || "AI provider error.");
  return data?.choices?.[0]?.message?.content || "";
}

// POST /api/chat { messages: [{role,content}] } — real AI only, key server-side.
router.post("/chat", verifyToken, async (req, res) => {
  try {
    const incoming = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const messages = incoming.filter((m) => ["user", "assistant"].includes(m?.role) && typeof m.content === "string" && m.content.trim()).slice(-20)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    if (!messages.length || messages[messages.length - 1].role !== "user") return errorResponse(res, 400, "A user message is required.");
    let reply = "";
    if (process.env.GEMINI_API_KEY) reply = await askGemini(messages);
    else if (process.env.OPENAI_API_KEY) reply = await askOpenAI(messages);
    else return errorResponse(res, 503, "AI chat is not configured on the server yet. Please set GEMINI_API_KEY or OPENAI_API_KEY.");
    if (!reply.trim()) return errorResponse(res, 502, "The AI returned an empty response. Please try again.");
    ok(res, { reply: reply.trim(), disclaimer: "General information only — please consult qualified healthcare professionals for personal medical advice." });
  } catch (e) { console.error("Chat error:", e.message); errorResponse(res, 502, "Chatbot is temporarily unavailable. Please try again later."); }
});

module.exports = router;
