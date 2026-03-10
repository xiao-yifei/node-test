require("dotenv").config();
const express = require("express");
const path = require("path");
const fs = require("fs");
const { authRouter, authMiddleware, initializeAuth } = require("./auth/jwtAuth");
const themeRouter = require("./themes/themeRoutes");
const articleRouter = require("./articles/articleRoutes");
const videoRouter = require("./videos/videoRoutes");
const bannerRouter = require("./banners/bannerRoutes");
const notificationRouter = require("./notifications/notificationRoutes");
const historyRouter = require("./history/historyRoutes");
const favoritesRouter = require("./favorites/favoritesRoutes");
const commentRouter = require("./comments/commentRoutes");
const tagsRouter = require("./tags/tagsRoutes");
const uploadRouter = require("./routes/upload");
const statsRouter = require("./stats/statsRoutes");
const {
  initializeThemeStore,
  migrateFromJsonIfEmpty,
  seedFromJson,
} = require("./themes/themeStore");
const {
  initializeArticleStore,
  seedIfEmpty: seedArticlesIfEmpty,
} = require("./articles/articleStore");
const {
  initializeVideoStore,
  migrateFromJsonIfEmpty: migrateVideosFromJsonIfEmpty,
  seedFromJson: seedVideosFromJson,
} = require("./videos/videoStore");
const {
  initializeBannerStore,
  seedFromJson: seedBannersFromJson,
} = require("./banners/bannerStore");
const { initializeNotificationStore } = require("./notifications/notificationStore");
const { initializeHistoryStore } = require("./history/historyStore");
const { initializeFavoritesStore } = require("./favorites/favoritesStore");
const { initializeCommentStore } = require("./comments/commentStore");

const app = express();
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

app.use(express.json());

// 确保 public 目录存在
if (!fs.existsSync(PUBLIC_DIR)) {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  console.log(`创建了静态资源目录: ${PUBLIC_DIR}`);
}

// 配置跨域响应头
app.use((req, res, next) => {
  // 允许所有来源访问
  res.header("Access-Control-Allow-Origin", "*");
  // 允许的 HTTP 方法
  res.header(
    "Access-Control-Allow-Methods",
    "GET, POST, PUT, DELETE, PATCH, OPTIONS"
  );
  // 允许的请求头
  res.header(
    "Access-Control-Allow-Headers",
    "Origin, X-Requested-With, Content-Type, Accept, Authorization"
  );
  // 预检请求的缓存时间（秒）
  res.header("Access-Control-Max-Age", "3600");

  // 处理预检请求
  if (req.method === "OPTIONS") {
    return res.sendStatus(200);
  }

  next();
});

// JWT auth routes
app.use("/api/auth", authRouter);

// 主题接口（数据库存储）
app.use("/api/themes", themeRouter);

// 文章接口（数据库存储）
app.use("/api/articles", articleRouter);

// 视频接口（数据库存储）
app.use("/api/videos", videoRouter);

// 轮播图接口
app.use("/api/banners", bannerRouter);

// 通知接口（需登录）
app.use("/api/notifications", notificationRouter);

// 浏览历史接口（需登录）
app.use("/api/history", historyRouter);

// 收藏接口（需登录）
app.use("/api/favorites", favoritesRouter);

// 评论接口
app.use("/api/comments", commentRouter);

// 标签接口（聚合文章+视频标签）
app.use("/api/tags", tagsRouter);

// 文件上传（需管理员）
app.use("/api/upload", uploadRouter);

// 数据统计（需管理员）
app.use("/api/stats", statsRouter);

// Protected demo endpoint
app.get("/api/protected", authMiddleware, (req, res) => {
  res.json({
    message: "Protected data fetched successfully.",
    user: req.user,
  });
});

// 配置静态资源目录
app.use(
  express.static(PUBLIC_DIR, {
    // 启用 dotfiles（以点开头的文件）
    dotfiles: "allow",
    // 启用 ETag 缓存
    etag: true,
    // 启用扩展名检查
    extensions: ["html", "htm"],
    // 启用 Last-Modified
    lastModified: true,
    // 最大缓存时间（毫秒）
    maxAge: 0,
    // 设置 index 文件
    index: ["index.html", "index.htm"],
  })
);

// 添加日志中间件
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
  next();
});

// 处理 404
app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ message: "API route not found." });
  }

  res.status(404).sendFile(path.join(__dirname, "404.html"), (err) => {
    if (err) {
      res.status(404).send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>404 - 文件未找到</title>
          <meta charset="utf-8">
          <style>
            body {
              font-family: Arial, sans-serif;
              text-align: center;
              padding: 50px;
              background: #f5f5f5;
            }
            h1 { color: #333; }
            p { color: #666; }
          </style>
        </head>
        <body>
          <h1>404 - 文件未找到</h1>
          <p>请求的文件不存在: ${req.url}</p>
        </body>
        </html>
      `);
    }
  });
});

// 启动服务器
async function startServer() {
  try {
    await initializeAuth();
    await initializeThemeStore();
    await migrateFromJsonIfEmpty();
    await seedFromJson();
    await initializeArticleStore();
    await seedArticlesIfEmpty();
    await initializeVideoStore();
    await migrateVideosFromJsonIfEmpty();
    await seedVideosFromJson();
    await initializeBannerStore();
    await seedBannersFromJson();
    await initializeNotificationStore();
    await initializeHistoryStore();
    await initializeFavoritesStore();
    await initializeCommentStore();

    app.listen(PORT, () => {
      console.log(`\n静态资源服务器已启动！`);
      console.log(`服务器地址: http://localhost:${PORT}`);
      console.log(`静态资源目录: ${PUBLIC_DIR}`);
      console.log(`按 Ctrl+C 停止服务器\n`);
    });
  } catch (error) {
    console.error("服务启动失败:", error.message);
    process.exit(1);
  }
}

startServer();

// 优雅关闭
process.on("SIGINT", () => {
  console.log("\n正在关闭服务器...");
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("\n正在关闭服务器...");
  process.exit(0);
});
