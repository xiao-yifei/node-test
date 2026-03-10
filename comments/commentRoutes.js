const express = require("express");
const {
  findByTarget,
  findByUserId,
  create,
  remove,
  like,
} = require("./commentStore");
const { authMiddleware } = require("../auth/jwtAuth");
const { findUsersByRole } = require("../auth/userStore");
const { create: createNotification } = require("../notifications/notificationStore");
const { findById: findArticleById } = require("../articles/articleStore");
const { findById: findVideoById } = require("../videos/videoStore");

const router = express.Router();

// 我的评论（需登录）
router.get("/my", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.sub;
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
    const list = await findByUserId(userId, limit);
    const enriched = await Promise.all(
      list.map(async (c) => {
        let targetTitle = "未知";
        try {
          if (c.targetType === "article") {
            const a = await findArticleById(c.targetId);
            if (a && a.title) targetTitle = a.title;
          } else if (c.targetType === "video") {
            const v = await findVideoById(c.targetId);
            if (v && v.title) targetTitle = v.title;
          }
        } catch (_) {}
        return { ...c, targetTitle };
      })
    );
    return res.json(enriched);
  } catch (err) {
    console.error("comments my error:", err.message);
    return res.status(500).json({ message: "获取我的评论失败" });
  }
});

// 公开：获取某内容的评论列表
router.get("/", async (req, res) => {
  try {
    const { targetType, targetId } = req.query;
    if (!targetType || !targetId) {
      return res.status(400).json({ message: "targetType、targetId 为必填项" });
    }
    const list = await findByTarget(targetType, targetId);
    return res.json(list);
  } catch (err) {
    console.error("comments list error:", err.message);
    return res.status(500).json({ message: "获取评论列表失败" });
  }
});

// 发表评论（需登录）
router.post("/", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.sub;
    const body = req.body || {};
    const { targetType, targetId, content, parentId } = body;
    if (!targetType || !targetId || !content) {
      return res.status(400).json({ message: "targetType、targetId、content 为必填项" });
    }
    const trimmed = String(content).trim();
    if (trimmed.length === 0) {
      return res.status(400).json({ message: "评论内容不能为空" });
    }
    const comment = await create({
      targetType: String(targetType).trim(),
      targetId: String(targetId).trim(),
      userId,
      content: trimmed,
      parentId: parentId || null,
    });

    // 新评论时通知所有管理员（排除评论者本人）
    try {
      const admins = await findUsersByRole("admin");
      const link = `/${targetType}/${targetId}`;
      for (const admin of admins) {
        if (admin.id === userId) continue;
        await createNotification({
          userId: admin.id,
          type: "comment",
          title: "新评论",
          content: `${req.user.username || "用户"} 在${targetType === "article" ? "文章" : "视频"}中发表了评论`,
          link,
        });
      }
    } catch (notifErr) {
      console.warn("comment notification create error:", notifErr.message);
    }

    return res.status(201).json(comment);
  } catch (err) {
    console.error("comment create error:", err.message);
    return res.status(500).json({ message: "发表评论失败" });
  }
});

// 删除自己的评论
router.delete("/:id", authMiddleware, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userId = req.user.sub;
    const deleted = await remove(id, userId);
    if (!deleted) return res.status(404).json({ message: "评论不存在或无权删除" });
    return res.status(200).json({ message: "删除成功" });
  } catch (err) {
    console.error("comment delete error:", err.message);
    return res.status(500).json({ message: "删除评论失败" });
  }
});

// 点赞评论（可选：需登录或公开）
router.post("/:id/like", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const comment = await like(id);
    if (!comment) return res.status(404).json({ message: "评论不存在" });
    return res.json(comment);
  } catch (err) {
    console.error("comment like error:", err.message);
    return res.status(500).json({ message: "点赞失败" });
  }
});

module.exports = router;
