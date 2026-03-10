const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "notifications.db");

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

function rowToNotification(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type || "system",
    title: row.title || "",
    content: row.content || "",
    link: row.link || "",
    read: Boolean(row.read),
    createdAt: row.created_at,
  };
}

async function initializeNotificationStore() {
  if (db) return;
  await openDatabase();

  await run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL DEFAULT 'system',
      title TEXT NOT NULL,
      content TEXT,
      link TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run("CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id)");
}

async function findByUserId(userId, options = {}) {
  const { limit = 50, unreadOnly = false } = options;
  let sql = "SELECT * FROM notifications WHERE user_id = ?";
  const params = [userId];
  if (unreadOnly) {
    sql += " AND read = 0";
  }
  sql += " ORDER BY created_at DESC LIMIT ?";
  params.push(limit);
  const rows = await all(sql, params);
  return rows.map(rowToNotification);
}

async function countUnread(userId) {
  const row = await get(
    "SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read = 0",
    [userId]
  );
  return (row && row.c) || 0;
}

async function create(notification) {
  const { userId, type = "system", title, content = "", link = "" } = notification;
  const result = await run(
    `INSERT INTO notifications (user_id, type, title, content, link, read)
     VALUES (?, ?, ?, ?, ?, 0)`,
    [userId, type, title, content, link]
  );
  return findById(result.lastID);
}

async function findById(id) {
  const row = await get("SELECT * FROM notifications WHERE id = ?", [id]);
  return rowToNotification(row);
}

async function markRead(id, userId) {
  await run(
    "UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?",
    [id, userId]
  );
  return findById(id);
}

async function markAllRead(userId) {
  const result = await run(
    "UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0",
    [userId]
  );
  return result.changes;
}

module.exports = {
  initializeNotificationStore,
  findByUserId,
  countUnread,
  create,
  findById,
  markRead,
  markAllRead,
};
