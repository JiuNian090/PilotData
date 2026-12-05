// P15 验收：点击导航后，整页与侧栏滚动都回到顶部
const fs = await import("node:fs/promises");
const { join } = await import("node:path");
const ROOT = "E:/Code/CSNcode/SZXPilotData";
const PAGE = "file:///" + join(ROOT, "web/index.html").replace(/\\/g, "/");
await fs.mkdir(join(ROOT, "data/work/shots"), { recursive: true });

const spaces = await listTaskSpaces();
const hit = spaces.find((s) => /SZX 台账 P15/.test(s.name || ""));
const task = hit && hit.ownership !== "user" ? await taskSpace(hit.id) : await taskSpace("SZX 台账 P15 导航回顶");
const page = (await task.pages())[0] ?? (await task.newPage());

let failed = 0;
function ck(name, cond, detail) {
  console.log((cond ? "PASS " : "FAIL ") + name + (detail === undefined ? "" : " " + JSON.stringify(detail)));
  if (!cond) failed++;
}

await page.cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 600, deviceScaleFactor: 1, mobile: false });
await page.goto(PAGE + "#/overview", { timeout: 30000 });
await page.evaluate(() => {
  window.__errs = [];
  addEventListener("error", (e) => window.__errs.push(String(e.message)));
  addEventListener("unhandledrejection", (e) => window.__errs.push("reject " + String(e.reason)));
});
await page.waitForTimeout(700);

async function clickNav(text) {
  await page.evaluate((t) => {
    const b = [...document.querySelectorAll(".side .navi")].find((x) => (x.innerText || "").indexOf(t) >= 0);
    if (!b) throw new Error("nav not found: " + t);
    b.click();
  }, text);
  await page.waitForTimeout(450);
}

async function state() {
  return page.evaluate(() => {
    const side = document.querySelector(".side");
    return {
      hash: location.hash,
      y: Math.round(window.scrollY || 0),
      side: Math.round((side && side.scrollTop) || 0),
      tree: Math.round((document.querySelector(".side .navtree")?.scrollTop) || 0),
      active: (document.querySelector(".side .navi.on")?.innerText || "").split("\n")[0]
    };
  });
}

// 1) 先把整页和侧栏都滚下去，再点另一个页面
await page.evaluate(() => {
  window.scrollTo(0, document.body.scrollHeight);
  const s = document.querySelector(".side");
  if (s) s.scrollTop = 260;
});
const before = await state();
ck("滚动已生效", before.y > 0 || before.side > 0, before);
await clickNav("人员名册");
const after = await state();
ck("切页后 window.scrollY=0", after.y === 0, after);
ck("切页后侧栏 scrollTop=0", after.side === 0, after);
ck("切页后 navtree scrollTop=0", after.tree === 0, after);
ck("已到人员名册", after.hash.indexOf("/people") >= 0, after);

// 2) 同一页面再点一次，也要回顶
await page.evaluate(() => {
  window.scrollTo(0, document.body.scrollHeight);
  const s = document.querySelector(".side");
  if (s) s.scrollTop = 220;
});
await clickNav("人员名册");
const after2 = await state();
ck("同页点击也回顶", after2.y === 0 && after2.side === 0, after2);

// 3) 控制台无报错
const errs = await page.evaluate(() => window.__errs || []);
ck("无 JS 报错", errs.length === 0, errs);

console.log(failed ? "RESULT FAIL " + failed : "RESULT PASS");
process.exit(failed ? 1 : 0);
