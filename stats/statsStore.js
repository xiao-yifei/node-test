const fs = require("fs");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const DATA_DIR = path.join(__dirname, "..", "data");

function openDb(dbPath) {
  return new Promise((resolve, reject) => {
    const fullPath = path.join(DATA_DIR, dbPath);
    if (!fs.existsSync(fullPath)) return resolve(null);
    const db = new sqlite3.Database(fullPath, (err) => {
      if (err) return reject(err);
      resolve(db);
    });
  });
}

function get(db, sql, params = []) {
  if (!db) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row || null);
    });
  });
}

function all(db, sql, params = []) {
  if (!db) return Promise.resolve([]);
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows || []);
    });
  });
}

function closeDb(db) {
  if (db) db.close();
}

async function getStats() {
  const dbs = {};
  const result = {
    total: { users: 0, articles: 0, videos: 0, themes: 0, banners: 0, comments: 0, history: 0, notifications: 0 },
    recent: { comments: 0, history: 0 },
    topCommented: [],
    topViewed: [],
  };

  try {
    dbs.auth = await openDb("auth.db");
    dbs.articles = await openDb("articles.db");
    dbs.videos = await openDb("videos.db");
    dbs.themes = await openDb("themes.db");
    dbs.banners = await openDb("banners.db");
    dbs.comments = await openDb("comments.db");
    dbs.history = await openDb("history.db");
    dbs.notifications = await openDb("notifications.db");

    const [
      usersCount,
      articlesCount,
      videosCount,
      themesCount,
      bannersCount,
      commentsCount,
      historyCount,
      notificationsCount,
      recentCommentsCount,
      recentHistoryCount,
      topCommentedRows,
      topViewedRows,
    ] = await Promise.all([
      dbs.auth ? get(dbs.auth, "SELECT COUNT(*) as c FROM users") : { c: 0 },
      dbs.articles ? get(dbs.articles, "SELECT COUNT(*) as c FROM articles") : { c: 0 },
      dbs.videos ? get(dbs.videos, "SELECT COUNT(*) as c FROM videos") : { c: 0 },
      dbs.themes ? get(dbs.themes, "SELECT COUNT(*) as c FROM themes") : { c: 0 },
      dbs.banners ? get(dbs.banners, "SELECT COUNT(*) as c FROM banners") : { c: 0 },
      dbs.comments ? get(dbs.comments, "SELECT COUNT(*) as c FROM comments") : { c: 0 },
      dbs.history ? get(dbs.history, "SELECT COUNT(*) as c FROM history") : { c: 0 },
      dbs.notifications ? get(dbs.notifications, "SELECT COUNT(*) as c FROM notifications") : { c: 0 },
      dbs.comments
        ? get(
            dbs.comments,
            "SELECT COUNT(*) as c FROM comments WHERE created_at >= datetime('now', '-7 days')"
          )
        : { c: 0 },
      dbs.history
        ? get(
            dbs.history,
            "SELECT COUNT(*) as c FROM history WHERE viewed_at >= datetime('now', '-7 days')"
          )
        : { c: 0 },
      dbs.comments
        ? all(
            dbs.comments,
            `SELECT target_type, target_id, COUNT(*) as cnt FROM comments 
             GROUP BY target_type, target_id ORDER BY cnt DESC LIMIT 5`
          )
        : [],
      dbs.history
        ? all(
            dbs.history,
            `SELECT target_type, target_id, COUNT(*) as cnt FROM history 
             GROUP BY target_type, target_id ORDER BY cnt DESC LIMIT 5`
          )
        : [],
    ]);

    result.total.users = (usersCount && usersCount.c) || 0;
    result.total.articles = (articlesCount && articlesCount.c) || 0;
    result.total.videos = (videosCount && videosCount.c) || 0;
    result.total.themes = (themesCount && themesCount.c) || 0;
    result.total.banners = (bannersCount && bannersCount.c) || 0;
    result.total.comments = (commentsCount && commentsCount.c) || 0;
    result.total.history = (historyCount && historyCount.c) || 0;
    result.total.notifications = (notificationsCount && notificationsCount.c) || 0;

    result.recent.comments = (recentCommentsCount && recentCommentsCount.c) || 0;
    result.recent.history = (recentHistoryCount && recentHistoryCount.c) || 0;

    async function enrichWithTitle(rows, targetTypeCol, targetIdCol, countCol) {
      const list = rows || [];
      return Promise.all(
        list.map(async (r) => {
          const targetType = r[targetTypeCol];
          const targetId = r[targetIdCol];
          let title = "未知";
          if (targetType === "article" && dbs.articles) {
            const row = await get(dbs.articles, "SELECT title FROM articles WHERE id = ?", [targetId]);
            if (row && row.title) title = row.title;
          } else if (targetType === "video" && dbs.videos) {
            const row = await get(dbs.videos, "SELECT title FROM videos WHERE id = ?", [targetId]);
            if (row && row.title) title = row.title;
          }
          return {
            targetType,
            targetId,
            title,
            count: r[countCol],
          };
        })
      );
    }

    result.topCommented = await enrichWithTitle(topCommentedRows, "target_type", "target_id", "cnt");
    result.topViewed = await enrichWithTitle(topViewedRows, "target_type", "target_id", "cnt");

    return result;
  } finally {
    Object.values(dbs).forEach(closeDb);
  }
}

module.exports = {
  getStats,
};
