const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const isAllowedImageType = (mimetype) => ALLOWED_IMAGE_TYPES.includes(mimetype);

module.exports = { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, isAllowedImageType };
