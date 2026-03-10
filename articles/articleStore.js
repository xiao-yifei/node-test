const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "articles.db");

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

function rowToArticle(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    excerpt: row.excerpt || "",
    content: row.content || "",
    cover: row.cover || "",
    tags: parseTags(row.tags),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function initializeArticleStore() {
  if (db) return;

  await openDatabase();

  await run(`
    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      excerpt TEXT,
      content TEXT,
      cover TEXT,
      tags TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  try {
    await run("ALTER TABLE articles ADD COLUMN tags TEXT");
  } catch (e) {
    if (!e.message.includes("duplicate column")) throw e;
  }
}

/** 默认种子文章（表为空时插入） */
const DEFAULT_ARTICLES = [
  {
    id: "intro",
    title: "欢迎来到发现之旅",
    excerpt: "这里是探索自然与艺术的起点，让我们一起发现更多美好。",
    content:
      "<p>欢迎来到我们的发现平台！这里汇集了来自世界各地的精彩主题与图片，从壮丽的山川到细腻的街景，从宁静的森林到繁华的都市。</p><p>无论你钟情于自然风光、建筑美学，还是生活小品，都能在这里找到共鸣。点击任意主题卡片，进入专属图集，开启你的视觉之旅。</p>",
    cover: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800&q=90",
  },
  {
    id: "photography-tips",
    title: "手机摄影入门小技巧",
    excerpt: "几个简单技巧，让日常照片更有质感。",
    content:
      "<p>光线是最好的滤镜。尽量在黄金时刻（日出后、日落前一小时）拍摄，柔和的侧光能让画面更有层次。</p><h2>构图建议</h2><p>善用三分法：将画面分成九宫格，把主体放在交叉点上；也可以尝试对称构图，尤其适合建筑与水景。</p><h2>后期微调</h2><p>适度调整曝光与对比度即可，不必过度滤镜，保持真实感往往更耐看。</p>",
    cover: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&q=90",
  },
  {
    id: "nature-healing",
    title: "自然疗愈：走进森林的好处",
    excerpt: "科学研究表明，接触自然能显著降低压力水平。",
    content:
      "<p>森林浴（Forest Bathing）源于日本，指有意识地走进森林，用五感体验自然。研究发现，在树林中停留 20 分钟，皮质醇水平会明显下降。</p><p>树木释放的芬多精具有抗菌与舒缓作用，而绿色环境本身也能减轻视觉疲劳。不妨在周末抽出一点时间，去附近的公园或郊野走一走。</p>",
    cover: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=800&q=90",
  },
  {
    id: "city-at-night",
    title: "城市夜景拍摄指南",
    excerpt: "捕捉城市灯火的最佳时机与参数建议。",
    content:
      "<p>夜景拍摄需要稳定。使用三脚架或把相机放在稳固的栏杆上，避免手持导致的模糊。ISO 控制在 800 以内，优先保证快门时间。</p><p>蓝调时刻（日落后约 15–30 分钟）是最佳拍摄窗口：天空尚有层次，地面灯光已亮起，冷暖对比强烈。长曝光可拍出车流光轨，快门 2–5 秒通常效果不错。</p>",
    cover: "https://images.unsplash.com/photo-1514565131-fce0801e5785?w=800&q=90",
  },
  {
    id: "minimal-design",
    title: "极简设计的美学",
    excerpt: "少即是多：如何在设计中运用留白与克制。",
    content:
      "<p>极简主义的核心不是「什么都没有」，而是「只保留必要的」。每一个元素都有存在的理由，多余的装饰被剔除。</p><p>留白不是浪费空间，而是让内容呼吸。颜色上，选择 2–3 种主色即可；字体亦然，不宜超过两种。克制与专注，往往比堆砌更有力量。</p>",
    cover: "https://images.unsplash.com/photo-1557682250-33bd709cbe85?w=800&q=90",
  },
  {
    id: "coffee-culture",
    title: "咖啡文化与慢生活",
    excerpt: "从一杯咖啡开始，找回属于自己的节奏。",
    content:
      "<p>咖啡早已不只是一杯饮料，更是一种生活态度。手冲、拿铁、美式……每一种做法都对应不同的心境与场景。</p><p>慢下来，花十分钟磨豆、注水、等待萃取。这个过程本身就是一种疗愈。不必追求专业级设备，一把好壶、一份耐心，足以让平凡的早晨变得不一样。</p>",
    cover: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=800&q=90",
  },
  {
    id: "travel-memories",
    title: "旅行中的记录方式",
    excerpt: "除了拍照，还有哪些方式可以留住旅途的痕迹？",
    content:
      "<p>照片是旅行记录的主流，但也可以尝试其他方式：写简短的日记、收集票根与地图、录制环境音。多年后翻看，这些碎片会拼成完整的回忆。</p><p>不必追求完美打卡，偶尔放下相机，用眼睛和身体去感受当下，反而能收获更深的体验。</p>",
    cover: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=800&q=90",
  },
  {
    id: "aurora-hunt",
    title: "追极光：北欧观星攻略",
    excerpt: "在冰岛与挪威，如何提高看到极光的概率？",
    content:
      "<p>极光出现依赖太阳活动与天气。最佳观测季是 9 月至次年 3 月，避开满月、选择晴朗无云的夜晚。冰岛、挪威北部、芬兰拉普兰都是热门目的地。</p><p>建议下载极光预报 App，关注 Kp 指数；穿着保暖、带上热饮，在户外耐心等待。即使没能看到极光，漫天繁星也足够令人难忘。</p>",
    cover: "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=800&q=90",
  },
  {
    id: "reading-corner",
    title: "打造家中阅读角",
    excerpt: "一个舒适的角落，让阅读成为日常习惯。",
    content:
      "<p>不需要大空间，一把椅子、一盏灯、一个小书架就够了。光线要柔和且可调，避免屏幕反射；座椅要有支撑，方便长时间阅读。</p><p>旁边放一杯水或茶，再配一点轻音乐或白噪音，就能营造出专注而放松的氛围。每天固定时间阅读 20 分钟，坚持下来会有意想不到的收获。</p>",
    cover: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&q=90",
  },
  {
    id: "seasonal-mood",
    title: "四季情绪：色彩与心境",
    excerpt: "春绿、夏蓝、秋黄、冬白——季节如何影响我们的感受。",
    content:
      "<p>色彩心理学认为，不同颜色会唤起不同的情绪。春天的新绿象征希望与新生；夏日的湛蓝带来清爽与开阔；秋天的金黄温暖而怀旧；冬日的雪白则纯净、宁静。</p><p>顺应季节调整生活节奏：春天多户外活动，夏天注意避暑，秋天适合整理与回顾，冬天则适合室内休养与思考。</p>",
    cover: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=800&q=90",
  },
];

/**
 * 表为空时插入默认文章到数据库
 */
async function seedIfEmpty() {
  const count = await get("SELECT COUNT(*) as c FROM articles");
  if (count && count.c > 0) return;

  try {
    for (let i = 0; i < DEFAULT_ARTICLES.length; i++) {
      const a = DEFAULT_ARTICLES[i];
      await run(
        `INSERT INTO articles (id, title, excerpt, content, cover, tags, sort_order, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`,
        [a.id, a.title, a.excerpt, a.content, a.cover, null, i]
      );
    }
    console.log(`[articles] 已向数据库插入 ${DEFAULT_ARTICLES.length} 篇默认文章`);
  } catch (e) {
    console.warn("[articles] 初始化默认文章失败:", e.message);
  }
}

async function findAll() {
  const rows = await all(
    "SELECT * FROM articles ORDER BY sort_order ASC, created_at DESC, id ASC"
  );
  return rows.map(rowToArticle);
}

async function findById(id) {
  const row = await get("SELECT * FROM articles WHERE id = ?", [id]);
  return rowToArticle(row);
}

function stringifyTags(tags) {
  if (!Array.isArray(tags) || tags.length === 0) return null;
  return JSON.stringify(tags.map((t) => String(t).trim()).filter(Boolean));
}

async function create(article) {
  const {
    id,
    title,
    excerpt = "",
    content = "",
    cover = "",
    tags,
  } = article;

  await run(
    `INSERT INTO articles (id, title, excerpt, content, cover, tags, sort_order, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, COALESCE((SELECT MAX(sort_order) FROM articles), -1) + 1, CURRENT_TIMESTAMP)`,
    [id, title, excerpt, content, cover, stringifyTags(tags)]
  );
  return findById(id);
}

async function update(id, updates) {
  const current = await findById(id);
  if (!current) return null;

  const title = updates.title !== undefined ? updates.title : current.title;
  const excerpt = updates.excerpt !== undefined ? updates.excerpt : current.excerpt;
  const content = updates.content !== undefined ? updates.content : current.content;
  const cover = updates.cover !== undefined ? updates.cover : current.cover;
  const tags = updates.tags !== undefined ? updates.tags : current.tags;

  await run(
    `UPDATE articles SET title=?, excerpt=?, content=?, cover=?, tags=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
    [title, excerpt, content, cover, stringifyTags(tags), id]
  );
  return findById(id);
}

async function remove(id) {
  const result = await run("DELETE FROM articles WHERE id = ?", [id]);
  return result.changes > 0;
}

module.exports = {
  initializeArticleStore,
  seedIfEmpty,
  findAll,
  findById,
  create,
  update,
  remove,
};
