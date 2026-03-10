const express = require("express");
const {
  findAll,
  findById,
  create,
  update,
  remove,
} = require("./bannerStore");
const { authMiddleware, requireAdmin } = require("../auth/jwtAuth");

const router = express.Router();

// 公开：获取启用的轮播列表
router.get("/", async (req, res) => {
  try {
    const enabled = req.query.enabled !== "false";
    const banners = await findAll(enabled);
    return res.json(banners);
  } catch (err) {
    console.error("banners list error:", err.message);
    return res.status(500).json({ message: "获取轮播列表失败" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const banner = await findById(req.params.id);
    if (!banner) return res.status(404).json({ message: "轮播不存在" });
    return res.json(banner);
  } catch (err) {
    console.error("banner get error:", err.message);
    return res.status(500).json({ message: "获取轮播失败" });
  }
});

router.post("/", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const { id, title, image, link, sortOrder, enabled } = body;
    if (!id || !image) {
      return res.status(400).json({ message: "id、image 为必填项" });
    }
    const existing = await findById(id);
    if (existing) {
      return res.status(409).json({ message: "轮播 id 已存在" });
    }
    const banner = await create({
      id: String(id).trim(),
      title: body.title,
      image: String(image).trim(),
      link: body.link,
      sortOrder: body.sortOrder,
      enabled: body.enabled !== false,
    });
    return res.status(201).json(banner);
  } catch (err) {
    console.error("banner create error:", err.message);
    return res.status(500).json({ message: "创建轮播失败" });
  }
});

router.put("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const existing = await findById(id);
    if (!existing) return res.status(404).json({ message: "轮播不存在" });
    const body = req.body || {};
    const banner = await update(id, {
      title: body.title,
      image: body.image,
      link: body.link,
      sortOrder: body.sortOrder,
      enabled: body.enabled,
    });
    return res.json(banner);
  } catch (err) {
    console.error("banner update error:", err.message);
    return res.status(500).json({ message: "更新轮播失败" });
  }
});

router.delete("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const deleted = await remove(req.params.id);
    if (!deleted) return res.status(404).json({ message: "轮播不存在" });
    return res.status(200).json({ message: "删除成功" });
  } catch (err) {
    console.error("banner delete error:", err.message);
    return res.status(500).json({ message: "删除轮播失败" });
  }
});

module.exports = router;
