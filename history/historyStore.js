const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "history.db");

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

function toISOUTC(sqliteDatetime) {
  if (!sqliteDatetime) return null;
  const s = String(sqliteDatetime).trim();
  if (!s || s.includes("Z") || s.includes("+")) return s;
  if (s.length >= 19 && s.charAt(10) === " ") return s.replace(" ", "T") + "Z";
  return s;
}

function rowToHistory(row) {
  if (!row) return null;
  let target = null;
  if (row.target) {
    try {
      target = JSON.parse(row.target);
    } catch (_) {
      target = {};
    }
  }
  return {
    id: row.id,
    userId: row.user_id,
    targetType: row.target_type,
    targetId: row.target_id,
    target,
    viewedAt: toISOUTC(row.viewed_at),
  };
}

async function initializeHistoryStore() {
  if (db) return;
  await openDatabase();

  await run(`
    CREATE TABLE IF NOT EXISTS history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      target TEXT,
      viewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run("CREATE INDEX IF NOT EXISTS idx_history_user ON history(user_id)");
  await run("CREATE UNIQUE INDEX IF NOT EXISTS idx_history_user_target ON history(user_id, target_type, target_id)");
}

async function findByUserId(userId, limit = 50) {
  const rows = await all(
    `SELECT * FROM history WHERE user_id = ? ORDER BY viewed_at DESC LIMIT ?`,
    [userId, limit]
  );
  return rows.map(rowToHistory);
}

async function addOrUpdate(userId, targetType, targetId, target = {}) {
  const targetStr = JSON.stringify(target);
  const row = await get(
    "SELECT id FROM history WHERE user_id = ? AND target_type = ? AND target_id = ?",
    [userId, targetType, targetId]
  );
  if (row) {
    await run(
      "UPDATE history SET target = ?, viewed_at = CURRENT_TIMESTAMP WHERE id = ?",
      [targetStr, row.id]
    );
    return findById(row.id);
  }
  const result = await run(
    `INSERT INTO history (user_id, target_type, target_id, target, viewed_at)
     VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [userId, targetType, targetId, targetStr]
  );
  return findById(result.lastID);
}

async function findById(id) {
  const row = await get("SELECT * FROM history WHERE id = ?", [id]);
  return rowToHistory(row);
}

async function remove(id, userId) {
  const result = await run("DELETE FROM history WHERE id = ? AND user_id = ?", [id, userId]);
  return result.changes > 0;
}

async function clearAll(userId) {
  const result = await run("DELETE FROM history WHERE user_id = ?", [userId]);
  return result.changes;
}

module.exports = {
  initializeHistoryStore,
  findByUserId,
  addOrUpdate,
  findById,
  remove,
  clearAll,
};
