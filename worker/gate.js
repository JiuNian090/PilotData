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
 *
 * 另外挂了两条台账数据接口（见 ledger-api.js）：
 *   POST /api/ingest  WPS AirScript 推送快照，用 Bearer INGEST_TOKEN 鉴权，不走密码门
 *   GET  /api/ledger  网页读快照，仍在密码门之后（同域 cookie）
 * 没配置 LEDGER / INGEST_TOKEN 时这两条接口自然失效，站点与原来一模一样。
 */

import { handleAudit, handleAuditAcks, handleFocus, handleIngest, handleLedger } from "./ledger-api.js";

const COOKIE = "szx_gate";
const LOCAL_COOKIE = "szx_local";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 7; // 7 天：按"最近一次打开"滚动续期
const RENEW_AFTER = 60 * 60 * 6;         // 6 小时内的重复请求不再重发 cookie，避免每次加载都写
/* 两个密码：SITE_PASSWORD=普通用户，ADMIN_PASSWORD=管理员。
   管理员能上传/清除审班表、上传/删除重点人员名单；普通用户只能同步与清除本机。 */
const ROLE_ADMIN = "admin";
const ROLE_USER = "user";
const ROLE_LOCAL = "local";              // 登录页选 Excel 进入：能看页面，读不到云端
const SCOPE = "szx-gate-v2";             // v2 = 令牌带角色；改这个字符串 = 旧 cookie 全部失效
const LOCAL_SCOPE = "szx-local-v2";      // 本地 Excel 模式的 cookie（角色固定 local）
const LOCAL_TICKET_TTL = 120;            // 本地模式的一次性票据：2 分钟内必须兑换
const LOCAL_SESSION_MAX_AGE = 60 * 60;   // 兑换后的本地会话：1 小时，不滚动续期
const LOCAL_TICKET_KEY = "local-ticket:";
const RATE_LOGIN_MAX = 8;        // 每个 IP 10 分钟能试错的次数
const RATE_LOGIN_WINDOW = 600;
const RATE_LEDGER_MAX = 60;      // 每个 IP 每分钟能读台账的次数
const RATE_LEDGER_WINDOW = 60;
const RATE_FOCUS_MAX = 30;       // 名单是机密：读接口单独限流，比台账更严
const RATE_FOCUS_WINDOW = 60;
const rateMemo = new Map();      // 没绑 KV 时的兜底计数（只在当前 isolate 内有效）

// PWA 安装器（iOS 的“添加到主屏幕”、华为/小米浏览器）取图标和清单时不带 cookie。
// 这些请求若被密码门拦成 401 HTML，系统就只能拿标题首字生成占位图（iPad 显示“飞”、
// 华为显示“数”）。所以图标与清单必须免密；页面、脚本、条款库仍然要登录。
const PUBLIC_PATHS = new Set([
  "/manifest.webmanifest",
  "/favicon.ico",
  "/assets/icon.svg",
  "/assets/icon-192.png",
  "/assets/icon-512.png",
  "/assets/icon-maskable-512.png",
  "/assets/apple-touch-icon.png",
  "/assets/favicon-32.png",
]);

// iOS/旧安卓会直接请求根路径的这几个名字（不看 <link>），映射到真实图标文件；
// 否则它们拿到 404，同样退回标题首字占位图。
const ASSET_ALIASES = new Map([
  ["/apple-touch-icon.png", "/assets/apple-touch-icon.png"],
  ["/apple-touch-icon-precomposed.png", "/assets/apple-touch-icon.png"],
  ["/favicon.ico", "/assets/favicon-32.png"],
]);

