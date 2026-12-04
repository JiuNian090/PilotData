const base = "https://szxpd.776645.xyz";
const PASSWORD = "szfxwfb";

async function main() {
  const r = await fetch(base + "/");
  const html = await r.text();
  console.log("登录页 status", r.status,
    "| 密码进入:", html.includes("密码进入"),
    "| Excel进入:", html.includes("选择 Excel 进入"),
    "| indexDB暂存:", html.includes("szx-pending"));

  // 本地模式：不带密码
  const loc = await fetch(base + "/__gate", {
    method: "POST",
    body: new URLSearchParams({ mode: "local" }),
    redirect: "manual",
  });
  console.log("本地登录 status", loc.status, "location", loc.headers.get("location"),
    "cookie", (loc.headers.get("set-cookie") || "").split(";")[0].slice(0, 20));

  // 密码模式
  const cloud = await fetch(base + "/__gate", {
    method: "POST",
    body: new URLSearchParams({ password: PASSWORD }),
    redirect: "manual",
  });
  console.log("密码登录 status", cloud.status, "location", cloud.headers.get("location"));
  const gate = (cloud.headers.get("set-cookie") || "").match(/szx_gate=[^;]+/);
  if (!gate) { console.log("没有拿到 szx_gate"); return; }
  const cookie = gate[0];

  const app2 = await fetch(base + "/assets/app2.js?v=20261208e", { headers: { Cookie: cookie } });
  const js = await app2.text();
  console.log("app2 status", app2.status,
    "| ds-panel:", js.includes("ds-panel"),
    "| 数据源卡片:", js.includes('title: "数据源"'),
    "| 云端标签:", js.includes("tag cloud"));
  const ledger = await fetch(base + "/api/ledger", { headers: { Cookie: cookie } });
  const body = await ledger.json();
  console.log("api/ledger status", ledger.status, "| doc:", body.doc || "(无)", "| sheets:", body.sheets && body.sheets.length);
}
main().catch((e) => { console.error("ERR", e.message); process.exit(1); });
