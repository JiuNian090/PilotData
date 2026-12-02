/**
 * 部署密码门（只在云端生效，本地双击 index.html 完全不受影响）
 *
 * 逻辑：
 *   env.SITE_PASSWORD 没配置  → 直通，等同原来的纯静态站
 *   env.SITE_PASSWORD 配置了  → 所有请求（含 assets/ 下的 js、条款库）都先验签
 *
 * 为什么放在 Worker 而不是页面里的 JS：页面里的密码是假的——打开源码就能拿到，
 * 也能直接请求 /assets/clauses-lite.js 把条款抓走。这里在服务端拦，未登录连脚本都取不到。
 *
 * 注意：这是"门锁"，不是堡垒。真正要防住的人应当用 Cloudflare Access（Zero Trust），
 * 或者把站点放到内网/VPN。这个门负责挡住随手打开的链接、搜索引擎和转发出去的消息。
 */

const COOKIE = "szx_gate";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 天：按"最近一次打开"滚动续期
const RENEW_AFTER = 60 * 60 * 6;         // 6 小时内的重复请求不再重发 cookie，避免每次加载都写
const SCOPE = "szx-gate-v1";             // 改这个字符串 = 让所有已发出去的 cookie 立刻失效

export default {
  async fetch(request, env) {
    const expected = env && env.SITE_PASSWORD;
    // 没配密码：完全放行（本机 wrangler dev、或不想设密码的部署）
    if (!expected) return env.ASSETS.fetch(request);

    const url = new URL(request.url);

    // 主动退出
    if (url.pathname === "/" && url.searchParams.get("logout") === "1") {
      return new Response(null, {
        status: 303,
        headers: {
          Location: "/",
          "Set-Cookie": `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
          "Cache-Control": "no-store",
        },
      });
    }

    // 提交密码
    if (url.pathname === "/__gate" && request.method === "POST") {
      let given = "";
      try {
        const form = await request.formData();
        given = String(form.get("p") || "");
      } catch {
        given = "";
      }
      if (await sameSecret(given, expected)) {
        const token = await signToken(expected, nowSec());
        return new Response(null, {
          status: 303,
          headers: {
            Location: "/",
            "Set-Cookie": cookieHeader(token, COOKIE_MAX_AGE),
            "Cache-Control": "no-store",
          },
        });
      }
      await sleep(400); // 让暴力尝试慢下来（真正的限流交给 Cloudflare 侧）
      return loginPage("密码不对。注意区分大小写，也不要带多余空格。", 401);
    }

    // 已登录：放行；cookie 超过 6 小时就顺手续期，实现"7 天按最近一次打开滚动"
    const token = readCookie(request.headers.get("Cookie"), COOKIE);
    const hit = token ? await verifyToken(token, expected) : null;
    if (hit) {
      const res = await env.ASSETS.fetch(request);
      if (hit.age <= RENEW_AFTER) return res;
      const fresh = await signToken(expected, nowSec());
      const headers = new Headers(res.headers);
      headers.append("Set-Cookie", cookieHeader(fresh, COOKIE_MAX_AGE));
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    }

    // 未登录：一律给登录页（不泄露任何资源）
    return loginPage("", 401);
  },
};

/* ---------------- 工具 ---------------- */

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

function cookieHeader(token, maxAge) {
  return `${COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

/**
 * 令牌 = 签发时间戳 + HMAC(密码, SCOPE|时间戳)
 * 带上时间戳才能算"距上次打开多久"：7 天内有效，超过就要求重输；
 * 每次有效期过半（6 小时）再访问时换发新令牌，把 7 天重新开始算。
 */
export async function signToken(password, ts) {
  return ts + "." + (await sign(password, ts));
}

async function verifyToken(token, password) {
  const dot = token.indexOf(".");
  if (dot <= 0) return null;
  const raw = token.slice(0, dot);
  if (!/^\d{10}$/.test(raw)) return null;
  const ts = Number(raw);
  const sig = token.slice(dot + 1);
  if (!(await sameSecret(sig, await sign(password, ts)))) return null;
  const age = nowSec() - ts;
  if (age < -60) return null;              // 未来时间戳（时钟被改）不认
  if (age > COOKIE_MAX_AGE) return null;   // 超过 7 天没打开
  return { ts, age };
}

async function sign(password, ts) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(SCOPE + "|" + ts));
  return b64url(new Uint8Array(sig));
}

function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function readCookie(header, name) {
  if (!header) return "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}

/** 定长比较，避免用时间差猜密码 */
async function sameSecret(a, b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  const n = Math.max(x.length, y.length);
  let diff = x.length ^ y.length;
  for (let i = 0; i < n; i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function loginPage(message, status) {
  const html = `<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>飞行技术台账 · 访问验证</title>
<style>
  :root{--navy-950:#000F33;--navy-900:#001B59;--navy-700:#003A8C;--ink:#E7EDF7;--muted:#93A5BF;--red:#FF6B6B}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;
    background:radial-gradient(1200px 600px at 50% -10%,#00306b 0%,var(--navy-950) 60%);
    color:var(--ink);font-family:"PingFang SC","Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif}
  .box{width:100%;max-width:360px}
  .mark{width:44px;height:44px;border-radius:12px;display:grid;place-items:center;
    background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);font-weight:700;letter-spacing:.5px}
  h1{font-size:19px;margin:16px 0 4px;letter-spacing:.2px}
  p.sub{margin:0 0 22px;color:var(--muted);font-size:13px}
  label{display:block;font-size:12px;color:var(--muted);margin:0 0 6px}
  input{width:100%;padding:11px 12px;border-radius:9px;border:1px solid rgba(255,255,255,.18);
    background:rgba(255,255,255,.06);color:var(--ink);font-size:15px;outline:none}
  input:focus{border-color:#5C8FD6;box-shadow:0 0 0 3px rgba(92,143,214,.22)}
  button{width:100%;margin-top:14px;padding:11px;border:0;border-radius:9px;cursor:pointer;
    background:linear-gradient(180deg,#2C6CB8,#0A4C9E);color:#fff;font-size:15px;font-weight:600}
  button:hover{filter:brightness(1.08)}
  .err{margin:0 0 14px;padding:9px 11px;border-radius:8px;font-size:13px;
    background:rgba(217,54,62,.14);border:1px solid rgba(255,107,107,.4);color:#FFB4B4}
  .foot{margin-top:20px;color:#6F819C;font-size:11.5px;line-height:1.7}
</style></head>
<body>
  <div class="box">
    <div class="mark">SZ</div>
    <h1>飞行技术台账</h1>
    <p class="sub">深圳飞行五分部 · 内部使用</p>
    ${message ? `<p class="err">${escapeHtml(message)}</p>` : ""}
    <form method="post" action="/__gate">
      <label for="p">访问密码</label>
      <input id="p" name="p" type="password" autocomplete="current-password" autofocus required>
      <button type="submit">进入</button>
    </form>
    <p class="foot">登录后 7 天内免输密码（按最近一次打开滚动续期）；本站不含人员数据，数据只在你本机浏览器里。</p>
  </div>
</body></html>`;
  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
    },
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}
