/**
 * 密码门自测（零依赖，Node 20+ 自带 Web Crypto 与 Request/Response）
 *
 * 跑法：node tools\gate_test.mjs
 * 覆盖：未配密码直通 / 未登录拦脚本 / 错密码 / 对密码发 cookie / cookie 篡改 /
 *       cookie 换密码失效 / 退出登录 / cookie 属性 / 登录页不缓存 /
 *       /api/ingest 绕过密码门 / /api/ledger 在门内 / Pages 的 next 回调
 */

import worker, { __resetRate, signToken, signLocalTicket } from "../worker/gate.js";

let fail = 0;
const ok = (cond, msg) => {
  console.log((cond ? "  ✓ " : "  ✗ ") + msg);
  if (!cond) fail++;
};

const ASSETS = {
  async fetch(req) {
    const p = new URL(req.url).pathname;
    return new Response("ASSET:" + p, {
      status: 200,
      headers: { "Content-Type": "application/javascript" },
    });
  },
};

const env = (password) => ({ SITE_PASSWORD: password, ASSETS });
const req = (path, init) => new Request("https://x.test" + path, init);

async function login(password) {
  const body = new URLSearchParams({ password });
  return worker.fetch(
    req("/__gate", {
      method: "POST",
      body,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }),
    env("S3cret-123"),
  );
}

/* 1. 没配密码 → 完全放行 */
{
  const r = await worker.fetch(req("/assets/rules.js"), env(undefined));
  ok(r.status === 200, "未配 SITE_PASSWORD 时直通（本地/未设密码的部署）");
  ok((await r.text()) === "ASSET:/assets/rules.js", "放行的是 ASSETS 的内容");
}

/* 2. 配了密码、没 cookie → 一律登录页 */
{
  const r = await worker.fetch(req("/"), env("S3cret-123"));
  const body = await r.text();
  ok(r.status === 401, "未登录访问首页 → 401");
  ok(/访问密码/.test(body), "返回的是登录页");
  ok(r.headers.get("cache-control") === "no-store", "登录页 no-store（不被 CDN 或浏览器缓存）");
}

/* 3. 未登录拿不到条款库脚本（这是最关键的一条） */
{
  const r = await worker.fetch(req("/assets/clauses-lite.js"), env("S3cret-123"));
  ok(r.status === 401, "未登录请求 /assets/clauses-lite.js → 401，条款抓不走");
}

/* 4. 错密码 */
{
  const r = await login("wrong");
  ok(r.status === 401, "错密码 → 401");
  ok(!r.headers.get("set-cookie"), "错密码不发 cookie");
}

/* 5. 对密码 → 303 + cookie */
{
  const r = await login("S3cret-123");
  const c = r.headers.get("set-cookie") || "";
  ok(r.status === 303, "对密码 → 303 跳回首页");
  ok(r.headers.get("location") === "/?entry=cloud", "跳转目标是 /?entry=cloud");
  ok(/^szx_gate=\d{10}\.(admin|user)\.[\w-]{20,}/.test(c), "发出 szx_gate cookie（时间戳+角色+HMAC，不含明文密码）");
  ok(/HttpOnly/.test(c) && /Secure/.test(c) && /SameSite=Lax/.test(c), "cookie 带 HttpOnly+Secure+SameSite");
  ok(/Max-Age=604800/.test(c), "cookie 有效期 7 天");
  ok(!c.includes("S3cret-123"), "cookie 里没有出现明文密码");
}

/* 6. 带合法 cookie 才能拿到内容 */
{
  const r0 = await login("S3cret-123");
  const cookie = r0.headers.get("set-cookie").split(";")[0];
  const r = await worker.fetch(
    req("/assets/rules.js", { headers: { Cookie: cookie } }),
    env("S3cret-123"),
  );
  ok(r.status === 200, "带 cookie 访问脚本 → 200");
  ok((await r.text()) === "ASSET:/assets/rules.js", "拿到的是真资源");
}

/* 7. 篡改 cookie */
{
  const r = await worker.fetch(
    req("/", { headers: { Cookie: "szx_gate=forged-value-1234567890" } }),
    env("S3cret-123"),
  );
  ok(r.status === 401, "伪造 cookie → 401");
}

/* 8. 换密码后旧 cookie 失效 */
{
  const r0 = await login("S3cret-123");
  const cookie = r0.headers.get("set-cookie").split(";")[0];
  const r = await worker.fetch(req("/", { headers: { Cookie: cookie } }), env("Another-Pass"));
  ok(r.status === 401, "改密码后旧 cookie 立刻失效");
}

