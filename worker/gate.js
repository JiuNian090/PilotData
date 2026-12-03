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
  :root{--ink:#EAF0FA;--muted:#93A5BF;--edge:rgba(255,255,255,.13)}
  *{box-sizing:border-box}
  html,body{height:100%;overflow-x:hidden}
  body{margin:0;background:#000B1C;color:var(--ink);
    font-family:"PingFang SC","Microsoft YaHei UI","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif;
    display:grid;place-items:center;padding:24px;overflow:hidden}

  /* 背景 */
  .sky{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:0;
    background:
      radial-gradient(1200px 700px at 12% -10%,rgba(24,58,104,.55),transparent 62%),
      radial-gradient(900px 600px at 88% 8%,rgba(20,46,86,.5),transparent 60%),
      linear-gradient(180deg,#04122A 0%,#061631 45%,#03101F 100%)}
  .sky::after{content:"";position:absolute;left:50%;bottom:-22%;width:130vw;height:56vh;transform:translateX(-50%);
    background:radial-gradient(closest-side,rgba(58,128,210,.20),rgba(58,128,210,0) 72%);filter:blur(14px)}
  .glow{position:absolute;width:70vmax;height:70vmax;border-radius:50%;filter:blur(90px);opacity:.16;
    background:radial-gradient(closest-side,#3E7FC8,transparent 70%)}
  .g1{left:-24vmax;top:-30vmax;animation:drift1 46s ease-in-out infinite alternate}
  .g2{right:-26vmax;bottom:-34vmax;background:radial-gradient(closest-side,#245E9E,transparent 70%);
    animation:drift2 58s ease-in-out infinite alternate}
  @keyframes drift1{to{transform:translate3d(6vmax,4vmax,0) scale(1.08)}}
  @keyframes drift2{to{transform:translate3d(-5vmax,-4vmax,0) scale(1.06)}}

  .stars{position:absolute;inset:0}
  .stars i{position:absolute;width:2px;height:2px;border-radius:50%;background:#DCE8FA;
    left:var(--x);top:var(--y);opacity:.5;animation:twinkle var(--d) ease-in-out infinite;animation-delay:var(--dl)}
  @keyframes twinkle{0%,100%{opacity:.18;transform:scale(.85)}50%{opacity:.8;transform:scale(1.15)}}

  /* 航迹 */
  .trails{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;opacity:.95}
  .flight{opacity:0;animation:flightFade var(--dur) linear var(--delay) infinite}
  @keyframes flightFade{0%{opacity:0}5%{opacity:1}82%{opacity:.92}100%{opacity:0}}
  .wispwrap{filter:url(#wisp)}
  .tr{fill:none;stroke-linecap:round}
  .tr.core{stroke-width:1.7;opacity:.5}
  .tr.thin{stroke-width:1.1;opacity:.32}
  .tr.glow{stroke-width:14;opacity:.22;filter:url(#soft)}
  .pl{fill:#FFFFFF}

  /* 登录卡 */
  .box{position:relative;z-index:1;width:min(94vw,372px);padding:30px 28px 24px;border-radius:18px;
    background:linear-gradient(180deg,rgba(15,30,54,.78),rgba(8,20,40,.9));
    border:1px solid var(--edge);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
    box-shadow:0 30px 80px -40px rgba(0,0,0,.9),0 0 60px -24px rgba(64,132,214,.22)}
  h1{margin:0 0 4px;font-size:22px;letter-spacing:.01em}
  .sub{margin:0 0 20px;color:var(--muted);font-size:12.5px}
  .err{background:#3A1220;border:1px solid #7A2B3E;color:#FFD9E1;
    font-size:12.5px;padding:9px 11px;border-radius:10px;margin-bottom:14px}
  label{display:block;font-size:12.5px;margin-bottom:7px;color:var(--muted)}
  input{width:100%;padding:12px 13px;border-radius:11px;background:#071326;
    border:1px solid var(--edge);color:var(--ink);font-size:15px;letter-spacing:.06em;outline:none}
  input:focus{border-color:#4E86C8;box-shadow:0 0 0 3px rgba(78,134,200,.25)}
  button{width:100%;margin-top:16px;padding:12px;border:0;border-radius:11px;font-size:15px;font-weight:600;
    color:#fff;background:linear-gradient(180deg,#2F7FD9,#1F62BC);cursor:pointer;
    box-shadow:0 10px 22px -12px rgba(32,110,200,.9)}
  button:hover{filter:brightness(1.06)}
  .foot{margin:16px 0 0;font-size:11.5px;line-height:1.75;color:var(--muted)}

  @media (max-width:700px){ .trails{display:none} }
  @media (max-width:420px){ h1{font-size:20px} .box{padding:26px 20px 20px} }

  @media (prefers-reduced-motion: reduce){
    .glow,.stars i,.flight{animation:none!important}
    .trails{opacity:.4}
    .trails .tr{opacity:.3}
  }
</style>
</head><body>
<div class="sky">
  <div class="glow g1"></div>
  <div class="glow g2"></div>
  <div class="stars" aria-hidden="true">
    <i style="--x:6%;--y:12%;--d:6.5s;--dl:.2s"></i><i style="--x:14%;--y:38%;--d:8s;--dl:1.1s"></i>
    <i style="--x:22%;--y:8%;--d:5.5s;--dl:2.4s"></i><i style="--x:31%;--y:26%;--d:9s;--dl:.7s"></i>
    <i style="--x:38%;--y:62%;--d:7s;--dl:1.9s"></i><i style="--x:47%;--y:16%;--d:6s;--dl:3.1s"></i>
    <i style="--x:54%;--y:45%;--d:8.5s;--dl:.4s"></i><i style="--x:61%;--y:74%;--d:6.8s;--dl:2.7s"></i>
    <i style="--x:68%;--y:22%;--d:7.6s;--dl:1.4s"></i><i style="--x:74%;--y:52%;--d:5.8s;--dl:3.6s"></i>
    <i style="--x:81%;--y:34%;--d:8.2s;--dl:.9s"></i><i style="--x:88%;--y:64%;--d:6.2s;--dl:2.1s"></i>
    <i style="--x:93%;--y:18%;--d:7.2s;--dl:3.9s"></i><i style="--x:96%;--y:78%;--d:6.6s;--dl:1.6s"></i>
  </div>

  <svg class="trails" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <filter id="wisp" x="-8%" y="-8%" width="116%" height="116%">
        <feTurbulence type="fractalNoise" baseFrequency="0.006 0.011" numOctaves="2" seed="7" result="n"/>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="10" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
      <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="4.2" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <radialGradient id="head">
        <stop offset="0" stop-color="#FFFFFF" stop-opacity=".85"/>
        <stop offset=".35" stop-color="#D6E6FF" stop-opacity=".38"/>
        <stop offset="1" stop-color="#8FB7EE" stop-opacity="0"/>
      </radialGradient>

      <linearGradient id="t1" gradientUnits="userSpaceOnUse" x1="-60" y1="760" x2="1500" y2="150">
        <stop offset="0" stop-color="#A9C8F2" stop-opacity="0"/>
        <stop offset=".22" stop-color="#B9D5F8" stop-opacity=".22"/>
        <stop offset=".62" stop-color="#D7E8FF" stop-opacity=".62"/>
        <stop offset="1" stop-color="#FFFFFF" stop-opacity=".98"/>
      </linearGradient>
      <linearGradient id="t2" gradientUnits="userSpaceOnUse" x1="-40" y1="268" x2="1520" y2="30">
        <stop offset="0" stop-color="#A9C8F2" stop-opacity="0"/>
        <stop offset=".3" stop-color="#B9D5F8" stop-opacity=".18"/>
        <stop offset="1" stop-color="#EAF3FF" stop-opacity=".8"/>
      </linearGradient>
      <linearGradient id="t3" gradientUnits="userSpaceOnUse" x1="880" y1="880" x2="1520" y2="470">
        <stop offset="0" stop-color="#A9C8F2" stop-opacity="0"/>
        <stop offset=".35" stop-color="#B9D5F8" stop-opacity=".2"/>
        <stop offset="1" stop-color="#EAF3FF" stop-opacity=".72"/>
      </linearGradient>

      <path id="p1" d="M-60 760 C 260 742 430 600 700 470 S 1120 232 1500 150"/>
      <path id="p2" d="M-40 268 C 300 250 560 138 860 96 S 1280 34 1520 30"/>
      <path id="p3" d="M880 880 C 1020 760 1180 640 1300 566 S 1460 486 1520 468"/>

      <mask id="m1" maskUnits="userSpaceOnUse" x="-120" y="-120" width="1720" height="1120">
        <use href="#p1" fill="none" stroke="#fff" stroke-width="10" stroke-dasharray="0 2600">
          <animate attributeName="stroke-dasharray" values="0 2600;2600 0" dur="26s" begin="0s" repeatCount="indefinite"/>
        </use>
      </mask>
      <mask id="m2" maskUnits="userSpaceOnUse" x="-120" y="-120" width="1720" height="1120">
        <use href="#p2" fill="none" stroke="#fff" stroke-width="10" stroke-dasharray="0 2600">
          <animate attributeName="stroke-dasharray" values="0 2600;2600 0" dur="34s" begin="9s" repeatCount="indefinite"/>
        </use>
      </mask>
      <mask id="m3" maskUnits="userSpaceOnUse" x="820" y="400" width="760" height="560">
        <use href="#p3" fill="none" stroke="#fff" stroke-width="10" stroke-dasharray="0 1200">
          <animate attributeName="stroke-dasharray" values="0 1200;1200 0" dur="30s" begin="17s" repeatCount="indefinite"/>
        </use>
      </mask>
    </defs>

    <g class="flight" style="--dur:26s;--delay:0s">
      <g class="wispwrap" mask="url(#m1)">
        <use href="#p1" class="tr glow" stroke="url(#t1)"/>
        <use href="#p1" class="tr core" stroke="url(#t1)"/>
      </g>
      <g>
        <circle r="10" fill="url(#head)" opacity=".8"/>
        <path class="pl" d="M-16-3.2 L-4-1.5 L11 0 L-4 1.5 L-16 3.2 L-8 0 Z"/>
        <animateMotion dur="26s" begin="0s" repeatCount="indefinite" rotate="auto"><mpath href="#p1"/></animateMotion>
      </g>
    </g>

    <g class="flight" style="--dur:34s;--delay:9s">
      <g class="wispwrap" mask="url(#m2)">
        <use href="#p2" class="tr glow" stroke="url(#t2)"/>
        <use href="#p2" class="tr core" stroke="url(#t2)"/>
      </g>
      <g>
        <circle r="6" fill="url(#head)"/>
        <path class="pl" d="M-10-2 L-2.6-1 L7.5 0 L-2.6 1 L-10 2 L-5 0 Z"/>
        <animateMotion dur="34s" begin="9s" repeatCount="indefinite" rotate="auto"><mpath href="#p2"/></animateMotion>
      </g>
    </g>

    <g class="flight" style="--dur:30s;--delay:17s">
      <g class="wispwrap" mask="url(#m3)">
        <use href="#p3" class="tr glow" stroke="url(#t3)"/>
        <use href="#p3" class="tr core" stroke="url(#t3)"/>
      </g>
      <g>
        <circle r="5.5" fill="url(#head)"/>
        <path class="pl" d="M-8-1.6 L-2-.8 L6 0 L-2 .8 L-8 1.6 L-4 0 Z"/>
        <animateMotion dur="30s" begin="17s" repeatCount="indefinite" rotate="auto"><mpath href="#p3"/></animateMotion>
      </g>
    </g>
  </svg>
</div>

<main class="box">
  <h1>飞行技术台账</h1>
  <p class="sub">深圳飞行五分部 · 内部使用</p>
  ${message ? '<div class="err">' + escapeHtml(message) + "</div>" : ""}
  <form method="post" action="/__gate">
    <label for="pw">访问密码</label>
    <input id="pw" name="password" type="password" autocomplete="current-password" autofocus required>
    <button type="submit">进入</button>
  </form>
  <p class="foot">登录后 <b>7 天</b>内免输密码（按最近一次打开滚动续期）；本站不含人员数据，数据只在你本机浏览器里。</p>
</main>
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
