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

  const snapshot = {
    v: 1,
    at: new Date().toISOString(),
    runId: String((body && body.runId) || "").slice(0, 64),
    source: String((body && body.source) || "wps-airscript").slice(0, 64),
    doc: String((body && body.doc) || "").slice(0, 120),
    sheets: cleaned.sheets,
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
    hasPeople: cleaned.sheets.some((s) => s.name === "人员基础信息"),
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

  return new Response(request.method === "HEAD" ? null : raw, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Ledger-At": (() => {
        try { return JSON.parse(raw).at || ""; } catch (e) { return ""; }
      })(),
    },
  });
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
