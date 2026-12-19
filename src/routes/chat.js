const express = require("express");
const { verifyToken } = require("../middleware");
const { errorResponse, ok } = require("../utils");

const router = express.Router();
const DISCLAIMER = "General information only — please consult qualified healthcare professionals for personal medical advice.";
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

// Curated, general-information fallback used only when no AI key is configured
// (or the provider is temporarily unreachable). These are standard public
// blood-donation guidance points, not personalised medical advice.
const FAQ = [
  {
    keys: ["eligib", "eligible", "can i donate", "who can donate", "age", "weight", "medical condition", "qualify"],
    text: "General donor eligibility (final decision is always made by the blood bank's medical staff):\n• Usually healthy adults roughly aged 18–60 (some centres accept regular donors up to 65).\n• A minimum body weight of about 50 kg.\n• Haemoglobin, blood pressure, pulse and temperature within the centre's accepted range.\n• No active fever or infection, and not pregnant or breastfeeding.\n• Recent surgery, tattoo/piercing, certain travel or medicines may require a waiting period.\nTell the screening staff about all medicines and health conditions so they can assess you safely.",
  },
  {
    keys: ["prepar", "before donat", "eat", "food", "drink", "sleep", "alcohol", "ready"],
    text: "Before donating:\n• Get a good night's sleep and eat a normal, iron-rich meal a few hours beforehand (avoid very fatty meals).\n• Drink plenty of water so you are well hydrated.\n• Avoid alcohol before donating.\n• Bring a valid photo ID and a list of any medicines you take.\n• If you feel unwell or have a fever on the day, postpone your donation.",
  },
  {
    keys: ["process", "during", "how is", "what happens", "how long", "screening", "needle", "amount"],
    text: "During donation:\n1. Registration and ID check.\n2. Confidential health questionnaire and a mini check (haemoglobin, blood pressure, pulse, temperature).\n3. A small finger-prick test is common to check haemoglobin.\n4. The donation itself usually takes about 8–12 minutes and collects roughly one unit (about 350–450 ml), depending on the centre.\n5. You then rest for 10–15 minutes with a snack and drink before leaving.",
  },
  {
    keys: ["after", "aftercare", "recover", "rest", "bandage", "dizzy", "next day", "care"],
    text: "After donating:\n• Keep the bandage on for a few hours and keep the spot clean.\n• Drink extra fluids and eat a snack; avoid alcohol for the rest of the day.\n• Avoid heavy lifting, strenuous exercise or driving if you feel light-headed for about 24 hours.\n• Eat iron-rich foods (e.g. leafy greens, lentils, lean meat) to help replenish iron.\n• If you feel dizzy, sit or lie down and raise your legs; if bleeding or feeling unwell persists, contact the blood bank or a healthcare professional.",
  },
  {
    keys: ["how often", "interval", "again", "frequency"],
    text: "Donation frequency depends on local blood-bank rules and your health. Many centres require a minimum gap (commonly around 3 months) between whole-blood donations. Follow the guidance of your local blood bank and have your haemoglobin checked before donating again.",
  },
  {
    keys: ["blood group", "universal", "o-", "ab+", "type", "compatib"],
    text: "All eight blood groups (A+, A−, B+, B−, AB+, AB−, O+, O−) are needed. O− red cells are often called the universal red-cell donor type because they can be given to more patients in emergencies, but every blood group helps patients and hospitals. Your blood bank matches donors and patients safely.",
  },
  {
    keys: ["covid", "medic", "medicine", "antibiotic", "tattoo", "piercing", "surgery"],
    text: "Medicines, recent illness, surgery, tattoos or piercings can affect eligibility and may require a waiting period. Rules vary by treatment and by centre, so please share your full medication and medical history with the blood bank's screening staff — they will decide whether you can donate today.",
  },
];

function fallbackReply(messages) {
  const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content || "";
  const q = lastUser.toLowerCase();
  const hit = FAQ.find((item) => item.keys.some((k) => q.includes(k)));
  const intro = hit ? "" : "I can help with general questions about blood donor eligibility, preparing before donation, the donation process, aftercare and common blood-donation FAQs.\n\n";
  return `${intro}${hit ? hit.text : "Try asking: “Am I eligible to donate blood?”, “How should I prepare?”, “What happens during donation?” or “What aftercare do I need?”"}`;
}

// POST /api/chat { messages: [{role,content}] } — AI when a key is configured,
// otherwise a curated general-information fallback. Keys stay server-side.
router.post("/chat", verifyToken, async (req, res) => {
  try {
    const incoming = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const messages = incoming.filter((m) => ["user", "assistant"].includes(m?.role) && typeof m.content === "string" && m.content.trim()).slice(-20)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
    if (!messages.length || messages[messages.length - 1].role !== "user") return errorResponse(res, 400, "A user message is required.");

    let reply = "";
    let source = "curated-faq";
    const aiConfigured = Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY);
    if (aiConfigured) {
      try {
        reply = process.env.GEMINI_API_KEY ? await askGemini(messages) : await askOpenAI(messages);
        if (reply.trim()) source = "ai";
      } catch (e) {
        console.error("AI provider error, using curated fallback:", e.message);
      }
    }
    if (!reply.trim()) reply = fallbackReply(messages);
    ok(res, { reply: reply.trim(), source, disclaimer: DISCLAIMER });
  } catch (e) { console.error("Chat error:", e.message); errorResponse(res, 502, "Chatbot is temporarily unavailable. Please try again later."); }
});

module.exports = router;
