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
 *   7. 机组职责按排班顺序（机长/一副/二副）；「一副 B 类以上」按台账晋升阶段判断，D 类也算满足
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

function sheet(crewText, extra, route) {
  const rows = [
    ["飞行部\nA320\nB-1234", "CZ1234\n08:00-10:00\n" + (route || "SZX-PEK-SZX"), crewText],
  ];
  return { list: [{ name: "飞行任务表", rows }] };
}
function textOf(f) { return (f.risks || []).map((r) => r.level + ":" + r.text).join(" | "); }
function risksOf(f, rule) { return (f.risks || []).filter((r) => r.rule === rule); }

/* 1. 两人都是作风/技术 → 超员红线 */
let d = A.parseSheets(sheet("[10001] 张三(329:CAPT)\n[10002] 李四(329:FO)"), D, "x.xlsx");
let r01 = risksOf(d.flights[0], "A01");
ok(r01.length === 1 && r01[0].level === "yellow", "同组 2 名 作风/技术类 → A01 需关注（黄）");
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
const amberReq = all6.filter((r) => r.rule === "A02" && r.level === "amber");
const satA2 = all6.find((r) => r.rule === "A02" && r.level === "yellow");
ok(amberReq.length === 0, "A02 不再落「需核对」（重点人员统一需关注）");
ok(!!satA2 && /三人制已满足/.test(satA2.text) && !/需核对/.test(satA2.text), "机组 3 人时 A02 落「需关注」，文案注明三人制已满足");
ok(d.flights[0].level === "yellow", "机组 3 人且条件满足的航班级别为「需关注」（黄）");
ok(d.stats.crew === 3, "stats 统计到 3 名机组");

/* 6b. 三人制条件未满足 → 仍是需关注（黄），文案点明需三人制 */
d = A.parseSheets(sheet("[10004] 赵六(329:CAPT)"), D, "x.xlsx");
const unsat = risksOf(d.flights[0], "A02")[0];
ok(unsat && unsat.level === "yellow" && /需三人制/.test(unsat.text), "机组不足 3 人时 A02 仍为「需关注」并提示需三人制");
ok(d.flights[0].level === "yellow", "机组不足 3 人时航班级别为「需关注」（黄）");
/* 6c. 重点人员机长 + 另一名机长同机（两人）：按加强机组处理，A02 不再要求凑第 3 人 */
d = A.parseSheets(sheet("[10004] 赵六(329:CAPT)\n[10111] 孙十(329:CAPD)"), D, "x.xlsx");
const a2c = risksOf(d.flights[0], "A02")[0];
ok(a2c && a2c.level === "yellow" && /三人制已满足/.test(a2c.text), "重点人员机长 + 另一名机长 → A02 视为三人制已满足");

/* 7. 台账不参与审班：台账有、名单没有的人不再提示 */
const D2 = { raw: { "重点人员管控": { cols: ["姓名", "员工号", "关注类别", "关注级别"], rows: [["钱九", "90001", "作风类", "一般关注类"]] } }, people: [] };
d = A.parseSheets(sheet("[90001] 钱九(329:CAPT)"), D2, "x.xlsx");
ok(risksOf(d.flights[0], "A02").length === 0, "台账有、名单没有 → 不再按台账提示（A02 不出现）");
d = A.parseSheets(sheet("[90001] 钱九(329:CAPT ★)"), D2, "x.xlsx");
const a03 = risksOf(d.flights[0], "A03");
ok(a03.length === 1 && /关注类别未识别/.test(a03[0].text) && !/台账/.test(a03[0].text), "排班表标★但名单无该人 → A03 只提示类别未识别");

