/**
 * 云端台账 API（Worker 与 Pages 共用）
 *
 *   POST /api/ingest   WPS AirScript 推送整份快照；Bearer INGEST_TOKEN 鉴权
 *   GET  /api/ledger   网页读取最近一次快照；走站点密码门（未登录拿不到）
 *
 * 数据只存在 Cloudflare KV（binding: LEDGER），不写仓库、不进静态资源。
 * 没有配置 LEDGER / INGEST_TOKEN 时：ingest 返回 503，ledger 返回 404，
 * 站点行为与原来完全一致（纯静态 + 手动导入）。
 *
 * 快照契约（与 web/assets/ingest.js 的输入一致）：
 *   { v:1, at, sheets:[ { name:"人员基础信息", rows:[[表头...],[值...],...] } ] }
 * rows 的第一行必须是表头；其余与“从多维表格导出的整份工作簿”逐格一致。
 */

const SNAPSHOT_KEY = "ledger:current";
const META_KEY = "ledger:meta";
const MAX_BODY = 8 * 1024 * 1024; // 8MB，实测整份台账约 0.5–1MB
const MAX_SHEETS = 80;

/* 读接口只给页面需要的列：身份住址类字段一律不进 KV、不出网络。
 * 护照有效期要留着——engine.js:552 的 PASS 规则要用它判断证件到期。 */
const SENSITIVE_COL = /身份证|证件号|手机号|电话|现住址|联系方式|微信号?|QQ|邮箱|银行卡|工资|薪酬|家庭住址|紧急联系人/i;

export async function handleIngest(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!env || !env.LEDGER) return json({ ok: false, error: "kv_not_bound" }, 503);

  const expected = env.INGEST_TOKEN;
  if (!expected) return json({ ok: false, error: "ingest_token_not_set" }, 503);

  const auth = request.headers.get("Authorization") || "";
  const given = auth.indexOf("Bearer ") === 0 ? auth.slice(7) : "";
  if (!given || !(await secretEqual(given, expected))) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY) return json({ ok: false, error: "too_large" }, 413);

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ ok: false, error: "bad_json" }, 400);
  }

  const cleaned = cleanSheets(body && body.sheets);
  if (!cleaned.sheets.length) {
    return json({ ok: false, error: "no_sheets", detail: cleaned.rejected }, 400);
  }
  // 入库前就剔掉身份住址类列：KV 里不留，响应里也不会有
  const stripped = stripSensitive(cleaned.sheets);

  const snapshot = {
    v: 1,
    at: new Date().toISOString(),
    runId: String((body && body.runId) || "").slice(0, 64),
    source: String((body && body.source) || "wps-airscript").slice(0, 64),
    doc: String((body && body.doc) || "").slice(0, 120),
    sheets: stripped.sheets,
    redacted: stripped.removed,
  };
  const text = JSON.stringify(snapshot);
  if (text.length > MAX_BODY) return json({ ok: false, error: "too_large" }, 413);

  const meta = {
    at: snapshot.at,
    runId: snapshot.runId,
    source: snapshot.source,
    doc: snapshot.doc,
    sheets: snapshot.sheets.length,
    rows: cleaned.rows,
    bytes: text.length,
    redacted: stripped.removed.length,
    hasPeople: stripped.sheets.some((s) => s.name === "人员基础信息"),
    rejected: cleaned.rejected,
  };

  await env.LEDGER.put(SNAPSHOT_KEY, text);
  await env.LEDGER.put(META_KEY, JSON.stringify(meta));

  return json({ ok: true, ...meta }, 200);
}

export async function handleLedger(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }
  if (!env || !env.LEDGER) return json({ ok: false, error: "kv_not_bound" }, 503);

  const raw = await env.LEDGER.get(SNAPSHOT_KEY);
  if (!raw) return json({ ok: false, error: "empty" }, 404);

  let at = "";
  let bodyText = raw;
  try {
    const snap = JSON.parse(raw);
    at = snap.at || "";
    // 旧快照可能还带着身份列：读的时候再剔一遍（新快照入库时已经剔过）
    const stripped = stripSensitive(snap.sheets);
    snap.sheets = stripped.sheets;
    snap.redacted = [...new Set([...(snap.redacted || []), ...stripped.removed])];
    bodyText = JSON.stringify(snap);
  } catch (e) {
    // 存量数据异常时按原样返回，至少不 500
  }

  return new Response(request.method === "HEAD" ? null : bodyText, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Ledger-At": at,
    },
  });
}

