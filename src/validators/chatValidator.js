const {
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_CHARS,
  MAX_TOTAL_CHARS,
} = require("../constants/chatbot");

const ALLOWED_ROLES = ["user", "assistant"];
// Strip invisible control characters (keep newline, carriage return and tab).
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

// Validate the incoming chat history and return a provider-safe, token-bounded
// transcript: roles are only user/assistant, turns alternate starting with the
// user, and the last turn is always a user message.
function validateChatMessages(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid request body." };
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return { error: "A user message is required." };
  }

  // Only the most recent window of the conversation is relevant / forwarded.
  const recent = body.messages.slice(-MAX_HISTORY_MESSAGES);
  const cleaned = [];

  for (const item of recent) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { error: "Each chat message must be an object with a role and text content." };
    }
    if (!ALLOWED_ROLES.includes(item.role)) {
      return { error: "Each message role must be either 'user' or 'assistant'." };
    }
    if (typeof item.content !== "string") {
      return { error: "Each message must include text content." };
    }
    const text = item.content.replace(CONTROL_CHARS, "").trim();
    if (!text) {
      return { error: "Message content cannot be empty." };
    }
    if (text.length > MAX_MESSAGE_CHARS) {
      return {
        error: `Message is too long. Please keep each message under ${MAX_MESSAGE_CHARS} characters.`,
      };
    }
    cleaned.push({ role: item.role, content: text });
  }

  if (cleaned[cleaned.length - 1].role !== "user") {
    return { error: "A user message is required." };
  }

  // Normalise into alternating user/assistant turns (merge consecutive turns
  // of the same role and drop any leading assistant message).
  const normalized = [];
  for (const message of cleaned) {
    const previous = normalized[normalized.length - 1];
    if (!previous) {
      if (message.role === "user") normalized.push({ ...message });
      continue;
    }
    if (previous.role === message.role) {
      previous.content = `${previous.content}\n\n${message.content}`;
    } else {
      normalized.push({ ...message });
    }
  }

  // Keep the newest turns that fit the total character budget.
  let total = normalized.reduce((sum, message) => sum + message.content.length, 0);
  let start = 0;
  while (total > MAX_TOTAL_CHARS && normalized.length - start > 1) {
    total -= normalized[start].content.length;
    start += 1;
  }
  let result = normalized.slice(start);
  if (result[0]?.role !== "user") result = result.slice(1);

  if (!result.length || result[result.length - 1].role !== "user") {
    return { error: "A user message is required." };
  }
  return { value: result };
}

module.exports = { validateChatMessages };
