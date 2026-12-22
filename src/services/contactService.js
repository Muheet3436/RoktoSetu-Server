const contactModel = require("../models/contactModel");
const { validateContact, validateMessageStatus, MESSAGE_STATUSES } = require("../validators/contactValidator");
const { isValidId } = require("../validators/common");
const { ApiError } = require("../utils");

async function createContact(body) {
  const { value, error } = validateContact(body);
  if (error) throw new ApiError(400, error);
  await contactModel.create({ ...value, status: "unread", createdAt: new Date() });
  return "Message sent successfully. We will get back to you soon.";
}

// Admin inbox listing: optional status filter (all|read|unread) + counts
// for the filter tabs/badge. Authorization is enforced by the route guard
// (verifyAdmin) — this service only shapes data.
async function listMessages(query, { skip, limit }) {
  const filter = {};
  if (query.status && query.status !== "all") {
    if (!MESSAGE_STATUSES.includes(query.status)) throw new ApiError(400, "Invalid status filter.");
    filter.status = query.status;
  }
  const [total, messages, countAgg] = await Promise.all([
    contactModel.count(filter),
    contactModel.findMany(filter, { sort: { createdAt: -1 }, skip, limit }),
    contactModel.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);
  const counts = { all: 0, read: 0, unread: 0 };
  for (const row of countAgg) {
    if (row._id in counts) counts[row._id] = row.count;
    counts.all += row.count;
  }
  // Legacy documents (pre-status field) count as unread.
  const legacy = await contactModel.count({ status: { $exists: false } });
  if (legacy) { counts.unread += legacy; counts.all += legacy; }
  return { messages, total, counts };
}

async function getMessage(id) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid message ID.");
  const message = await contactModel.findById(id);
  if (!message) throw new ApiError(404, "Message not found.");
  return normalize(message);
}

async function setMessageStatus(id, body) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid message ID.");
  const { value: status, error } = validateMessageStatus(body);
  if (error) throw new ApiError(400, error);
  const updated = await contactModel.updateById(id, { status, updatedAt: new Date() });
  if (!updated.matchedCount) throw new ApiError(404, "Message not found.");
  return contactModel.findById(id).then(normalize);
}

async function deleteMessage(id) {
  if (!isValidId(id)) throw new ApiError(400, "Invalid message ID.");
  const removed = await contactModel.removeById(id);
  if (!removed.deletedCount) throw new ApiError(404, "Message not found.");
}

function normalize(message) {
  if (!message) return message;
  return { ...message, status: MESSAGE_STATUSES.includes(message.status) ? message.status : "unread" };
}

module.exports = { createContact, listMessages, getMessage, setMessageStatus, deleteMessage };