/* 7b. 多日工作表：三天分开解析，日期从表内/表名取，默认日与切换 */
function daySheet(name, crewText, dateRow) {
  const rows = [];
  if (dateRow) rows.push([dateRow]);
  rows.push(["飞行部\nA320\nB-1234", "CZ1234\n08:00-10:00\nSZX-PEK", crewText]);
  return { name: name, rows: rows };
}
d = A.parseSheets({ list: [
  daySheet("12月5日", "[10003] 王五(329:CAPT)"),
  daySheet("12月6日", "[10004] 赵六(329:CAPT)", "任务日期 2026-12-06"),
  daySheet("12月7日", "[10001] 张三(329:CAPT)"),
] }, D, "审班表-2026.xlsx");
ok(d.days.length === 3, "三张日工作表 → 解析出 3 天，不合并");
ok(d.days.map((x) => x.date).join(",") === "2026-12-05,2026-12-06,2026-12-07", "日期优先取表内，缺省用表名 + 文件年份补齐");
ok(d.days.every((x) => x.stats && x.stats.flights === 1), "每天各自统计 1 班，不把三天加在一起");
const defI = A.defaultDayIndex(d.days);
ok(d.flights === d.days[defI].flights && d.date === d.days[defI].date, "顶层 date/flights 指向默认日（兼容旧客户端）");
ok(A.pickDayIndex(d, "2026-12-06") === 1 && A.pickDayIndex(d, "#0") === 0, "?day= 支持完整日期与 #序号");

/* 7c. 180 天名单不误当第二天；名单仍挂到每一天的机组 */
d = A.parseSheets({ list: [
  daySheet("12月5日", "[10003] 王五(329:CAPT)"),
  daySheet("12月6日", "[10004] 赵六(329:CAPT)"),
  { name: "180天", rows: [["员工号", "姓名", "180天"], ["10003", "王五", "是"], ["10004", "赵六", ""]] },
] }, D, "审班表-2026.xlsx");
ok(d.days.length === 2, "表头含「180 天」的表不当日工作表");
ok(d.sheet2.length === 2, "180 天名单单独解析");
ok(d.days[0].flights[0].crew[0].days180 === "是" && d.days[1].flights[0].crew[0].days180 === "是",
  "名单按员工号挂到对应机组（空值也标为「是」）");

/* 7c2. 首表标题里提到「180天」但实际是日表，不能把整张表当名单跳过（用户 8/9/10 只出 9/10 的回归） */
d = A.parseSheets({ list: [
  { name: "12月8日", rows: [
    ["飞行任务表（含 180 天未飞人员提示）"],
    ["飞行部\nA320\nB-1234", "CZ1234\n08:00-10:00\nSZX-PEK", "[10003] 王五(329:CAPT)"],
  ] },
  daySheet("12月9日", "[10004] 赵六(329:CAPT)"),
  daySheet("12月10日", "[10001] 张三(329:CAPT)"),
] }, D, "审班表-2026.xlsx");
ok(d.days.length === 3, "首表标题含「180天」但仍应按日表解析，不能少一天");
ok(d.days[0].date === "2026-12-08", "首表日期仍按表名/表内取到 12 月 8 日");

/* 7d. 旧版单日 localStorage 数据读入后迁移成 days，不丢日期 */
const legacy = { v: 1, date: "2026-12-06", weekday: "周日", source: "旧文件.xlsx", importedAt: "2026-12-06 08:00", flights: d.days[1].flights, stats: d.days[1].stats };
sandbox.localStorage.setItem(A.KEY, JSON.stringify(legacy));
const migrated = A.load();
ok(!!migrated && migrated.days.length === 1 && migrated.days[0].date === "2026-12-06", "旧单日数据迁移为 1 天，日期保留");
ok(migrated.flights.length === 1 && migrated.date === "2026-12-06", "迁移后顶层仍指向该天");
sandbox.localStorage.removeItem(A.KEY);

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

