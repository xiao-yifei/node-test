const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "videos.db");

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

function parseTags(val) {
  if (val == null || val === "") return [];
  if (Array.isArray(val)) return val;
  try {
    const arr = JSON.parse(val);
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

function rowToVideo(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    excerpt: row.excerpt || "",
    cover: row.cover || "",
    src: row.src || "",
    tags: parseTags(row.tags),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function initializeVideoStore() {
  if (db) return;

  await openDatabase();

  await run(`
    CREATE TABLE IF NOT EXISTS videos (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      excerpt TEXT,
      cover TEXT,
      src TEXT NOT NULL,
      tags TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  try {
    await run("ALTER TABLE videos ADD COLUMN tags TEXT");
  } catch (e) {
    if (!e.message.includes("duplicate column")) throw e;
  }
}

/**
 * 从 videos.json 迁移数据到数据库（仅在表为空时执行）
 */
async function migrateFromJsonIfEmpty() {
  const count = await get("SELECT COUNT(*) as c FROM videos");
  if (count && count.c > 0) return;

  const jsonPath = path.join(DATA_DIR, "videos.json");
  if (!fs.existsSync(jsonPath)) return;

  try {
    const raw = fs.readFileSync(jsonPath, "utf8");
    const videos = JSON.parse(raw);
    if (!Array.isArray(videos) || videos.length === 0) return;

    for (let i = 0; i < videos.length; i++) {
      const v = videos[i];
      await run(
        `INSERT INTO videos (id, title, excerpt, cover, src, sort_order)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          v.id || `video-${i}`,
          v.title || "",
          v.excerpt || "",
          v.cover || "",
          v.src || "",
          i,
        ]
      );
    }
    console.log(`[videos] 已从 videos.json 迁移 ${videos.length} 条视频`);
  } catch (e) {
    console.warn("[videos] 从 videos.json 迁移失败:", e.message);
  }
}

/**
 * 从 videos.json 补充视频（仅插入数据库中不存在的 id）
 */
async function seedFromJson() {
  const jsonPath = path.join(DATA_DIR, "videos.json");
  if (!fs.existsSync(jsonPath)) return;

  try {
    const raw = fs.readFileSync(jsonPath, "utf8");
    const videos = JSON.parse(raw);
    if (!Array.isArray(videos) || videos.length === 0) return;

    let added = 0;
    const maxOrder = await get("SELECT MAX(sort_order) as m FROM videos");
    let nextOrder = (maxOrder && maxOrder.m != null ? maxOrder.m : -1) + 1;

    for (const v of videos) {
      const id = v.id || `video-${nextOrder}`;
      const existing = await findById(id);
      if (existing) continue;

      await run(
        `INSERT INTO videos (id, title, excerpt, cover, src, sort_order, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [
          id,
          v.title || "",
          v.excerpt || "",
          v.cover || "",
          v.src || "",
          nextOrder++,
        ]
      );
      added++;
    }
    if (added > 0) {
      console.log(`[videos] 已从 videos.json 补充 ${added} 条新视频`);
    }
  } catch (e) {
    console.warn("[videos] 从 videos.json 补充失败:", e.message);
  }
}

async function findAll() {
  const rows = await all(
    "SELECT * FROM videos ORDER BY sort_order ASC, created_at DESC, id ASC"
  );
  return rows.map(rowToVideo);
}

async function findById(id) {
  const row = await get("SELECT * FROM videos WHERE id = ?", [id]);
  return rowToVideo(row);
}

function stringifyTags(tags) {
  if (!Array.isArray(tags) || tags.length === 0) return null;
  return JSON.stringify(tags.map((t) => String(t).trim()).filter(Boolean));
}

async function create(video) {
  const { id, title, excerpt = "", cover = "", src, tags } = video;

  if (!id || !title || !src) {
    throw new Error("id、title、src 为必填项");
  }

  await run(
    `INSERT INTO videos (id, title, excerpt, cover, src, tags, sort_order, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, COALESCE((SELECT MAX(sort_order) FROM videos), -1) + 1, CURRENT_TIMESTAMP)`,
    [id, title, excerpt, cover, src, stringifyTags(tags)]
  );
  return findById(id);
}

async function update(id, updates) {
  const current = await findById(id);
  if (!current) return null;

  const title = updates.title !== undefined ? updates.title : current.title;
  const excerpt = updates.excerpt !== undefined ? updates.excerpt : current.excerpt;
  const cover = updates.cover !== undefined ? updates.cover : current.cover;
  const src = updates.src !== undefined ? updates.src : current.src;
  const tags = updates.tags !== undefined ? updates.tags : current.tags;

  await run(
    `UPDATE videos SET title=?, excerpt=?, cover=?, src=?, tags=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    [title, excerpt, cover, src, stringifyTags(tags), id]
  );
  return findById(id);
}

async function remove(id) {
  const result = await run("DELETE FROM videos WHERE id = ?", [id]);
  return result.changes > 0;
}

module.exports = {
  initializeVideoStore,
  migrateFromJsonIfEmpty,
  seedFromJson,
  findAll,
  findById,
  create,
  update,
  remove,
};