/* 9. 退出登录 */
{
  const r = await worker.fetch(req("/?logout=1"), env("S3cret-123"));
  ok(r.status === 303, "退出登录 → 303");
  ok(/Max-Age=0/.test(r.headers.get("set-cookie") || ""), "退出时清掉 cookie");
}

/* 10. 密码里的特殊字符不影响签名 */
{
  const special = "吴_成@2026 #!%";
  const body = new URLSearchParams({ password: special });
  const r = await worker.fetch(
    req("/__gate", { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded" } }),
    env(special),
  );
  ok(r.status === 303, "含中文与符号的密码可正常登录");
}

/* 10b. 回归：必须用登录页里真实出现的字段名提交密码
 *      （曾因页面 name="password" 而代码只读 form.get("p")，导致密码永远判错） */
{
  const page = await worker.fetch(req("/"), env("S3cret-123"));
  const html = await page.text();
  const m = html.match(/<input[^>]*name="([^"]+)"/);
  const field = m ? m[1] : "";
  ok(field === "password", "登录页表单字段名是 password");
  const r = await worker.fetch(
    req("/__gate", {
      method: "POST",
      body: new URLSearchParams({ [field]: "S3cret-123" }),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }),
    env("S3cret-123"),
  );
  ok(r.status === 303 && r.headers.get("set-cookie"), "按登录页真实字段名提交正确密码 → 303 + cookie");

  const legacy = await worker.fetch(
    req("/__gate", {
      method: "POST",
      body: new URLSearchParams({ p: "S3cret-123" }),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }),
    env("S3cret-123"),
  );
  ok(legacy.status === 303, "老字段名 p 仍可用（兼容脚本调用）");
}

/* 11. 7 天滚动有效期：按"最近一次打开"续期，每天打开就不用重输 */
{
  const p = "S3cret-123";
  const now = Math.floor(Date.now() / 1000);

  const fresh = await signToken(p, now);
  const r0 = await worker.fetch(
    req("/assets/rules.js", { headers: { Cookie: "szx_gate=" + fresh } }),
    env(p),
  );
  ok(r0.status === 200 && !r0.headers.get("set-cookie"), "刚续期过的 cookie 不再重复下发（6 小时内）");

  const twoDays = await signToken(p, now - 2 * 86400);
  const r1 = await worker.fetch(
    req("/assets/rules.js", { headers: { Cookie: "szx_gate=" + twoDays } }),
    env(p),
  );
  const c1 = r1.headers.get("set-cookie") || "";
  ok(r1.status === 200, "2 天前打开的 cookie 仍然有效（7 天内）");
  ok(/Max-Age=604800/.test(c1) && /szx_gate=\d{10}\./.test(c1), "打开时自动续期，7 天重新计时");

  const late = await signToken(p, now - 8 * 86400);
  const r2 = await worker.fetch(req("/", { headers: { Cookie: "szx_gate=" + late } }), env(p));
  ok(r2.status === 401, "超过 7 天没打开 → 要求重新输入密码");

  const future = await signToken(p, now + 3600);
  const r3 = await worker.fetch(req("/", { headers: { Cookie: "szx_gate=" + future } }), env(p));
  ok(r3.status === 401, "时间戳在未来（改过时钟）的 cookie 不认");

  const otherPw = await signToken("Another-Pass", now);
  const r4 = await worker.fetch(req("/", { headers: { Cookie: "szx_gate=" + otherPw } }), env(p));
  ok(r4.status === 401, "用别的密码签的 cookie 不认");
}

/* 12. 台账数据接口：ingest 不受密码门拦截，ledger 仍在门内 */
{
  const e = { SITE_PASSWORD: "S3cret-123", ASSETS }; // 故意不绑 LEDGER / INGEST_TOKEN
  const r0 = await worker.fetch(req("/api/ingest", { method: "POST", body: "{}" }), e);
  ok(r0.status === 503, "未登录也能到达 /api/ingest（503 未绑 KV，不是登录页）");

  const r1 = await worker.fetch(req("/api/ledger"), e);
  ok(r1.status === 401, "未登录读 /api/ledger → 401");
  ok((r1.headers.get("content-type") || "").includes("json"), "401 返回的是 JSON 而不是登录页");
  ok(r1.headers.get("cache-control") === "no-store", "401 不缓存");

  const now = Math.floor(Date.now() / 1000);
  const tok = await signToken("S3cret-123", now);
  const r2 = await worker.fetch(req("/api/ledger", { headers: { Cookie: "szx_gate=" + tok } }), e);
  ok(r2.status === 503, "登录后读 /api/ledger、没绑 KV → 503");

  let called = 0;
  const next = () => { called++; return new Response("NEXT", { status: 200 }); };
  const r3 = await worker.fetch(req("/assets/rules.js", { headers: { Cookie: "szx_gate=" + tok } }), e, next);
  ok(r3.status === 200 && (await r3.text()) === "NEXT" && called === 1, "Pages 的 next 回调被用作静态资源通道");
}

/* 13. 两种进入方式：密码进云端 / 本地 Excel 走一次性票据换短会话 */
{
  const e = { SITE_PASSWORD: "S3cret-123", ASSETS };

  const local = await worker.fetch(
    req("/__gate", {
      method: "POST",
      body: new URLSearchParams({ mode: "local" }),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }),
    e,
  );
  const loc = local.headers.get("location") || "";
  ok(local.status === 303, "免密码进入本地模式 → 303");
  ok(/^\/\?entry=local&t=\d{10}\.[\w-]+\.[\w-]+$/.test(loc), "跳转地址带一次性票据 t（不再是直接发 cookie）");
  ok(!local.headers.get("set-cookie"), "POST 本身不发 cookie：7 天免密口子关掉");

  const ticket = new URL("https://x.test" + loc).searchParams.get("t");

  const noTicket = await worker.fetch(req("/?entry=local"), e);
  ok(noTicket.status === 401, "没有票据直接打开 ?entry=local → 401（不再白送本地会话）");

  const ex = await worker.fetch(req("/?entry=local&t=" + ticket), e);
  ok(ex.status === 303, "票据兑换 → 303");
  ok(ex.headers.get("location") === "/?entry=local", "兑换后地址去掉 t，不留在历史里");
  const lc = ex.headers.get("set-cookie") || "";
  ok(/^szx_local=\d{10}\.local\.[\w-]{20,}/.test(lc), "兑换后发 szx_local 会话 cookie（角色 local，不是 szx_gate）");
  ok(/Max-Age=3600/.test(lc), "本地会话 1 小时（原来的 7 天变成 1 小时）");

  const localTok = lc.match(/szx_local=([^;]+)/)[1];
  const r1 = await worker.fetch(req("/assets/rules.js", { headers: { Cookie: "szx_local=" + localTok } }), e);
  ok(r1.status === 200, "本地会话可读静态资源");
  ok(!r1.headers.get("set-cookie"), "本地会话不滚动续期（不会一开就续成新的 1 小时）");
  const r2 = await worker.fetch(req("/api/ledger", { headers: { Cookie: "szx_local=" + localTok } }), e);
  ok(r2.status === 401 && (await r2.text()).includes("cloud_locked"), "本地会话读不到云端数据（401 cloud_locked）");
  const r2b = await worker.fetch(req("/api/audit", { headers: { Cookie: "szx_local=" + localTok } }), e);
  ok(r2b.status === 401, "本地会话读不到审计接口");

  const forged = (await signToken("S3cret-123", Math.floor(Date.now() / 1000))).replace(/\.[\w-]+$/, "." + "A".repeat(43));
  const r3 = await worker.fetch(req("/assets/rules.js", { headers: { Cookie: "szx_local=" + forged } }), e);
  ok(r3.status === 401, "本地 cookie 不能拿云端密码签的令牌冒充");

  // 票据 2 分钟过期：时间戳往前拨 5 分钟
  const stale = await signLocalTicket("S3cret-123", Math.floor(Date.now() / 1000) - 300, "AbCdEf123456");
  const rStale = await worker.fetch(req("/?entry=local&t=" + stale), e);
  ok(rStale.status === 401, "过期票据（>2 分钟）→ 401");

  const cloud = await login("S3cret-123");
  ok(cloud.headers.get("location") === "/?entry=cloud", "密码进入跳转到 /?entry=cloud");
  const cc = cloud.headers.get("set-cookie") || "";
  ok(/szx_gate=/.test(cc) && !/szx_local=/.test(cc), "密码进入只发 szx_gate，不发 szx_local");
}

/* 13b. 绑了 KV：同一张票据只能用一次（兑换即删），重放打不开 */
{
  const store = new Map();
  const e = {
    SITE_PASSWORD: "S3cret-123",
    ASSETS,
    LEDGER: {
      get: async (k) => (store.has(k) ? store.get(k) : null),
      put: async (k, v) => { store.set(k, v); },
      delete: async (k) => { store.delete(k); },
    },
  };
  const local = await worker.fetch(
    req("/__gate", { method: "POST", body: new URLSearchParams({ mode: "local" }), headers: { "Content-Type": "application/x-www-form-urlencoded" } }),
    e,
  );
  ok(store.size === 1, "票据已写入 KV（2 分钟过期）");
  const ticket = new URL("https://x.test" + local.headers.get("location")).searchParams.get("t");

  const first = await worker.fetch(req("/?entry=local&t=" + ticket), e);
  ok(first.status === 303 && first.headers.get("set-cookie"), "KV 模式：票据首次兑换成功");
  ok(store.size === 0, "兑换后票据已从 KV 删除");

  const replay = await worker.fetch(req("/?entry=local&t=" + ticket), e);
  ok(replay.status === 401 && !replay.headers.get("set-cookie"), "KV 模式：同一张票据重放 → 401，不再发会话");
}

/* 图标与 manifest 免密：PWA 安装器取图时不带 cookie，拦成 401 就会退回标题首字占位图 */
{
  for (const path of [
    "/manifest.webmanifest",
    "/assets/icon-192.png",
    "/assets/icon-512.png",
    "/assets/icon-maskable-512.png",
    "/assets/apple-touch-icon.png",
    "/assets/favicon-32.png",
  ]) {
    const r = await worker.fetch(req(path), env("S3cret-123"));
    ok(r.status === 200, `未登录也能取到 ${path}`);
  }
  const legacy = await worker.fetch(req("/apple-touch-icon.png"), env("S3cret-123"));
  ok(legacy.status === 200, "根路径 /apple-touch-icon.png 可访问");
  ok((await legacy.text()) === "ASSET:/assets/apple-touch-icon.png", "根路径映射到真实图标文件");
  const clauses = await worker.fetch(req("/assets/clauses-lite.js"), env("S3cret-123"));
  ok(clauses.status === 401, "图标免密不放宽条款库（仍 401）");
}

/* 14. 登录试错限流：每个 IP 10 分钟最多 8 次（这里用 RATE_LOGIN_MAX=3 缩小） */
{
  __resetRate();
  const e = { SITE_PASSWORD: "S3cret-123", ASSETS, RATE_LOGIN_MAX: "3" };
  const bad = () =>
    worker.fetch(
      req("/__gate", {
        method: "POST",
        body: new URLSearchParams({ password: "not-the-password" }),
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      }),
      e,
    );
  const got = [];
  for (let i = 0; i < 4; i++) got.push((await bad()).status);
  ok(JSON.stringify(got) === JSON.stringify([401, 401, 401, 429]), "第 4 次错误密码 → 429（前 3 次 401）：" + got.join(","));
  ok((await bad()).status === 429, "超限后继续尝试仍 429");
  const right = await worker.fetch(
    req("/__gate", {
      method: "POST",
      body: new URLSearchParams({ password: "S3cret-123" }),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }),
    e,
  );
  ok(right.status === 303, "正确密码不受错误计数影响（试对了就放行）");
  __resetRate();
}

/* 15. /api/ledger 读取限流：每个 IP 每分钟 60 次（这里用 RATE_LEDGER_MAX=2 缩小） */
{
  __resetRate();
  const store = new Map();
  const e = {
    SITE_PASSWORD: "S3cret-123",
    ASSETS,
    RATE_LEDGER_MAX: "2",
    LEDGER: {
      get: async (k) => (store.has(k) ? store.get(k) : null),
      put: async (k, v) => { store.set(k, v); },
      delete: async (k) => { store.delete(k); },
    },
  };
  const loginRes = await worker.fetch(
    req("/__gate", {
      method: "POST",
      body: new URLSearchParams({ password: "S3cret-123" }),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }),
    e,
  );
  const cookie = (loginRes.headers.get("set-cookie") || "").match(/szx_gate=([^;]+)/)[1];
  const got = [];
  for (let i = 0; i < 3; i++) {
    got.push((await worker.fetch(req("/api/ledger", { headers: { Cookie: "szx_gate=" + cookie } }), e)).status);
  }
  ok(JSON.stringify(got) === JSON.stringify([404, 404, 429]), "每分钟 2 次，第 3 次 429（无快照时前两次 404）：" + got.join(","));
  const over = await worker.fetch(req("/api/ledger", { headers: { Cookie: "szx_gate=" + cookie } }), e);
  ok(over.status === 429 && (await over.text()).includes("rate_limited"), "超限返回 JSON rate_limited");
  __resetRate();
}

/* 16. 部署形态头：X-Gate-KV 反映是否绑了 KV（前端数据源页据此提示降级） */
{
  const e0 = { SITE_PASSWORD: "S3cret-123", ASSETS };
  const lr = await worker.fetch(
    req("/__gate", {
      method: "POST",
      body: new URLSearchParams({ password: "S3cret-123" }),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }),
    e0,
  );
  const ck = (lr.headers.get("set-cookie") || "").match(/szx_gate=([^;]+)/)[1];
  const r = await worker.fetch(req("/api/ledger", { headers: { Cookie: "szx_gate=" + ck } }), e0);
  ok(r.headers.get("x-gate-kv") === "0", "没绑 KV：/api/ledger 带 X-Gate-KV: 0");

  const e1 = { SITE_PASSWORD: "S3cret-123", ASSETS, LEDGER: { get: async () => null, put: async () => {}, delete: async () => {} } };
  const lr2 = await worker.fetch(
    req("/__gate", {
      method: "POST",
      body: new URLSearchParams({ password: "S3cret-123" }),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    }),
    e1,
  );
  const ck2 = (lr2.headers.get("set-cookie") || "").match(/szx_gate=([^;]+)/)[1];
  const r2 = await worker.fetch(req("/api/ledger", { headers: { Cookie: "szx_gate=" + ck2 } }), e1);
  ok(r2.headers.get("x-gate-kv") === "1", "绑了 KV：/api/ledger 带 X-Gate-KV: 1");
}

/* 17. 管理员/普通双密码：角色写入令牌，改数据接口按角色拦 */
{
  const store = new Map();
  const kv = {
    get: async (k) => (store.has(k) ? store.get(k) : null),
    put: async (k, v) => { store.set(k, v); },
    delete: async (k) => { store.delete(k); },
  };
  const e = { SITE_PASSWORD: "S3cret-123", ADMIN_PASSWORD: "Admin-9", ASSETS, LEDGER: kv };
  const post = (path, body, cookie) => worker.fetch(
    req(path, {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    }),
    e,
  );
  const loginWith = async (pw) => {
    const r = await worker.fetch(
      req("/__gate", { method: "POST", body: new URLSearchParams({ password: pw }), headers: { "Content-Type": "application/x-www-form-urlencoded" } }),
      e,
    );
    return { status: r.status, cookie: (r.headers.get("set-cookie") || "").match(/szx_gate=([^;]+)/) };
  };

  const admin = await loginWith("Admin-9");
  ok(admin.status === 303 && admin.cookie && admin.cookie[1].split(".")[1] === "admin", "管理员密码登录 → 令牌角色 admin");
  const user = await loginWith("S3cret-123");
  ok(user.status === 303 && user.cookie && user.cookie[1].split(".")[1] === "user", "普通密码登录 → 令牌角色 user");

  const s1 = await worker.fetch(req("/api/session", { headers: { Cookie: "szx_gate=" + admin.cookie[1] } }), e);
  const j1 = await s1.json();
  ok(s1.status === 200 && j1.role === "admin" && j1.admin === true, "/api/session 对管理员返回 role=admin");
  const s2 = await worker.fetch(req("/api/session", { headers: { Cookie: "szx_gate=" + user.cookie[1] } }), e);
  const j2 = await s2.json();
  ok(s2.status === 200 && j2.role === "user" && j2.admin === false, "/api/session 对普通返回 role=user");

  // 普通用户也能上传审班提示（团队共用一张任务表），但不能清除云端、不能改名单
  const audit = { v: 1, date: "2026-12-07", source: "test", flights: [{ fno: "CZ1234", crew: [{ name: "张三", rank: "A" }] }] };
  const userAudit = await post("/api/audit", audit, "szx_gate=" + user.cookie[1]);
  ok(userAudit.status === 200 && (await userAudit.text()).includes("\"ok\":true"), "普通用户也能上传审班提示 → 200");
  const badDel = await worker.fetch(req("/api/audit", { method: "DELETE", headers: { Cookie: "szx_gate=" + user.cookie[1] } }), e);
  ok(badDel.status === 403, "普通用户清除云端审班提示 → 403");
  const ackGone = await worker.fetch(req("/api/audit/acks", { method: "DELETE", headers: { Cookie: "szx_gate=" + admin.cookie[1] } }), e);
  const ackBody = await ackGone.text();
  ok(!(ackGone.status === 200 && ackBody.indexOf("\"ok\":true") >= 0), "已阅接口已下线（不再返回成功 JSON）");

  const goodAudit = await post("/api/audit", audit, "szx_gate=" + admin.cookie[1]);
  ok(goodAudit.status === 200, "管理员上传审班提示 → 200");
  const multiAudit = Object.assign({}, audit, { days: [
    { date: "2026-12-07", flights: audit.flights },
    { date: "2026-12-08", flights: audit.flights },
  ] });
  const goodMulti = await post("/api/audit", multiAudit, "szx_gate=" + admin.cookie[1]);
  ok(goodMulti.status === 200, "管理员上传多天审班提示 → 200");
  const badMulti = Object.assign({}, audit, { days: [{ date: "2026/12/08", flights: audit.flights }] });
  const badMultiRes = await post("/api/audit", badMulti, "szx_gate=" + admin.cookie[1]);
  ok(badMultiRes.status === 400, "多天审班提示日期格式不对 → 400");
  const goodDel = await worker.fetch(req("/api/audit", { method: "DELETE", headers: { Cookie: "szx_gate=" + admin.cookie[1] } }), e);
  ok(goodDel.status === 200, "管理员清除云端审班提示 → 200");

  // 名单：普通只能读精简版（无 dept），管理员读写完整版
  const focus = {
    v: 1, source: "名单.xlsx", stats: { people: 1, cats: { 作风类: 1 } },
    items: [{ id: "100001", name: "张三", dept: "飞行五分部", cats: [{ k: "作风类", l: "一般关注类" }] }],
  };
  const badFocus = await post("/api/focus", focus, "szx_gate=" + user.cookie[1]);
  ok(badFocus.status === 403, "普通用户上传名单 → 403");
  const badFocusDel = await worker.fetch(req("/api/focus", { method: "DELETE", headers: { Cookie: "szx_gate=" + user.cookie[1] } }), e);
  ok(badFocusDel.status === 403, "普通用户删除云端名单 → 403");
  const goodFocus = await post("/api/focus", focus, "szx_gate=" + admin.cookie[1]);
  ok(goodFocus.status === 200, "管理员上传名单 → 200");

  const uf = await worker.fetch(req("/api/focus", { headers: { Cookie: "szx_gate=" + user.cookie[1] } }), e);
  const ufb = await uf.json();
  ok(uf.status === 200 && ufb.items[0].dept === undefined && ufb.items[0].cats[0].k === "作风类", "普通读取名单 → 只有 id/name/cats，不含部门/原因/措施");
  const af = await worker.fetch(req("/api/focus", { headers: { Cookie: "szx_gate=" + admin.cookie[1] } }), e);
  const afb = await af.json();
  ok(af.status === 200 && afb.items[0].dept === "飞行五分部" && afb.stats && afb.stats.people === 1, "管理员读取名单 → 完整版（含部门与统计）");

  // 没配 ADMIN_PASSWORD 时，普通密码只能拿到 user，改数据接口一律 403
  const e2 = { SITE_PASSWORD: "S3cret-123", ASSETS, LEDGER: kv };
  const lr = await worker.fetch(
    req("/__gate", { method: "POST", body: new URLSearchParams({ password: "S3cret-123" }), headers: { "Content-Type": "application/x-www-form-urlencoded" } }),
    e2,
  );
  const ck = (lr.headers.get("set-cookie") || "").match(/szx_gate=([^;]+)/)[1];
  const noAdmin = await worker.fetch(
    req("/api/audit", { method: "DELETE", headers: { Cookie: "szx_gate=" + ck } }),
    e2,
  );
  ok(noAdmin.status === 403, "未配管理员密码：普通会员也删不了云端审班提示");

  __resetRate();
}

console.log(fail === 0 ? "\nPASS 密码门用例全部通过" : `\nFAIL ${fail} 项未通过`);
process.exit(fail === 0 ? 0 : 1);