/* 10. 职责按排班表顺序 + 副驾等级取台账晋升（D 类满足 B 类以上） */
const D3 = { raw: {}, people: [
  { id: "20001", name: "老机长", kind: "CAP", stage: "CAP_D", stageLabel: "D 类机长" },
  { id: "20002", name: "小副驾", kind: "FO", stage: "CP_A2", stageLabel: "A2 类副驾驶" },
  { id: "20003", name: "老副驾", kind: "FO", stage: "CP_D", stageLabel: "D 类副驾驶" },
  { id: "20004", name: "年长机长", kind: "CAP", stage: "CAP_D", stageLabel: "D 类机长", age: 57 },
] };
d = A.parseSheets(sheet("[20001] 老机长(★55岁329:CAPD)\n[20002] 小副驾(329:FOA2)"), D3, "x.xlsx");
let f10 = d.flights[0];
ok(f10.crew[0].role === "capt" && f10.crew[0].roleCn === "机长" && f10.crew[1].role === "fo" && f10.crew[1].roleCn === "一副",
  "职责按排班顺序：第 1 人机长、第 2 人一副");
ok(f10.crew[1].stage === "CP_A2" && A.gradeName(f10.crew[1]) === "A2 类副驾驶", "副驾等级从台账晋升阶段取 stageLabel");
ok(risksOf(f10, "A08").length === 1 && risksOf(f10, "A08")[0].level === "red" && /二人制/.test(risksOf(f10, "A08")[0].text),
  "55 岁机长二人制 → A08 红线");

d = A.parseSheets(sheet("[20001] 老机长(★55岁329:CAPD)\n[20003] 老副驾(329:FOD)\n[20002] 小副驾(329:FOA2)"), D3, "x.xlsx");
f10 = d.flights[0];
ok(f10.crew[2].role === "so" && f10.crew[2].roleCn === "二副/观察员", "第 3 人职责为二副/观察员");
ok(f10.crew[1].stage === "CP_D" && f10.crew[2].stage === "CP_A2", "三名机组的晋升等级都从台账取到");
const a08d = risksOf(f10, "A08");
ok(a08d.length === 1 && a08d[0].level === "yellow" && /D 类副驾驶/.test(a08d[0].text) && !/非 B 类/.test(a08d[0].text),
  "一副是 D 类副驾驶 → 视为满足 B 类以上，只落需关注");

d = A.parseSheets(sheet("[20001] 老机长(★55岁329:CAPD)\n[20002] 小副驾(329:FOA2)\n[20003] 老副驾(329:FOD)"), D3, "x.xlsx");
f10 = d.flights[0];
const a08e = risksOf(f10, "A08");
ok(a08e.length === 1 && a08e[0].level === "red" && /非 B 类|未达 B 类/.test(a08e[0].text) && /小副驾/.test(a08e[0].text),
  "一副是 A2 类（低于 B）→ A08 红线，点名一副");
ok(risksOf(f10, "A13").length === 0, "非 C 类机长不误触发 A13");

const ev2 = A.evaluateCrew([f10.crew[0], f10.crew[1]]);
ok(ev2.level === "red" && /需三人制/.test(ev2.reasons.map((r) => r.text).join(" ")), "搭组核查：二人制 55 岁机长 → 红线需三人制");
const ev3 = A.evaluateCrew([f10.crew[0], f10.crew[2], f10.crew[1]]);
ok(ev3.level === "ok" && /D 类副驾驶/.test(ev3.reasons.map((r) => r.text).join(" ")), "搭组核查：三人制时按第 2 人（一副）判 B 类以上，D 类满足");

/* 10b. 排班表没标 55岁，按台账年龄 ≥55 也算“55 岁以上机长” */
d = A.parseSheets(sheet("[20004] 年长机长(329:CAPD)\n[20002] 小副驾(329:FOA2)"), D3, "x.xlsx");
f10 = d.flights[0];
ok(f10.crew[0].is55 === true, "台账年龄 57 → 识别为 55 岁以上机长（排班表无 55岁 标记）");
ok(risksOf(f10, "A08").length === 1 && risksOf(f10, "A08")[0].level === "red", "台账年龄判断的 55 岁机长二人制 → A08 红线");
const pairD = A.evaluatePair(f10.crew[0], Object.assign({}, D3.people[2], { name: "老副驾", role: "fo" }));
ok(pairD.level === "amber" && pairD.reasons.some((r) => /B 类以上已满足/.test(r.text)),
  "搭组核查：55 岁机长 + D 类副驾 → B 类以上已满足，但仍提醒三人制（橙）");
