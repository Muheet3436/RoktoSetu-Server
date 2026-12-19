const { ok, sendError } = require("../utils");
const uploadService = require("../services/uploadService");

// POST /api/upload/image (multipart, field: image) -> ImgBB hosted URL.
async function upload(req, res) {
  try {
    const data = await uploadService.uploadImage(req.file);
    ok(res, data, 201);
  } catch (e) {
    sendError(res, e, "Image upload failed. Please try again.");
  }
}

module.exports = { upload };
