const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { sendPasswordResetEmail } = require("./emailService");
const {
  initializeUserStore,
  findUserByUsername,
  findUserById,
  findUserByEmail,
  createUser,
  ensureUser,
  updateUser,
  updatePassword,
  createPasswordResetToken,
  findPasswordResetToken,
  deletePasswordResetToken,
} = require("./userStore");

/**
 * JWT 认证模块用法：
 * 1) 在应用入口挂载：
 *    const { initializeAuth, authRouter, authMiddleware } = require("./auth/jwtAuth");
 *    await initializeAuth();
 *    app.use("/api/auth", authRouter);
 *
 * 2) 公开接口：
 *    POST /api/auth/register  body: { "username": "...", "email": "...", "password": "..." }
 *    POST /api/auth/login     body: { "username": "...", "password": "..." }
 *
 * 3) 受保护接口（需携带 Authorization: Bearer <token>）：
 *    需要登录的路由加上 authMiddleware。
 *    示例：GET /api/auth/me、POST /api/auth/logout
 *
 * 4) 可配置环境变量：
 *    JWT_SECRET, JWT_EXPIRES_IN, ADMIN_USERNAME, ADMIN_PASSWORD
 */
const authRouter = express.Router();

const JWT_SECRET =
  process.env.JWT_SECRET || "replace-this-secret-before-production";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "2h";
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "123456";

if (!process.env.JWT_SECRET) {
  console.warn(
    "[auth] JWT_SECRET is not set. Using a default dev secret. Set JWT_SECRET in production."
  );
}

let isAuthInitialized = false;

// 初始化认证存储，并确保默认管理员账号存在。
async function initializeAuth() {
  if (isAuthInitialized) {
    return;
  }

  await initializeUserStore();
  const adminPasswordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await ensureUser({
    username: ADMIN_USERNAME,
    passwordHash: adminPasswordHash,
    role: "admin",
  });

  isAuthInitialized = true;
}

// 生成签名 JWT，只写入必要的用户声明信息。
function createToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

// 将数据库用户对象转换为可返回给前端的安全字段。
function toSafeUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email || null,
    nickname: user.nickname || null,
    role: user.role,
  };
}

// 校验 Bearer Token，并把解码结果挂到 req.user 上。
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Missing or invalid Authorization header. Use Bearer <token>.",
    });
  }

  const token = authHeader.slice("Bearer ".length);

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    return next();
  } catch (error) {
    return res.status(401).json({ message: "Invalid or expired token." });
  }
}

// 要求已登录且角色为 admin，需在 authMiddleware 之后使用。
function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ message: "未登录或 token 无效。" });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "无权限执行此操作，仅管理员可管理图库。" });
  }
  return next();
}

// 简单邮箱格式校验
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 注册新用户，并在注册成功后直接返回 token。
authRouter.post("/register", async (req, res) => {
  try {
    const { username, email, password } = req.body || {};
    if (!username || !email || !password) {
      return res
        .status(400)
        .json({ message: "username, email and password are required." });
    }

    if (typeof username !== "string" || typeof email !== "string" || typeof password !== "string") {
      return res
        .status(400)
        .json({ message: "username, email and password must be strings." });
    }

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim().toLowerCase();
    if (trimmedUsername.length < 3 || password.length < 6) {
      return res.status(400).json({
        message: "username must be >= 3 chars and password must be >= 6 chars.",
      });
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      return res.status(400).json({ message: "Invalid email format." });
    }

    const existsByUsername = await findUserByUsername(trimmedUsername);
    if (existsByUsername) {
      return res.status(409).json({ message: "Username already exists." });
    }

    const existsByEmail = await findUserByEmail(trimmedEmail);
    if (existsByEmail) {
      return res.status(409).json({ message: "Email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    let newUser;
    try {
      newUser = await createUser({
        username: trimmedUsername,
        email: trimmedEmail,
        passwordHash,
        role: "user",
      });
    } catch (error) {
      if (String(error.message).includes("SQLITE_CONSTRAINT")) {
        return res.status(409).json({ message: "Username or email already exists." });
      }
      return res.status(500).json({ message: "Failed to register user." });
    }

    const token = createToken(newUser);
    return res.status(201).json({
      message: "User registered successfully.",
      token,
      user: toSafeUser(newUser),
    });
  } catch (error) {
    return res.status(500).json({ message: "Internal server error." });
  }
});

// 用户名密码登录，成功后返回 JWT token。
authRouter.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res
        .status(400)
        .json({ message: "username and password are required." });
    }

    const user = await findUserByUsername(String(username).trim());
    if (!user) {
      return res.status(401).json({ message: "Invalid username or password." });
    }

    const passwordMatched = await bcrypt.compare(
      String(password),
      user.password_hash
    );
    if (!passwordMatched) {
      return res.status(401).json({ message: "Invalid username or password." });
    }

    const token = createToken(user);
    return res.status(200).json({
      message: "Login successful.",
      token,
      user: toSafeUser(user),
    });
  } catch (error) {
    return res.status(500).json({ message: "Internal server error." });
  }
});