const pairA2 = A.evaluatePair(f10.crew[0], f10.crew[1]);
ok(pairA2.level === "red" && pairA2.reasons.some((r) => /A2 类副驾驶/.test(r.text)), "搭组核查：55 岁机长 + A2 类副驾 → 红线并点明等级");

/* 10c. 阶段直接用排班表括号里的写法（329:CAPD / FOD / FOA2），不依赖台账匹配 */
const D4 = { raw: {}, people: [] };
d = A.parseSheets(sheet("[30001] 甲机长(★55岁329:CAPD)\n[30002] 乙副驾(329:FOD)\n[30003] 丙副驾(329:FOA2)"), D4, "x.xlsx");
f10 = d.flights[0];
ok(f10.crew[0].stage === "CAP_D" && A.gradeName(f10.crew[0]) === "D 类机长", "排班表 329:CAPD → D 类机长（不查台账）");
ok(f10.crew[1].stage === "CP_D" && A.gradeName(f10.crew[1]) === "D 类副驾驶", "排班表 329:FOD → D 类副驾驶");
ok(f10.crew[2].stage === "CP_A2" && A.gradeName(f10.crew[2]) === "A2 类副驾驶", "排班表 329:FOA2 → A2 类副驾驶");
ok(A.foLevelOf(f10.crew[1]) === 5 && A.foLevelOf(f10.crew[2]) === 2, "阶段高低按晋升路径顺序：D 类(5) 高于 A2 类(2)");
ok(risksOf(f10, "A08").length === 1 && risksOf(f10, "A08")[0].level === "yellow" && /D 类副驾驶/.test(risksOf(f10, "A08")[0].text),
  "一副 FOD → 满足 B 类以上（需关注），只看排班表即可");
d = A.parseSheets(sheet("[30001] 甲机长(★55岁329:CAPD)\n[30002] 乙副驾(329:FOA2)"), D4, "x.xlsx");
ok(risksOf(d.flights[0], "A08")[0].level === "red", "一副 FOA2 → 低于 B 类，红线");
d = A.parseSheets(sheet("[30004] 丁教员(329:CAPTB)"), D4, "x.xlsx");
ok(d.flights[0].crew[0].stage === "INS" && /教员/.test(A.gradeName(d.flights[0].crew[0])), "329:CAPTB → 教员（晋升路径末级）");
d = A.parseSheets(sheet("[30005] 戊机长(329:CAPT)"), D4, "x.xlsx");
ok(!d.flights[0].crew[0].stage && /未标类/.test(A.gradeName(d.flights[0].crew[0])), "只有 CAPT 没写阶段时标「未标类」，不瞎猜等级");

/* 10d. 4 人机组（国际两套班组）：两名机长 + 两名副驾，第 3 位不是观察员 */
d = A.parseSheets(sheet("[30001] 甲机长(★55岁329:CAPD)\n[30002] 乙副驾(329:FOD)\n[30006] 己机长(329:CAPE)\n[30007] 庚副驾(329:FOB)"), D4, "x.xlsx");
f10 = d.flights[0];
ok(f10.crew.length === 4, "4 人机组解析为 4 人");
ok(risksOf(f10, "A08").length === 1 && risksOf(f10, "A08")[0].level === "yellow" && /FOD|D 类副驾驶/.test(risksOf(f10, "A08")[0].text),
  "4 人两套班组、两套副驾都达 B 类 → A08 需关注（不是红线）");
const fourOk = A.evaluateCrew([{ name: "甲机长", rank: "CAPD", is55: true, stage: "CAP_D", stageLabel: "D 类机长", id: "x1" },
  { name: "乙副驾", rank: "FOD", stage: "CP_D", stageLabel: "D 类副驾驶", id: "x2" },
  { name: "己机长", rank: "CAPE", stage: "CAP_E", stageLabel: "E 类机长", id: "x3" },
  { name: "庚副驾", rank: "FOB", stage: "CP_B", stageLabel: "B 类副驾驶", id: "x4" }]);