export default {
  async fetch(request, env, next) {
    // Pages 传进来的是 () => context.next()；Workers Assets / wrangler dev 则没有 next，回退到 ASSETS
    const serve = typeof next === "function" ? next : () => env.ASSETS.fetch(request);
    const url = new URL(request.url);

    // AirScript 推送：独立 Bearer 鉴权，不经过密码门（服务端到服务端）
    if (url.pathname === "/api/ingest") return handleIngest(request, env);

    // 两个密码：普通用户（SITE_PASSWORD）与管理员（ADMIN_PASSWORD）。
    // 只配管理员也能用，但普通用户就登不进来；一个都不配 = 完全放行（本机开发/不设防部署）。
    const userPw = typeof (env && env.SITE_PASSWORD) === "string" ? env.SITE_PASSWORD : "";
    const adminPw = typeof (env && env.ADMIN_PASSWORD) === "string" ? env.ADMIN_PASSWORD : "";
    /* 本地 Excel 模式没有密码，用管理员密码（没有就用普通密码）签本地会话，防止被伪造。 */
    const localSecret = adminPw || userPw;

    // 没配密码：完全放行，身份按管理员
    if (!userPw && !adminPw) {
      if (url.pathname === "/api/session") return sessionJson({ role: ROLE_ADMIN, admin: true, cloud: true, gate: false, local: false });
      if (url.pathname === "/api/ledger") return serveLedger(request, env);
      if (url.pathname === "/api/audit/acks") return handleAuditAcks(request, env, { role: ROLE_ADMIN });
      if (url.pathname === "/api/audit") return handleAudit(request, env, { role: ROLE_ADMIN });
      if (url.pathname === "/api/focus") return serveFocus(request, env, { role: ROLE_ADMIN });
      return serve();
    }

    // 主动退出：两种 cookie 一起清
    if (url.pathname === "/" && url.searchParams.get("logout") === "1") {
      const h = new Headers();
      h.append("Set-Cookie", `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
      h.append("Set-Cookie", `${LOCAL_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
      h.set("Location", "/");
      h.set("Cache-Control", "no-store");
      return new Response(null, { status: 303, headers: h });
    }

    // 提交密码 / 选择本地 Excel 模式
    if (url.pathname === "/__gate" && request.method === "POST") {
      let given = "";
      let mode = "cloud";
      try {
        const form = await request.formData();
        // 登录页的 input 是 name="password"；p 是早期/脚本用的短名，保留兼容。
        // 注意：这两个名字必须与 loginPage() 里的 input name 保持一致，
        // 曾因为只读 "p" 而表单提交 "password"，导致密码永远判错。
        given = String(form.get("password") ?? form.get("p") ?? "");
        mode = String(form.get("mode") || "cloud");
      } catch {
        given = "";
      }
      // 本地模式：不发密码，只发一张一次性票据（不是 7 天 cookie）。
      // 票据 2 分钟内兑换一次，换来的本地会话 1 小时、不滚动续期；
      // 这样"匿名点一下选择 Excel"最多看到一次页面，不能长期把条款库当免密资源站。
      // 绑了 LEDGER(KV) 时票据真正只能用一次（兑换即删）；没绑时靠 2 分钟短时效兜底。
      if (mode === "local") {
        const nonce = randomNonce();
        const ts = nowSec();
        const ticket = await signLocalTicket(localSecret, ts, nonce);
        if (env && env.LEDGER) {
          try {
            await env.LEDGER.put(LOCAL_TICKET_KEY + nonce, "1", { expirationTtl: LOCAL_TICKET_TTL });
          } catch {
            // KV 写失败就退化成"短时效票据"，不阻断进入
          }
        }
        const h = new Headers();
        h.set("Location", "/?entry=local&t=" + ticket);
        h.set("Cache-Control", "no-store");
        h.set("X-Gate-KV", kvHeader(env)["X-Gate-KV"]);
        return new Response(null, { status: 303, headers: h });
      }
      // 管理员密码优先：同一个密码同时命中两边时按管理员处理
      if (adminPw && (await sameSecret(given, adminPw))) {
        const token = await signToken(adminPw, nowSec(), ROLE_ADMIN);
        return redirectWithCookie("/?entry=cloud", COOKIE, token);
      }
      if (userPw && (await sameSecret(given, userPw))) {
        const token = await signToken(userPw, nowSec(), ROLE_USER);
        return redirectWithCookie("/?entry=cloud", COOKIE, token);
      }
      // 每个 IP 10 分钟最多试错 8 次（可用 env.RATE_LOGIN_MAX 调）；超了直接 429，不再 sleep 400ms 陪跑
      const loginLimit = Number(env.RATE_LOGIN_MAX) || RATE_LOGIN_MAX;
      if (!(await rateHit(env, "login", ipOf(request), loginLimit, RATE_LOGIN_WINDOW))) {
        return loginPage("密码试错次数过多，请 10 分钟后再试。", 429);
      }
      await sleep(400); // 让暴力尝试慢下来（配合上面的计数限流）
      return loginPage("密码错误，请检查大小写与空格。", 401);
    }

    // 本地模式票据兑换：GET /?entry=local&t=… → 换成 1 小时本地会话，并把 t 从地址里去掉。
    // 兑换即失效（绑了 KV 时会删掉票据），所以同一个 t 不能反复用来续命。
    if (url.pathname === "/" && url.searchParams.get("entry") === "local" && url.searchParams.get("t")) {
      const hit = await verifyLocalTicket(url.searchParams.get("t"), localSecret);
      if (!hit || !(await consumeTicket(env, hit.nonce))) {
        return loginPage("本地模式票据已失效，请重新选择工作簿。", 401);
      }
      const token = await signToken(localSecret, nowSec(), ROLE_LOCAL, LOCAL_SCOPE);
      return redirectWithCookie("/?entry=local", LOCAL_COOKIE, token, LOCAL_SESSION_MAX_AGE);
    }

    // 图标与 manifest 免密（PWA 安装器不带 cookie），且不写任何 cookie。
    // 别名必须直接找 ASSETS：Pages 的 next() 只能服务原始 URL，改不了路径。
    if (ASSET_ALIASES.has(url.pathname)) {
      const target = new URL(ASSET_ALIASES.get(url.pathname), url).toString();
      return env.ASSETS.fetch(
        new Request(target, { method: request.method, headers: request.headers }),
      );
    }
    if (PUBLIC_PATHS.has(url.pathname)) {
      return serve();
    }

    // 已登录：按令牌里的角色放行；cookie 超过 6 小时就顺手续期，实现"7 天按最近一次打开滚动"
    const token = readCookie(request.headers.get("Cookie"), COOKIE);
    const hit = token ? await verifyToken(token, { admin: adminPw, user: userPw }) : null;
    if (hit) {
      if (url.pathname === "/api/session") return sessionJson({ role: hit.role, admin: hit.role === ROLE_ADMIN, cloud: true, gate: true, local: false });
      if (url.pathname === "/api/ledger") return serveLedger(request, env);
      if (url.pathname === "/api/audit/acks") return handleAuditAcks(request, env, { role: hit.role });
      if (url.pathname === "/api/audit") return handleAudit(request, env, { role: hit.role });
      if (url.pathname === "/api/focus") return serveFocus(request, env, { role: hit.role });
      const res = await serve();
      if (hit.age <= RENEW_AFTER) return res;
      const fresh = await signToken(hit.role === ROLE_ADMIN ? adminPw : userPw, nowSec(), hit.role);
      const headers = new Headers(res.headers);
      headers.append("Set-Cookie", cookieHeader(fresh, COOKIE_MAX_AGE));
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    }

    // 本地 Excel 模式：页面可以看，云端接口一律拒绝（要密码）。
    // 本地会话 1 小时、不滚动续期：超时后要重新选工作簿，共用机上不会一留一星期。
    const localToken = readCookie(request.headers.get("Cookie"), LOCAL_COOKIE);
    const localHit = localToken
      ? await verifyToken(localToken, { local: localSecret }, LOCAL_SCOPE, LOCAL_SESSION_MAX_AGE)
      : null;
    if (localHit) {
      if (url.pathname === "/api/session") return sessionJson({ role: ROLE_LOCAL, admin: false, cloud: false, gate: true, local: true });
      if (url.pathname === "/api/ledger" || url.pathname === "/api/audit" || url.pathname === "/api/audit/acks" || url.pathname === "/api/focus") {
        return new Response(JSON.stringify({ ok: false, error: "cloud_locked" }), {
          status: 401,
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
        });
      }
      return serve();
    }

    // 未登录：接口返回 JSON，其余一律给登录页（不泄露任何资源）
    if (url.pathname.indexOf("/api/") === 0) {
      return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
    return loginPage("", 401);
  },
};

/* ---------------- 工具 ---------------- */

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

/* ---------- 限流 ----------
 * 固定窗口计数：绑了 KV 就存 KV（跨 isolate 也生效），没绑退化成模块内存 Map
 * （只在同一个 isolate 内有效，重启即清零）。KV 故障时放行——限流不能变成单点故障。 */
function ipOf(request) {
  return (request.headers.get("CF-Connecting-IP") || "").trim() || "local";
}

async function rateHit(env, bucket, ip, limit, windowSec) {
  const win = Math.floor(Date.now() / 1000 / windowSec);
  const key = "rate:" + bucket + ":" + ip + ":" + win;
  let n = 0;
  if (env && env.LEDGER) {
    try {
      n = Number(await env.LEDGER.get(key)) || 0;
      await env.LEDGER.put(key, String(n + 1), { expirationTtl: windowSec * 2 });
    } catch (e) {
      n = 0;
    }
  } else {
    if (rateMemo.size > 4000) rateMemo.clear();
    n = rateMemo.get(key) || 0;
    rateMemo.set(key, n + 1);
  }
  return n + 1 <= limit;
}

/* 部署形态提示：绑了 KV 才是完整形态（限流跨实例、票据真一次性）。
   这里把状态用响应头告诉前端，数据源页据此显示降级提示。 */
function kvHeader(env) {
  return { "X-Gate-KV": env && env.LEDGER ? "1" : "0" };
}

async function serveLedger(request, env) {
  const limit = Number(env.RATE_LEDGER_MAX) || RATE_LEDGER_MAX;
  if (!(await rateHit(env, "ledger", ipOf(request), limit, RATE_LEDGER_WINDOW))) {
    return new Response(JSON.stringify({ ok: false, error: "rate_limited" }), {
      status: 429,
      headers: Object.assign({
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Retry-After": String(RATE_LEDGER_WINDOW),
      }, kvHeader(env)),
    });
  }
  const res = await handleLedger(request, env);
  try { res.headers.set("X-Gate-KV", kvHeader(env)["X-Gate-KV"]); } catch {}
  return res;
}

async function serveFocus(request, env, ctx) {
  const limit = Number(env.RATE_FOCUS_MAX) || RATE_FOCUS_MAX;
  if (!(await rateHit(env, "focus", ipOf(request), limit, RATE_FOCUS_WINDOW))) {
    return new Response(JSON.stringify({ ok: false, error: "rate_limited" }), {
      status: 429,
      headers: Object.assign({
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "Retry-After": String(RATE_FOCUS_WINDOW),
      }, kvHeader(env)),
    });
  }
  const res = await handleFocus(request, env, ctx);
  try { res.headers.set("X-Gate-KV", kvHeader(env)["X-Gate-KV"]); } catch {}
  return res;
}

/* 当前身份：前端据此决定显示管理员按钮还是普通按钮（不单独暴露密码是否配置） */
function sessionJson(body) {
  return new Response(JSON.stringify(Object.assign({ ok: true }, body)), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/* 测试用：清空内存限流计数 */
export function __resetRate() {
  rateMemo.clear();
}

function cookieHeader(token, maxAge, name) {
  return `${name || COOKIE}=${token}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

function redirectWithCookie(location, name, token, maxAge) {
  const h = new Headers();
  h.set("Location", location);
  h.append("Set-Cookie", cookieHeader(token, maxAge || COOKIE_MAX_AGE, name));
  h.set("Cache-Control", "no-store");
  return new Response(null, { status: 303, headers: h });
}

/* ---------- 本地模式的一次性票据 ----------
 * 票据 = 时间戳 + 随机串 + HMAC(密码, "scope|随机串"|时间戳)，
 * 只用于把“选 Excel”那一下换成一次短会话；它不写进 cookie、不写进 localStorage，
 * 2 分钟不兑换就作废。绑了 KV 时随机串同时落一份，兑换即删，做到真正一次性。
 */
function ticketScope(nonce) {
  return "szx-local-ticket|" + nonce;
}

function randomNonce() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return b64url(bytes);
}

async function verifyLocalTicket(ticket, password) {
  const parts = String(ticket || "").split(".");
  if (parts.length !== 3) return null;
  const raw = parts[0];
  const nonce = parts[1];
  const sig = parts[2];
  if (!/^\d{10}$/.test(raw) || !/^[\w-]{8,40}$/.test(nonce)) return null;
  const ts = Number(raw);
  const age = nowSec() - ts;
  if (age < -60 || age > LOCAL_TICKET_TTL) return null;
  if (!(await sameSecret(sig, await sign(password, ts, ticketScope(nonce), ROLE_LOCAL)))) return null;
  return { ts, age, nonce };
}

async function consumeTicket(env, nonce) {
  if (!env || !env.LEDGER) return true; // 没绑 KV：靠 2 分钟短时效兜底
  try {
    const seen = await env.LEDGER.get(LOCAL_TICKET_KEY + nonce);
    if (!seen) return false;
    await env.LEDGER.delete(LOCAL_TICKET_KEY + nonce);
    return true;
  } catch {
    return true; // KV 故障不阻断进入，仍受 2 分钟时效限制
  }
}

/**
 * 令牌 = 签发时间戳 + 角色 + HMAC(密码, "SCOPE|角色|时间戳")
 * 带角色才能区分管理员/普通：管理员令牌用管理员密码签，普通令牌用普通密码签，
 * 伪造角色拿不到对应密码的 HMAC，所以改角色等于重签。
 * 带上时间戳才能算"距上次打开多久"：7 天内有效，超过就要求重输；
 * 每次有效期过半（6 小时）再访问时换发新令牌，把 7 天重新开始算。
 */
export async function signToken(password, ts, role, scope) {
  const r = role || ROLE_USER;
  return ts + "." + r + "." + (await sign(password, ts, scope || SCOPE, r));
}

/* 本地模式一次性票据：ts.nonce.sig，sig = HMAC(密码, "szx-local-ticket|nonce"|local|ts) */
export async function signLocalTicket(password, ts, nonce) {
  return ts + "." + nonce + "." + (await sign(password, ts, ticketScope(nonce), ROLE_LOCAL));
}

/* 校验密码门 cookie：secrets 形如 { admin: 密码, user: 密码 }；角色从令牌里读，再用对应密码验签。 */
async function verifyToken(token, secrets, scope, maxAge) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  const raw = parts[0], role = parts[1], sig = parts[2];
  if (!/^\d{10}$/.test(raw)) return null;
  const secret = secrets && Object.prototype.hasOwnProperty.call(secrets, role) ? secrets[role] : "";
  if (!secret) return null;
  const ts = Number(raw);
  if (!(await sameSecret(sig, await sign(secret, ts, scope || SCOPE, role)))) return null;
  const age = nowSec() - ts;
  if (age < -60) return null;              // 未来时间戳（时钟被改）不认
  if (age > (maxAge || COOKIE_MAX_AGE)) return null; // 超过有效期没打开
  return { ts, age, role };
}

async function sign(password, ts, scope, role) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(scope + "|" + role + "|" + ts));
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
<meta name="theme-color" content="#001B59">
<meta name="robots" content="noindex,nofollow">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/assets/favicon-32.png?v=20261209f" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png?v=20261209f" sizes="180x180">
<meta name="apple-mobile-web-app-title" content="飞行技术台账">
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
  .pl{fill:#EAF2FF}

  /* 登录卡 */
  .box{position:relative;z-index:1;width:min(100%,372px);padding:30px 28px 24px;border-radius:18px;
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

  /* 两种进入方式 */
  .way{margin-bottom:14px}
  .way-h{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:700}
  .way-d{color:var(--muted);font-size:11.5px;margin:3px 0 9px;line-height:1.6}
  .tag2{font-size:10.5px;font-weight:700;padding:1px 7px;border-radius:99px;letter-spacing:.03em}
  .tag2.cloud{background:rgba(78,134,200,.22);color:#9CC4F0;border:1px solid rgba(78,134,200,.5)}
  .tag2.local{background:rgba(63,160,120,.18);color:#8BD8B4;border:1px solid rgba(63,160,120,.45)}
  .dotc{width:7px;height:7px;border-radius:50%}
  .dotc.cloud{background:#4E86C8;box-shadow:0 0 8px rgba(78,134,200,.9)}
  .dotc.local{background:#3FA078;box-shadow:0 0 8px rgba(63,160,120,.85)}
  .or{display:flex;align-items:center;gap:10px;color:#5C718C;font-size:11px;margin:2px 0 14px}
  .or::before,.or::after{content:"";height:1px;flex:1;background:rgba(255,255,255,.1)}
  .lo-drop{border:1.5px dashed rgba(255,255,255,.2);border-radius:11px;padding:14px;text-align:center;
    font-size:12.5px;color:#B9CAE2;cursor:pointer;transition:.15s;background:#071326}
  .lo-drop:hover{border-color:#3FA078;color:#EAF0FA;background:#08192E}
  .lo-state{margin-top:8px;font-size:11.5px;color:var(--muted);min-height:16px}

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

  <!-- 机头：按 icon-icons.com「plane」#50070 的剪影矢量化后的自绘 SVG path（无位图、无外部请求） -->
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
          <path class="pl" transform="rotate(90) scale(1.22)" d="M-0.16 -12.00L0.18 -11.99L0.50 -11.68L0.90 -10.88L1.21 -9.75L1.31 -7.82L1.41 -7.74L1.41 -4.71L1.51 -4.63L1.61 -2.38L2.89 -1.55L3.13 -1.26L3.60 -1.05L4.24 -0.46L4.70 -0.24L4.94 0.04L5.40 0.26L5.64 0.55L6.11 0.76L6.35 1.05L6.81 1.26L7.05 1.55L7.51 1.76L7.75 2.05L8.22 2.27L8.45 2.55L10.02 3.57L10.26 3.86L10.73 4.07L11.04 4.39L11.25 4.91L11.25 5.64L11.08 5.67L4.58 3.16L4.15 3.16L4.08 3.06L3.65 3.06L1.57 2.56L1.32 2.67L1.21 6.84L1.10 6.92L1.00 8.15L2.13 8.98L3.60 9.80L3.91 10.11L4.00 11.29L1.67 10.69L1.24 10.69L0.77 10.49L0.51 10.61L0.06 12.00L-0.09 11.98L-0.21 11.42L-0.64 10.49L-4.01 11.28L-3.91 10.01L-2.93 9.48L-2.19 8.89L-1.83 8.78L-1.00 8.15L-1.10 7.02L-1.21 6.94L-1.21 5.61L-1.31 5.54L-1.21 5.44L-1.31 5.33L-1.31 2.70L-1.53 2.57L-3.15 2.96L-3.58 2.96L-3.65 3.06L-4.08 3.06L-4.15 3.16L-4.58 3.16L-6.01 3.67L-6.24 3.86L-6.81 3.97L-7.05 4.16L-7.61 4.27L-7.85 4.46L-8.42 4.58L-9.16 4.96L-9.72 5.08L-9.96 5.27L-10.53 5.38L-10.76 5.57L-11.25 5.64L-11.25 4.81L-11.14 4.49L-10.73 4.07L-10.26 3.86L-10.02 3.57L-8.86 2.86L-8.22 2.27L-7.75 2.05L-7.51 1.76L-7.05 1.55L-6.81 1.26L-6.35 1.05L-6.11 0.76L-5.64 0.55L-5.40 0.26L-4.94 0.04L-4.70 -0.24L-4.24 -0.46L-3.60 -1.05L-3.13 -1.26L-2.89 -1.55L-1.61 -2.38L-1.51 -4.73L-1.41 -4.81L-1.31 -9.15L-0.80 -11.08L-0.50 -11.68L-0.18 -11.99Z"/>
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
          <path class="pl" transform="rotate(90) scale(1.22)" d="M-0.16 -12.00L0.18 -11.99L0.50 -11.68L0.90 -10.88L1.21 -9.75L1.31 -7.82L1.41 -7.74L1.41 -4.71L1.51 -4.63L1.61 -2.38L2.89 -1.55L3.13 -1.26L3.60 -1.05L4.24 -0.46L4.70 -0.24L4.94 0.04L5.40 0.26L5.64 0.55L6.11 0.76L6.35 1.05L6.81 1.26L7.05 1.55L7.51 1.76L7.75 2.05L8.22 2.27L8.45 2.55L10.02 3.57L10.26 3.86L10.73 4.07L11.04 4.39L11.25 4.91L11.25 5.64L11.08 5.67L4.58 3.16L4.15 3.16L4.08 3.06L3.65 3.06L1.57 2.56L1.32 2.67L1.21 6.84L1.10 6.92L1.00 8.15L2.13 8.98L3.60 9.80L3.91 10.11L4.00 11.29L1.67 10.69L1.24 10.69L0.77 10.49L0.51 10.61L0.06 12.00L-0.09 11.98L-0.21 11.42L-0.64 10.49L-4.01 11.28L-3.91 10.01L-2.93 9.48L-2.19 8.89L-1.83 8.78L-1.00 8.15L-1.10 7.02L-1.21 6.94L-1.21 5.61L-1.31 5.54L-1.21 5.44L-1.31 5.33L-1.31 2.70L-1.53 2.57L-3.15 2.96L-3.58 2.96L-3.65 3.06L-4.08 3.06L-4.15 3.16L-4.58 3.16L-6.01 3.67L-6.24 3.86L-6.81 3.97L-7.05 4.16L-7.61 4.27L-7.85 4.46L-8.42 4.58L-9.16 4.96L-9.72 5.08L-9.96 5.27L-10.53 5.38L-10.76 5.57L-11.25 5.64L-11.25 4.81L-11.14 4.49L-10.73 4.07L-10.26 3.86L-10.02 3.57L-8.86 2.86L-8.22 2.27L-7.75 2.05L-7.51 1.76L-7.05 1.55L-6.81 1.26L-6.35 1.05L-6.11 0.76L-5.64 0.55L-5.40 0.26L-4.94 0.04L-4.70 -0.24L-4.24 -0.46L-3.60 -1.05L-3.13 -1.26L-2.89 -1.55L-1.61 -2.38L-1.51 -4.73L-1.41 -4.81L-1.31 -9.15L-0.80 -11.08L-0.50 -11.68L-0.18 -11.99Z"/>
          <animateMotion dur="34s" begin="9s" repeatCount="indefinite" rotate="auto" path="M13 0 L1713 0"/>
        </g>
      </g>
    </g>

  </svg>
</div>

<main class="box">
  <h1>飞行技术台账</h1>
  <p class="sub">飞行员资质台账 · 内部使用</p>
  ${message ? '<div class="err">' + escapeHtml(message) + "</div>" : ""}

  <div class="way">
    <div class="way-h"><span class="dotc cloud"></span>密码登录 <span class="tag2 cloud">云端</span></div>
    <div class="way-d">读取 WPS 多维表格的云端快照。</div>
    <form method="post" action="/__gate">
      <input id="pw" name="password" type="password" autocomplete="current-password" autofocus required placeholder="访问密码">
      <button type="submit">登录云端</button>
    </form>
  </div>

  <div class="or"><span>或</span></div>

  <div class="way">
    <div class="way-h"><span class="dotc local"></span>本地 Excel <span class="tag2 local">本地</span></div>
    <div class="way-d">在本机解析整份工作簿，不上传；不读取云端数据。</div>
    <div class="lo-drop" id="loDrop">选择 Excel 工作簿（.xlsx）</div>
    <div class="lo-state" id="loState"></div>
    <input type="file" id="loFile" accept=".xlsx" style="display:none">
  </div>

  <p class="foot">登录后 <b>7 天</b>内免密（按最近打开时间续期）。本地模式仅在本机解析，云端接口仍需密码。</p>

  <script>
  (function () {
    var drop = document.getElementById("loDrop");
    var input = document.getElementById("loFile");
    var state = document.getElementById("loState");
    function say(t) { state.textContent = t || ""; }
    function go(f) {
      if (!/\.xlsx$/i.test(f.name)) { say("请选择 .xlsx 工作簿（多维表格导出的整份工作簿）"); return; }
      if (f.size > 60 * 1024 * 1024) { say("文件超过 60MB，请确认导出的是整份工作簿"); return; }
      say("正在暂存 " + f.name + "…");
      var req;
      try { req = indexedDB.open("szx-pending", 1); } catch (e) { say("当前浏览器不支持暂存，请使用 Chrome 或 Edge"); return; }
      req.onupgradeneeded = function () { req.result.createObjectStore("files"); };
      req.onerror = function () { say("浏览器无法暂存文件，请使用 Chrome 或 Edge"); };
      req.onsuccess = function () {
        var db = req.result;
        var tx = db.transaction("files", "readwrite");
        tx.objectStore("files").put(f, "pending");
        tx.oncomplete = function () {
          db.close();
          // 用表单直接跳转，让浏览器跟着 303 走：服务器把一次性票据放进跳转地址，
          // fetch 的 redirect:"manual" 拿不到 Location，只能让浏览器自己跳。
          say("正在进入…");
          var form = document.createElement("form");
          form.method = "post";
          form.action = "/__gate";
          form.style.display = "none";
          var hidden = document.createElement("input");
          hidden.type = "hidden";
          hidden.name = "mode";
          hidden.value = "local";
          form.appendChild(hidden);
          document.body.appendChild(form);
          form.submit();
        };
        tx.onerror = function () { say("暂存失败，请重试或更换浏览器"); };
      };
    }
    drop.onclick = function () { input.click(); };
    input.onchange = function () { if (input.files && input.files[0]) go(input.files[0]); };
  })();
  </script>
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

