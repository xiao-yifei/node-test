const express = require("express");
const {
  findByUserId,
  countUnread,
  markRead,
  markAllRead,
} = require("./notificationStore");
const { authMiddleware } = require("../auth/jwtAuth");

const router = express.Router();

// 所有接口均需登录
router.use(authMiddleware);

router.get("/", async (req, res) => {
  try {
    const userId = req.user.sub;
    const unreadOnly = req.query.unread === "true";
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
    const list = await findByUserId(userId, { limit, unreadOnly });
    const unreadCount = await countUnread(userId);
    return res.json({ list, unreadCount });
  } catch (err) {
    console.error("notifications list error:", err.message);
    return res.status(500).json({ message: "获取通知列表失败" });
  }
});

router.get("/unread-count", async (req, res) => {
  try {
    const userId = req.user.sub;
    const count = await countUnread(userId);
    return res.json({ count });
  } catch (err) {
    console.error("notifications count error:", err.message);
    return res.status(500).json({ message: "获取未读数量失败" });
  }
});

router.patch("/:id/read", async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const userId = req.user.sub;
    const notification = await markRead(id, userId);
    if (!notification) {
      return res.status(404).json({ message: "通知不存在" });
    }
    return res.json(notification);
  } catch (err) {
    console.error("notification mark read error:", err.message);
    return res.status(500).json({ message: "标记已读失败" });
  }
});

router.patch("/read-all", async (req, res) => {
  try {
    const userId = req.user.sub;
    const count = await markAllRead(userId);
    return res.json({ count });
  } catch (err) {
    console.error("notifications mark all read error:", err.message);
    return res.status(500).json({ message: "全部标记已读失败" });
  }
});

module.exports = router;
