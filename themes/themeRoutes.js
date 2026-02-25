const express = require("express");
const {
  findAll,
  findById,
  create,
  update,
  remove,
} = require("./themeStore");
const { authMiddleware, requireAdmin } = require("../auth/jwtAuth");

const router = express.Router();

/**
 * 主题模块接口：
 * GET    /api/themes      获取全部主题
 * GET    /api/themes/:id  根据 id 获取单个主题
 * POST   /api/themes      创建主题
 * PUT    /api/themes/:id  更新主题（全量）
 * PATCH  /api/themes/:id  更新主题（部分）
 * DELETE /api/themes/:id  删除主题
 */

// 获取全部主题
router.get("/", async (req, res) => {
  try {
    const themes = await findAll();
    return res.json(themes);
  } catch (err) {
    console.error("themes list error:", err.message);
    return res.status(500).json({ message: "获取主题列表失败" });
  }
});

// 根据 id 获取单个主题
router.get("/:id", async (req, res) => {
  try {
    const theme = await findById(req.params.id);
    if (!theme) {
      return res.status(404).json({ message: "主题不存在" });
    }
    return res.json(theme);
  } catch (err) {
    console.error("theme get error:", err.message);
    return res.status(500).json({ message: "获取主题失败" });
  }
});

// 创建主题（仅管理员）
router.post("/", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const { id, label } = body;

    if (!id || !label) {
      return res.status(400).json({ message: "id 和 label 为必填项" });
    }

    const existing = await findById(id);
    if (existing) {
      return res.status(409).json({ message: "主题 id 已存在" });
    }

    const theme = await create({
      id: String(id).trim(),
      label: String(label).trim(),
      large: body.large,
      ratio: body.ratio,
      src: body.src,
      alt: body.alt,
      images: body.images,
    });

    return res.status(201).json(theme);
  } catch (err) {
    console.error("theme create error:", err.message);
    return res.status(500).json({ message: "创建主题失败" });
  }
});

// 更新主题（全量，仅管理员）
router.put("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const existing = await findById(id);
    if (!existing) {
      return res.status(404).json({ message: "主题不存在" });
    }

    const body = req.body || {};
    const theme = await update(id, {
      label: body.label,
      large: body.large,
      ratio: body.ratio,
      src: body.src,
      alt: body.alt,
      images: body.images,
    });

    return res.json(theme);
  } catch (err) {
    console.error("theme update error:", err.message);
    return res.status(500).json({ message: "更新主题失败" });
  }
});

// 更新主题（部分，仅管理员）
router.patch("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const id = req.params.id;
    const existing = await findById(id);
    if (!existing) {
      return res.status(404).json({ message: "主题不存在" });
    }

    const theme = await update(id, req.body || {});
    return res.json(theme);
  } catch (err) {
    console.error("theme patch error:", err.message);
    return res.status(500).json({ message: "更新主题失败" });
  }
});

// 删除主题（仅管理员）
router.delete("/:id", authMiddleware, requireAdmin, async (req, res) => {
  try {
    const deleted = await remove(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: "主题不存在" });
    }
    return res.status(200).json({ message: "删除成功" });
  } catch (err) {
    console.error("theme delete error:", err.message);
    return res.status(500).json({ message: "删除主题失败" });
  }
});

module.exports = router;
