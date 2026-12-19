const { ApiError } = require("../utils");

// Upload an in-memory image to ImgBB. The API key stays server-side.
async function uploadImage(file) {
  if (!file) throw new ApiError(400, "Image file is required.");
  if (!process.env.IMGBB_API_KEY) throw new ApiError(503, "Image upload is not configured on the server.");
  try {
    const form = new FormData();
    form.append("image", new Blob([file.buffer], { type: file.mimetype }), file.originalname || "image.jpg");
    const resp = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(process.env.IMGBB_API_KEY)}`, { method: "POST", body: form });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.data?.url) throw new ApiError(502, data?.error?.message || "ImgBB upload failed.");
    return { url: data.data.url, displayUrl: data.data.display_url || data.data.url };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error("ImgBB error:", e.message);
    throw new ApiError(502, "Image upload failed. Please try again.");
  }
}

module.exports = { uploadImage };
