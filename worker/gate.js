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
  .plume{stroke:none}
  .plume.glow{filter:url(#soft);opacity:.4}
  .plimg{opacity:.96}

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

  <!-- 飞机图标：icon-icons.com「plane」#50070（白色 72px，base64 内嵌） -->
  <svg class="trails" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
        <feGaussianBlur stdDeviation="4.5" result="b"/>
        <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
      <radialGradient id="head">
        <stop offset="0" stop-color="#FFFFFF" stop-opacity=".9"/>
        <stop offset=".38" stop-color="#D6E6FF" stop-opacity=".4"/>
        <stop offset="1" stop-color="#8FB7EE" stop-opacity="0"/>
      </radialGradient>

      <linearGradient id="g1" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1740" y2="0">
        <stop offset="0" stop-color="#A9C8F2" stop-opacity="0"/>
        <stop offset=".15" stop-color="#BBD7FA" stop-opacity=".24"/>
        <stop offset=".55" stop-color="#D9E9FF" stop-opacity=".46"/>
        <stop offset="1" stop-color="#FFFFFF" stop-opacity=".62"/>
      </linearGradient>
      <linearGradient id="g2" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1700" y2="0">
        <stop offset="0" stop-color="#A9C8F2" stop-opacity="0"/>
        <stop offset=".15" stop-color="#BBD7FA" stop-opacity=".18"/>
        <stop offset="1" stop-color="#EAF3FF" stop-opacity=".72"/>
      </linearGradient>

      <clipPath id="c1"><rect x="0" y="-14" width="0" height="28">
        <animate attributeName="width" values="0;1740" dur="26s" begin="0s" repeatCount="indefinite"/></rect></clipPath>
      <clipPath id="c2"><rect x="0" y="-14" width="0" height="28">
        <animate attributeName="width" values="0;1700" dur="34s" begin="9s" repeatCount="indefinite"/></rect></clipPath>
    </defs>

    <g class="flight" style="--dur:26s;--delay:0s">
      <g transform="translate(-140 706) rotate(-13.4)">
        <g clip-path="url(#c1)">
          <polygon class="plume glow" fill="url(#g1)" points="0,-5 1740,-1.3 1740,1.3 0,5"/>
          <polygon class="plume" fill="url(#g1)" points="0,-2.2 1740,-.7 1740,.7 0,2.2"/>
        </g>
        <g>
          <circle r="10" fill="url(#head)" opacity=".75"/>
          <image class="plimg" x="-15.0" y="-15.0" width="30" height="30" transform="rotate(90)" href="data:image/png;base64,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"/>
          <animateMotion dur="26s" begin="0s" repeatCount="indefinite" rotate="auto" path="M15 0 L1755 0"/>
        </g>
      </g>
    </g>

    <g class="flight" style="--dur:34s;--delay:9s">
      <g transform="translate(-140 196) rotate(-4.6)">
        <g clip-path="url(#c2)">
          <polygon class="plume glow" fill="url(#g2)" points="0,-4 1700,-1.1 1700,1.1 0,4"/>
          <polygon class="plume" fill="url(#g2)" points="0,-1.8 1700,-.6 1700,.6 0,1.8"/>
        </g>
        <g>
          <circle r="8" fill="url(#head)" opacity=".7"/>
          <image class="plimg" x="-13.0" y="-13.0" width="26" height="26" transform="rotate(90)" href="data:image/png;base64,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"/>
          <animateMotion dur="34s" begin="9s" repeatCount="indefinite" rotate="auto" path="M13 0 L1713 0"/>
        </g>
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
