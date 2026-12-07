/**
 * 重点人员名单 → 审班提示 联动回归（不启浏览器）。
 *
 * 覆盖：
 *   1. 名单命中的机组自动带出「姓名·类别·级别」提示
 *   2. 互斥只数 作风类/技术类：三关、健康类再多也不会误报「超过 1 名」
 *   3. 一般/高度关注作风类、高度健康类提示里补「需三人制」；预防关注类不补
 *   4. 三人制条件已满足（机组 3 人）→ 落「需关注」（黄），不进「需核对」（橙）
 *   5. 台账不参与审班：台账有、名单没有的人不再提示；排班表标★只提示“类别未识别”
 *   6. 类别识别：健康类在审班页有「健康类」标签与配色；综治/安全已不存在的标签不再显示
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  ✓ " + name);
  else { fail++; console.log("  ✗ " + name); }
}

const store = new Map();
const sandbox = {
  console, Date, JSON, setTimeout, clearTimeout,
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  },
  document: { addEventListener() {}, dispatchEvent() {} },
  location: { protocol: "https:" },
  module: { exports: {} }, exports: {},
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, "web/assets/audit-data.js"), "utf8"), sandbox);
const A = sandbox.module.exports;

const KB = { rules: [
  { id: "A01", clause: "4.2" }, { id: "A02", clause: "4.2" }, { id: "A03", clause: "4.1" },
  { id: "A07", clause: "4.2" }, { id: "A08", clause: "2.4.1.1" }, { id: "A14", clause: "4.2" },
] };
sandbox.SZAUDIT_KB = KB;
sandbox.root = sandbox;
sandbox.SZFocusData = {
  load: () => ({ items: [
    { id: "10001", name: "张三", cats: [{ k: "作风类", l: "高度关注类" }] },
    { id: "10002", name: "李四", cats: [{ k: "技术类", l: "一般关注类" }] },
    { id: "10003", name: "王五", cats: [{ k: "三关", l: "关心人员" }] },
    { id: "10004", name: "赵六", cats: [{ k: "健康类", l: "高度关注" }] },
    { id: "10005", name: "孙七", cats: [{ k: "作风类", l: "预防关注类" }, { k: "三关", l: "关注人员" }] },
    { id: "10006", name: "周八", cats: [{ k: "健康类", l: "4A" }] },
  ] }),
};

const D = { raw: {}, people: [] };

function sheet(crewText, extra) {
  const rows = [
    ["飞行部\nA320\nB-1234", "CZ1234\n08:00-10:00\nSZX-PEK", crewText],
  ];
  return { list: [{ name: "飞行任务表", rows }] };
}
function textOf(f) { return (f.risks || []).map((r) => r.level + ":" + r.text).join(" | "); }
function risksOf(f, rule) { return (f.risks || []).filter((r) => r.rule === rule); }

/* 1. 两人都是作风/技术 → 超员红线 */
let d = A.parseSheets(sheet("[10001] 张三(329:CAPT)\n[10002] 李四(329:FO)"), D, "x.xlsx");
let r01 = risksOf(d.flights[0], "A01");
ok(r01.length === 1 && r01[0].level === "red", "同组 2 名 作风/技术类 → A01 红线");
ok(/超过每套机组最多 1 名/.test(r01[0].text), "A01 文案说明超过 1 名");
ok(risksOf(d.flights[0], "A02").length === 2, "两名关注人员各有一条 A02 提示");

/* 2. 三关不参与互斥 */
d = A.parseSheets(sheet("[10003] 王五(329:CAPT)\n[10003] 王五(329:FO)"), D, "x.xlsx");
ok(risksOf(d.flights[0], "A01").length === 0, "三关人员再多也不算互斥超员（A01 不触发）");
const a2three = risksOf(d.flights[0], "A02");
ok(a2three.length >= 1 && /三关/.test(a2three[0].text), "A02 文案带「三关」类别");
ok(!/需三人制/.test(a2three[0].text), "三关不补「需三人制」");

/* 3. 健康类：高度关注补三人制，普通 4A 不补 */
d = A.parseSheets(sheet("[10004] 赵六(329:CAPT)"), D, "x.xlsx");
ok(/需三人制/.test(risksOf(d.flights[0], "A02")[0].text), "健康类高度关注 → 提示需三人制");
ok(risksOf(d.flights[0], "A01").length === 0, "健康类不算互斥超员");
d = A.parseSheets(sheet("[10006] 周八(329:CAPT)", 1), D, "x.xlsx");
ok(!/需三人制/.test(risksOf(d.flights[0], "A02")[0].text), "健康类 4A（非高度）不补三人制");

/* 4. 作风 + 健康两人：只有 1 名作风/技术 → 不触发 A01 */
d = A.parseSheets(sheet("[10001] 张三(329:CAPT)\n[10004] 赵六(329:FO)"), D, "x.xlsx");
ok(risksOf(d.flights[0], "A01").length === 0, "1 作风 + 1 健康 → 不触发 A01（互斥只算作风/技术）");

/* 5. 预防关注类：不补三人制 */
d = A.parseSheets(sheet("[10005] 孙七(329:CAPT)"), D, "x.xlsx");
ok(!/需三人制/.test(risksOf(d.flights[0], "A02")[0].text), "预防关注类不补三人制");

