const multer = require("multer");
const { isAllowedImageType, MAX_IMAGE_BYTES } = require("../validators/uploadValidator");
const { errorResponse } = require("../utils");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES },
  fileFilter: (req, file, cb) => {
    if (isAllowedImageType(file.mimetype)) cb(null, true);
    else cb(new Error("Only JPG, PNG, GIF or WEBP images are allowed."));
  },
});

const singleImage = upload.single("image");

// Parse the multipart `image` field into memory. Multer errors (size/type)
// keep their original 400 message.
function uploadSingleImage(req, res, next) {
  singleImage(req, res, (err) => {
    if (err) return errorResponse(res, 400, err.message || "Image upload failed.");
    next();
  });
}

module.exports = { uploadSingleImage };
