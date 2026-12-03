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
  :root{--navy-950:#000F33;--navy-900:#001B59;--navy-800:#00276E;--navy-700:#003A8C;
    --ink:#EAF0FA;--muted:#93A5BF;--line:rgba(255,255,255,.14)}
  *{box-sizing:border-box}
  html,body{height:100%}
  body{margin:0;display:grid;place-items:center;padding:24px;overflow:hidden;
    background:linear-gradient(170deg,#04122E 0%,#001233 42%,#000A20 100%);
    color:var(--ink);font-family:"PingFang SC","Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif}

  /* ---------- 背景：辉光 + 星点 + 航迹云 ---------- */
  .sky{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:0}
  .sky::after{content:"";position:absolute;left:50%;bottom:-18%;width:120vw;height:52vh;transform:translateX(-50%);
    background:radial-gradient(closest-side,rgba(60,132,214,.22),rgba(60,132,214,0) 72%);filter:blur(12px)}
  .glow{position:absolute;border-radius:50%;filter:blur(70px);opacity:.55;mix-blend-mode:screen}
  .g1{width:880px;height:520px;left:-14%;top:-22%;
    background:radial-gradient(closest-side,rgba(58,146,226,.42),rgba(58,146,226,0) 72%);
    animation:drift1 44s ease-in-out infinite alternate}
  .g2{width:760px;height:480px;right:-16%;bottom:-24%;
    background:radial-gradient(closest-side,rgba(200,16,46,.16),rgba(200,16,46,0) 70%);
    animation:drift2 56s ease-in-out infinite alternate}
  @keyframes drift1{from{transform:translate3d(0,0,0) scale(1)}to{transform:translate3d(6%,5%,0) scale(1.08)}}
  @keyframes drift2{from{transform:translate3d(0,0,0) scale(1.05)}to{transform:translate3d(-5%,-4%,0) scale(1)}}

  .stars{position:absolute;inset:0}
  .stars i{position:absolute;width:2px;height:2px;border-radius:50%;background:#cfe0ff;opacity:.25;
    animation:twinkle 6s ease-in-out infinite}
  .stars i:nth-child(1){left:8%;top:18%;animation-delay:0s}
  .stars i:nth-child(2){left:16%;top:34%;animation-delay:1.1s}
  .stars i:nth-child(3){left:24%;top:12%;animation-delay:2.4s}
  .stars i:nth-child(4){left:33%;top:46%;animation-delay:.6s}
  .stars i:nth-child(5){left:41%;top:22%;animation-delay:3.2s}
  .stars i:nth-child(6){left:49%;top:9%;animation-delay:1.8s}
  .stars i:nth-child(7){left:57%;top:38%;animation-delay:4.1s}
  .stars i:nth-child(8){left:64%;top:16%;animation-delay:.3s}
  .stars i:nth-child(9){left:72%;top:44%;animation-delay:2.8s}
  .stars i:nth-child(10){left:79%;top:12%;animation-delay:1.4s}
  .stars i:nth-child(11){left:86%;top:30%;animation-delay:3.7s}
  .stars i:nth-child(12){left:92%;top:20%;animation-delay:.9s}
  .stars i:nth-child(13){left:12%;top:62%;animation-delay:2.1s}
  .stars i:nth-child(14){left:37%;top:72%;animation-delay:4.6s}
  .stars i:nth-child(15){left:68%;top:66%;animation-delay:1.6s}
  .stars i:nth-child(16){left:88%;top:58%;animation-delay:3.4s}
  @keyframes twinkle{0%,100%{opacity:.16;transform:scale(.9)}50%{opacity:.6;transform:scale(1.35)}}

  .trails{position:absolute;inset:0;width:100%;height:100%}
  .trail{fill:none;stroke:url(#trailGrad);stroke-width:1.6;stroke-linecap:round;
    stroke-dasharray:180 1600;stroke-dashoffset:180;opacity:0;
    animation:fly 15s linear infinite}
  .trail.t2{stroke-width:1;animation-duration:21s;animation-delay:4s;opacity:0}
  .trail.t3{stroke-width:.8;animation-duration:27s;animation-delay:9s;opacity:0}
  @keyframes fly{
    0%{stroke-dashoffset:180;opacity:0}
    8%{opacity:.62}
    70%{opacity:.24}
    100%{stroke-dashoffset:-1620;opacity:0}
  }
  .plane{fill:#dfe9ff;opacity:0}
  .p1{animation:planeFade 15s linear infinite}
  .p2{animation:planeFade 21s linear infinite 4s}
  @keyframes planeFade{0%{opacity:0}10%{opacity:.85}70%{opacity:.4}100%{opacity:0}}

  /* 淡化的大徽标：三层雪佛龙，慢慢呼吸 */
  .wm{position:absolute;right:-7%;bottom:-12%;width:min(56vw,680px);opacity:.05;transform:rotate(-7deg);
    animation:breathe 26s ease-in-out infinite alternate}
  @keyframes breathe{from{transform:rotate(-7deg) translate3d(0,0,0) scale(1)}
    to{transform:rotate(-4deg) translate3d(-1.5%,-1.5%,0) scale(1.04)}}

  /* ---------- 登录卡 ---------- */
  .box{position:relative;z-index:1;width:100%;max-width:384px;padding:28px 26px 22px;border-radius:18px;
    background:linear-gradient(180deg,rgba(12,30,62,.86),rgba(6,18,40,.92));
    border:1px solid var(--line);
    box-shadow:0 30px 80px -40px rgba(0,0,0,.9),0 0 60px -20px rgba(64,132,214,.18),
      0 0 0 1px rgba(255,255,255,.03) inset;
    backdrop-filter:blur(14px) saturate(120%);-webkit-backdrop-filter:blur(14px) saturate(120%)}
  .box::before{content:"";position:absolute;left:26px;right:26px;top:0;height:2px;border-radius:2px;
    background:linear-gradient(90deg,transparent,rgba(200,16,46,.75),rgba(58,146,226,.55),transparent)}
  .mark{width:46px;height:46px;border-radius:13px;display:grid;place-items:center;
    background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.16)}
  .mark svg{width:26px;height:26px}
  h1{font-size:20px;margin:16px 0 4px;letter-spacing:.3px}
  p.sub{margin:0 0 22px;color:var(--muted);font-size:13px}
  label{display:block;font-size:12px;color:var(--muted);margin:0 0 6px;letter-spacing:.02em}
  input{width:100%;padding:11px 12px;border-radius:9px;border:1px solid rgba(255,255,255,.18);
    background:rgba(255,255,255,.05);color:var(--ink);font-size:15px;outline:none;
    transition:border-color .15s,box-shadow .15s,background .15s}
  input:focus{border-color:#5C8FD6;background:rgba(255,255,255,.08);box-shadow:0 0 0 3px rgba(92,143,214,.22)}
  button{width:100%;margin-top:14px;padding:11px;border:0;border-radius:9px;cursor:pointer;
    background:linear-gradient(180deg,#2C6CB8,#0A4C9E);color:#fff;font-size:15px;font-weight:600;
    box-shadow:0 10px 24px -14px rgba(44,108,184,.9);transition:filter .15s,transform .06s}
  button:hover{filter:brightness(1.08)}
  button:active{transform:translateY(1px)}
  .err{margin:0 0 14px;padding:9px 11px;border-radius:8px;font-size:13px;
    background:rgba(217,54,62,.14);border:1px solid rgba(255,107,107,.4);color:#FFB4B4}
  .foot{margin-top:18px;color:#6F819C;font-size:11.5px;line-height:1.7}
  .foot b{color:#8FA6C6;font-weight:600}

  @media (max-width:520px){
    .box{padding:24px 20px 18px;border-radius:16px}
    .wm{width:86vw;right:-22%;bottom:-6%}
  }
  @media (prefers-reduced-motion: reduce){
    .glow,.stars i,.trail,.plane,.wm{animation:none !important}
    .trail{opacity:.22;stroke-dashoffset:0;stroke-dasharray:none}
  }
</style></head>
<body>
  <div class="sky" aria-hidden="true">
    <div class="glow g1"></div>
    <div class="glow g2"></div>
    <div class="stars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i>
      <i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
    <svg class="trails" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="trailGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#8FB7EE" stop-opacity="0"/>
          <stop offset=".35" stop-color="#8FB7EE" stop-opacity=".9"/>
          <stop offset=".75" stop-color="#CFE0FF" stop-opacity=".75"/>
          <stop offset="1" stop-color="#CFE0FF" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <path class="trail t1" d="M-80 656 C 250 600 470 512 720 452 S 1160 306 1520 236"/>
      <path class="trail t2" d="M-60 792 C 300 764 620 660 900 574 S 1260 440 1540 392"/>
      <path class="trail t3" d="M-40 176 C 260 236 540 344 840 408 S 1240 512 1520 552"/>
      <path class="trail t4" d="M980 -40 C 1060 180 1180 300 1440 352" style="animation-duration:24s;animation-delay:12s;stroke-width:1"/>
      <circle class="plane p1" r="2.6">
        <animateMotion dur="15s" repeatCount="indefinite" rotate="auto"
          path="M-80 656 C 250 600 470 512 720 452 S 1160 306 1520 236"/>
      </circle>
      <circle class="plane p2" r="2.2">
        <animateMotion dur="21s" begin="4s" repeatCount="indefinite" rotate="auto"
          path="M-60 792 C 300 764 620 660 900 574 S 1260 440 1540 392"/>
      </circle>
    </svg>
    <svg class="wm" viewBox="0 0 512 512" aria-hidden="true">
      <g fill="none" stroke="#ffffff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round">
        <path d="M86 216 L256 106 L426 216"/>
        <path d="M120 312 L256 214 L392 312"/>
        <path d="M154 408 L256 312 L358 408"/>
      </g>
    </svg>
  </div>

  <main class="box">
    <div class="mark" aria-hidden="true">
      <svg viewBox="0 0 512 512"><g fill="none" stroke="#8FB7EE" stroke-width="46"
        stroke-linecap="round" stroke-linejoin="round">
        <path d="M102 200 L256 105 L410 200"/>
        <path d="M130 289 L256 200 L382 289"/>
        <path d="M158 378 L256 295 L354 378"/>
      </g></svg>
    </div>
    <h1>飞行技术台账</h1>
    <p class="sub">深圳飞行五分部 · 内部使用</p>
    ${message ? `<p class="err">${escapeHtml(message)}</p>` : ""}
    <form method="post" action="/__gate">
      <label for="p">访问密码</label>
      <input id="p" name="p" type="password" autocomplete="current-password" autofocus required>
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
