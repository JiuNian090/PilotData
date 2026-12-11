/* 发群提醒卡片：把审班结果压成一屏，手机截图/保存图片即可发到群里。
   纯 canvas 绘制，无第三方依赖；文字版供直接粘贴到微信。 */
(function (g) {
  "use strict";
  var FONT = '"Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
  var CAP = 12;

  function clip(s, n) {
    s = String(s == null ? "" : s).replace(/\s+/g, " ").trim();
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  }

  /* 按像素宽度裁剪，避免文字冲出卡片 */
  function fit(ctx, s, maxW) {
    s = String(s == null ? "" : s).replace(/\s+/g, " ").trim();
    if (ctx.measureText(s).width <= maxW) return s;
    var lo = 0, hi = s.length;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (ctx.measureText(s.slice(0, mid) + "…").width <= maxW) lo = mid; else hi = mid - 1;
    }
    return lo > 0 ? s.slice(0, lo) + "…" : "";
  }

  /* 文字版：直接粘到群里。分组格式优先（@人 → 【标题】→ 正文），没有分组时退回表格。 */
  function textLines(d) {
    var out = [];
    if (d.groups && d.groups.length) {
      d.groups.forEach(function (g, i) {
        if (i) out.push("");
        var nums = (g.names || []).filter(Boolean);
        if (nums.length) out.push(nums.map(function (n) { return "@" + n; }).join(" "));
        out.push("【" + g.title + "】");
        (g.body || []).forEach(function (b) { out.push(b); });
      });
      return out;
    }
    out.push("【审班提示】" + d.date + (d.weekday ? " " + d.weekday : "") + " · " + d.scope);
    out.push(d.flights + " 班 · 待处理 " + d.pending + " · 重点人员 " + d.focus + " 人");
    if (d.focusNames && d.focusNames.length) out.push("重点人员：" + d.focusNames.join("、"));
    if (d.rows && d.rows.length) {
      out.push("需注意：");
      d.rows.forEach(function (r, i) {
        out.push((i + 1) + ". " + r.dep + " " + r.fno + (r.route ? " " + r.route : ""));
        out.push("   " + r.crew + (r.reason ? "｜" + r.reason : ""));
      });
      if (d.more) out.push("…另有 " + d.more + " 班，详见页面");
    } else {
      out.push("今日暂无需特别注意的航班。");
    }
    if (d.footer) out.push(d.footer);
    return out;
  }

  function text(d) { return textLines(d).join("\n"); }

  /* 圆角矩形 */
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, h / 2, w / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function canvas(d, scale) {
    scale = scale || 2;
    var W = 1080, pad = 56;
    var title = 46, sub = 28, stat = 34, rowL = 33, rowS = 27, foot = 24;
    var gapTitle = 64, gapStats = 26, gapRow = 22;
    var h = 0;
    var rows = d.rows || [];
    h += pad + title + 12 + sub + 24;
    h += 92 + gapStats; /* 统计条 */
    if (d.focusNames && d.focusNames.length) h += rowS + 18;
    h += 14; /* 分隔线 */
    if (rows.length) {
      h += rows.length * (rowL + 10 + rowS + gapRow);
    } else {
      h += rowS + 24;
    }
    if (d.more) h += rowS + 10;
    h += 26 + foot + pad;

    var cv = document.createElement("canvas");
    cv.width = W * scale;
    cv.height = Math.round(h) * scale;
    var ctx = cv.getContext("2d");
    ctx.scale(scale, scale);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, W, h);
    /* 顶部主色条 */
    ctx.fillStyle = "#1B4E8F";
    ctx.fillRect(0, 0, W, 10);

    var y = pad;
    ctx.fillStyle = "#16202B";
    ctx.font = "700 " + title + "px " + FONT;
    y += title;
    ctx.fillText("审班提示 · " + d.date, pad, y);

    y += 12 + sub;
    ctx.fillStyle = "#5B6B7C";
    ctx.font = sub + "px " + FONT;
    ctx.fillText(fit(ctx, (d.weekday ? d.weekday + " · " : "") + d.scope + " · 只读提示", W - pad * 2), pad, y);

    /* 三个数字 */
    y += 24 + gapStats / 2;
    var boxW = (W - pad * 2 - 24) / 3, bx = pad, by = y, bh = 84;
    var stats = [
      ["在班", d.flights, "#16202B"],
      ["待处理", d.pending, d.pending ? "#B3261E" : "#16202B"],
      ["重点人员", d.focus + " 人", "#8A5A00"]
    ];
    stats.forEach(function (s, i) {
      var x = bx + i * (boxW + 12);
      ctx.fillStyle = "#F5F7FA";
      rr(ctx, x, by, boxW, bh, 12); ctx.fill();
      ctx.fillStyle = "#5B6B7C";
      ctx.font = "400 24px " + FONT;
      ctx.fillText(s[0], x + 20, by + 32);
      ctx.fillStyle = s[2];
      ctx.font = "700 " + stat + "px " + FONT;
      ctx.fillText(String(s[1]), x + 20, by + 70);
    });
    y = by + bh + gapStats;

    if (d.focusNames && d.focusNames.length) {
      ctx.fillStyle = "#5B6B7C";
      ctx.font = "400 " + rowS + "px " + FONT;
      ctx.fillText(fit(ctx, "重点人员：" + d.focusNames.join("、"), W - pad * 2), pad, y + rowS);
      y += rowS + 18;
    }

    /* 分隔线 */
    ctx.strokeStyle = "#E2E8EF";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(pad, y + 7); ctx.lineTo(W - pad, y + 7); ctx.stroke();
    y += 14;

    if (!rows.length) {
      ctx.fillStyle = "#16202B";
      ctx.font = "600 " + rowS + "px " + FONT;
      ctx.fillText("今日暂无需特别注意的航班。", pad, y + rowS);
      y += rowS + 24;
    }

    rows.forEach(function (r) {
      var ly1 = y + rowL;
      ctx.fillStyle = "#16202B";
      ctx.font = "700 " + rowL + "px " + FONT;
      var head = r.dep + " " + r.fno;
      ctx.fillText(head, pad, ly1);
      var hw = ctx.measureText(head).width;
      /* 级别标记先算宽度，给航线让位 */
      var lvl = r.level === "red" ? "红线" : r.level === "amber" ? "需核对" : r.level === "note" ? "需提示" : "需关注";
      var col = r.level === "red" ? "#B3261E" : r.level === "amber" ? "#A15C00" : r.level === "note" ? "#175CD3" : "#8A5A00";
      ctx.font = "600 22px " + FONT;
      var tw = ctx.measureText(lvl).width;
      ctx.fillStyle = col;
      ctx.fillText(lvl, W - pad - tw, ly1 - 2);
      if (r.route) {
        ctx.fillStyle = "#5B6B7C";
        ctx.font = "400 " + Math.round(rowL * 0.86) + "px " + FONT;
        var routeW = W - pad - tw - 28 - (pad + hw + 16);
        ctx.fillText(fit(ctx, r.route, routeW), pad + hw + 16, ly1 - 2);
      }

      var ly2 = ly1 + 10 + rowS;
      ctx.fillStyle = "#38485A";
      ctx.font = "400 " + rowS + "px " + FONT;
      var full = W - pad * 2;
      var crew = fit(ctx, r.crew || "", r.reason ? full * 0.42 : full);
      ctx.fillText(crew, pad, ly2);
      if (r.reason) {
        var cw = ctx.measureText(crew).width;
        ctx.fillStyle = "#7A8796";
        ctx.fillText(fit(ctx, "｜" + r.reason, full - cw - 8), pad + cw + 8, ly2);
      }
      y = ly2 + gapRow;
    });

    if (d.more) {
      ctx.fillStyle = "#7A8796";
      ctx.font = "400 " + rowS + "px " + FONT;
      ctx.fillText("…另有 " + d.more + " 班，详见页面", pad, y + rowS);
      y += rowS + 10;
    }

    y += 26;
    ctx.fillStyle = "#98A5B3";
    ctx.font = "400 " + foot + "px " + FONT;
    ctx.fillText(fit(ctx, d.footer || "", W - pad * 2), pad, y + foot);

    return cv;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent || "") ||
      (navigator.platform === "MacIntel" && (navigator.maxTouchPoints || 0) > 1);
  }

  function fileName() {
    var d = new Date();
    return "审班提示-" + (d.getMonth() + 1) + "月" + d.getDate() + "日.png";
  }

  /* 保存图片：
     - 支持 Web Share 的浏览器（iOS 15+/Android Chrome）走系统分享，可直接“存储图像/保存到相册”；
     - 桌面浏览器退回 <a download>；
     - 老 iOS 不支持 download 也不支持 share 时不假装成功，提示长按图片保存。 */
  function save(cv) {
    return new Promise(function (resolve) {
      if (!cv.toBlob) { resolve("fail"); return; }
      cv.toBlob(function (blob) {
        if (!blob) { resolve("fail"); return; }
        var file = null;
        try { file = new File([blob], fileName(), { type: "image/png" }); } catch (e) {}
        if (file && navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: "审班提示" }).then(
            function () { resolve("shared"); },
            function (e) { resolve(e && e.name === "AbortError" ? "cancel" : "fail"); }
          );
          return;
        }
        if (isIOS()) { resolve("ios"); return; }
        try {
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.download = fileName(); a.href = url;
          document.body.appendChild(a); a.click();
          setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
          resolve("saved");
        } catch (e) { resolve("fail"); }
      }, "image/png");
    });
  }

  function download(cv) {
    try {
      var a = document.createElement("a");
      a.download = "审班提示-" + (new Date().getMonth() + 1) + "月" + new Date().getDate() + "日.png";
      a.href = cv.toDataURL("image/png");
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); }, 0);
      return true;
    } catch (e) { return false; }
  }

  function copy(d) {
    var t = text(d);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return false; });
    }
    try {
      var ta = document.createElement("textarea");
      ta.value = t;
      ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand("copy");
      ta.remove();
      return Promise.resolve(ok);
    } catch (e) { return Promise.resolve(false); }
  }

  function print() {
    document.body.classList.add("sz-sharing");
    var done = function () {
      document.body.classList.remove("sz-sharing");
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    setTimeout(function () { window.print(); }, 30);
  }

  function close() {
    var m = document.getElementById("szShareModal");
    if (m) m.remove();
    document.body.classList.remove("sz-sharing");
  }

  function open(d) {
    close();
    var cv = canvas(d, 2);
    var m = document.createElement("div");
    m.id = "szShareModal";
    m.className = "sz-share";
    m.innerHTML =
      '<div class="sz-share-box" role="dialog" aria-label="发群提醒">' +
        '<div class="sz-share-head"><b>发群提醒</b><span>保存图片发到群里，或复制文字直接粘贴</span>' +
          '<button type="button" class="sz-x" aria-label="关闭">×</button></div>' +
        '<div class="sz-share-body"><img alt="审班提示卡片" src="' + cv.toDataURL("image/png") + '">' +
          '<pre class="sz-share-pre">' + esc(text(d)) + "</pre></div>" +
        '<div class="sz-share-foot">' +
          '<button type="button" class="btn primary" data-sz="save">保存图片</button>' +
          '<button type="button" class="btn" data-sz="copy">复制文字</button>' +
          '<button type="button" class="btn" data-sz="print">打印 / 存 PDF</button>' +
          '<span class="sz-msg" role="status" aria-live="polite"></span>' +
        '</div>' +
      '</div>';
    document.body.appendChild(m);
    var msg = m.querySelector(".sz-msg");
    m.querySelector(".sz-x").onclick = close;
    m.addEventListener("click", function (e) { if (e.target === m) close(); });
    document.addEventListener("keydown", function esc(e) {
      if (e.key === "Escape") { close(); document.removeEventListener("keydown", esc); }
    });
    m.querySelector('[data-sz="save"]').onclick = function () {
      msg.textContent = "正在生成…";
      save(cv).then(function (st) {
        msg.textContent = st === "shared" ? "已打开系统分享，可存储到相册或发给同事。"
          : st === "saved" ? "已保存，可直接发到群里。"
          : st === "ios" ? "iPhone / iPad：请长按上面的图片 → 存储到照片。"
          : st === "cancel" ? "已取消。"
          : "保存失败：请长按图片另存。";
      });
    };
    m.querySelector('[data-sz="copy"]').onclick = function () {
      copy(d).then(function (ok) { msg.textContent = ok ? "文字已复制，可直接粘贴。" : "复制失败，请手动选择。"; });
    };
    m.querySelector('[data-sz="print"]').onclick = print;
    return m;
  }

  g.SZShareCard = {
    text: text,
    textLines: textLines,
    canvas: canvas,
    open: open,
    close: close,
    print: print,
    download: download,
    save: save,
    isIOS: isIOS,
    clip: clip,
    CAP: CAP
  };
})(typeof window !== "undefined" ? window : globalThis);