ok(fourOk.level === "ok" && fourOk.threeStatus === "met", "搭组核查：4 人两套班组、副驾均达 B 类 → 未触发限制");
d = A.parseSheets(sheet("[30001] 甲机长(★55岁329:CAPD)\n[30002] 乙副驾(329:FOD)\n[30006] 己机长(329:CAPE)\n[30008] 辛副驾(329:FOA2)"), D4, "x.xlsx");
ok(risksOf(d.flights[0], "A08")[0].level === "red", "4 人两套班组、其中一套副驾 A2 类 → A08 红线");
const fourLow = A.evaluateCrew([{ name: "甲机长", rank: "CAPD", is55: true, stage: "CAP_D", stageLabel: "D 类机长", id: "y1" },
  { name: "乙副驾", rank: "FOD", stage: "CP_D", stageLabel: "D 类副驾驶", id: "y2" },
  { name: "己机长", rank: "CAPE", stage: "CAP_E", stageLabel: "E 类机长", id: "y3" },
  { name: "辛副驾", rank: "FOA2", stage: "CP_A2", stageLabel: "A2 类副驾驶", id: "y4" }]);
ok(fourLow.level === "red" && fourLow.reasons.some((r) => /A2 类副驾驶/.test(r.text)), "搭组核查：4 人两套班组、第二套副驾 A2 类 → 红线");
/* 3 人机组：第三位可以是低等级观察员，不按 B 类以上卡 */
d = A.parseSheets(sheet("[30001] 甲机长(★55岁329:CAPD)\n[30002] 乙副驾(329:FOD)\n[30008] 辛副驾(329:FOA2)"), D4, "x.xlsx");
ok(risksOf(d.flights[0], "A08")[0].level === "yellow", "3 人机组：一副 D 类满足，第三位 A2 观察员不被 A08 卡红");

/* 11. 驻外过夜：回程（外站→SZX）进「需提示」，提示规范完成 EFB 航前准备检查单；出港过夜不再单独提示 */
d = A.parseSheets(sheet("[40001] 甲机长(329:CAPD)\n[40002] 乙副驾(329:FOD)", 1, "HET-SZX"), D4, "x.xlsx");
f10 = d.flights[0];
ok(f10.layover === false && f10.ret === true, "HET→SZX 标为回程、不算出港过夜");
const back = (f10.risks || []).filter((r) => /驻外过夜返程/.test(r.text));
ok(back.length === 1 && back[0].level === "note" && back[0].rule === "" && back[0].clause === "", "回程按需提示（EFB 航前准备检查单），不绑定条款号");
ok(back[0].text === "驻外过夜返程提示，必须规范完成EFB航前准备检查单。", "回程提示语按新口径");
ok(f10.level === "note", "只有回程提示的航班落入「需提示」");
d = A.parseSheets(sheet("[40001] 甲机长(329:CAPD)\n[40002] 乙副驾(329:FOD)", 1, "SZX--HET"), D4, "x.xlsx");
ok(d.flights[0].layover === true && d.flights[0].ret === false && !(d.flights[0].risks || []).some((r) => /驻外过夜/.test(r.text)), "出港过夜（SZX→HET）只留标记，不再进需提示");
d = A.parseSheets(sheet("[40001] 甲机长(329:CAPD)\n[40002] 乙副驾(329:FOD)", 1, "SZX--PEK--SZX"), D4, "x.xlsx");
ok(d.flights[0].layover === false && !(d.flights[0].risks || []).some((r) => /驻外过夜/.test(r.text)), "当天返回 SZX → 不提示驻外过夜");

