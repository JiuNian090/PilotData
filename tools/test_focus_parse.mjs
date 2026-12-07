/**
 * 重点人员名单解析回归（不启浏览器）。
 *
 * 覆盖：
 *   1. 名单工作簿的 4 个并排区块（作风类 / 技术类 / 三关 / 健康类）能按表头切开
 *   2. 三关区块「姓名 / 分部」列错位时按内容纠正
 *   3. 同一员工号出现在多个区块 → 合并为一个人、cats 多类别、duplicates 计数
 *   4. 合计/小计行、无效员工号被跳过；表头识别失败时报错
 *   5. 精简存储：save 只存 id/name/dept/cats，stats 重新统计；zk() 按工号或姓名匹配
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = fs.readFileSync(path.join(ROOT, "web/assets/focus-data.js"), "utf8");

let fail = 0;
function ok(cond, name) {
  if (cond) console.log("  ✓ " + name);
  else { fail++; console.log("  ✗ " + name); }
}

const store = new Map();
const localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};
const sandbox = {
  console,
  Date,
  JSON,
  localStorage,
  location: { protocol: "https:" },
  module: { exports: {} },
  exports: {},
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(SRC, sandbox);
const F = sandbox.module.exports;
ok(F && typeof F.parseSheets === "function", "加载 focus-data.js 并导出 parseSheets");

/* ---------- 造一份与真实名单同形的工作簿 ---------- */
// 第 1 行区块标题，第 2 行表头，第 3 行起数据；4 个区块并排在 A-E / G-K / M-Q / S-V。
const title = ["作风类重点关注人员", "", "", "", "", "", "技术类重点关注人员", "", "", "", "", "", "三关人员", "", "", "", "", "", "健康类关注人员", "", "", ""];
const header = [
  "序号", "员工号", "姓名", "分部", "关注级别", "",
  "序号", "员工号", "姓名", "分部", "关注级别", "",
  "序号", "员工号", "姓名", "分部", "关注级别", "",
  "序号", "员工号", "姓名", "健康证等级",
];
const blank = () => ["", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""];
const data = [];
function put(row, start, cells) { for (let i = 0; i < cells.length; i++) row[start + i] = cells[i]; return row; }
// 作风类 3 人
data.push(put(blank(), 0, [1, "10001", "张三", "三大队", "高度关注类"]));
data.push(put(blank(), 0, [2, "10002", "李四", "一大队", "一般关注类"]));
data.push(put(blank(), 0, [3, "10003", "王五", "二大队", "预防关注类"]));
// 技术类 3 行：其中 10002 同时在技术类（多类别）；重复行 10001 再出现一次（duplicates）
data.push(put(blank(), 6, [1, "20001", "赵六", "机务部", "高度关注类"]));
data.push(put(blank(), 6, [2, "10002", "李四", "一大队", "预防性关注"]));
data.push(put(blank(), 6, [3, "20002", "孙七", "机务部", "一般关注类"]));
// 三关 2 人：表头写「姓名/分部」，数据实际是「分部/姓名」→ 必须纠正
data.push(put(blank(), 12, [1, "30001", "飞行部", "周八", "关心人员"]));
data.push(put(blank(), 12, [2, "30002", "飞行部", "吴九", "关爱人员"]));
// 健康类 3 人（10003 同时在健康类 → 多类别）
data.push(put(blank(), 18, [1, "40001", "郑十", [], "4A"]));
data.push(put(blank(), 18, [2, "10003", "王五", [], "4A"]));
data.push(put(blank(), 18, [3, "40002", "钱十一", [], "4A"]));
// 合计行与无效行
data.push(put(blank(), 0, ["合计", "", "", "", ""]));
data.push(put(blank(), 0, [99, "ABC", "无效工号", "分部", "4A"]));

const rows = [title, header, ...data];
const parsed = F.parseSheets({ list: [{ name: "名单", rows }] }, "精细化管控排班限制人员表（互斥62人）.xlsx");

/* ---------- 1. 区块识别 ---------- */
const cats = parsed.stats.cats;
ok(parsed.stats.blocks.length === 4, "识别出 4 个区块（作风/技术/三关/健康）");
ok(parsed.stats.blocks.map((b) => b.cat).join(",") === "作风类,技术类,三关,健康类", "区块类别依次为 作风类/技术类/三关/健康类");
ok(cats["作风类"] === 3 && cats["技术类"] === 3 && cats["三关"] === 2 && cats["健康类"] === 3, "四类计数正确（3/3/2/3）");

