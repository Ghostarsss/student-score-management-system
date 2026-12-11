/**
 * @author 汪英博
 * 全链路 API 自动化测试（真实请求运行中的服务 + 真实 MySQL 数据）。
 * 运行：先导入 sql/init.sql 并 npm start，再 npm test
 * 可用 BASE_URL 环境变量指定服务地址，默认 http://127.0.0.1:3000
 */
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
let passed = 0;
let failed = 0;

function check(name, condition, detail) {
  if (condition) { passed += 1; console.log('PASS  ' + name + (detail ? '  [' + detail + ']' : '')); }
  else { failed += 1; console.log('FAIL  ' + name + (detail ? '  [' + detail + ']' : '')); }
}

async function req(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* CSV 等非 JSON */ }
  return { status: res.status, json, text };
}

async function main() {
  console.log('学生成绩查询管理系统 API 测试 @ ' + BASE + '\n');

  // 1. 未登录访问 -> 401
  let r = await req('/api/scores');
  check('未登录查询成绩返回 401', r.status === 401, 'HTTP ' + r.status);

  // 2. 密码错误 -> 401
  r = await req('/api/auth/login', { method: 'POST', body: { username: '20240305061', password: 'wrong', role: 'student' } });
  check('密码错误登录返回 401', r.status === 401, 'HTTP ' + r.status);

  // 3. 学生登录
  r = await req('/api/auth/login', { method: 'POST', body: { username: '20240305061', password: '123456', role: 'student' } });
  check('学生登录成功并签发 token', r.status === 200 && !!r.json.data.token, 'HTTP ' + r.status);
  const studentToken = r.json.data.token;
  check('登录响应不回传密码/哈希', !JSON.stringify(r.json).includes('password'));

  // 4. 学生查本人成绩：全部为本人学号
  r = await req('/api/scores', { token: studentToken });
  check('学生查询本人成绩', r.status === 200 && r.json.data.length > 0
    && r.json.data.every((s) => s.studentNo === '20240305061'),
    '共 ' + (r.json.data || []).length + ' 条，均为本人');

  // 5. 学生统计：总学分/平均分
  r = await req('/api/scores/stats', { token: studentToken });
  check('学生统计（平均分/总学分）', r.status === 200 && r.json.data.average > 0 && r.json.data.earnedCredits > 0,
    '平均分 ' + r.json.data.average + '，已获学分 ' + r.json.data.earnedCredits + '/' + r.json.data.totalCredits);

  // 6. 越权：学生改参查他人 -> 403（列表与统计都要拦）
  r = await req('/api/scores?studentNo=20240305062', { token: studentToken });
  check('学生越权查他人成绩返回 403', r.status === 403, 'HTTP ' + r.status + ' ' + r.json.message);
  r = await req('/api/scores/stats?studentNo=20240305062', { token: studentToken });
  check('学生越权查他人统计返回 403', r.status === 403, 'HTTP ' + r.status);

  // 7. 学生尝试新增成绩 -> 403
  r = await req('/api/scores', { method: 'POST', token: studentToken, body: { studentNo: '20240305061', courseCode: 'CS102', term: '2025-2026-2', score: 100 } });
  check('学生新增成绩返回 403', r.status === 403, 'HTTP ' + r.status);

  // 8. 教师登录
  r = await req('/api/auth/login', { method: 'POST', body: { username: 'T001', password: 'teacher123', role: 'teacher' } });
  check('教师登录成功', r.status === 200 && !!r.json.data.token, 'HTTP ' + r.status);
  const teacherToken = r.json.data.token;

  // 9. 教师组合筛选：学期 + 不及格
  r = await req('/api/scores?term=2025-2026-1&status=fail', { token: teacherToken });
  check('教师组合筛选（学期+不及格）', r.status === 200 && r.json.data.length > 0
    && r.json.data.every((s) => s.term === '2025-2026-1' && s.score < 60),
    '命中 ' + r.json.data.length + ' 条');
  // 姓名 + 课程名筛选
  r = await req('/api/scores?studentName=' + encodeURIComponent('汪') + '&courseName=' + encodeURIComponent('前端'), { token: teacherToken });
  check('教师组合筛选（姓名+课程名）', r.status === 200 && r.json.data.length >= 1
    && r.json.data.every((s) => s.studentName.includes('汪')),
    '命中 ' + r.json.data.length + ' 条');

  // 10. 教师新增成绩 -> 201
  r = await req('/api/scores', { method: 'POST', token: teacherToken, body: { studentNo: '20240305064', courseCode: 'CS101', term: '2025-2026-1', score: 77 } });
  check('教师新增成绩返回 201', r.status === 201 && r.json.data.score === 77, 'HTTP ' + r.status);
  const createdId = r.json.data && r.json.data.id;

  // 11. 重复录入（同学号+课程+学期）-> 409
  r = await req('/api/scores', { method: 'POST', token: teacherToken, body: { studentNo: '20240305064', courseCode: 'CS101', term: '2025-2026-1', score: 80 } });
  check('重复录入返回 409', r.status === 409, 'HTTP ' + r.status + ' ' + r.json.message);

  // 12. 分数 105 -> 400；缺必填 -> 400；学号不存在 -> 404
  r = await req('/api/scores', { method: 'POST', token: teacherToken, body: { studentNo: '20240305064', courseCode: 'CS102', term: '2025-2026-1', score: 105 } });
  check('分数 105 返回 400', r.status === 400, 'HTTP ' + r.status + ' ' + r.json.message);
  r = await req('/api/scores', { method: 'POST', token: teacherToken, body: { studentNo: '20240305064', score: 80 } });
  check('缺必填项返回 400', r.status === 400, 'HTTP ' + r.status);
  r = await req('/api/scores', { method: 'POST', token: teacherToken, body: { studentNo: '99999999999', courseCode: 'CS101', term: '2025-2026-1', score: 80 } });
  check('学号不存在返回 404', r.status === 404, 'HTTP ' + r.status);

  // 13. 修改分数
  r = await req('/api/scores/' + createdId, { method: 'PUT', token: teacherToken, body: { score: 83 } });
  check('教师修改分数', r.status === 200 && r.json.data.score === 83, 'HTTP ' + r.status + '，新分数 ' + (r.json.data || {}).score);
  r = await req('/api/scores/' + createdId, { method: 'PUT', token: teacherToken, body: { score: -1 } });
  check('修改为负分返回 400', r.status === 400, 'HTTP ' + r.status);

  // 14. 教师统计看板
  r = await req('/api/scores/stats', { token: teacherToken });
  check('教师统计看板（总数/平均/最高/及格率）', r.status === 200 && r.json.data.total >= 17
    && r.json.data.maxScore === 98 && r.json.data.passRate > 0,
    '总数 ' + r.json.data.total + '，平均 ' + r.json.data.average + '，最高 ' + r.json.data.maxScore + '，及格率 ' + r.json.data.passRate + '%');

  // 15. CSV 导出
  r = await req('/api/scores/export.csv?status=fail', { token: teacherToken });
  check('CSV 导出（不及格筛选）', r.status === 200 && r.text.includes('学号') && r.text.includes('不及格'),
    'HTTP ' + r.status + '，' + r.text.split('\r\n').length + ' 行（含表头）');

  // 16. 档案查看 + 学生无权看学生档案
  r = await req('/api/students', { token: teacherToken });
  check('教师查看学生档案', r.status === 200 && r.json.data.length === 5, '共 ' + r.json.data.length + ' 人');
  r = await req('/api/students', { token: studentToken });
  check('学生查看学生档案返回 403', r.status === 403, 'HTTP ' + r.status);
  r = await req('/api/courses', { token: studentToken });
  check('查看课程档案', r.status === 200 && r.json.data.length === 5, '共 ' + r.json.data.length + ' 门');

  // 17. 删除 + 重复删除 404（清理测试数据，保持库可复现）
  r = await req('/api/scores/' + createdId, { method: 'DELETE', token: teacherToken });
  check('教师删除成绩', r.status === 200, 'HTTP ' + r.status);
  r = await req('/api/scores/' + createdId, { method: 'DELETE', token: teacherToken });
  check('重复删除返回 404', r.status === 404, 'HTTP ' + r.status);

  console.log('\n结果：' + passed + ' 通过，' + failed + ' 失败，共 ' + (passed + failed) + ' 项');
  process.exit(failed ? 1 : 0);
}

main().catch((err) => { console.error('测试运行异常：', err.message); process.exit(1); });
