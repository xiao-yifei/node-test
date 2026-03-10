const express = require("express");
const {
  findAll,
  findById,
  create,
  update,
  remove,
} = require("./videoStore");
const { authMiddleware, requireAdmin } = require("../auth/jwtAuth");

const router = express.Router();

/**
 * 视频模块接口：
 * GET    /api/videos      获取全部视频
 * GET    /api/videos/:id  根据 id 获取单个视频
 * POST   /api/videos      创建视频（仅管理员）
 * PUT    /api/videos/:id  更新视频（仅管理员）
 * DELETE /api/videos/:id  删除视频（仅管理员）
 */

router.get("/", async (req, res) => {
  try {
    const videos = await findAll();
    return res.json(videos);
  } catch (err) {
    console.error("videos list error:", err.message);
    return res.status(500).json({ message: "获取视频列表失败" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const video = await findById(req.params.id);
    if (!video) {
      return res.status(404).json({ message: "视频不存在" });
    }
    return res.json(video);
  } catch (err) {
    console.error("video get error:", err.message);
    return res.status(500).json({ message: "获取视频失败" });
  }
});

router.post("/", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const { id, title, src } = body;

    if (!id || !title || !src) {
      return res.status(400).json({ message: "id、title、src 为必填项" });
    }

    const existing = await findById(id);
    if (existing) {
      return res.status(409).json({ message: "视频 id 已存在" });
    }

    const video = await create({
      id: String(id).trim(),
      title: String(title).trim(),
      excerpt: body.excerpt,
      cover: body.cover,
      src: String(src).trim(),
      tags: body.tags,
    });

    return res.status(201).json(video);
  } catch (err) {
    console.error("video create error:", err.message);
    return res.status(500).json({ message: "创建视频失败" });
  }
});

router.put("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const existing = await findById(id);
    if (!existing) {
      return res.status(404).json({ message: "视频不存在" });
    }

    const body = req.body || {};
    const video = await update(id, {
      title: body.title,
      excerpt: body.excerpt,
      cover: body.cover,
      src: body.src,
      tags: body.tags,
    });

    return res.json(video);
  } catch (err) {
    console.error("video update error:", err.message);
    return res.status(500).json({ message: "更新视频失败" });
  }
});

router.delete("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const deleted = await remove(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: "视频不存在" });
    }
    return res.status(200).json({ message: "删除成功" });
  } catch (err) {
    console.error("video delete error:", err.message);
    return res.status(500).json({ message: "删除视频失败" });
  }
});

module.exports = router;