/* 把身份住址类列整列删掉，返回 {sheets, removed}；表头与每行同步过滤，列序不变。 */
function stripSensitive(sheets) {
  const removed = new Set();
  if (!Array.isArray(sheets)) return { sheets: [], removed: [] };
  const out = sheets.map((s) => {
    const head = s && Array.isArray(s.rows) && s.rows[0];
    if (!Array.isArray(head) || !head.length) return s;
    const keep = head.map((h) => !SENSITIVE_COL.test(String(h)));
    if (keep.every(Boolean)) return s;
    head.forEach((h, i) => { if (!keep[i]) removed.add(String(h)); });
    return {
      ...s,
      rows: s.rows.map((r) => (Array.isArray(r) ? r.filter((_, i) => keep[i]) : r)),
    };
  });
  return { sheets: out, removed: [...removed] };
}

/* ---------------- 内部 ---------------- */

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function cleanSheets(sheets) {
  const out = [];
  const rejected = [];
  let rows = 0;
  if (!Array.isArray(sheets)) return { sheets: out, rows: 0, rejected: ["not_an_array"] };

  for (const s of sheets.slice(0, MAX_SHEETS)) {
    const name = String((s && s.name) || "").trim();
    if (!name) { rejected.push("empty_name"); continue; }
    if (!Array.isArray(s.rows) || !s.rows.length) { rejected.push(name + ":no_rows"); continue; }
    if (!Array.isArray(s.rows[0])) { rejected.push(name + ":bad_header"); continue; }

    // 统一成字符串，避免 AirScript 的数字/日期类型在 JSON 里漂移
    const body = [];
    for (const r of s.rows) {
      if (!Array.isArray(r)) continue;
      body.push(r.map(cellText));
    }
    if (!body.length) { rejected.push(name + ":no_rows"); continue; }

    out.push({ name, rows: body });
    rows += Math.max(0, body.length - 1);
  }
  return { sheets: out, rows, rejected };
}

function cellText(v) {
  if (v === null || v === undefined) return "";
  const t = typeof v;
  if (t === "string") return v;
  if (t === "number" || t === "boolean") return String(v);
  if (v instanceof Date) return v.getFullYear() + "/" + (v.getMonth() + 1) + "/" + v.getDate();
  if (Array.isArray(v)) return v.map(cellText).filter(Boolean).join("、");
  if (t === "object") {
    if ("Value" in v) return cellText(v.Value);
    if ("value" in v) return cellText(v.value);
    return String(v.name || v.text || v.title || v.file_name || "");
  }
  return String(v);
}

async function secretEqual(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(a)),
    crypto.subtle.digest("SHA-256", enc.encode(b)),
  ]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

/* ---------------- 审班表共享 API ---------------- */
const AUDIT_KEY = "audit:current";
const AUDIT_META = "audit:meta";
const AUDIT_ACKS = "audit:acks";
const AUDIT_MAX = 8 * 1024 * 1024; // 8MB：多天任务表按天存，整月约 1–2MB
const ACK_MAX = 256 * 1024;

/**
 * GET    /api/audit   读取全员共享的审班表
 * PUT    /api/audit   覆盖写入（仅管理员：上传/重新上传云端）
 * DELETE /api/audit   清除全员共享的审班表（仅管理员）
 * ctx 由 gate.js 传入 { role: "admin" | "user" }；无 ctx 视为内部调用（测试/直连）按管理员处理。
 */
