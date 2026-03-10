const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "favorites.db");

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

function rowToFavorite(row) {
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
    createdAt: toISOUTC(row.created_at),
  };
}

async function initializeFavoritesStore() {
  if (db) return;
  await openDatabase();

  await run(`
    CREATE TABLE IF NOT EXISTS favorites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      target TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, target_type, target_id)
    )
  `);

  await run("CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites(user_id)");
}

async function findByUserId(userId) {
  const rows = await all(
    `SELECT * FROM favorites WHERE user_id = ? ORDER BY created_at DESC`,
    [userId]
  );
  return rows.map(rowToFavorite);
}

async function add(userId, targetType, targetId, target = {}) {
  const targetStr = JSON.stringify(target);
  const row = await get(
    "SELECT id FROM favorites WHERE user_id = ? AND target_type = ? AND target_id = ?",
    [userId, targetType, targetId]
  );
  if (row) {
    return findById(row.id);
  }
  const result = await run(
    `INSERT INTO favorites (user_id, target_type, target_id, target, created_at)
     VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [userId, targetType, targetId, targetStr]
  );
  return findById(result.lastID);
}

async function findById(id) {
  const row = await get("SELECT * FROM favorites WHERE id = ?", [id]);
  return rowToFavorite(row);
}

async function remove(id, userId) {
  const result = await run("DELETE FROM favorites WHERE id = ? AND user_id = ?", [
    id,
    userId,
  ]);
  return result.changes > 0;
}

async function checkFavorite(userId, targetType, targetId) {
  const row = await get(
    "SELECT id FROM favorites WHERE user_id = ? AND target_type = ? AND target_id = ?",
    [userId, targetType, targetId]
  );
  return !!row;
}

module.exports = {
  initializeFavoritesStore,
  findByUserId,
  add,
  findById,
  remove,
  checkFavorite,
};
