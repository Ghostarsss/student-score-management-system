/**
 * @author 汪英博
 * 登录/登出/当前用户接口。
 * 学生以学号为用户名（users.student_no 绑定本人学号），教师以工号为用户名。
 */
const express = require('express');
const { query } = require('../db');
const { createSession, destroySession, requireAuth, verifyPassword, ok, fail } = require('../middleware/auth');

const router = express.Router();

/** POST /api/auth/login  { username, password, role } */
router.post('/login', async (req, res, next) => {
  try {
    const { username, password, role } = req.body || {};
    if (!username || !password || !role) return fail(res, 400, '用户名、密码和角色均为必填项');
    if (!['student', 'teacher'].includes(role)) return fail(res, 400, '角色只能是 student 或 teacher');

    const rows = await query(
      'SELECT username, password_hash, name, role, student_no FROM users WHERE username = ? AND role = ?',
      [String(username).trim(), role]
    );
    const user = rows[0];
    // 用户不存在与密码错误统一提示，避免账号枚举
    if (!user || !verifyPassword(password, user.password_hash)) {
      return fail(res, 401, '用户名或密码错误');
    }
    const sessionUser = {
      username: user.username,
      name: user.name,
      role: user.role,
      studentNo: user.student_no || null,
    };
    const token = createSession(sessionUser);
    return ok(res, { token, user: sessionUser }, '登录成功');
  } catch (err) { return next(err); }
});

/** POST /api/auth/logout */
router.post('/logout', requireAuth, (req, res) => {
  destroySession(req.token);
  return ok(res, null, '已退出登录');
});

/** GET /api/auth/me */
router.get('/me', requireAuth, (req, res) => {
  const { username, name, role, studentNo } = req.user;
  return ok(res, { username, name, role, studentNo });
});

module.exports = router;
