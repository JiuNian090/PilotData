/**
 * worker/ledger-api.js 的自测：不联网、不用 Cloudflare，用内存 KV 跑一遍完整往返。
 *
 *   node tools/test_ledger_api.mjs
 *
 * 覆盖：鉴权失败、未绑定 KV、空快照、正常推送、读回、HEAD、404、坏表过滤。
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { handleIngest, handleLedger } from "../worker/ledger-api.js";

const TOKEN = "test-token-please-rotate";

class MemKV {
  constructor() { this.map = new Map(); }
  async get(k) { return this.map.has(k) ? this.map.get(k) : null; }
  async put(k, v) { this.map.set(k, v); }
}

const kv = new MemKV();
const env = { LEDGER: kv, INGEST_TOKEN: TOKEN };

async function post(body, { token = TOKEN, kvEnv = env } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const req = new Request("https://example.com/api/ingest", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return handleIngest(req, kvEnv);
}

async function bodyOf(res) {
  return JSON.parse(await res.text());
}

/* 真实数据优先；仓库里没有 data/work 时用最小样例 */
function loadSheets() {
  const p = "data/work/dump.json";
  if (fs.existsSync(p)) {
    const dump = JSON.parse(fs.readFileSync(p, "utf8"));
    const list = dump.sheets
      .map((s) => ({ name: s.name, rows: dump.data[s.name] }))
      .filter((s) => Array.isArray(s.rows) && s.rows.length > 1);
    if (list.length) {
      console.log("  使用 data/work/dump.json：" + list.length + " 张表");
      return list;
    }
  }
  console.log("  使用内置样例（没有 data/work/dump.json）");
  return [
    { name: "人员基础信息", rows: [["姓名", "岗位", "队伍"], ["张三", "机长", "一中队"], ["李四", "副驾驶", "二中队"]] },
    { name: "健康信息收集_月度", rows: [["姓名", "体检结论"], ["张三", "合格"]] },
  ];
}

const sheets = loadSheets();
const totalRows = sheets.reduce((n, s) => n + s.rows.length - 1, 0);

console.log("1) 未绑定 KV → 503");
{
  const res = await post({ sheets: [] }, { kvEnv: { INGEST_TOKEN: TOKEN } });
  assert.equal(res.status, 503);
  assert.equal((await bodyOf(res)).error, "kv_not_bound");
}

console.log("2) 未配置 token → 503");
{
  const res = await post({ sheets }, { kvEnv: { LEDGER: kv } });
  assert.equal(res.status, 503);
  assert.equal((await bodyOf(res)).error, "ingest_token_not_set");
}

console.log("3) token 不对 → 401");
{
  const res = await post({ sheets }, { token: "wrong" });
  assert.equal(res.status, 401);
  assert.equal((await bodyOf(res)).error, "unauthorized");
}

console.log("4) 没有 sheets → 400");
{
  const res = await post({ sheets: [] });
  assert.equal(res.status, 400);
  assert.equal((await bodyOf(res)).error, "no_sheets");
}

console.log("5) 正常推送 → 200，且表数/行数对得上");
{
  const res = await post({
    source: "unit-test",
    runId: "run-1",
    sheets: sheets.concat([{ name: "空表", rows: [] }, { name: "", rows: [["x"]] }]),
  });
  assert.equal(res.status, 200);
  const out = await bodyOf(res);
  assert.equal(out.ok, true);
  assert.equal(out.sheets, sheets.length);
  assert.equal(out.rows, totalRows);
  assert.equal(out.hasPeople, true);
  assert.ok(out.bytes > 0);
  assert.deepEqual(out.rejected.sort(), ["empty_name", "空表:no_rows"]);
}

