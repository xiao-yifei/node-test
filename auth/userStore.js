const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const sqlite3 = require("sqlite3").verbose();

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "auth.db");

let db;

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(error) {
      if (error) {
        return reject(error);
      }
      return resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) {
        return reject(error);
      }
      return resolve(row || null);
    });
  });
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    db = new sqlite3.Database(DB_PATH, (error) => {
      if (error) {
        return reject(error);
      }
      return resolve();
    });
  });
}

async function initializeUserStore() {
  if (db) {
    return;
  }

  await openDatabase();

  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      nickname TEXT,
      role TEXT NOT NULL DEFAULT 'user',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 为已存在的表添加 email 列（兼容旧数据）
  try {
    await run("ALTER TABLE users ADD COLUMN email TEXT");
  } catch (e) {
    if (!e.message.includes("duplicate column name")) throw e;
  }
  // 为已存在的表添加 nickname 列（兼容旧数据）
  try {
    await run("ALTER TABLE users ADD COLUMN nickname TEXT");
  } catch (e) {
    if (!e.message.includes("duplicate column name")) throw e;
  }

  // 密码重置 token 表
  await run(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);
}

async function findUserByUsername(username) {
  return get("SELECT * FROM users WHERE username = ? COLLATE NOCASE", [username]);
}

async function findUserById(id) {
  return get("SELECT * FROM users WHERE id = ?", [id]);
}

async function findUserByEmail(email) {
  if (!email) return null;
  return get("SELECT * FROM users WHERE email = ? COLLATE NOCASE", [email]);
}

async function findUsersByRole(role) {
  return new Promise((resolve, reject) => {
    db.all("SELECT * FROM users WHERE role = ?", [role], (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
}

async function createUser({ username, email, passwordHash, role = "user" }) {
  const result = await run(
    "INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)",
    [username, email || null, passwordHash, role]
  );
  return findUserById(result.lastID);
}

async function ensureUser({ username, passwordHash, role = "user", email = null }) {
  await run(
    `
      INSERT INTO users (username, email, password_hash, role)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(username) DO NOTHING
    `,
    [username, email, passwordHash, role]
  );
  return findUserByUsername(username);
}

async function updateUser(id, { nickname }) {
  if (nickname !== undefined) {
    await run("UPDATE users SET nickname = ? WHERE id = ?", [
      nickname ? String(nickname).trim() : null,
      id,
    ]);
  }
  return findUserById(id);
}

async function updatePassword(id, passwordHash) {
  const result = await run("UPDATE users SET password_hash = ? WHERE id = ?", [
    passwordHash,
    id,
  ]);
  return result.changes > 0;
}

const RESET_TOKEN_EXPIRY_HOURS = 1;

async function createPasswordResetToken(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_HOURS * 60 * 60 * 1000);
  const expiresStr = expiresAt.toISOString().replace("T", " ").slice(0, 19);
  await run(
    "INSERT INTO password_reset_tokens (token, user_id, expires_at) VALUES (?, ?, ?)",
    [token, userId, expiresStr]
  );
  return token;
}

async function findPasswordResetToken(token) {
  const row = await get(
    "SELECT * FROM password_reset_tokens WHERE token = ? AND expires_at > datetime('now')",
    [token]
  );
  return row;
}

async function deletePasswordResetToken(token) {
  await run("DELETE FROM password_reset_tokens WHERE token = ?", [token]);
}

module.exports = {
  initializeUserStore,
  findUserByUsername,
  findUserById,
  findUserByEmail,
  findUsersByRole,
  createUser,
  ensureUser,
  updateUser,
  updatePassword,
  createPasswordResetToken,
  findPasswordResetToken,
  deletePasswordResetToken,
};