/* ---------- 2. 三关列错位纠正 ---------- */
const zhou = parsed.items.find((it) => it.id === "30001");
ok(zhou && zhou.name === "周八" && zhou.dept === "飞行部", "三关区块「姓名/分部」列错位已按内容纠正");

/* ---------- 3. 同一人多类别合并 ---------- */
const li = parsed.items.find((it) => it.id === "10002");
ok(li && li.cats.length === 2 && li.cats.some((c) => c.k === "作风类") && li.cats.some((c) => c.k === "技术类"), "同一员工号跨区块合并为多类别");
ok(parsed.stats.multi === 2, "多类别人数 = 2（10002、10003）");
ok(parsed.stats.duplicates === 2, "重复行计数 = 2（技术类里的 10002 与 10003）");
ok(!parsed.items.some((it) => it.name === "合计" || it.id === "ABC"), "合计行与非法员工号被跳过");
ok(parsed.stats.skipped >= 1, "非法行计入 skipped");

/* ---------- 4. 表头识别兜底 ---------- */
let threw = "";
try { F.parseSheets({ list: [{ rows: [["姓名", "级别"], ["张三", "4A"]] }] }, "x.xlsx"); } catch (e) { threw = e.message; }
ok(/没找到「员工号」表头/.test(threw), "没有员工号表头时给出可读报错");
threw = "";
try { F.parseSheets({ list: [] }, "x.xlsx"); } catch (e) { threw = e.message; }
ok(/没有工作表/.test(threw), "空工作簿报错");

/* ---------- 5. 精简存储与查询 ---------- */
const slim = F.save(parsed);
const stored = JSON.stringify(store.get(F.KEY));
ok(!/管控措施|具体原因/.test(stored), "本机缓存不含原因/措施文本（名单本来就没有）");
ok(slim.stats.people === parsed.stats.people && slim.stats.multi === 2, "save 后重新统计人数/多类别");
ok(F.zk("10001") && F.zk("10001").name === "张三", "zk() 按员工号匹配");
ok(F.zk("赵六") && F.zk("赵六").id === "20001", "zk() 按姓名匹配");
ok(F.zk("查无此人") === null, "查不到返回 null");
F.clearLocal();
ok(F.items().length === 0 && store.get(F.KEY) === undefined, "clearLocal 清空本机名单");

/* ---------- 6. 云端空名单不能锁死本机缓存（“上传后另一台设备刷不出来”的根因） ---------- */
const resp = (status, payload) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => payload });
sandbox.fetch = resp(200, { ok: true, empty: true, items: [] });
const emptyGot = await F.pullCloud(true);
ok(emptyGot === null && F.items().length === 0 && F.load() === null, "云端空名单不写入本机缓存（清掉旧缓存）");
ok(F.pullError() === "empty", "空名单时 pullError() = empty");
sandbox.fetch = resp(200, { ok: true, v: 1, at: "2026-12-07T06:00:00Z", items: [{ id: "10001", name: "张三", cats: [{ k: "作风类", l: "高度关注类" }] }] });
const got = await F.ensure();
ok(got && got.items.length === 1 && F.items().length === 1, "空缓存之后 ensure() 能重新拉到云端名单");
ok(F.zk("10001") && F.zk("10001").cats[0].k === "作风类", "拉到云端名单后可按工号匹配");
sandbox.fetch = resp(403, { ok: false, error: "forbidden" });
let pe = "";
try { await F.pullCloud(false); } catch (e) { pe = e.message; }
ok(/管理员密码/.test(pe), "403 时给出「用管理员密码重新登录」的可读提示");
sandbox.fetch = resp(503, { ok: false, error: "kv_not_bound" });
pe = "";
try { await F.pullCloud(false); } catch (e) { pe = e.message; }
ok(/KV 未绑定/.test(pe), "503 时提示 KV 未绑定");

console.log(fail ? "RESULT: FAIL " + fail + " 项" : "RESULT: PASS");
process.exit(fail ? 1 : 0);



