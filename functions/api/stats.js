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

    const [cnt, ctry, dwell, recent, top] = await Promise.all([
      q("SELECT COUNT(DISTINCT sess) AS uv, COUNT(*) AS pv FROM visits WHERE ts >= ?", todayStart),
      q("SELECT COALESCE(NULLIF(country, ''), '??') AS c, COUNT(DISTINCT sess) AS uv, COUNT(*) AS pv " +
        "FROM visits WHERE ts >= ? GROUP BY c ORDER BY uv DESC, pv DESC LIMIT 12", todayStart),
      q("SELECT AVG(dwell_ms) AS a, COUNT(*) AS n FROM visits WHERE ts >= ? AND dwell_ms > 0", todayStart),
      q("SELECT ts, country, pid, path, dwell_ms, device FROM visits ORDER BY ts DESC LIMIT 24"),
      q("SELECT pid, COUNT(*) AS views, COUNT(DISTINCT sess) AS uv, AVG(dwell_ms) AS avg_dwell " +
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
          ts: r.ts, country: r.country || "", pid: r.pid || "", path: r.path || "",
          dwell_ms: r.dwell_ms || 0, device: r.device || "",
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
