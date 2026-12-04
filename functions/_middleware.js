/**
 * Cloudflare Pages 版本的密码门（如果你用的是 Pages 而不是 Workers）
 *
 * 逻辑一行都不重复：直接复用 worker/gate.js 的 fetch，只做签名适配。
 *   - 仓库里没有 Pages Functions，这个文件不会被 Workers 部署读到；
 *   - 用 `wrangler pages deploy web` 时，Pages 会把 functions/ 打进去，
 *     context.env 里的 SITE_PASSWORD（环境变量/Secret）就是密码。
 *   - SITE_PASSWORD 没设 → 直通，等同纯静态站。
 */
import gate from "../worker/gate.js";

export const onRequest = (context) =>
  gate.fetch(context.request, context.env, () => context.next());
