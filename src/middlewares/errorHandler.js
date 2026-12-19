// JSON 404 for unmatched API routes.
function notFound(req, res) {
  res.status(404).json({ success: false, message: "API route not found." });
}

// Final error boundary. Controllers translate expected errors themselves; this
// catches anything unexpected (e.g. malformed JSON body parser errors).
function errorHandler(error, req, res, next) {
  console.error("Server error:", error);
  if (res.headersSent) return next(error);
  res.status(500).json({ success: false, message: "Internal server error." });
}

module.exports = { notFound, errorHandler };
