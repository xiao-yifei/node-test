const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "banners.db");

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

function rowToBanner(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title || "",
    image: row.image || "",
    link: row.link || "",
    sortOrder: row.sort_order,
    enabled: Boolean(row.enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function initializeBannerStore() {
  if (db) return;
  await openDatabase();

  await run(`
    CREATE TABLE IF NOT EXISTS banners (
      id TEXT PRIMARY KEY,
      title TEXT,
      image TEXT NOT NULL,
      link TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function seedFromJson() {
  const jsonPath = path.join(DATA_DIR, "banners.json");
  if (!fs.existsSync(jsonPath)) return;

  try {
    const raw = fs.readFileSync(jsonPath, "utf8");
    const banners = JSON.parse(raw);
    if (!Array.isArray(banners) || banners.length === 0) return;

    const count = await get("SELECT COUNT(*) as c FROM banners");
    if (count && count.c > 0) return;

    for (let i = 0; i < banners.length; i++) {
      const b = banners[i];
      await run(
        `INSERT INTO banners (id, title, image, link, sort_order, enabled)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          b.id || `banner-${i}`,
          b.title || "",
          b.image || "",
          b.link || "",
          i,
          b.enabled !== false ? 1 : 0,
        ]
      );
    }
    console.log(`[banners] 已从 banners.json 迁移 ${banners.length} 条`);
  } catch (e) {
    console.warn("[banners] 从 banners.json 迁移失败:", e.message);
  }
}

async function findAll(onlyEnabled = false) {
  const sql = onlyEnabled
    ? "SELECT * FROM banners WHERE enabled = 1 ORDER BY sort_order ASC, id ASC"
    : "SELECT * FROM banners ORDER BY sort_order ASC, id ASC";
  const rows = await all(sql);
  return rows.map(rowToBanner);
}

async function findById(id) {
  const row = await get("SELECT * FROM banners WHERE id = ?", [id]);
  return rowToBanner(row);
}

async function create(banner) {
  const { id, title = "", image, link = "", sortOrder = 0, enabled = true } = banner;
  await run(
    `INSERT INTO banners (id, title, image, link, sort_order, enabled, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
    [id, title, image, link, sortOrder, enabled ? 1 : 0]
  );
  return findById(id);
}

async function update(id, updates) {
  const current = await findById(id);
  if (!current) return null;
  const title = updates.title !== undefined ? updates.title : current.title;
  const image = updates.image !== undefined ? updates.image : current.image;
  const link = updates.link !== undefined ? updates.link : current.link;
  const sortOrder = updates.sortOrder !== undefined ? updates.sortOrder : current.sortOrder;
  const enabled = updates.enabled !== undefined ? updates.enabled : current.enabled;
  await run(
    `UPDATE banners SET title=?, image=?, link=?, sort_order=?, enabled=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    [title, image, link, sortOrder, enabled ? 1 : 0, id]
  );
  return findById(id);
}

async function remove(id) {
  const result = await run("DELETE FROM banners WHERE id = ?", [id]);
  return result.changes > 0;
}

module.exports = {
  initializeBannerStore,
  seedFromJson,
  findAll,
  findById,
  create,
  update,
  remove,
};
