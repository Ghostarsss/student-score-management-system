/**
 * @author 张镕岩
 * 登录鉴权与角色权限中间件。
 * 登录成功后服务端签发随机 token（内存 session，2 小时过期），
 * 前端以 Authorization: Bearer <token> 携带；密码永不回传前端。
 */
const crypto = require('crypto');

/** token -> { username, name, role, studentNo, expiresAt } */
const sessions = new Map();
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

function createSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { ...user, expiresAt: Date.now() + TOKEN_TTL_MS });
  return token;
}

function destroySession(token) {
  sessions.delete(token);
}

/** 统一 JSON 响应：{ code, message, data } */
function ok(res, data, message = 'success', status = 200) {
  return res.status(status).json({ code: status, message, data });
}
function fail(res, status, message) {
  return res.status(status).json({ code: status, message, data: null });
}

/** 校验登录态：未登录/ token 失效返回 401 */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const session = token ? sessions.get(token) : null;
  if (!session || session.expiresAt < Date.now()) {
    if (token) sessions.delete(token);
    return fail(res, 401, '未登录或登录已过期，请重新登录');
  }
  req.user = session;
  req.token = token;
  return next();
}

/** 校验角色：角色不符返回 403 */
function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return fail(res, 403, '无权限执行此操作');
    }
    return next();
  };
}

/**
 * 密码校验：库中存 scrypt 加盐哈希，格式 salt:hash（hex）。
 * 使用 timingSafeEqual 做常数时间比较，避免时序侧信道。
 */
function verifyPassword(plain, stored) {
  if (!plain || !stored || !stored.includes(':')) return false;
  const [salt, hashHex] = stored.split(':');
  const derived = crypto.scryptSync(String(plain), salt, 64);
  const expected = Buffer.from(hashHex, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

module.exports = { createSession, destroySession, requireAuth, requireRole, verifyPassword, ok, fail };
