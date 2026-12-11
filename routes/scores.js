/**
 * @author 张镕岩
 * 成绩接口：组合筛选查询、统计看板、教师端新增/修改/删除、CSV 导出。
 *
 * 权限防线（后端强制，不依赖前端隐藏按钮）：
 * - 学生：查询被强制限定为本人学号；若请求参数 studentNo 与本人学号不一致，
 *   直接返回 403（防改参越权查他人）；增删改接口学生一律 403。
 * - 教师/教务管理员：全量 CRUD。
 *
 * SQL 安全：筛选条件只拼接固定的条件片段，用户输入全部走 ? 占位符参数化。
 */
const express = require('express');
const { query } = require('../db');
const { requireAuth, requireRole, ok, fail } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const SCORE_SELECT = `
  SELECT sc.id, sc.student_no AS studentNo, st.name AS studentName, st.class_name AS className,
         sc.course_code AS courseCode, co.course_name AS courseName, co.credit,
         sc.term, sc.score, sc.updated_at AS updatedAt
    FROM scores sc
    JOIN students st ON st.student_no = sc.student_no
    JOIN courses  co ON co.course_code = sc.course_code`;

/**
 * 根据角色与筛选参数构建 WHERE 子句。
 * 返回 { whereSql, params } 或 { error: { status, message } }。
 */
function buildFilter(req) {
  const { studentNo, studentName, courseName, term, status } = req.query;
  const conditions = [];
  const params = [];

  if (req.user.role === 'student') {
    // 越权拦截：学生试图指定他人学号 -> 403；未指定则强制本人
    if (studentNo && String(studentNo).trim() !== req.user.studentNo) {
      return { error: { status: 403, message: '学生只能查询本人成绩，无权查看他人成绩' } };
    }
    conditions.push('sc.student_no = ?');
    params.push(req.user.studentNo);
  } else if (studentNo) {
    conditions.push('sc.student_no = ?');
    params.push(String(studentNo).trim());
  }
  if (studentName) { conditions.push('st.name LIKE ?'); params.push('%' + String(studentName).trim() + '%'); }
  if (courseName) { conditions.push('co.course_name LIKE ?'); params.push('%' + String(courseName).trim() + '%'); }
  if (term) { conditions.push('sc.term = ?'); params.push(String(term).trim()); }
  if (status === 'pass') conditions.push('sc.score >= 60');
  else if (status === 'fail') conditions.push('sc.score < 60');
  else if (status) return { error: { status: 400, message: 'status 只能是 pass 或 fail' } };

  return {
    whereSql: conditions.length ? ' WHERE ' + conditions.join(' AND ') : '',
    params,
  };
}

/** 分数校验：必填、数字、0~100（前后端双重校验，后端为准） */
function validateScore(score) {
  if (score === undefined || score === null || score === '') return '分数为必填项';
  const n = Number(score);
  if (!Number.isFinite(n)) return '分数必须是数字';
  if (n < 0 || n > 100) return '分数必须在 0~100 之间';
  return null;
}

/** GET /api/scores —— 组合筛选查询（学生仅本人，教师全量） */
router.get('/', async (req, res, next) => {
  try {
    const f = buildFilter(req);
    if (f.error) return fail(res, f.error.status, f.error.message);
    const rows = await query(
      SCORE_SELECT + f.whereSql + ' ORDER BY sc.term DESC, sc.student_no, sc.course_code',
      f.params
    );
    return ok(res, rows.map((r) => ({ ...r, score: Number(r.score), credit: Number(r.credit) })));
  } catch (err) { return next(err); }
});

/**
 * GET /api/scores/stats —— 统计看板（与筛选条件联动）
 * 返回总记录数、平均分、最高分、及格率；学生额外返回总学分（已通过课程学分和）
 * 与修读学分。学生越权指定他人学号同样 403。
 */
router.get('/stats', async (req, res, next) => {
  try {
    const f = buildFilter(req);
    if (f.error) return fail(res, f.error.status, f.error.message);
    const rows = await query(
      `SELECT COUNT(*) AS total,
              COALESCE(ROUND(AVG(sc.score), 2), 0) AS average,
              COALESCE(MAX(sc.score), 0) AS maxScore,
              COALESCE(ROUND(SUM(sc.score >= 60) / NULLIF(COUNT(*), 0) * 100, 2), 0) AS passRate,
              COALESCE(SUM(CASE WHEN sc.score >= 60 THEN co.credit ELSE 0 END), 0) AS earnedCredits,
              COALESCE(SUM(co.credit), 0) AS totalCredits
         FROM scores sc
         JOIN students st ON st.student_no = sc.student_no
         JOIN courses  co ON co.course_code = sc.course_code` + f.whereSql,
      f.params
    );
    const s = rows[0];
    return ok(res, {
      total: Number(s.total),
      average: Number(s.average),
      maxScore: Number(s.maxScore),
      passRate: Number(s.passRate),
      earnedCredits: Number(s.earnedCredits),
      totalCredits: Number(s.totalCredits),
    });
  } catch (err) { return next(err); }
});

