const express = require("express");
const {
  findByUserId,
  addOrUpdate,
  remove,
  clearAll,
} = require("./historyStore");
const { authMiddleware } = require("../auth/jwtAuth");

const router = express.Router();

router.use(authMiddleware);

router.get("/", async (req, res) => {
  try {
    const userId = req.user.sub;
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
    const list = await findByUserId(userId, limit);
    return res.json(list);
  } catch (err) {
    console.error("history list error:", err.message);
    return res.status(500).json({ message: "获取浏览历史失败" });
  }
});

router.post("/", async (req, res) => {
  try {
    const userId = req.user.sub;
    const body = req.body || {};
    const { targetType, targetId, target } = body;
    if (!targetType || !targetId) {
      return res.status(400).json({ message: "targetType、targetId 为必填项" });
    }
    const item = await addOrUpdate(userId, targetType, targetId, target || {});
    return res.status(201).json(item);
  } catch (err) {
    console.error("history add error:", err.message);
    return res.status(500).json({ message: "添加历史失败" });
  }
});

router.delete("/", async (req, res) => {
  try {
    const userId = req.user.sub;
    const count = await clearAll(userId);
    return res.json({ count, message: "已清空浏览历史" });
  } catch (err) {
    console.error("history clear error:", err.message);
    return res.status(500).json({ message: "清空失败" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ message: "无效的 id" });
    const userId = req.user.sub;
    const deleted = await remove(id, userId);
    if (!deleted) return res.status(404).json({ message: "记录不存在" });
    return res.status(200).json({ message: "删除成功" });
  } catch (err) {
    console.error("history delete error:", err.message);
    return res.status(500).json({ message: "删除失败" });
  }
});

module.exports = router;
