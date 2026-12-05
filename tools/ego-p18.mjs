// P18 规则出处：条款节选精确、外部依据不冒充手册、抽屉不长篇串条
const { join } = await import("node:path");
const ROOT = "E:/Code/CSNcode/SZXPilotData";
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");

const task = await taskSpace("SZX P18 规则出处 " + Date.now());
const page = (await task.pages())[0] ?? (await task.newPage());
let failed = 0;
function ck(name, cond, detail) {
  console.log((cond ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : " " + JSON.stringify(detail)));
  if (!cond) failed++;
}
async function open(hash) {
  await page.goto(PAGE + (hash || ""), { timeout: 30000 });
  await page.reload({ waitUntil: "load", timeout: 30000 });
  await page.evaluate(() => {
    window.__errs = [];
    addEventListener("error", (e) => window.__errs.push(String(e.message)));
    addEventListener("unhandledrejection", (e) => window.__errs.push("reject " + String(e.reason)));
  });
  await page.waitForTimeout(800);
}

await page.goto(PAGE, { timeout: 30000 });
await page.evaluate(() => localStorage.clear());
await open("#/alerts?level=red");

const util = await page.evaluate(() => {
  const C = window.SZClauseUtil;
  if (!C) return { missing: true };
  return {
    emerg: C.excerpt("3.4.10", "应急生存训练"),
    prof: C.excerpt("3.4.13.2", "熟练检查"),
    external: C.excerpt("公司副驾驶分控线", "A2 转 B 时限"),
    stText: C.statusOf("3.4.10"),
    stExt: C.statusOf("公司副驾驶分控线"),
    stMissing: C.statusOf("9.9.9"),
    errs: window.__errs || []
  };
});
ck("条款工具已加载", !util.missing, util.missing);
if (!util.missing) {
  ck("应急节选不含下一条 3.4.11", util.emerg && util.emerg.indexOf("3.4.11") < 0, util.emerg);
  ck("应急节选保留 24 个月", util.emerg && /24/.test(util.emerg), util.emerg);
  ck("应急节选不超 340 字", util.emerg && util.emerg.length <= 340, util.emerg && util.emerg.length);
  ck("熟练检查节选保留 6 个月", util.prof && /6/.test(util.prof), util.prof);
  ck("熟练检查节选不含 3.4.13.3", util.prof && util.prof.indexOf("3.4.13.3") < 0, util.prof);
  ck("外部依据标记为 external", util.stExt && util.stExt.kind === "external", util.stExt);
  ck("缺失条款标记为 missing", util.stMissing && util.stMissing.kind === "missing", util.stMissing);
  ck("手册条款标记为 text", util.stText && util.stText.kind === "text", util.stText);
  ck("页面无 JS 错误", (util.errs || []).length === 0, util.errs);
}

const rows = await page.evaluate(() => document.querySelectorAll(".tbl tbody tr").length);
ck("红色预警有明细行", rows > 0, rows);
{
  await page.evaluate(() => {
    window.SZUI.alertDrawer({
      who: "测试人员", topic: "应急生存训练", clause: "3.4.10", ruleId: "EMERG",
      kind: "cred", level: "red", grade: "A1", unit: "一分部",
      evidence: "测试：应急训练已超过 24 个月", action: "安排应急生存复训", confidence: "high"
    });
  });
  await page.waitForTimeout(250);
  const dr = await page.evaluate(() => {
    const d = document.querySelector(".drawer");
    if (!d) return null;
    return { text: d.innerText.replace(/\s+/g, " "), cites: [...d.querySelectorAll(".sec")].map((s) => s.innerText.replace(/\s+/g, " ")) };
  });
  ck("抽屉已打开", !!dr, dr);
  if (dr) {
    ck("抽屉有明确依据段", /手册依据|依据来源/.test(dr.text), dr.text.slice(0, 200));
    ck("抽屉不出现 760 字整段", dr.text.length < 1200, dr.text.length);
    ck("抽屉不串 3.4.11", dr.text.indexOf("3.4.11") < 0, dr.text.slice(0, 300));
  }
}

await page.screenshot({ path: "E:/Code/CSNcode/SZXPilotData/data/work/p18-drawer.png" }).catch(() => {});
console.log(failed ? "RESULT FAIL " + failed : "RESULT PASS");
await task.finish({ keep: [] });