console.log("6) 读回 → 200，内容一致，禁止缓存");
{
  const res = await handleLedger(new Request("https://example.com/api/ledger"), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  const snap = JSON.parse(await res.text());
  assert.equal(snap.v, 1);
  assert.equal(snap.source, "unit-test");
  assert.equal(snap.runId, "run-1");
  assert.equal(snap.sheets.length, sheets.length);
  assert.equal(snap.sheets[0].name, sheets[0].name);
  assert.equal(snap.sheets[0].rows.length, sheets[0].rows.length);
  assert.ok(snap.at);
}

console.log("7) HEAD → 200 且无 body");
{
  const res = await handleLedger(new Request("https://example.com/api/ledger", { method: "HEAD" }), env);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "");
}

console.log("8) 没有快照时 GET → 404");
{
  const res = await handleLedger(new Request("https://example.com/api/ledger"), { LEDGER: new MemKV() });
  assert.equal(res.status, 404);
}

console.log("9) 数字/日期/附件数组都能转成字符串");
{
  const res = await post({
    sheets: [{
      name: "人员基础信息",
      rows: [["姓名", "年龄", "日期", "附件"], ["王五", 35, new Date(2026, 0, 2), [{ name: "a.pdf" }, { name: "b.pdf" }]]],
    }],
  });
  assert.equal(res.status, 200);
  const snap = JSON.parse(await (await handleLedger(new Request("https://example.com/api/ledger"), env)).text());
  const row = snap.sheets.find((s) => s.name === "人员基础信息").rows[1];
  assert.deepEqual(row.slice(0, 2), ["王五", "35"]);
  assert.match(row[2], /^2026-01-0[12]T/); // JSON 里 Date 已序列化成 ISO 字符串
  assert.equal(row[3], "a.pdf、b.pdf");
}

console.log("10) 身份住址列入库即剔、读回也没有，护照有效期保留");
{
  const res = await post({
    sheets: [{
      name: "人员综合信息",
      rows: [
        ["姓名", "身份证号", "手机号1", "现住址", "护照有效期", "岗位"],
        ["赵六", "440101199001011234", "13800000000", "深圳宝安", "2027-08-01", "机长"],
      ],
    }],
  });
  assert.equal(res.status, 200);
  const ingestOut = await bodyOf(res);
  assert.ok(ingestOut.redacted >= 3, "入库响应里的 redacted 计数");

  const kvRaw = await kv.get("ledger:current");
  assert.ok(!/440101199001011234/.test(kvRaw), "KV 里不再存身份证号值");
  assert.ok(!/13800000000/.test(kvRaw), "KV 里不再存手机号值");

  const snap = JSON.parse(await (await handleLedger(new Request("https://example.com/api/ledger"), env)).text());
  const sheet = snap.sheets.find((s) => s.name === "人员综合信息");
  assert.deepEqual(sheet.rows[0], ["姓名", "护照有效期", "岗位"], "表头只剩页面需要的列");
  assert.deepEqual(sheet.rows[1], ["赵六", "2027-08-01", "机长"], "整行同步过滤，列不错位");
  assert.ok(sheet.rows[0].every((h) => !/身份证|手机号|现住址/.test(h)), "身份住址列一个不剩");
  assert.ok(snap.redacted.includes("身份证号") && snap.redacted.includes("手机号1"), "响应里列出被剔除的列名");
}

console.log("11) 真实 dump 快照里身份住址列全部消失、表数不变");
if (!fs.existsSync("data/work/dump.json")) {
  console.log("  · 没有 data/work/dump.json（干净检出/CI），这一段跳过");
} else {
  const res = await post({ sheets });
  assert.equal(res.status, 200);
  const out = await bodyOf(res);
  assert.ok(out.redacted >= 6, "dump 里至少 6 个身份住址列被剔除，实际 " + out.redacted);

  const snap = JSON.parse(await (await handleLedger(new Request("https://example.com/api/ledger"), env)).text());
  assert.equal(snap.sheets.length, sheets.length, "表数不变");
  const bad = [];
  for (const s of snap.sheets) {
    for (const h of s.rows[0] || []) {
      if (/身份证|手机号|现住址|联系方式/.test(String(h))) bad.push(s.name + "/" + h);
    }
  }
  assert.deepEqual(bad, [], "快照内无身份住址列");
}


console.log("\n全部通过 ✓");
