/* 阶段与要求看板：一条横向阶段轴，每个阶段下挂本阶段专有要求。
   供“晋升路径”页复用；只负责展示与选择，不读写页面筛选状态。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  function esc(v) { return U.esc(v === null || v === undefined ? "" : String(v)); }

  function render(wrap, opts) {
    opts = opts || {};
    const CY = opts.CY || root.SZCycle;
    const reqs = (CY && CY.REQS) || [];
    const stages = (CY && CY.STAGES) || [];
    const catsAll = (CY && CY.CATS) || [];
    const onPick = typeof opts.onPick === "function" ? opts.onPick : function () {};
    let cur = opts.stage || "all";

    const card = U.el("section", "card");
    const fh = U.el("header");
    fh.appendChild(U.el("h3", null, "阶段与要求"));
    fh.appendChild(U.el("span", "hint", "卡片只列本阶段专有项，通用要求单独计数；共 " + stages.length + " 个阶段，横向滚动查看"));
    fh.appendChild(U.el("span", "sp"));
    const nav = U.el("div", "axisnav");
    const prevBtn = U.el("button", "btn tiny icon", "\u2039");
    prevBtn.type = "button";
    prevBtn.setAttribute("aria-label", "向左查看上一组阶段");
    const nextBtn = U.el("button", "btn tiny icon", "\u203a");
    nextBtn.type = "button";
    nextBtn.setAttribute("aria-label", "向右查看下一组阶段");
    nav.appendChild(prevBtn);
    nav.appendChild(nextBtn);
    fh.appendChild(nav);
    const allBtn = U.el("button", "btn tiny", "全部阶段");
    allBtn.type = "button";
    allBtn.onclick = function () { choose("all"); };
    fh.appendChild(allBtn);
    card.appendChild(fh);

    const axisBody = U.el("div", "body axiswrap");
    const axis = U.el("div", "axis");
    axis.appendChild(U.el("i", "axisrail"));
    const common = reqs.filter(function (r) { return r.stage === "*"; });
    const stgEls = [];
    stages.forEach(function (s) {
      const own = reqs.filter(function (r) { return r.stage === s.key; });
      const stg = U.el("div", "stg" + (cur === s.key ? " on" : ""));
      const cap = U.el("button", "cap", "<b>" + esc(s.short) + "</b><span>" + esc(s.label) + "</span>");
      cap.type = "button";
      cap.title = s.label + "：" + own.length + " 项本阶段要求";
      cap.onclick = function () { choose(s.key); };
      stg.appendChild(cap);
      const sc = U.el("div", "scard");
      const cats = catsAll.map(function (c) {
        const n = own.filter(function (r) { return r.cat === c; }).length;
        return n ? "<i>" + esc(c) + " <b>" + n + "</b></i>" : "";
      }).join("");
      sc.innerHTML = '<div class="cnt"><b>' + own.length + '</b> 项本阶段<span class="cm">通用 ' + common.length + " 项</span></div>" +
        (cats ? '<div class="cats">' + cats + "</div>" : "");
      const list = U.el("ul");
      own.slice(0, 4).forEach(function (r) {
        list.appendChild(U.el("li", null, '<span class="k">' + esc(r.cat) + '</span>' +
          '<span class="v" title="' + esc(r.label + "：" + r.value) + '">' + esc(r.label) + "</span>"));
      });
      sc.appendChild(list);
      const more = U.el("button", "more", own.length > 4 ? "查看全部 " + own.length + " 项" : "查看本阶段要求");
      more.type = "button";
      more.onclick = function () { choose(s.key); };
      sc.appendChild(more);
      stg.appendChild(sc);
      stgEls.push({ k: s.key, el: stg });
      axis.appendChild(stg);
    });
    axisBody.appendChild(axis);
    const axisFrame = U.el("div", "axisframe");
    axisFrame.appendChild(axisBody);
    card.appendChild(axisFrame);
    wrap.appendChild(card);

    const step = function () { return Math.max(260, Math.round(axisBody.clientWidth * 0.72)); };
    prevBtn.onclick = function () { axisBody.scrollBy({ left: -step(), behavior: "smooth" }); };
    nextBtn.onclick = function () { axisBody.scrollBy({ left: step(), behavior: "smooth" }); };
    function syncAxis() {
      const max = axisBody.scrollWidth - axisBody.clientWidth;
      const x = axisBody.scrollLeft;
      const canLeft = x > 2;
      const canRight = x < max - 2;
      axisFrame.classList.toggle("can-left", canLeft);
      axisFrame.classList.toggle("can-right", canRight);
      prevBtn.disabled = !canLeft;
      nextBtn.disabled = !canRight;
      nav.style.display = max > 2 ? "" : "none";
    }
    axisBody.addEventListener("scroll", syncAxis, { passive: true });
    window.addEventListener("resize", syncAxis);
    axisBody.addEventListener("wheel", function (e) {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = axisBody.scrollWidth - axisBody.clientWidth;
      if (max <= 1) return;
      const atStart = axisBody.scrollLeft <= 0;
      const atEnd = axisBody.scrollLeft >= max - 1;
      if ((e.deltaY < 0 && atStart) || (e.deltaY > 0 && atEnd)) return;
      axisBody.scrollLeft += e.deltaY;
      e.preventDefault();
    }, { passive: false });
    axisBody.setAttribute("tabindex", "0");
    axisBody.setAttribute("role", "group");
    axisBody.setAttribute("aria-label", "阶段与要求，可用左右方向键横向浏览");
    axisBody.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { axisBody.scrollBy({ left: step(), behavior: "smooth" }); e.preventDefault(); }
      if (e.key === "ArrowLeft") { axisBody.scrollBy({ left: -step(), behavior: "smooth" }); e.preventDefault(); }
    });
    syncAxis();
    requestAnimationFrame(syncAxis);

    function highlight(k) {
      cur = k || "all";
      stgEls.forEach(function (x) { x.el.classList.toggle("on", x.k === cur); });
    }
    function setStage(k) {
      highlight(k);
      onPick(cur);
    }
    function choose(k) {
      setStage(k === "all" || k === cur ? "all" : k);
    }

    return { el: card, highlight: highlight, setStage: setStage };
  }

  root.SZStageBoard = { render: render };
})(typeof window !== "undefined" ? window : this);
