const express = require("express");
const { verifyToken } = require("../middlewares/auth");
const controller = require("../controllers/statsController");

const router = express.Router();

// Dashboard statistics (role-aware aggregates)
router.get("/dashboard/stats", verifyToken, controller.dashboard);

// Public stats for homepage
router.get("/public/stats", controller.publicStats);

module.exports = router;
