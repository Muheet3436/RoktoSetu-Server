const express = require("express");
const controller = require("../controllers/contactController");

const router = express.Router();

// Contact form (public)
router.post("/contact", controller.create);

module.exports = router;
