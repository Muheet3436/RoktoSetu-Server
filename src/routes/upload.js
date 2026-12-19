const express = require("express");
const { uploadSingleImage } = require("../middlewares/upload");
const controller = require("../controllers/uploadController");

const router = express.Router();

// POST /api/upload/image (multipart, field: image) -> ImgBB hosted URL. Key stays server-side.
// Public (no JWT) so registration avatar upload works before an account exists;
// type/size limits are enforced by the upload middleware.
router.post("/upload/image", uploadSingleImage, controller.upload);

module.exports = router;
