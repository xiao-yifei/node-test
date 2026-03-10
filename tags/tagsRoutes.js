const express = require("express");
const { findAll: findAllArticles } = require("../articles/articleStore");
const { findAll: findAllVideos } = require("../videos/videoStore");

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    const [articles, videos] = await Promise.all([
      findAllArticles(),
      findAllVideos(),
    ]);
    const set = new Set();
    for (const a of articles) {
      const tags = Array.isArray(a.tags) ? a.tags : [];
      tags.forEach((t) => t && set.add(String(t).trim()));
    }
    for (const v of videos) {
      const tags = Array.isArray(v.tags) ? v.tags : [];
      tags.forEach((t) => t && set.add(String(t).trim()));
    }
    const list = [...set].filter(Boolean).sort((a, b) => a.localeCompare(b));
    return res.json(list);
  } catch (err) {
    console.error("tags list error:", err.message);
    return res.status(500).json({ message: "获取标签列表失败" });
  }
});

module.exports = router;
