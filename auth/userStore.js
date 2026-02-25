const fs = require("fs");
const path = require("path");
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

module.exports = {
  initializeUserStore,
  findUserByUsername,
  findUserById,
  findUserByEmail,
  createUser,
  ensureUser,
};
