/* 投屏模式（P6）：同一个 URL 加 ?tv=1，驾驶舱 → 预警中心 → 副驾驶通道 自动轮播。
   默认 20 秒一屏，可用 &cycle=8 改（5–120 秒）。
   控制：空格暂停/继续，← → 手动切屏，Esc 退出；切到后台或打开抽屉时自动暂停计时。 */
(function (root) {
  "use strict";
  const SCENES = [
    { k: "overview", t: "预警概览", s: "在册人员 · 训练节点 · 本月到期" },
    { k: "alerts", t: "预警中心", s: "红 / 橙 / 黄 / 灰 四级清单" },
    { k: "fo", t: "副驾驶晋升", s: "通道进度 · 阶段看板 · 缺口" }
  ];
  const DEFAULT_MS = 20000;

  let ms = DEFAULT_MS;
  let idx = 0;
  let acc = 0;
  let last = 0;
  let raf = 0;
  let paused = false;
  let bar = null, prog = null, lbl = null, sub = null, cnt = null, pauseBtn = null;
  const dots = [];

  function enabled() { return /[?&]tv=1/.test(location.search); }
  function sceneOfHash() {
    const k = (location.hash || "").replace(/^#\/?/, "").split("?")[0];
    return SCENES.map(function (s) { return s.k; }).indexOf(k);
  }
  function cycleMs() {
    const m = /[?&]cycle=(\d+)/.exec(location.search);
    if (!m) return DEFAULT_MS;
    return Math.min(120, Math.max(5, parseInt(m[1], 10))) * 1000;
  }

  function render() {
    if (lbl) lbl.textContent = SCENES[idx].t;
    if (sub) sub.textContent = SCENES[idx].s;
    dots.forEach(function (d, i) { d.classList.toggle("on", i === idx); });
  }

  function go(i) {
    idx = (i + SCENES.length) % SCENES.length;
    acc = 0;
    last = 0;
    const target = "#/" + SCENES[idx].k;
    if (location.hash !== target) location.hash = target;
    render();
    start();
  }

  function frame(now) {
    if (!last) last = now;
    const dt = now - last;
    last = now;
    const busy = paused || document.hidden || !!document.querySelector(".drawer.on");
    if (!busy) acc += dt;
    const ratio = Math.min(1, acc / ms);
    if (prog) prog.style.width = (ratio * 100).toFixed(2) + "%";
    if (cnt) cnt.textContent = Math.max(0, Math.ceil((ms - acc) / 1000)) + "s";
    if (acc >= ms) { go(idx + 1); return; }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf) cancelAnimationFrame(raf);
    last = 0;
    raf = requestAnimationFrame(frame);
  }

  function setPaused(v) {
    paused = v;
    if (pauseBtn) pauseBtn.textContent = paused ? "继续" : "暂停";
    if (bar) bar.classList.toggle("paused", paused);
    if (!paused) last = 0;
  }

  function exit() {
    location.href = location.pathname + (location.hash || "#/overview");
  }

  function build() {
    document.body.classList.add("tv");
    bar = document.createElement("div");
    bar.className = "tvbar";
    bar.innerHTML =
      '<div class="tvscene"><b></b><span></span></div>' +
      '<div class="tvdots"></div>' +
      '<div class="tvright"><span class="tvcnt"></span>' +
      '<button class="tvbtn" type="button" data-a="pause">暂停</button>' +
      '<button class="tvbtn" type="button" data-a="exit">退出投屏</button></div>';
    document.body.appendChild(bar);
    prog = document.createElement("div");
    prog.className = "tvprog";
    prog.innerHTML = "<i></i>";
    document.body.appendChild(prog);
    prog = prog.firstChild;
    lbl = bar.querySelector(".tvscene b");
    sub = bar.querySelector(".tvscene span");
    cnt = bar.querySelector(".tvcnt");
    pauseBtn = bar.querySelector('[data-a="pause"]');
    const dstrip = bar.querySelector(".tvdots");
    SCENES.forEach(function (s, i) {
      const d = document.createElement("button");
      d.type = "button";
      d.className = "tvdot" + (i === 0 ? " on" : "");
      d.title = s.t;
      d.onclick = function () { go(i); };
      dstrip.appendChild(d);
      dots.push(d);
    });
    pauseBtn.onclick = function () { setPaused(!paused); };
    bar.querySelector('[data-a="exit"]').onclick = exit;
  }

  function onKeys(e) {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === " " || e.code === "Space") { e.preventDefault(); setPaused(!paused); }
    else if (e.key === "ArrowRight") { e.preventDefault(); go(idx + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(idx - 1); }
    else if (e.key === "Escape") {
      /* 抽屉开着时 Esc 先关抽屉（app2 已处理），不退出投屏 */
      if (document.querySelector(".drawer.on")) return;
      exit();
    }
  }

  function boot() {
    if (!enabled()) return;
    ms = cycleMs();
    build();
    /* 进入时若 hash 已是三屏之一，从它开始；否则从概览开始 */
    const i = sceneOfHash();
    idx = i >= 0 ? i : 0;
    if (location.hash !== "#/" + SCENES[idx].k) location.hash = "#/" + SCENES[idx].k;
    render();
    start();
    document.addEventListener("keydown", onKeys);
    window.addEventListener("hashchange", function () {
      const j = sceneOfHash();
      if (j >= 0 && j !== idx) { idx = j; acc = 0; last = 0; render(); start(); }
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) last = 0; });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else setTimeout(boot, 0);
})(typeof globalThis !== "undefined" ? globalThis : this);
