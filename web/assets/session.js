/* 会话身份：管理员 / 普通用户 / 本机 Excel 模式。
 * 前端只用它决定按钮显隐和无权限提示；真正的拦截在 worker/gate.js：
 * 普通用户即使改前端，PUT/DELETE /api/audit、/api/focus 也会被服务端 403 拒绝。
 * 这里不保存任何密码，只缓存角色字符串。
 */
(function (root) {
  "use strict";

  var ROLE_KEY = "sz_role_v1";
  var local = null;        // 已解析出的角色：admin / user / local
  var listeners = [];
  var pending = null;      // 正在问 /api/session 的 Promise

  function isFile() {
    try { return /^file:/i.test((root.location && root.location.protocol) || ""); } catch (e) { return false; }
  }
  function readRole() {
    try { return root.localStorage.getItem(ROLE_KEY); } catch (e) { return null; }
  }
  function writeRole(r) {
    try {
      if (r) root.localStorage.setItem(ROLE_KEY, r);
      else root.localStorage.removeItem(ROLE_KEY);
    } catch (e) { /* 隐私模式 */ }
  }
  function emit() {
    listeners.slice().forEach(function (fn) {
      try { fn(local); } catch (e) { /* 一个监听器坏了不影响别人 */ }
    });
  }
  function setRole(r) {
    if (local === r) return r;
    local = r;
    writeRole(r);
    emit();
    return r;
  }

  function role() { return local; }
  function isAdmin() { return local === "admin" || local === "local"; }
  function onChange(fn) { if (typeof fn === "function") listeners.push(fn); }

  /** 问一次服务端当前身份；结果缓存，多次调用只发一个请求。 */
  function ensure() {
    if (pending) return pending;
    pending = (function () {
      if (isFile()) return Promise.resolve(setRole("local"));
      if (typeof fetch !== "function") return Promise.resolve(setRole(readRole() || "admin"));
      return fetch("/api/session", { cache: "no-store", credentials: "same-origin" })
        .then(function (r) {
          if (r.status === 401 || r.status === 404) return setRole("user"); // 本机模式或旧部署没有这个接口
          if (!r.ok) return setRole(readRole() || "user");
          return r.json().then(function (d) {
            var known = d && (d.role === "admin" || d.role === "user" || d.role === "local");
            return setRole(known ? d.role : (readRole() || "user"));
          });
        })
        .catch(function () {
          // 断网/离线：沿用上次角色，避免管理员按钮突然消失
          return setRole(readRole() || "admin");
        });
    })();
    return pending;
  }

  /** 退出登录前清掉，避免下一个人继承角色 */
  function clear() {
    local = null;
    pending = null;
    writeRole(null);
    emit();
  }

  var api = { ensure: ensure, role: role, isAdmin: isAdmin, onChange: onChange, clear: clear, KEY: ROLE_KEY };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.SZSession = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
