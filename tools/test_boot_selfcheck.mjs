/**
 * boot.js 启动自检回归：不启浏览器，用 vm 造一个最小环境。
 *
 * 覆盖：
 *   1. 模块全缺时 selfCheck() 能列出全部必查模块，且带上对应文件名
 *   2. 模块补齐后 selfCheck() 返回空
 *   3. reportMissing() 会把一张可读的卡片写进 body，不再留白屏
 *
 * 背景：index.html 的 39 个脚本只靠书写顺序，缺一个（文件丢了、路径写错、缓存只拿到一半）
 * 页面就只剩白屏，控制台报的是 .LEVEL / .qs 这类看不懂的错。
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BOOT = fs.readFileSync(path.join(ROOT, "web/assets/boot.js"), "utf8");

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  ✓ " + name);
  else { fail++; console.log("  ✗ " + name); }
}

const REQUIRED = [
  ["SZUI", "ui.js"],
  ["SZEngine", "engine.js"],
  ["SZRules", "rules.js"],
  ["SZRuleCatalog", "rules-catalog.js"],
  ["SZClauseText", "clauses-lite.js"],
  ["SZClauseUtil", "clause-util.js"],
  ["SZLifecycle", "lifecycle.js"],
  ["SZCycle", "cycle.js"],
  ["SZDB", "db.js"],
  ["SZSchema", "schema.js"],
  ["SZRaw", "raw.js"],
  ["SZXlsx", "xlsx.js"],
  ["SZIdentity", "identity.js"],
  ["SZIngest", "ingest.js"],
  ["SZTrainingText", "training-lite.js"],
  ["SZTrainingKB", "training-kb.js"],
  ["SZTrainingUtil", "training-util.js"],
  ["SZSession", "session.js"],
  ["SZFocusData", "focus-data.js"],
  ["SZAuditData", "audit-data.js"],
  ["SZAUDIT_KB", "audit-kb.js"],
  ["SZAlerts", "views/alerts.js"],
  ["SZCockpit", "views/cockpit.js"],
  ["SZRoster", "views/roster.js"],
  ["SZChannel", "views/channel.js"],
  ["SZPromotion", "views/promotion.js"],
  ["SZPerson", "views/person.js"],
  ["SZMatrix", "views/matrix.js"],
  ["SZTeam", "views/team.js"],
  ["SZHealth", "views/health.js"],
  ["SZCredential", "views/credential.js"],
  ["SZQuality", "views/quality.js"],
  ["SZStageBoard", "views/stage-board.js"],
  ["SZLifecycleView", "views/lifecycle.js"],
  ["SZCycleView", "views/cycle.js"],
  ["SZTrainingView", "views/training.js"],
  ["SZEvents", "views/events.js"],
  ["SZDirectory", "views/directory.js"],
  ["SZAuditView", "views/audit.js"],
];

function makeEnv(opts) {
  const store = new Map();
  const appended = [];
  const body = {
    _html: "",
    set innerHTML(v) { this._html = v; appended.length = 0; },
    get innerHTML() { return this._html; },
    appendChild: (el) => { appended.push(el); },
  };
  const ctx = {
    console,
    Date,
    JSON,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, v),
      removeItem: (k) => store.delete(k),
    },
    location: { protocol: "file:", search: "", reload: () => {}, replace: () => {}, href: "" },
    document: {
      visibilityState: "visible",
      body,
      addEventListener: () => {},
      removeEventListener: () => {},
      getElementById: () => null,
      createElement: () => ({
        className: "",
        innerHTML: "",
        style: {},
        classList: { add() {}, remove() {} },
        appendChild() {},
        addEventListener() {},
      }),
    },
  };
  ctx.globalThis = ctx;
  if (opts.complete) {
    REQUIRED.forEach(([name]) => { if (name !== "SZUI") ctx[name] = {}; });
    // SZUI 由 app2.js 提供，boot 不加载它；自检把它列出来是为了提示“少抄了 ui.js”
    ctx.SZUI = {};
  }
  vm.createContext(ctx);
  vm.runInContext(BOOT, ctx, { filename: "boot.js" });
  return { ctx, store, appended, body };
}

/* 1. 模块全缺：自检要能把 37 个都点出来，并带文件名 */
{
  const env = makeEnv({ complete: false });
  const missing = env.ctx.SZBoot.selfCheck();
  ok(Array.isArray(missing) && missing.length === REQUIRED.length, "全缺时列出 " + REQUIRED.length + " 个模块（实得 " + (missing || []).length + "）");
  const ui = missing.find((m) => m.id === "SZUI");
  ok(ui && ui.file === "ui.js", "缺 SZUI 时能看到 ui.js 这个文件名");
  const board = missing.find((m) => m.id === "SZStageBoard");
  ok(board && board.file === "views/stage-board.js", "缺 SZStageBoard 时能看到 views/stage-board.js");
}

/* 2. 模块补齐：自检返回空 */
{
  const env = makeEnv({ complete: true });
  const missing = env.ctx.SZBoot.selfCheck();
  ok(Array.isArray(missing) && missing.length === 0, "补齐后 selfCheck() 返回空");
}

/* 3. 缺模块时 reportMissing 写出一张可读卡片，而不是留白屏 */
{
  const env = makeEnv({ complete: false });
  const missing = env.ctx.SZBoot.selfCheck();
  env.ctx.SZBoot.reportMissing(missing);
  ok(env.appended.length === 1, "reportMissing() 往 body 里追加了卡片");
  const card = env.appended[0];
  ok(card && card.className === "boot-err", "卡片用的是 .boot-err 样式");
  ok(/页面没有加载完整/.test(card.innerHTML), "卡片标题说清了问题");
  ok(/SZUI/.test(card.innerHTML) && /ui\.js/.test(card.innerHTML), "卡片点名缺的模块与文件");
  ok(env.body.innerHTML === "", "渲染前先清空了 body，避免残页误导");
}

console.log("");
console.log(fail === 0 ? "RESULT: PASS" : "RESULT: FAIL " + fail + " 项");
process.exit(fail === 0 ? 0 : 1);
