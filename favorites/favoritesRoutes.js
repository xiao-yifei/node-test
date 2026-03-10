const express = require("express");
const { findByUserId, add, remove, checkFavorite } = require("./favoritesStore");
const { authMiddleware } = require("../auth/jwtAuth");

const router = express.Router();

router.use(authMiddleware);

router.get("/", async (req, res) => {
  try {
    const userId = req.user.sub;
    const list = await findByUserId(userId);
    return res.json(list);
  } catch (err) {
    console.error("favorites list error:", err.message);
    return res.status(500).json({ message: "获取收藏失败" });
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
    if (targetType !== "article" && targetType !== "video") {
      return res.status(400).json({ message: "targetType 仅支持 article、video" });
    }
    const item = await add(userId, targetType, targetId, target || {});
    return res.status(201).json(item);
  } catch (err) {
    if (String(err.message).includes("SQLITE_CONSTRAINT")) {
      const list = await findByUserId(req.user.sub);
      const existing = list.find(
        (f) =>
          f.targetType === req.body?.targetType && String(f.targetId) === String(req.body?.targetId)
      );
      if (existing) return res.status(201).json(existing);
    }
    console.error("favorites add error:", err.message);
    return res.status(500).json({ message: "添加收藏失败" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ message: "无效的 id" });
    const userId = req.user.sub;
    const deleted = await remove(id, userId);
    if (!deleted) return res.status(404).json({ message: "收藏不存在" });
    return res.status(200).json({ message: "取消收藏成功" });
  } catch (err) {
    console.error("favorites delete error:", err.message);
    return res.status(500).json({ message: "取消收藏失败" });
  }
});

router.get("/check", async (req, res) => {
  try {
    const userId = req.user.sub;
    const { targetType, targetId } = req.query || {};
    if (!targetType || !targetId) {
      return res.status(400).json({ message: "targetType、targetId 为必填项" });
    }
    const favorited = await checkFavorite(userId, targetType, targetId);
    return res.json({ favorited });
  } catch (err) {
    console.error("favorites check error:", err.message);
    return res.status(500).json({ message: "检查收藏失败" });
  }
});

module.exports = router;
