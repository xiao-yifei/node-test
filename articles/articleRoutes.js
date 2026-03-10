const express = require("express");
const {
  findAll,
  findById,
  create,
  update,
  remove,
} = require("./articleStore");
const { authMiddleware, requireAdmin } = require("../auth/jwtAuth");

const router = express.Router();

/**
 * 文章模块接口：
 * GET    /api/articles      获取全部文章
 * GET    /api/articles/:id  根据 id 获取单篇文章
 * POST   /api/articles      创建文章（仅管理员）
 * PUT    /api/articles/:id  更新文章（仅管理员）
 * DELETE /api/articles/:id  删除文章（仅管理员）
 */

router.get("/", async (req, res) => {
  try {
    const articles = await findAll();
    return res.json(articles);
  } catch (err) {
    console.error("articles list error:", err.message);
    return res.status(500).json({ message: "获取文章列表失败" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const article = await findById(req.params.id);
    if (!article) {
      return res.status(404).json({ message: "文章不存在" });
    }
    return res.json(article);
  } catch (err) {
    console.error("article get error:", err.message);
    return res.status(500).json({ message: "获取文章失败" });
  }
});

router.post("/", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const { id, title } = body;

    if (!id || !title) {
      return res.status(400).json({ message: "id 和 title 为必填项" });
    }

    const existing = await findById(id);
    if (existing) {
      return res.status(409).json({ message: "文章 id 已存在" });
    }

    const article = await create({
      id: String(id).trim(),
      title: String(title).trim(),
      excerpt: body.excerpt,
      content: body.content,
      cover: body.cover,
      tags: body.tags,
    });

    return res.status(201).json(article);
  } catch (err) {
    console.error("article create error:", err.message);
    return res.status(500).json({ message: "创建文章失败" });
  }
});

router.put("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const existing = await findById(id);
    if (!existing) {
      return res.status(404).json({ message: "文章不存在" });
    }

    const body = req.body || {};
    const article = await update(id, {
      title: body.title,
      excerpt: body.excerpt,
      content: body.content,
      cover: body.cover,
      tags: body.tags,
    });

    return res.json(article);
  } catch (err) {
    console.error("article update error:", err.message);
    return res.status(500).json({ message: "更新文章失败" });
  }
});

router.delete("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const deleted = await remove(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: "文章不存在" });
    }
    return res.status(200).json({ message: "删除成功" });
  } catch (err) {
    console.error("article delete error:", err.message);
    return res.status(500).json({ message: "删除文章失败" });
  }
});

module.exports = router;
