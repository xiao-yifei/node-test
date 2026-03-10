const express = require("express");
const { getStats } = require("./statsStore");
const { authMiddleware, requireAdmin } = require("../auth/jwtAuth");

const router = express.Router();

router.get("/", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const stats = await getStats();
    return res.json(stats);
  } catch (err) {
    console.error("stats error:", err.message);
    return res.status(500).json({ message: "获取统计数据失败" });
  }
});

module.exports = router;
