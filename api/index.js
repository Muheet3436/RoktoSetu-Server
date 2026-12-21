// Vercel serverless entry (see vercel.json rewrites). The full Express app
// lives in ../server.js and is dual-mode: importing it here exports the app
// without listen(); `node server.js` (Render/local) listens as before.
module.exports = require("../server.js");
