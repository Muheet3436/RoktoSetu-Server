const { ObjectId } = require("mongodb");

const isValidId = (id) => typeof id === "string" && ObjectId.isValid(id);
const validText = (v) => typeof v === "string" && v.trim().length > 0;
const textWithin = (v, max) => typeof v === "string" && v.trim().length > 0 && v.trim().length <= max;

module.exports = { isValidId, validText, textWithin };
