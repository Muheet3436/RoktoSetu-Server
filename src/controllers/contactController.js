const { ok, sendError } = require("../utils");
const contactService = require("../services/contactService");

// Contact form storage.
async function create(req, res) {
  try {
    const message = await contactService.createContact(req.body || {});
    ok(res, { message }, 201);
  } catch (e) {
    sendError(res, e, "Failed to send message.");
  }
}

module.exports = { create };
