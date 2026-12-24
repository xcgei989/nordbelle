// 访客统计聚合：GET /api/stats（工作台总览大屏读这个）
// 只返回聚合与最近 24 条访问（无 IP、无原始 UA），给大屏展示用。
const HEAD = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "access-control-allow-origin": "*",
};

function json(obj, code) {
  return new Response(JSON.stringify(obj), { status: code || 200, headers: HEAD });
}

export async function onRequestGet(context) {
  const { env } = context;
  if (!env.DB) return json({ ok: false, error: "no_db" }, 503);
  try {
    const now = Date.now();
    const TZ = 8 * 3600 * 1000;                       // 北京时间切日
    const todayStart = Math.floor((now + TZ) / 86400000) * 86400000 - TZ;
    const weekStart = todayStart - 6 * 86400000;
    const q = (sql, ...args) => env.DB.prepare(sql).bind(...args).all();
    // 访客号：sess 现在是浏览器持久 id（localStorage nb_visitor），同一浏览器刷新、
    // 切页、新开标签都是同一个 who → 今日访客只算一位；老数据 sess 为空的退回 vid。
    const WHO = "COALESCE(NULLIF(sess,''), vid)";

    const [cnt, ctry, dwell, recent, top] = await Promise.all([
      q("SELECT COUNT(DISTINCT " + WHO + ") AS uv, COUNT(*) AS pv FROM visits WHERE ts >= ?", todayStart),
      q("SELECT COALESCE(NULLIF(country, ''), '??') AS c, COUNT(DISTINCT " + WHO + ") AS uv, COUNT(*) AS pv " +
        "FROM visits WHERE ts >= ? GROUP BY c ORDER BY uv DESC, pv DESC LIMIT 12", todayStart),
      // 平均停留 = 每位访客今日累计停留（同一访客多看几页加起来）再取平均
      q("SELECT AVG(s) AS a, COUNT(*) AS n FROM (" +
        "SELECT SUM(dwell_ms) AS s FROM visits WHERE ts >= ? GROUP BY " + WHO +
        ") WHERE s > 0", todayStart),
      // 实时访问：一位访客一条（按最近活动时间倒序），pid/path 取「第一步进来」的页面，
      // 停留 = 今日累计停留，pages = 今日浏览页数；最近所在页放 last_path 供提示
      q("WITH t AS (SELECT *, " + WHO + " AS who FROM visits WHERE ts >= ?), " +
        "agg AS (SELECT who, COUNT(*) AS pv, SUM(dwell_ms) AS dwell, MAX(ts) AS last_ts " +
        "FROM t GROUP BY who), " +
        "rk AS (SELECT who, country, device, pid, path, " +
        "ROW_NUMBER() OVER (PARTITION BY who ORDER BY ts DESC, vid DESC) AS rl, " +
        "ROW_NUMBER() OVER (PARTITION BY who ORDER BY ts ASC, vid ASC) AS rf FROM t) " +
        "SELECT a.who, a.pv, a.dwell, a.last_ts, l.country, l.device, " +
        "f.pid AS entry_pid, f.path AS entry_path, l.path AS last_path " +
        "FROM agg a JOIN rk l ON l.who = a.who AND l.rl = 1 " +
        "JOIN rk f ON f.who = a.who AND f.rf = 1 " +
        "ORDER BY a.last_ts DESC LIMIT 24", todayStart),
      q("SELECT pid, COUNT(*) AS views, COUNT(DISTINCT " + WHO + ") AS uv, AVG(dwell_ms) AS avg_dwell " +
        "FROM visits WHERE ts >= ? AND pid IS NOT NULL AND pid <> '' " +
        "GROUP BY pid ORDER BY views DESC LIMIT 8", weekStart),
    ]);
    const c0 = (cnt.results && cnt.results[0]) || {};
    const d0 = (dwell.results && dwell.results[0]) || {};
    return json({
      ok: true,
      updated_at: now,
      today_uv: c0.uv || 0,
      today_pv: c0.pv || 0,
      avg_dwell_ms: d0.a || 0,
      countries: (ctry.results || []).map(function (r) {
        return { c: r.c, uv: r.uv, pv: r.pv };
      }),
      recent: (recent.results || []).map(function (r) {
        return {
          ts: r.last_ts, country: r.country || "",
          pid: r.entry_pid || "", path: r.entry_path || "",
          dwell_ms: r.dwell || 0, device: r.device || "",
          pages: r.pv || 1, last_path: r.last_path || "",
        };
      }),
      top: (top.results || []).map(function (r) {
        return { pid: r.pid, views: r.views, uv: r.uv, avg_dwell_ms: r.avg_dwell || 0 };
      }),
    });
  } catch (e) {
    return json({ ok: false, error: "query: " + String((e && e.message) || e).slice(0, 160) }, 500);
  }
}
