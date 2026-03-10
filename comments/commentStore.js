const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();
const { findUserById } = require("../auth/userStore");

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "comments.db");

let db;

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(error) {
      if (error) return reject(error);
      return resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => {
      if (error) return reject(error);
      return resolve(row || null);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) return reject(error);
      return resolve(rows || []);
    });
  });
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    db = new sqlite3.Database(DB_PATH, (error) => {
      if (error) return reject(error);
      return resolve();
    });
  });
}

async function rowToComment(row) {
  if (!row) return null;
  let user = { id: row.user_id, username: "用户" };
  try {
    const u = await findUserById(row.user_id);
    if (u) user = { id: u.id, username: u.username };
  } catch (_) {}
  return {
    id: row.id,
    targetType: row.target_type,
    targetId: row.target_id,
    userId: row.user_id,
    user,
    content: row.content || "",
    parentId: row.parent_id || null,
    likes: row.likes || 0,
    createdAt: row.created_at,
  };
}

async function initializeCommentStore() {
  if (db) return;
  await openDatabase();

  await run(`
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      parent_id INTEGER,
      likes INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run("CREATE INDEX IF NOT EXISTS idx_comments_target ON comments(target_type, target_id)");
}

async function findByTarget(targetType, targetId) {
  const rows = await all(
    `SELECT * FROM comments WHERE target_type = ? AND target_id = ? ORDER BY created_at ASC`,
    [targetType, targetId]
  );
  return Promise.all(rows.map(rowToComment));
}

async function findByUserId(userId, limit = 100) {
  const rows = await all(
    `SELECT * FROM comments WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
    [userId, limit]
  );
  return Promise.all(rows.map(rowToComment));
}

async function findById(id) {
  const row = await get("SELECT * FROM comments WHERE id = ?", [id]);
  return rowToComment(row);
}

async function create(comment) {
  const { targetType, targetId, userId, content, parentId = null } = comment;
  const result = await run(
    `INSERT INTO comments (target_type, target_id, user_id, content, parent_id)
     VALUES (?, ?, ?, ?, ?)`,
    [targetType, targetId, userId, content, parentId]
  );
  return findById(result.lastID);
}

async function remove(id, userId) {
  const row = await get("SELECT * FROM comments WHERE id = ?", [id]);
  if (!row) return false;
  if (row.user_id !== userId) return false;
  const result = await run("DELETE FROM comments WHERE id = ?", [id]);
  return result.changes > 0;
}

async function like(id) {
  await run("UPDATE comments SET likes = likes + 1 WHERE id = ?", [id]);
  return findById(id);
}

module.exports = {
  initializeCommentStore,
  findByTarget,
  findByUserId,
  findById,
  create,
  remove,
  like,
};