/* 6. 三人制条件已满足 → 需关注（黄），不再进需核对（橙） */
d = A.parseSheets(sheet("[10004] 赵六(329:CAPT)\n[10002] 李四(329:FO)\n[10006] 周八(329:FO)"), D, "x.xlsx");
const all6 = d.flights[0].risks;
const amberReq = all6.filter((r) => r.rule === "A02" && r.level === "amber" && /需三人制/.test(r.text));
const satA2 = all6.find((r) => r.rule === "A02" && r.level === "yellow");
ok(amberReq.length === 0, "机组 3 人时 A02 不再落「需核对」");
ok(!!satA2 && /三人制已满足/.test(satA2.text) && !/需核对/.test(satA2.text), "机组 3 人时 A02 落「需关注」，文案注明三人制已满足");
ok(d.flights[0].level === "yellow", "机组 3 人且条件满足的航班级别为「需关注」（黄）");
ok(d.stats.crew === 3, "stats 统计到 3 名机组");

/* 6b. 三人制条件未满足 → 需核对（橙） */
d = A.parseSheets(sheet("[10004] 赵六(329:CAPT)"), D, "x.xlsx");
const unsat = risksOf(d.flights[0], "A02")[0];
ok(unsat && unsat.level === "amber" && /需三人制/.test(unsat.text), "机组不足 3 人时 A02 落「需核对」并提示需三人制");
ok(d.flights[0].level === "amber", "机组不足 3 人时航班级别为「需核对」（橙）");

/* 7. 台账不参与审班：台账有、名单没有的人不再提示 */
const D2 = { raw: { "重点人员管控": { cols: ["姓名", "员工号", "关注类别", "关注级别"], rows: [["钱九", "90001", "作风类", "一般关注类"]] } }, people: [] };
d = A.parseSheets(sheet("[90001] 钱九(329:CAPT)"), D2, "x.xlsx");
ok(risksOf(d.flights[0], "A02").length === 0, "台账有、名单没有 → 不再按台账提示（A02 不出现）");
d = A.parseSheets(sheet("[90001] 钱九(329:CAPT ★)"), D2, "x.xlsx");
const a03 = risksOf(d.flights[0], "A03");
ok(a03.length === 1 && /关注类别未识别/.test(a03[0].text) && !/台账/.test(a03[0].text), "排班表标★但名单无该人 → A03 只提示类别未识别");

/* 8. 类别识别：健康类必须能在审班页出标签 */
sandbox.SZAuditData = A;
sandbox.SZUI = { esc: (s) => String(s) };
vm.runInContext(fs.readFileSync(path.join(ROOT, "web/assets/views/audit.js"), "utf8"), sandbox);
const V = sandbox.SZAuditView;
ok(V && typeof V.catOf === "function", "审班视图导出 catOf（供类别识别回归）");
const catOf = (c) => V.catOf({ zk: { cat: c } });
ok(catOf("健康类").key === "jiankang" && catOf("健康类").label === "健康类",
  "「健康类」在审班页识别为健康类，不再落「未分类」");
ok(catOf("三关").key === "sanguan" && catOf("作风类").key === "zuofeng" && catOf("技术类").key === "jishu",
  "既有类别（三关/作风/技术）识别不受影响");
ok(catOf("").key === "other", "无类别时仍为未分类");
const themeCss = fs.readFileSync(path.join(ROOT, "web/assets/theme.css"), "utf8");
const auditCss = fs.readFileSync(path.join(ROOT, "web/assets/audit.css"), "utf8");
ok(themeCss.includes(".c-jiankang{") && auditCss.includes(".c-jiankang{"),
  "theme.css / audit.css 都有健康类配色 .c-jiankang");
const v2Css = fs.readFileSync(path.join(ROOT, "web/assets/v2.css"), "utf8");
const teamJs = fs.readFileSync(path.join(ROOT, "web/assets/views/team.js"), "utf8");
ok(v2Css.includes(".chip.teal{") && teamJs.indexOf('return "teal"') >= 0,
  "台账页健康类用 teal 胶囊（v2.css + team.js）");
ok(catOf("综治类").key === "other" && catOf("安全类").key === "other",
  "综治/安全已不注册标签，落未分类（名单不再产生这两类）");
ok(!themeCss.includes(".c-zongzhi") && !themeCss.includes(".c-anquan") &&
  !auditCss.includes(".c-zongzhi") && !auditCss.includes(".c-anquan"),
  "两套审班样式表已删除综治/安全配色");

/* 9. 关注人员处置要求：3 人机组不再显示“名单要求三人制”这种像建议的措辞 */
ok(typeof V.needText === "function", "审班视图导出 needText（供三人制措辞回归）");
const need3zk = { zk: { cat: "健康类", level: "高度关注" } };
ok(V.needText(need3zk, 3) === "名单要求三人制，本班已满足", "机组 3 人时显示「本班已满足」而不是继续提三人制");
ok(V.needText(need3zk, 2) === "名单要求三人制", "机组 2 人时仍提示「名单要求三人制」");
ok(V.needText({ zk: { cat: "健康类", level: "4A" } }, 2) === "关注人员搭组，需留意", "非三人制类别显示「需关注/留意」，不再叫「需核对搭组」");
ok(/互斥/.test(V.needText({ zk: { cat: "作风类", level: "高度关注类" } }, 3)), "作风类走「互斥」口径，不混入三人制措辞");
ok(/类别未识别/.test(V.needText({ star: true }, 2)), "排班表标★但名单无记录时提示类别未识别");

console.log(fail ? "RESULT: FAIL " + fail + " 项" : "RESULT: PASS");
process.exit(fail ? 1 : 0);