/* 12. 三人制已满足时，不再重复「尽量三人制 / 优先三人制」提示 */
d = A.parseSheets(sheet("[40003] 甲机长(329:CAPD)\n[40004] 乙副驾(329:FOD)\n[40005] 丙副驾(329:FOA2)", 1, "SZX--SIN--SZX"), D4, "x.xlsx");
const intl3 = d.flights[0];
ok(intl3.crew.length === 3 && !(intl3.risks || []).some((r) => r.rule === "A10"), "3 人机组飞国际/地区航线 → 不再提示「尽量三人制」");
d = A.parseSheets(sheet("[40003] 甲机长(329:CAPD)\n[40004] 乙副驾(329:FOD)", 1, "SZX--SIN--SZX"), D4, "x.xlsx");
ok((d.flights[0].risks || []).some((r) => r.rule === "A10"), "1 机长 + 1 副驾飞国际/地区航线 → 仍提示「尽量三人制」");
/* 12b. 国际航线：第二名机长/教员同行，等同加强机组，不再提示三人制 */
d = A.parseSheets(sheet("[40006] 甲机长(329:CAPD)\n[40007] 乙机长(329:CAPE)", 1, "SZX--SIN--SZX"), D4, "x.xlsx");
ok(!(d.flights[0].risks || []).some((r) => r.rule === "A10"), "2 名机长执飞国际航线 → 不再提示「尽量三人制」");
d = A.parseSheets(sheet("[40006] 甲机长(329:CAPD)\n[40008] 丙教员(329:CAPTB)", 1, "SZX--SIN--SZX"), D4, "x.xlsx");
ok(!(d.flights[0].risks || []).some((r) => r.rule === "A10"), "机长 + 教员执飞国际航线 → 不再提示「尽量三人制」");

/* 13. 本单位视角只显示本单位机组的问题：其他分部人员的 180 天未飞/关注提示不混进来 */
const D5 = { raw: {}, people: [{ id: "50001", name: "本队乙", stage: "CP_D", stageLabel: "D 类副驾驶", gradeRaw: "D" }] };
const ZK = { cat: "作风类", level: "高度关注类", cats: [{ k: "作风类", l: "高度关注类" }] };
function mkCrew(id, name, extra) {
  return Object.assign({ id: id, name: name, rank: "FOD", stage: "CP_D", stageLabel: "D 类副驾驶", pos: 0, role: "fo", roleCn: "副驾", inLedger: false, zk: null, days180: "", is55: false, is3: false, star: false, cat3: false, i4: false }, extra || {});
}
function mkFlight(crew, extra) {
  return Object.assign({ row: 1, backup: false, crew: crew, fno: "CZ1001", dep: "08:00", arr: "10:00", route: "SZX-PEK", segs: 1, intl: false, special: [], watchAps: [], layover: false, ret: false, from: "SZX", to: "PEK", fleet: "A320", model: "", tail: "B-1", risks: [], level: "ok" }, extra || {});
}
const ctxD5 = A.parseSheets(sheet("[50001] 本队乙(329:FOD)\n[10001] 张三(329:CAPD)", 1, "SZX--PEK--SZX"), D5, "x.xlsx");
ok(ctxD5.flights[0].crew[1].inLedger === false, "外分部机组（张三）不在本单位台账");
let ff = mkFlight([mkCrew("10001", "张三", { rank: "CAPD", stage: "CAP_D", zk: ZK, days180: "PEK" }), mkCrew("50001", "本队乙", { inLedger: true, pos: 1, role: "capt" })]);
A.evaluate([ff]);
const a17 = ff.risks.filter((r) => r.rule === "A17");
ok(a17.length === 1 && a17[0].foreign === true, "外分部人员的 180 天未飞标记为 foreign");
ok(A.levelOf(ff, "unit") === "ok" && A.levelOf(ff, "base") === "note", "本单位视角不显示外分部未飞，全基地视角仍提示");
ok(!A.visibleRisks(ff, "unit").some((r) => r.rule === "A17") && A.visibleRisks(ff, "base").some((r) => r.rule === "A17"), "本单位视角过滤掉外分部人员的 180 天未飞");

