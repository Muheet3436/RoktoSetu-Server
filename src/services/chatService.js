const {
  isAiConfigured, getClient, getChatModel, buildGenerationConfig, buildContents,
} = require("../config/ai");
const { fallbackReply } = require("./chatFallback");
const {
  DISCLAIMER, REQUEST_TIMEOUT_MS,
  AI_NOT_CONFIGURED_NOTICE, AI_UNAVAILABLE_NOTICE, AI_BUSY_NOTICE,
  AI_MODEL_UNAVAILABLE_NOTICE, AI_EMPTY_NOTICE,
} = require("../constants/chatbot");

const RETRY_DELAYS_MS = [600, 1600];
const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

function abortError() {
  const error = new Error("Request aborted.");
  error.name = "AbortError";
  return error;
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(abortError());
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function timeoutSignal(signal) {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

// Classify provider failures so temporary problems can be retried once while
// invalid credentials or unsupported models are never retried.
function classifyProviderError(error) {
  const status = Number(error?.status || 0);
  const message = String(error?.message || "AI provider error.");
  const lower = message.toLowerCase();
  if (/empty ai response/i.test(message)) return { kind: "empty", status, transient: false };
  if (
    error?.name === "TimeoutError" ||
    error?.name === "AbortError" ||
    /\btime(?:d)?\s*out\b|\btimeout\b|\baborted\b/i.test(lower)
  ) return { kind: "timeout", status, transient: false };
  if (status === 401 || status === 403) return { kind: "auth", status, transient: false };
  if (/api[ _-]?key|invalid credential|unauthenticated|permission denied/i.test(lower)) {
    return { kind: "auth", status, transient: false };
  }
  if (status === 404) return { kind: "model", status, transient: false };
  if (/model\b.*\bnot found\b|\bnot found\b.*\bmodel\b|unsupported model/i.test(lower)) {
    return { kind: "model", status, transient: false };
  }
  if (status === 400) return { kind: "invalid_request", status, transient: false };
  if (status === 429) return { kind: "rate_limit", status, transient: true };
  if ([500, 502, 503, 504].includes(status)) return { kind: "provider", status, transient: true };
  if (/quota|rate limit|too many requests|resource[_ ]?exhausted|overloaded|temporarily unavailable/i.test(lower)) {
    return { kind: "rate_limit", status, transient: true };
  }
  if (/fetch failed|network|econn|enotfound|socket|connection|eai_again/i.test(lower)) {
    return { kind: "network", status, transient: true };
  }
  return { kind: "unknown", status, transient: false };
}

function noticeForKind(kind) {
  if (kind === "model") return AI_MODEL_UNAVAILABLE_NOTICE;
  if (kind === "rate_limit") return AI_BUSY_NOTICE;
  if (kind === "empty") return AI_EMPTY_NOTICE;
  return AI_UNAVAILABLE_NOTICE;
}

function safeProviderMessage(error) {
  const key = (process.env.GEMINI_API_KEY || "").trim();
  let message = String(error?.message || "AI provider error.");
  if (key) message = message.split(key).join("[redacted]");
  return message;
}

function logProviderError(error, info) {
  const status = info?.status ? `, status ${info.status}` : "";
  console.error(`[chatbot] AI provider error (${info?.kind || "unknown"}${status}): ${safeProviderMessage(error)}`);
}

function fallbackResult(messages, notice) {
  return {
    reply: fallbackReply(messages),
    source: "curated-faq",
    disclaimer: DISCLAIMER,
    notice,
    fallback: true,
  };
}

async function generateContent(messages, signal) {
  const ai = getClient();
  if (!ai) throw new Error("AI client is not configured.");
  return ai.models.generateContent({
    model: getChatModel(),
    contents: buildContents(messages),
    config: buildGenerationConfig(signal),
  });
}

async function generateContentStream(messages, signal) {
  const ai = getClient();
  if (!ai) throw new Error("AI client is not configured.");
  return ai.models.generateContentStream({
    model: getChatModel(),
    contents: buildContents(messages),
    config: buildGenerationConfig(signal),
  });
}

// Nonstreaming reply used by POST /api/chat.
async function getReply(messages, { signal } = {}) {
  if (!isAiConfigured()) return fallbackResult(messages, AI_NOT_CONFIGURED_NOTICE);
  const combined = timeoutSignal(signal);
  let lastError;
  let lastInfo;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    try {
      const response = await generateContent(messages, combined);
      const reply = (response.text || "").trim();
      if (!reply) throw new Error("Empty AI response.");
      return { reply, source: "ai", disclaimer: DISCLAIMER };
    } catch (error) {
      lastError = error;
      if (signal?.aborted) throw error;
      const info = classifyProviderError(error);
      lastInfo = info;
      if (info.transient && attempt < MAX_ATTEMPTS - 1) {
        await sleep(RETRY_DELAYS_MS[attempt] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1], signal);
        continue;
      }
      break;
    }
  }

  logProviderError(lastError, lastInfo);
  return fallbackResult(messages, noticeForKind(lastInfo?.kind));
}

// Streaming reply used by POST /api/chat/stream. Chunks are forwarded through
// onChunk as soon as the provider yields them. A fallback is returned only when
// no text has been emitted yet, so partial AI output is never silently mixed
// with a curated answer.
async function streamChat(messages, { signal, onChunk }) {
  if (!isAiConfigured()) return fallbackResult(messages, AI_NOT_CONFIGURED_NOTICE);
  const combined = timeoutSignal(signal);
  let emitted = false;
  let lastError;
  let lastInfo;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    let reply = "";
    try {
      const stream = await generateContentStream(messages, combined);
      for await (const chunk of stream) {
        if (signal?.aborted) throw abortError();
        const text = typeof chunk.text === "string" ? chunk.text : "";
        if (!text) continue;
        reply += text;
        emitted = true;
        await onChunk(text);
      }
      if (!reply.trim()) throw new Error("Empty AI response.");
      return { reply: reply.trim(), source: "ai", disclaimer: DISCLAIMER };
    } catch (error) {
      lastError = error;
      if (signal?.aborted) throw error;
      const info = classifyProviderError(error);
      lastInfo = info;
      if (!emitted && info.transient && attempt < MAX_ATTEMPTS - 1) {
        await sleep(RETRY_DELAYS_MS[attempt] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1], signal);
        continue;
      }
      break;
    }
  }

  logProviderError(lastError, lastInfo);
  if (!emitted) return fallbackResult(messages, noticeForKind(lastInfo?.kind));
  throw lastError;
}

module.exports = { getReply, streamChat, classifyProviderError };
