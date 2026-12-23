// 访客统计采集：POST /api/e
// Cloudflare Pages Function。需要在 Pages 项目里绑定 D1 数据库，变量名 DB。
// 建表 SQL 见 docs/D1_VISITS.md。
const NO_CONTENT = { status: 204, headers: { "Cache-Control": "no-store" } };

function cut(v, n) {
  return String(v == null ? "" : v).slice(0, n);
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.DB) return new Response("stats db is not bound", { status: 503 });
  let b;
  try {
    b = await request.json();
  } catch (e) {
    return new Response(null, NO_CONTENT);
  }
  if (!b || typeof b !== "object") return new Response(null, NO_CONTENT);

  const now = Date.now();
  const vid = cut(b.vid, 40) || ("s" + now.toString(36) + Math.random().toString(36).slice(2, 8));
  const dwell = Math.max(0, Math.min(4 * 3600 * 1000, parseInt(b.dwell_ms, 10) || 0));
  const country = cut(request.headers.get("CF-IPCountry") || "", 2);
  // 按北京时间（UTC+8）切日，方便按「今天」统计
  const day = new Date(now + 8 * 3600 * 1000).toISOString().slice(0, 10);
  try {
    await env.DB.prepare(
      "INSERT INTO visits (vid, ts, day, country, sess, path, pid, ref, device, locale, dwell_ms, updated_at) " +
      "VALUES (?,?,?,?,?,?,?,?,?,?,?,?) " +
      "ON CONFLICT(vid) DO UPDATE SET " +
      "dwell_ms = MAX(visits.dwell_ms, excluded.dwell_ms), updated_at = excluded.updated_at"
    ).bind(
      vid, now, day, country, cut(b.sid, 40), cut(b.path, 200), cut(b.pid, 20),
      cut(b.ref, 200), cut(b.device, 12), cut(b.locale, 16), dwell, now
    ).run();
  } catch (e) {
    return new Response("db error", { status: 500 });
  }
  return new Response(null, NO_CONTENT);
}

export async function onRequestGet() {
  return new Response("ok", { status: 200 });
}
