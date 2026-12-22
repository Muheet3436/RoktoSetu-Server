function validateContact(body = {}) {
  const { name, email, message } = body || {};
  if (
    typeof name !== "string" || typeof email !== "string" || typeof message !== "string" ||
    !name.trim() || !email.trim() || !message.trim()
  ) {
    return { error: "Name, email and message are required." };
  }
  if (name.trim().length > 120 || email.trim().length > 200 || message.trim().length > 3000) {
    return { error: "Input is too long." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Invalid email address." };
  return { value: { name: name.trim(), email: email.trim(), message: message.trim() } };
}

const MESSAGE_STATUSES = ["read", "unread"];

function validateMessageStatus(body = {}) {
  const status = body?.status;
  if (!MESSAGE_STATUSES.includes(status)) return { error: "Status must be read or unread." };
  return { value: status };
}

module.exports = { validateContact, validateMessageStatus, MESSAGE_STATUSES };
