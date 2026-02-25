const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "themes.db");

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

/**
 * 将数据库行转换为 API 返回格式（解析 images JSON）
 */
function rowToTheme(row) {
  if (!row) return null;
  const theme = {
    id: row.id,
    label: row.label,
    large: Boolean(row.large),
    ratio: row.ratio || "wide",
    src: row.src || "",
    alt: row.alt || row.label,
    images: [],
  };
  if (row.images) {
    try {
      theme.images = JSON.parse(row.images);
    } catch (_) {
      theme.images = [];
    }
  }
  return theme;
}

async function initializeThemeStore() {
  if (db) return;

  await openDatabase();

  await run(`
    CREATE TABLE IF NOT EXISTS themes (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      large INTEGER NOT NULL DEFAULT 0,
      ratio TEXT NOT NULL DEFAULT 'wide',
      src TEXT,
      alt TEXT,
      images TEXT DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

/**
 * 从 themes.json 迁移数据到数据库（仅在表为空时执行）
 */
async function migrateFromJsonIfEmpty() {
  const count = await get("SELECT COUNT(*) as c FROM themes");
  if (count && count.c > 0) return;

  const jsonPath = path.join(DATA_DIR, "themes.json");
  if (!fs.existsSync(jsonPath)) return;

  try {
    const raw = fs.readFileSync(jsonPath, "utf8");
    const themes = JSON.parse(raw);
    if (!Array.isArray(themes) || themes.length === 0) return;

    for (let i = 0; i < themes.length; i++) {
      const t = themes[i];
      const images = Array.isArray(t.images) ? t.images : [];
      await run(
        `INSERT INTO themes (id, label, large, ratio, src, alt, images, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          t.id || `theme-${i}`,
          t.label || "",
          t.large ? 1 : 0,
          t.ratio || "wide",
          t.src || "",
          t.alt || t.label || "",
          JSON.stringify(images),
          i,
        ]
      );
    }
    console.log(`[themes] 已从 themes.json 迁移 ${themes.length} 条主题`);
  } catch (e) {
    console.warn("[themes] 从 themes.json 迁移失败:", e.message);
  }
}

/**
 * 从 themes.json 补充主题（仅插入数据库中不存在的 id，不覆盖已有数据）
 */
async function seedFromJson() {
  const jsonPath = path.join(DATA_DIR, "themes.json");
  if (!fs.existsSync(jsonPath)) return;

  try {
    const raw = fs.readFileSync(jsonPath, "utf8");
    const themes = JSON.parse(raw);
    if (!Array.isArray(themes) || themes.length === 0) return;

    let added = 0;
    const maxOrder = await get("SELECT MAX(sort_order) as m FROM themes");
    let nextOrder = (maxOrder && maxOrder.m != null ? maxOrder.m : -1) + 1;

    for (const t of themes) {
      const id = t.id || `theme-${nextOrder}`;
      const existing = await findById(id);
      if (existing) continue;

      const images = Array.isArray(t.images) ? t.images : [];
      await run(
        `INSERT INTO themes (id, label, large, ratio, src, alt, images, sort_order, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [
          id,
          t.label || "",
          t.large ? 1 : 0,
          t.ratio || "wide",
          t.src || "",
          t.alt || t.label || "",
          JSON.stringify(images),
          nextOrder++,
        ]
      );
      added++;
    }
    if (added > 0) {
      console.log(`[themes] 已从 themes.json 补充 ${added} 条新主题`);
    }
  } catch (e) {
    console.warn("[themes] 从 themes.json 补充失败:", e.message);
  }
}

async function findAll() {
  const rows = await all(
    "SELECT * FROM themes ORDER BY sort_order ASC, id ASC"
  );
  return rows.map(rowToTheme);
}

async function findById(id) {
  const row = await get("SELECT * FROM themes WHERE id = ?", [id]);
  return rowToTheme(row);
}

async function create(theme) {
  const { id, label, large = false, ratio = "wide", src = "", alt = "", images = [] } = theme;
  const imagesStr = JSON.stringify(Array.isArray(images) ? images : []);
  await run(
    `INSERT INTO themes (id, label, large, ratio, src, alt, images, sort_order, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE((SELECT MAX(sort_order) FROM themes), -1) + 1, CURRENT_TIMESTAMP)`,
    [id, label, large ? 1 : 0, ratio, src, alt, imagesStr]
  );
  return findById(id);
}

async function update(id, updates) {
  const current = await findById(id);
  if (!current) return null;

  const label = updates.label !== undefined ? updates.label : current.label;
  const large = updates.large !== undefined ? updates.large : current.large;
  const ratio = updates.ratio !== undefined ? updates.ratio : current.ratio;
  const src = updates.src !== undefined ? updates.src : current.src;
  const alt = updates.alt !== undefined ? updates.alt : current.alt;
  const images = updates.images !== undefined ? updates.images : current.images;
  const imagesStr = JSON.stringify(Array.isArray(images) ? images : []);

  await run(
    `UPDATE themes SET label=?, large=?, ratio=?, src=?, alt=?, images=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    [label, large ? 1 : 0, ratio, src, alt, imagesStr, id]
  );
  return findById(id);
}

async function remove(id) {
  const result = await run("DELETE FROM themes WHERE id = ?", [id]);
  return result.changes > 0;
}

module.exports = {
  initializeThemeStore,
  migrateFromJsonIfEmpty,
  seedFromJson,
  findAll,
  findById,
  create,
  update,
  remove,
};