/* 13b. 本单位自己的未飞仍要提示 */
ff = mkFlight([mkCrew("50001", "本队乙", { inLedger: true, days180: "PEK" })]);
A.evaluate([ff]);
ok(ff.risks.some((r) => r.rule === "A17" && !r.foreign), "本单位机组的未飞仍被标记");
ok(A.levelOf(ff, "unit") === "note" && A.visibleRisks(ff, "unit").length === 1, "本单位视角保留本单位机组的未飞提示");

/* 13c. 航班级提示（无具体人名）不属于外分部问题，本单位视角照常显示 */
ff = mkFlight([mkCrew("50001", "本队乙", { inLedger: true }), mkCrew("50002", "本队丙", { rank: "FOA2", stage: "CP_A2" })], { intl: true });
A.evaluate([ff]);
const a10r = ff.risks.filter((r) => r.rule === "A10");
ok(a10r.length === 1 && a10r[0].foreign === false && A.visibleRisks(ff, "unit").length === 1, "航班级的国际三人制提示在本单位视角保留");

/* 13d. 本分部 + 外分部同为关注人员：涉及本单位，提示保留 */
ff = mkFlight([mkCrew("10001", "张三", { rank: "CAPD", stage: "CAP_D", zk: ZK }), mkCrew("50001", "本队乙", { inLedger: true, zk: { cat: "技术类", level: "一般关注类", cats: [{ k: "技术类", l: "一般关注类" }] } })]);
A.evaluate([ff]);
const a01r = ff.risks.filter((r) => r.rule === "A01");
ok(a01r.length === 1 && a01r[0].foreign === false, "涉及本单位人员的互斥提示不过滤");
ok(A.visibleRisks(ff, "unit").some((r) => r.rule === "A01"), "本单位视角保留涉及本单位的提示");