/** GET /api/scores/export.csv —— 选做加分：按当前筛选导出 CSV（教师端） */
router.get('/export.csv', requireRole('teacher'), async (req, res, next) => {
  try {
    const f = buildFilter(req);
    if (f.error) return fail(res, f.error.status, f.error.message);
    const rows = await query(
      SCORE_SELECT + f.whereSql + ' ORDER BY sc.term DESC, sc.student_no, sc.course_code',
      f.params
    );
    const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = ['学号,姓名,班级,课程号,课程名,学分,学期,分数,状态'];
    for (const r of rows) {
      lines.push([r.studentNo, r.studentName, r.className, r.courseCode, r.courseName,
        r.credit, r.term, r.score, Number(r.score) >= 60 ? '及格' : '不及格'].map(esc).join(','));
    }
    // BOM 让 Excel 正确识别 UTF-8 中文
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="scores.csv"');
    return res.status(200).send('﻿' + lines.join('\r\n'));
  } catch (err) { return next(err); }
});

/** POST /api/scores —— 教师新增成绩（必填/0~100 校验，重复 409） */
router.post('/', requireRole('teacher'), async (req, res, next) => {
  try {
    const { studentNo, courseCode, term, score } = req.body || {};
    if (!studentNo || !courseCode || !term) {
      return fail(res, 400, '学号、课程号、学期均为必填项');
    }
    const scoreErr = validateScore(score);
    if (scoreErr) return fail(res, 400, scoreErr);

    const students = await query('SELECT student_no FROM students WHERE student_no = ?', [String(studentNo).trim()]);
    if (!students.length) return fail(res, 404, '该学号学生不存在，请先维护学生档案');
    const courses = await query('SELECT course_code FROM courses WHERE course_code = ?', [String(courseCode).trim()]);
    if (!courses.length) return fail(res, 404, '该课程号不存在，请先维护课程档案');

    try {
      const result = await query(
        'INSERT INTO scores (student_no, course_code, term, score) VALUES (?, ?, ?, ?)',
        [String(studentNo).trim(), String(courseCode).trim(), String(term).trim(), Number(score)]
      );
      const rows = await query(SCORE_SELECT + ' WHERE sc.id = ?', [result.insertId]);
      return ok(res, { ...rows[0], score: Number(rows[0].score), credit: Number(rows[0].credit) }, '成绩录入成功', 201);
    } catch (err) {
      // 联合唯一约束 UNIQUE(student_no, course_code, term) 兜底防重复
      if (err.code === 'ER_DUP_ENTRY') {
        return fail(res, 409, '该学生本学期该课程成绩已存在，请勿重复录入');
      }
      throw err;
    }
  } catch (err) { return next(err); }
});

/** PUT /api/scores/:id —— 教师修改分数 */
router.put('/:id', requireRole('teacher'), async (req, res, next) => {
  try {
    const { score } = req.body || {};
    const scoreErr = validateScore(score);
    if (scoreErr) return fail(res, 400, scoreErr);
    const result = await query('UPDATE scores SET score = ? WHERE id = ?', [Number(score), req.params.id]);
    if (!result.affectedRows) return fail(res, 404, '成绩记录不存在');
    const rows = await query(SCORE_SELECT + ' WHERE sc.id = ?', [req.params.id]);
    return ok(res, { ...rows[0], score: Number(rows[0].score), credit: Number(rows[0].credit) }, '分数修改成功');
  } catch (err) { return next(err); }
});

/** DELETE /api/scores/:id —— 教师删除（前端二次确认后调用） */
router.delete('/:id', requireRole('teacher'), async (req, res, next) => {
  try {
    const result = await query('DELETE FROM scores WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return fail(res, 404, '成绩记录不存在');
    return ok(res, null, '成绩记录已删除');
  } catch (err) { return next(err); }
});

module.exports = router;
