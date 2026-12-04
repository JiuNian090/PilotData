const task = await taskSpace("SZ 台账网页云端数据验收");
const page = task.page("p1");

const shots = "E:/Code/CSNcode/SZXPilotData/tools/_shots";
await page.goto("https://szxpd.776645.xyz/", { timeout: 45000 });
await page.waitForLoadState("load").catch(() => {});

let url = await page.url();
console.log("after goto:", url);

if (url.indexOf("/__gate") >= 0 || (await page.evaluate(() => !!document.querySelector('input[name="password"]')))) {
  await page.fill('input[name="password"]', "szfxwfb");
  await page.click('button[type="submit"], button');
  await page.waitForLoadState("load").catch(() => {});
  await page.waitForTimeout(4000);
}

await page.waitForTimeout(6000);
const state = await page.evaluate(() => {
  const src = localStorage.getItem("szw5_data_src_v1");
  const data = localStorage.getItem("szw5_data_v1");
  return {
    url: location.href,
    src: src ? JSON.parse(src) : null,
    dataBytes: data ? data.length : 0,
    bodyHead: (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 300),
    bootWarn: (document.querySelector(".boot-warn") || {}).textContent || "",
  };
});
console.log(JSON.stringify(state, null, 2));

const shot = await page.screenshot({ path: shots + "/after-load.png" });
console.log("screenshot:", shot);
console.log(await page.snapshot({ scope: "full_page" }));
