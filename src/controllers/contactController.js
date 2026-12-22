const { ok, sendError, parsePagination, pagedOk, PAGE_LIMITS } = require("../utils");
const contactService = require("../services/contactService");

const pub = (m) => m && { ...m, _id: String(m._id) };

// Public submission (storage only; inbox reads are admin-only below).
async function create(req, res) {
  try {
    const message = await contactService.createContact(req.body || {});
    ok(res, { message }, 201);
  } catch (e) {
    sendError(res, e, "Failed to send message.");
  }
}

// Admin inbox listing (route-guarded by verifyAdmin).
async function list(req, res) {
  try {
    const { page, limit, skip } = parsePagination(req.query, { allowedLimits: PAGE_LIMITS });
    const { messages, total, counts } = await contactService.listMessages(req.query, { skip, limit });
    pagedOk(res, messages.map(pub), total, page, limit, "messages", { counts });
  } catch (e) {
    sendError(res, e, "Failed to fetch contact messages.");
  }
}

// Admin: single message detail.
async function detail(req, res) {
  try {
    const message = await contactService.getMessage(req.params.id);
    ok(res, { message: pub(message) });
  } catch (e) {
    sendError(res, e, "Failed to fetch contact message.");
  }
}

// Admin: mark read/unread.
async function updateStatus(req, res) {
  try {
    const message = await contactService.setMessageStatus(req.params.id, req.body || {});
    ok(res, { message: pub(message) });
  } catch (e) {
    sendError(res, e, "Failed to update message status.");
  }
}

// Admin: delete a message.
async function remove(req, res) {
  try {
    await contactService.deleteMessage(req.params.id);
    ok(res, { message: "Message deleted successfully." });
  } catch (e) {
    sendError(res, e, "Failed to delete message.");
  }
}

module.exports = { create, list, detail, updateStatus, remove };
