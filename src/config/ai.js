const { GoogleGenAI, ThinkingLevel } = require("@google/genai");
const { SYSTEM_INSTRUCTION, MAX_OUTPUT_TOKENS } = require("../constants/chatbot");

// The Google GenAI client is created lazily so a missing key never crashes the
// server at startup, and the key never leaves this server-side module.
let client = null;

const getApiKey = () => (process.env.GEMINI_API_KEY || "").trim();
const getChatModel = () => (process.env.GEMINI_AI_MODEL || "").trim();
const isAiConfigured = () => Boolean(getApiKey() && getChatModel());

function getClient() {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  if (!client) client = new GoogleGenAI({ apiKey });
  return client;
}

// Gemma 4 supports thinking levels; minimal keeps chat answers fast and avoids
// wasting the output token budget on internal reasoning.
function buildGenerationConfig(signal) {
  return {
    systemInstruction: SYSTEM_INSTRUCTION,
    temperature: 0.6,
    topP: 0.9,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    abortSignal: signal,
  };
}

function buildContents(messages) {
  return messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));
}

module.exports = {
  getApiKey,
  getChatModel,
  isAiConfigured,
  getClient,
  buildGenerationConfig,
  buildContents,
};