export async function handleAudit(request, env, ctx) {
  if (!env || !env.LEDGER) return json({ ok: false, error: "kv_not_bound" }, 503);
  const admin = !ctx || ctx.role === "admin";

  if (request.method === "GET" || request.method === "HEAD") {
    const raw = await env.LEDGER.get(AUDIT_KEY);
    if (!raw) return json({ ok: false, error: "empty" }, 404);
    let at = "";
    try { at = JSON.parse(raw).sharedAt || ""; } catch (e) {}
    return new Response(request.method === "HEAD" ? null : raw, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Audit-At": at,
      },
    });
  }

  if (request.method === "DELETE") {
    if (!admin) return json({ ok: false, error: "forbidden" }, 403);
    await env.LEDGER.delete(AUDIT_KEY);
    await env.LEDGER.delete(AUDIT_META);
    await env.LEDGER.delete(AUDIT_ACKS);
    return json({ ok: true }, 200);
  }

  if (request.method !== "PUT" && request.method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > AUDIT_MAX) return json({ ok: false, error: "too_large" }, 413);

  let body;
  try { body = await request.json(); } catch (e) { return json({ ok: false, error: "bad_json" }, 400); }
  if (!validAudit(body)) return json({ ok: false, error: "bad_audit_payload" }, 400);

  const text = JSON.stringify(body);
  if (text.length > AUDIT_MAX) return json({ ok: false, error: "too_large" }, 413);

  const at = new Date().toISOString();
  body.sharedAt = at;
  body.cloud = true;
  const stored = JSON.stringify(body);
  if (stored.length > AUDIT_MAX) return json({ ok: false, error: "too_large" }, 413);

  const stats = body.stats || {};
  const meta = {
    at,
    date: String(body.date || "").slice(0, 10),
    source: String(body.source || "").slice(0, 200),
    flights: Number(stats.flights || 0),
    crew: Number(stats.crew || 0),
    red: Number(stats.red || 0),
    amber: Number(stats.amber || 0),
    stars: Number(stats.stars || 0),
    bytes: stored.length,
  };

  await env.LEDGER.put(AUDIT_KEY, stored);
  await env.LEDGER.put(AUDIT_META, JSON.stringify(meta));
  await env.LEDGER.delete(AUDIT_ACKS);

  return json({ ok: true, sharedAt: at, ...meta }, 200);
}

/* ---------------- 审班“已阅”共享 ---------------- */
function validAckId(id) {
  return typeof id === "string" && id.length >= 5 && id.length <= 240;
}

/**
 * GET    /api/audit/acks?date=YYYY-MM-DD  读取某天全员已阅标记
 * POST   /api/audit/acks  标记/撤销某天已阅（普通用户可用，共享给全员）
 * DELETE /api/audit/acks  清空已阅（仅管理员）
 * 存储 v2 按日期分开：{v:2, dates:{"YYYY-MM-DD":{items,updatedAt}}, updatedAt}
 */
