/**
 * 密码门自测（零依赖，Node 20+ 自带 Web Crypto 与 Request/Response）
 *
 * 跑法：node tools\gate_test.mjs
 * 覆盖：未配密码直通 / 未登录拦脚本 / 错密码 / 对密码发 cookie / cookie 篡改 /
 *       cookie 换密码失效 / 退出登录 / cookie 属性 / 登录页不缓存
 */

import worker from "../worker/gate.js";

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
  const body = new URLSearchParams({ p: password });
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
  ok(r.headers.get("location") === "/", "跳转目标是 /");
  ok(/^szx_gate=[\w-]{20,}/.test(c), "发出 szx_gate cookie（HMAC 值，不含明文密码）");
  ok(/HttpOnly/.test(c) && /Secure/.test(c) && /SameSite=Lax/.test(c), "cookie 带 HttpOnly+Secure+SameSite");
  ok(/Max-Age=43200/.test(c), "cookie 有效期 12 小时");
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
  const body = new URLSearchParams({ p: special });
  const r = await worker.fetch(
    req("/__gate", { method: "POST", body, headers: { "Content-Type": "application/x-www-form-urlencoded" } }),
    env(special),
  );
  ok(r.status === 303, "含中文与符号的密码可正常登录");
}

console.log(fail === 0 ? "\nPASS 密码门 10 组用例全部通过" : `\nFAIL ${fail} 项未通过`);
process.exit(fail === 0 ? 0 : 1);
