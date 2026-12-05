/* A320 训练大纲知识库页（P24）
   按 PDF 页检索，只读；训练大纲是训练参考，不冒充《飞行技术管理手册》条款。 */
(function (root) {
  "use strict";
  const U = root.SZUI;
  const KB = root.SZTrainingKB;
  const TU = root.SZTrainingUtil;
  const S = { q: "", ch: "" };

  function esc(v) { return U.esc(v === null || v === undefined ? "" : String(v)); }
  function pageText(p) { return String(p && p.text || ""); }

  function paintList(box, count) {
    const q = S.q.trim();
    const ch = S.ch;
    if (!q) {
      box.innerHTML = '<div class="empty">输入关键词检索全文，或点上方章节直接定位。训练大纲共 ' +
        (KB.pages || []).length + ' 页。</div>';
      count.textContent = "共 " + (KB.chapters || []).length + " 章";
      return;
    }
    const rows = TU.search(q, { ch: ch, limit: 60 });
    count.textContent = "命中 " + rows.length + " 页";
    box.innerHTML = rows.length ? rows.map(function (r) {
      const t = pageText(r);
      const first = q.toLowerCase().split(/\s+/)[0] || "";
      const i = t.toLowerCase().indexOf(first);
      const from = Math.max(0, i - 50);
      const cut = (from ? "…" : "") + t.slice(from, from + 300) + (t.length > from + 300 ? "…" : "");
      return '<div class="trrow" data-p="' + r.page + '">' +
        '<div class="trp">p.' + r.page + '</div>' +
        '<div class="trc"><b>' + esc(r.chTitle || "未分章") + '</b>' +
        '<div class="mini gray">' + esc(cut) + '</div></div>' +
        '<div class="trgo">查看</div></div>';
    }).join("") : '<div class="empty">没有匹配页，换个关键词或清除章节。</div>';
  }

  function render(wrap, ctx) {
    if (!KB || !KB.pages) {
      wrap.innerHTML = '<div class="empty">训练大纲知识库未加载（training-kb.js）。</div>';
      return;
    }
    const params = (ctx && ctx.params) || {};
    S.q = params.q ? String(params.q) : "";
    S.ch = params.ch ? String(params.ch) : "";

    const head = U.el("div", "pghead");
    const ht = U.el("div");
    ht.appendChild(U.el("h2", null, "A320 训练大纲"));
    ht.appendChild(U.el("p", "sub", "CSN-FLT-01-02 版本 " + (KB.meta.version || "") +
      " · " + KB.pages.length + " 页 · 只读检索，按页引用；训练大纲用于训练要求，不替代手册条款。"));
    head.appendChild(ht);
    wrap.appendChild(head);

    const kp = U.el("div", "kpis");
    kp.appendChild(U.kpi({ label: "页数", value: KB.pages.length, sub: "按 PDF 页切分" }));
    kp.appendChild(U.kpi({ label: "章节", value: (KB.chapters || []).length, sub: "按训练提纲分章" }));
    kp.appendChild(U.kpi({ label: "规则引用", value: (TU.list() || []).length, sub: "已写入规则的训练参考" }));
    wrap.appendChild(kp);

    /* 章节索引 */
    const cc = U.card({ title: "章节索引", hint: "点章节查看起始页，再向下检索该章" });
    const grid = U.el("div", "dirgrid");
    (KB.chapters || []).forEach(function (c) {
      const b = U.el("button", "dircard tchap" + (String(S.ch) === String(c.n) ? " on" : ""));
      b.innerHTML = '<div class="dmeta"><span class="code">' + esc(c.n) + '</span>' +
        '<span class="mini gray">p.' + c.page + '</span></div>' +
        '<b>' + esc(c.title) + '</b>';
      b.onclick = function () {
        S.ch = String(S.ch) === String(c.n) ? "" : String(c.n);
        S.q = "";
        wrap.querySelectorAll(".tchap").forEach(function (x) { x.classList.remove("on"); });
        if (S.ch) b.classList.add("on");
        paintList(box, cnt);
      };
      grid.appendChild(b);
    });
    (cc.querySelector(".body") || cc).appendChild(grid);
    wrap.appendChild(cc);

    /* 全文检索 */
    const sc = U.el("section", "card");
    const sh = U.el("header");
    sh.appendChild(U.el("h3", null, "全文检索"));
    const cnt = U.el("span", "hint", "");
    sh.appendChild(cnt);
    sc.appendChild(sh);

    const bar = U.el("div", "filters");
    const inp = U.el("input");
    inp.type = "search";
    inp.placeholder = "搜训练要求：危险品 / 复训 / 应急 / 熟练检查 / 2700";
    inp.value = S.q;
    const sel = U.el("select");
    sel.innerHTML = '<option value="">全部章节</option>' + (KB.chapters || []).map(function (c) {
      return '<option value="' + c.n + '"' + (String(S.ch) === String(c.n) ? " selected" : "") + '>' +
        c.n + " " + esc(c.title) + '</option>';
    }).join("");
    const clr = U.el("button", "btn ghost", "清除");
    bar.appendChild(inp); bar.appendChild(sel); bar.appendChild(clr);
    sc.appendChild(bar);

    const box = U.el("div", "trlist");
    sc.appendChild(box);
    sc.appendChild(U.el("div", "mini gray", "提示：引用时写“训练大纲 第 N 页”，不要改写成手册条款；手册依据仍以手册页为准。"));
    wrap.appendChild(sc);

    function refresh() {
      S.q = inp.value;
      S.ch = sel.value;
      paintList(box, cnt);
    }
    inp.oninput = refresh;
    sel.onchange = refresh;
    clr.onclick = function () { inp.value = ""; sel.value = ""; S.q = ""; S.ch = ""; refresh(); };
    box.onclick = function (e) {
      const row = e.target.closest(".trrow");
      if (!row) return;
      const p = Number(row.getAttribute("data-p"));
      const rec = (KB.pages || []).filter(function (x) { return x.p === p; })[0];
      if (!rec) return;
      U.openDrawer({
        title: "训练大纲 · 第 " + p + " 页",
        sub: (rec.ch ? rec.ch + " " : "") + (rec.ct || ""),
        sections: [{ h: "原文", text: pageText(rec) }]
      });
    };
    paintList(box, cnt);
  }

  root.SZTrainingView = { render: render };
})(typeof globalThis !== "undefined" ? globalThis : this);
