// 发群提醒卡片：纯逻辑回归（不启动浏览器）
/* 发群提醒卡片：纯逻辑回归（不启浏览器）。
   只验证文字版与裁剪规则；canvas 需要真实浏览器，由 CDP 手工/截图验证。 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const code = readFileSync(path.join(ROOT, "web/assets/share-card.js"), "utf8");
const win = {};
win.window = win;
win.document = { createElement: function () { return {}; } };
win.navigator = {};
vm.runInNewContext(code, { window: win, document: win.document, navigator: win.navigator, console: console, setTimeout: setTimeout });

const C = win.SZShareCard;
const ok = (cond, msg) => { console.log((cond ? "  ✓ " : "  ✗ ") + msg); if (!cond) process.exitCode = 1; };
let pass = 0;
const tap = (cond, msg) => { ok(cond, msg); if (cond) pass++; };

const base = {
  date: "12月6日", weekday: "周日", scope: "本单位",
  flights: 42, pending: 2, focus: 2, focusNames: ["杨烁", "傅昱"],
  rows: [
    { dep: "07:00", fno: "CZ8697", route: "SZX-SYX", level: "note", crew: "王冠翔 张亮", reason: "180 天未飞 HET/HET，需提示" },
    { dep: "08:40", fno: "CZ6233", route: "SZX-GYS-SZX", level: "red", crew: "许剑 傅昱★", reason: "傅昱排班表标★，关注类别未识别" }
  ],
  more: 0,
  footer: "数据截至 2026-12-06 12:02 · 仅提示，不替代放行决定"
};

/* 1. 文字版结构 */
const lines = C.textLines(base);
tap(lines[0] === "【审班提示】12月6日 周日 · 本单位", "首行含日期/星期/视角");
tap(lines[1] === "42 班 · 待处理 2 · 重点人员 2 人", "第二行是规模数字");
tap(lines[2] === "重点人员：杨烁、傅昱", "重点人员名单一行");
tap(lines.some((l) => l.indexOf("1. 07:00 CZ8697 SZX-SYX") === 0), "航班行含时间/航班号/航线");
tap(lines.some((l) => l.indexOf("   王冠翔 张亮｜180 天未飞") === 0), "机组与首要原因另起一行");
const multi = Object.assign({}, base, { rows: [Object.assign({}, base.rows[0], { reasons: ["180 天未飞 SHA，需提示", "机组搭组缺教员"] })] });
tap(C.textLines(multi).some((l) => /｜180 天未飞 SHA，需提示；机组搭组缺教员$/.test(l)), "多条原因用分号并列，不丢信息");
tap(lines[lines.length - 1] === base.footer, "末尾是数据截至与免责");
tap(base.rows.every((r) => r.level), "每条带级别（供 canvas 着色）");

/* 2. 空行与 more */
const empty = Object.assign({}, base, { rows: [], pending: 0, focus: 0, focusNames: [] });
tap(C.textLines(empty).some((l) => /今日暂无需特别注意/.test(l)), "空列表给出明确文案");
const more = Object.assign({}, base, { more: 3 });
tap(C.textLines(more).some((l) => l === "…另有 3 班，详见页面"), "超出 12 班时给出剩余数量");

/* 3. 裁剪 */
tap(C.clip("一二三四五六", 4) === "一二三…", "clip 按长度截断并加省略号");
tap(C.clip("  多  空格  ", 20) === "多 空格", "clip 压缩空白并去首尾");
tap(C.CAP === 80, "长图最多 80 条航班（防 canvas 撑爆），其余计入「另有 N 班」");

const all = C.text(base);
tap(/【审班提示】/.test(all) && /重点人员：/.test(all) && /CZ6233/.test(all), "text() 拼接完整");

/* 4. 群消息分组：@人 → 【标题】 → 正文，分组之间空行 */
const grouped = Object.assign({}, base, { groups: [
  { title: "180天未运行机场提醒", names: ["王志刚", "丁奕", "杨烁", "梁家茂"],
    body: ["各位机长教员，12月12日涉及180天未运行的机场，请将准备截图发到本群，部里要求线上准备时间至少10分钟。"] },
  { title: "驻外过夜回程航班提示", names: ["陈凯鹏"],
    body: ["为强化航前准备工作要求（后台记录完成度），针对驻外过夜回程航班，所有机组必须规范完成EFB航前准备检查单，具体操作要求如下：",
      "操作路径：在执行过夜回程航班前大概2小时内，进入EFB左侧选项“工作日程”，点开对应航班日期，点击打开蓝色字体的航前检查单。"] }
]});
const gl = C.textLines(grouped);
tap(gl[0] === "@王志刚 @丁奕 @杨烁 @梁家茂", "分组首行是 @人名");
tap(gl[1] === "【180天未运行机场提醒】", "分组标题独立成行");
tap(gl.indexOf("") > 0 && gl.indexOf("") < gl.indexOf("@陈凯鹏"), "分组之间留空行");
tap(gl.indexOf("@陈凯鹏") === gl.indexOf("") + 1, "第二组从 @陈凯鹏 开始");
tap(/点击打开蓝色字体的航前检查单/.test(all) === false && /点击打开蓝色字体的航前检查单/.test(gl.join("\n")), "分组正文完整保留");

/* 5. 保存路径：桌面下载 / iOS 无分享提示 / iOS 分享 / 取消 */
function saveWith(ua, share, canShare) {
  const c = {
    console: console, setTimeout: setTimeout, Promise: Promise, Blob: Blob, File: File,
    URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    document: { createElement: () => ({ style: {}, click() {}, remove() {} }), body: { appendChild() {} } },
    navigator: { userAgent: ua, platform: "Win32", maxTouchPoints: 1 }
  };
  if (share) c.navigator.share = share;
  if (canShare) c.navigator.canShare = canShare;
  c.window = c;
  vm.runInNewContext(code, c);
  return c.SZShareCard.save({ toBlob: (cb) => cb(new Blob(["x"], { type: "image/png" })) });
}
tap((await saveWith("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")) === "saved", "桌面：走 <a download>");
tap((await saveWith("Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X)")) === "ios", "iOS 无 Web Share：提示长按保存");
tap((await saveWith("Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X)", () => Promise.resolve(), () => true)) === "shared", "iOS 有 Web Share：走系统分享");
tap((await saveWith("Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X)",
  () => Promise.reject(Object.assign(new Error("abort"), { name: "AbortError" })), () => true)) === "cancel", "分享取消不算失败");

console.log("RESULT: " + (process.exitCode ? "FAIL" : "PASS") + " (" + pass + " checks)");
