/**
 * @author 汪英博
 * 基础档案查看接口（选做加分）：学生档案（教师端）、课程档案（登录后可看）。
 * 档案只返回展示字段，绝不返回密码哈希等敏感字段。
 */
const express = require('express');
const { query } = require('../db');
const { requireAuth, requireRole, ok } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

/** GET /api/students —— 学生档案列表（仅教师，避免学生互查档案） */
router.get('/students', requireRole('teacher'), async (req, res, next) => {
  try {
    const rows = await query(
      'SELECT student_no AS studentNo, name, class_name AS className FROM students ORDER BY student_no'
    );
    return ok(res, rows);
  } catch (err) { return next(err); }
});

/** GET /api/courses —— 课程档案列表 */
router.get('/courses', async (req, res, next) => {
  try {
    const rows = await query(
      'SELECT course_code AS courseCode, course_name AS courseName, credit, teacher_name AS teacherName FROM courses ORDER BY course_code'
    );
    return ok(res, rows.map((r) => ({ ...r, credit: Number(r.credit) })));
  } catch (err) { return next(err); }
});

module.exports = router;
