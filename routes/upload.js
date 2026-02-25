const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { authMiddleware, requireAdmin } = require("../auth/jwtAuth");

const router = express.Router();
const UPLOAD_DIR = path.join(__dirname, "..", "public", "uploads");

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || ".bin";
    const base = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, "_");
    const name = `${base}_${Date.now()}${ext}`;
    cb(null, name);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /^image\/(jpeg|png|gif|webp)|application\/pdf$/i;
    if (allowed.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("仅支持图片 (jpeg/png/gif/webp) 或 PDF"));
    }
  },
});

/**
 * POST /api/upload
 * 单文件上传，需登录且为管理员。body: multipart/form-data, field 名为 file
 * 返回 { url: "http://.../uploads/xxx" }
 */
router.post("/", authMiddleware, requireAdmin, upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "请选择要上传的文件" });
  }
  const baseUrl = process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;
  const url = `${baseUrl}/uploads/${req.file.filename}`;
  return res.json({ url, filename: req.file.filename });
});

/**
 * POST /api/upload/multiple
 * 多文件上传，field 名为 files，返回 { urls: [...] }
 */
router.post(
  "/multiple",
  authMiddleware,
  requireAdmin,
  upload.array("files", 20),
  (req, res) => {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: "请选择要上传的文件" });
    }
    const baseUrl = process.env.BASE_URL || `${req.protocol}://${req.get("host")}`;
    const urls = req.files.map((f) => `${baseUrl}/uploads/${f.filename}`);
    return res.json({ urls });
  }
);

router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "文件大小不能超过 10MB" });
    }
  }
  if (err.message) {
    return res.status(400).json({ message: err.message });
  }
  next(err);
});

module.exports = router;