export async function handleAuditAcks(request, env, ctx) {
  if (!env || !env.LEDGER) return json({ ok: false, error: "kv_not_bound" }, 503);
  const admin = !ctx || ctx.role === "admin";

  function readStore(raw) {
    if (!raw) return { v: 2, dates: {}, updatedAt: "" };
    try {
      const old = JSON.parse(raw);
      if (old && old.v === 2 && old.dates && typeof old.dates === "object") return old;
      if (old && old.v === 1 && old.date && old.items) {
        const dates = {};
        dates[old.date] = { items: old.items, updatedAt: old.updatedAt || "" };
        return { v: 2, dates, updatedAt: old.updatedAt || "" };
      }
    } catch (e) {}
    return { v: 2, dates: {}, updatedAt: "" };
  }

  function reply(store, date) {
    const rec = (date && store.dates[date]) || null;
    if (rec) return json({ ok: true, v: 2, date, items: rec.items || {}, updatedAt: rec.updatedAt || "" }, 200);
    return json({ ok: true, v: 2, date: date || "", items: {}, updatedAt: "" }, 200);
  }

  if (request.method === "GET" || request.method === "HEAD") {
    const url = new URL(request.url);
    const want = url.searchParams.get("date") || "";
    const store = readStore(await env.LEDGER.get(AUDIT_ACKS));
    if (request.method === "HEAD") {
      return new Response(null, { status: 200, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
    }
    if (want && /^\d{4}-\d{2}-\d{2}$/.test(want)) return reply(store, want);
    const latest = Object.keys(store.dates).sort().pop() || "";
    return reply(store, latest);
  }

  if (request.method === "DELETE") {
    if (!admin) return json({ ok: false, error: "forbidden" }, 403);
    await env.LEDGER.delete(AUDIT_ACKS);
    return json({ ok: true }, 200);
  }

  if (request.method !== "POST") {
    return json({ ok: false, error: "method_not_allowed" }, 405);
  }

  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > ACK_MAX) return json({ ok: false, error: "too_large" }, 413);

  let body;
  try { body = await request.json(); } catch (e) { return json({ ok: false, error: "bad_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ ok: false, error: "bad_ack_payload" }, 400);
  }
  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
    return json({ ok: false, error: "bad_date" }, 400);
  }
  if (!validAckId(body.id) || typeof body.on !== "boolean") {
    return json({ ok: false, error: "bad_ack_payload" }, 400);
  }

  const store = readStore(await env.LEDGER.get(AUDIT_ACKS));
  const rec = store.dates[body.date] || { items: {}, updatedAt: "" };
  if (body.on) rec.items[body.id] = new Date().toISOString();
  else delete rec.items[body.id];
  rec.updatedAt = new Date().toISOString();
  store.dates[body.date] = rec;
  store.updatedAt = rec.updatedAt;

  const text = JSON.stringify(store);
  if (text.length > ACK_MAX) return json({ ok: false, error: "too_large" }, 413);
  await env.LEDGER.put(AUDIT_ACKS, text);
  return json({ ok: true, v: 2, date: body.date, items: rec.items, updatedAt: rec.updatedAt }, 200);
}

function validAuditFlights(flights) {
  if (!Array.isArray(flights) || flights.length < 1 || flights.length > 500) return false;
  for (const f of flights) {
    if (!f || typeof f !== "object") return false;
    if (typeof f.fno !== "string" || f.fno.length > 100) return false;
    if (!Array.isArray(f.crew) || f.crew.length < 1 || f.crew.length > 12) return false;
    for (const c of f.crew) {
      if (!c || typeof c !== "object") return false;
      if (typeof c.name !== "string" || !c.name || c.name.length > 40) return false;
      if (typeof c.rank !== "string" || c.rank.length > 20) return false;
    }
  }
  return true;
}

function validAudit(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  if (Number(body.v) !== 1) return false;
  if (typeof body.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) return false;
  if (typeof body.source !== "string" || body.source.length > 200) return false;
  if (!validAuditFlights(body.flights)) return false;
  /* days 可选：多天任务表逐日带日期/航班；顶层仍是默认日，兼容旧客户端。 */
  if (body.days !== undefined) {
    if (!Array.isArray(body.days) || body.days.length < 1 || body.days.length > 92) return false;
    let total = 0;
    for (const day of body.days) {
      if (!day || typeof day !== "object") return false;
      if (typeof day.date !== "string") return false;
      if (day.date && !/^\d{4}-\d{2}-\d{2}$/.test(day.date)) return false;
      if (!validAuditFlights(day.flights)) return false;
      total += day.flights.length;
      if (total > 5000) return false;
    }
  }
  return true;
}

/* ------------------------------------------------------------------ *
 * 重点人员名单（机密）
 * 名单本身只存在两处：管理员浏览器 + 云端 KV；发给普通用户的只有
 * 姓名/员工号/类别/级别 这四项，够审班提示匹配，不够还原名单内容。
 * ------------------------------------------------------------------ */
const FOCUS_KEY = "focus:current";
const FOCUS_META = "focus:meta";
const FOCUS_MAX = 2 * 1024 * 1024;   // 名单比审班表更耐放，但别让 KV 爆
const FOCUS_PEOPLE_MAX = 5000;
const FOCUS_CATS = ["作风类", "技术类", "三关", "健康类"];

/** 普通用户看到的单条：只有 员工号/姓名/类别/级别 */
function focusPublicItem(it) {
  return {
    id: it.id,
    name: it.name,
    cats: Array.isArray(it.cats) ? it.cats.map((c) => ({ k: c.k, l: c.l })) : [],
  };
}

/** 管理员看到的单条：多一个 dept（分部/室），方便对照台账 */
function focusAdminItem(it) {
  return {
    id: it.id,
    name: it.name,
    dept: it.dept || "",
    cats: Array.isArray(it.cats) ? it.cats.map((c) => ({ k: c.k, l: c.l })) : [],
  };
}

/**
 * GET    /api/focus  读取名单：管理员=全量（含分部/更新时间），普通=精简（无分部/无时间）
 * PUT    /api/focus  管理员上传/替换（v:1, source, items）
 * DELETE /api/focus  管理员清除云端名单
 */
export async function handleFocus(request, env, ctx) {
  if (!env || !env.LEDGER) return json({ ok: false, error: "kv_not_bound" }, 503);
  const admin = !ctx || ctx.role === "admin";

  if (request.method === "GET" || request.method === "HEAD") {
    const raw = await env.LEDGER.get(FOCUS_KEY);
    if (!raw) return json({ ok: true, empty: true, items: [] }, 200);
    let store;
    try { store = JSON.parse(raw); } catch (e) { return json({ ok: false, error: "corrupt" }, 500); }
    const items = (Array.isArray(store.items) ? store.items : []).map(admin ? focusAdminItem : focusPublicItem);
    const body = admin
      ? { ok: true, v: 1, at: store.at || "", source: store.source || "", stats: store.stats || {}, items: items }
      : { ok: true, v: 1, items: items };
    return new Response(request.method === "HEAD" ? null : JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  if (!admin) return json({ ok: false, error: "forbidden" }, 403);

  if (request.method === "DELETE") {
    await env.LEDGER.delete(FOCUS_KEY);
    await env.LEDGER.delete(FOCUS_META);
    return json({ ok: true }, 200);
  }

  if (request.method === "PUT" || request.method === "POST") {
    const len = Number(request.headers.get("content-length") || 0);
    if (len > FOCUS_MAX) return json({ ok: false, error: "too_large" }, 413);
    let body;
    try { body = await request.json(); } catch (e) { return json({ ok: false, error: "bad_json" }, 400); }
    if (!validFocus(body)) return json({ ok: false, error: "invalid_focus", message: focusError(body) }, 400);
    const at = new Date().toISOString();
    const items = body.items.map(focusAdminItem);
    const stats = { people: items.length, cats: focusCounts(items) };
    const store = { v: 1, at: at, source: String(body.source || "").slice(0, 200), stats: stats, items: items };
    await env.LEDGER.put(FOCUS_KEY, JSON.stringify(store));
    await env.LEDGER.put(FOCUS_META, JSON.stringify({ at: at, source: store.source, stats: stats }));
    return json({ ok: true, at: at, people: items.length }, 200);
  }

  return json({ ok: false, error: "method_not_allowed" }, 405);
}

function focusCounts(items) {
  const out = {};
  for (const it of items) for (const c of it.cats) out[c.k] = (out[c.k] || 0) + 1;
  return out;
}

/** 返回第一条不合规的原因，方便前端弹提示；空串=全部合规 */
function focusError(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return "body";
  if (Number(body.v) !== 1) return "v";
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > FOCUS_PEOPLE_MAX) return "items";
  for (const it of body.items) {
    if (!it || typeof it !== "object") return "item";
    if (typeof it.id !== "string" || it.id.length < 2 || it.id.length > 40) return "id";
    if (typeof it.name !== "string" || !it.name || it.name.length > 40) return "name";
    if (it.dept != null && (typeof it.dept !== "string" || it.dept.length > 60)) return "dept";
    if (!Array.isArray(it.cats) || !it.cats.length || it.cats.length > 4) return "cats";
    for (const c of it.cats) {
      if (!c || typeof c !== "object") return "cat";
      if (FOCUS_CATS.indexOf(c.k) < 0) return "cat_key";
      if (typeof c.l !== "string" || c.l.length > 20) return "cat_level";
    }
  }
  return "";
}

function validFocus(body) {
  return focusError(body) === "";
}
