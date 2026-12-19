const contactModel = require("../models/contactModel");
const { validateContact } = require("../validators/contactValidator");
const { ApiError } = require("../utils");

async function createContact(body) {
  const { value, error } = validateContact(body);
  if (error) throw new ApiError(400, error);
  await contactModel.create({ ...value, createdAt: new Date() });
  return "Message sent successfully. We will get back to you soon.";
}

module.exports = { createContact };