// 校验 token 是否有效，并返回当前登录用户信息。
authRouter.get("/me", authMiddleware, async (req, res) => {
  try {
    const user = await findUserById(req.user.sub);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    return res.status(200).json({
      message: "Token is valid.",
      user: toSafeUser(user),
    });
  } catch (error) {
    return res.status(500).json({ message: "Internal server error." });
  }
});

// 退出登录。JWT 无状态，服务端无需处理；客户端收到成功响应后应删除本地 token。
authRouter.post("/logout", authMiddleware, (req, res) => {
  return res.status(200).json({ message: "已退出登录" });
});

// 更新当前用户资料（昵称等）
authRouter.patch("/profile", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.sub;
    const body = req.body || {};
    const { nickname } = body;
    const user = await updateUser(userId, { nickname });
    if (!user) {
      return res.status(404).json({ message: "用户不存在" });
    }
    return res.json({ user: toSafeUser(user), message: "保存成功" });
  } catch (err) {
    console.error("profile update error:", err.message);
    return res.status(500).json({ message: "保存失败" });
  }
});

// 忘记密码：请求发送重置链接
authRouter.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!email || typeof email !== "string") {
      return res.status(400).json({ message: "请提供邮箱地址" });
    }

    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      return res.status(400).json({ message: "邮箱格式无效" });
    }

    const user = await findUserByEmail(trimmedEmail);
    // 无论用户是否存在都返回成功，避免泄露用户信息
    if (user) {
      const token = await createPasswordResetToken(user.id);
      const baseUrl = process.env.APP_BASE_URL || "http://localhost:5173";
      const resetLink = `${baseUrl}/reset-password?token=${token}`;
      try {
        await sendPasswordResetEmail(trimmedEmail, resetLink);
      } catch (err) {
        console.error("[forgot-password] 邮件发送失败:", err.message);
        // 未配置 SMTP 时 sendPasswordResetEmail 会打印到控制台，不抛错
      }
    }

    return res.status(200).json({
      message: "如果该邮箱已注册，我们将发送重置链接至您的邮箱。",
    });
  } catch (error) {
    console.error("forgot-password error:", error.message);
    return res.status(500).json({ message: "请求失败，请稍后重试" });
  }
});

// 重置密码：使用 token + 新密码
authRouter.post("/reset-password", async (req, res) => {
  try {
    const { token, password } = req.body || {};
    if (!token || !password) {
      return res.status(400).json({ message: "token 和新密码为必填项" });
    }

    if (String(password).length < 6) {
      return res.status(400).json({ message: "密码至少 6 位" });
    }

    const row = await findPasswordResetToken(String(token).trim());
    if (!row) {
      return res.status(400).json({
        message: "重置链接无效或已过期，请重新申请",
      });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    await updatePassword(row.user_id, passwordHash);
    await deletePasswordResetToken(row.token);

    return res.status(200).json({ message: "密码已重置，请使用新密码登录" });
  } catch (error) {
    console.error("reset-password error:", error.message);
    return res.status(500).json({ message: "重置失败，请稍后重试" });
  }
});

// 修改密码
authRouter.post("/change-password", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.sub;
    const { oldPassword, newPassword } = req.body || {};
    if (!oldPassword || !newPassword) {
      return res.status(400).json({ message: "当前密码和新密码为必填项" });
    }
    if (String(newPassword).length < 6) {
      return res.status(400).json({ message: "新密码至少 6 位" });
    }
    const user = await findUserById(userId);
    if (!user) {
      return res.status(404).json({ message: "用户不存在" });
    }
    const match = await bcrypt.compare(String(oldPassword), user.password_hash);
    if (!match) {
      return res.status(400).json({ message: "当前密码错误" });
    }
    const passwordHash = await bcrypt.hash(String(newPassword), 10);
    await updatePassword(userId, passwordHash);
    return res.json({ message: "密码已修改" });
  } catch (err) {
    console.error("change-password error:", err.message);
    return res.status(500).json({ message: "修改失败" });
  }
});

module.exports = {
  initializeAuth,
  authRouter,
  authMiddleware,
  requireAdmin,
};