/* 13e. 外分部重点人员与本分部机组搭班：本单位视角只在「重点人员」里保留搭组文字，不计等级 */
ff = mkFlight([mkCrew("10001", "张三", { rank: "CAPD", stage: "CAP_D", zk: ZK }), mkCrew("50001", "本队乙", { inLedger: true })]);
A.evaluate([ff]);
const a02r = ff.risks.filter((r) => r.rule === "A02");
ok(a02r.length === 1 && a02r[0].foreign === true, "外分部重点人员的搭组提示标记为 foreign");
ok(A.levelOf(ff, "unit") === "ok" && A.levelOf(ff, "base") === "yellow", "搭组文字不计入本单位视角的等级");
ok(A.visibleRisks(ff, "unit").some((r) => r.rule === "A02"), "本单位视角仍能看到外分部重点人员的搭组文字");
/* 13f. 发群提醒 @ 名单：只 @ 本分部，并按类别收窄 */
const namesOf = (fl) => A.reminderNames(fl, "unit", { hasLedger: true });
let rf = mkFlight([mkCrew("50001", "本队甲", { inLedger: true, pos: 0, role: "capt" }), mkCrew("50002", "本队乙", { inLedger: true, pos: 1, role: "fo" })], { intl: true });
A.evaluate([rf]);
ok(namesOf([rf]).intl.join() === "本队甲", "国际：机长是本分部，只 @ 本分部机长");
rf = mkFlight([mkCrew("50001", "本队甲", { inLedger: true, pos: 0, role: "capt" }), mkCrew("50003", "本队丁", { inLedger: true, pos: 1, role: "capt" })], { intl: true });
A.evaluate([rf]);
ok(namesOf([rf]).intl.join() === "本队甲", "国际：两名机长都本分部 → 只 @ 排在前面的那名机长");
rf = mkFlight([mkCrew("10001", "张三", { rank: "CAPD", stage: "CAP_D", pos: 0, role: "capt" }), mkCrew("50002", "本队乙", { inLedger: true, pos: 1, role: "fo" })], { intl: true });
A.evaluate([rf]);
ok(namesOf([rf]).intl.join() === "本队乙", "国际：机长外分部、副驾驶本分部 → @ 本分部副驾驶");
rf = mkFlight([mkCrew("50001", "本队甲", { inLedger: true, pos: 0, role: "capt", days180: "PEK" }), mkCrew("50002", "本队乙", { inLedger: true, pos: 1, role: "fo", days180: "PKX" })]);
A.evaluate([rf]);
ok(namesOf([rf]).d180.join() === "本队甲,本队乙", "180 天：通知到本人，机长与副驾都 @");
rf = mkFlight([mkCrew("10001", "张三", { rank: "CAPD", stage: "CAP_D", pos: 0, role: "capt" }), mkCrew("50002", "本队乙", { inLedger: true, pos: 1, role: "fo", days180: "PKX" })]);
A.evaluate([rf]);
ok(namesOf([rf]).d180.join() === "本队乙", "180 天：机长外分部、本分部副驾有 180 → 只 @ 副驾本人");
rf = mkFlight([mkCrew("10001", "张三", { rank: "CAPD", stage: "CAP_D", pos: 0, role: "capt", days180: "PEK" }), mkCrew("50002", "本队乙", { inLedger: true, pos: 1, role: "fo" })]);
A.evaluate([rf]);
ok(namesOf([rf]).d180.length === 0, "180 天：机长不在本分部 → 本群不 @（由对方分部提醒）");
rf = mkFlight([mkCrew("50001", "本队甲", { inLedger: true, pos: 0, role: "capt" }), mkCrew("50002", "本队乙", { inLedger: true, pos: 1, role: "fo" })], { layover: true, ret: true, from: "HET", to: "SZX" });
ok(namesOf([rf]).layover.join() === "本队甲", "驻外过夜：回程航班每班只 @ 一名本分部机长");
rf = mkFlight([mkCrew("50001", "本队甲", { inLedger: true, pos: 0, role: "capt" }), mkCrew("50003", "本队丁", { inLedger: true, pos: 1, role: "capt" })], { layover: true, ret: true, from: "HET", to: "SZX" });
ok(namesOf([rf]).layover.join() === "本队甲", "驻外过夜：两名机长都本分部 → 只 @ 排在前面的机长");
rf = mkFlight([mkCrew("10001", "张三", { rank: "CAPD", stage: "CAP_D", pos: 0, role: "capt" }), mkCrew("50002", "本队乙", { inLedger: true, pos: 1, role: "fo" })], { layover: true, ret: true, from: "HET", to: "SZX" });
ok(namesOf([rf]).layover.length === 0, "驻外过夜：回程机长在其他分部 → 不 @ 本分部副驾");
rf = mkFlight([mkCrew("50001", "本队甲", { inLedger: true, pos: 0, role: "capt" })], { layover: true, to: "HET" });
ok(namesOf([rf]).layover.length === 0, "驻外过夜：出港过夜（SZX→HET）不算回程，不 @");
/* 回程航班与出港过夜的标记不能混：回程只认 from≠SZX && to=SZX */
d = A.parseSheets(sheet("[50001] 本队乙(329:FOD)", 1, "KUL-SZX"), D5, "x.xlsx");
ok(d.flights[0].ret === true && d.flights[0].layover === false, "KUL→SZX 标为驻外过夜回程，不算出港过夜");
d = A.parseSheets(sheet("[50001] 本队乙(329:FOD)", 1, "SZX-KUL"), D5, "x.xlsx");
ok(d.flights[0].layover === true && d.flights[0].ret === false, "SZX→KUL 标为出港过夜，不算回程");

/* 已阅功能已取消：视图里不应再有「已阅」筛选芯片、行内按钮或抽屉按钮 */
const view = fs.readFileSync(path.join(ROOT, "web/assets/views/audit.js"), "utf8");
ok(view.indexOf('data-f="ack"') < 0 && view.indexOf("[data-ack]") < 0 && view.indexOf("标记已阅") < 0, "已阅功能已移除：无已阅筛选芯片 / 行内按钮 / 抽屉按钮");
ok(view.indexOf("pullAcks") < 0 && view.indexOf("pushAck") < 0, "已阅功能已移除：不再调用已阅接口");

console.log(fail ? "RESULT: FAIL " + fail + " 项" : "RESULT: PASS");
process.exit(fail ? 1 : 0);
