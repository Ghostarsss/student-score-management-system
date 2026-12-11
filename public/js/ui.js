/**
 * @author 安梓萌
 * 界面交互层：角色视图切换、表格动态渲染（事件委托）、统计卡片联动、
 * 弹窗表单、删除二次确认、Toast 提示。
 * 增/删/改/筛选后一律 AJAX 局部刷新表格与统计卡片，不整页刷新。
 */
(function () {
  var state = { role: 'student', user: null, editingId: null, deletingId: null, rows: [] };

  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  var toastTimer = null;
  function toast(message, isError) {
    var el = $('toast');
    el.textContent = message;
    el.className = 'toast' + (isError ? ' error' : '');
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  /* ---------- 登录 ---------- */
  function setLoginRole(role) {
    state.role = role;
    $('tabStudent').classList.toggle('active', role === 'student');
    $('tabTeacher').classList.toggle('active', role === 'teacher');
    $('loginUsername').placeholder = role === 'student'
      ? '学生填学号，如 20240305061' : '教师填工号，如 T001';
  }
  $('tabStudent').addEventListener('click', function () { setLoginRole('student'); });
  $('tabTeacher').addEventListener('click', function () { setLoginRole('teacher'); });

  function doLogin() {
    var username = $('loginUsername').value;
    var password = $('loginPassword').value;
    var err = window.Validator.validateLogin(username, password);
    if (err) { showLoginError(err); return; }
    window.Api.login(username.trim(), password, state.role)
      .then(function (data) {
        window.Api.setSession(data.token, data.user);
        enterApp(data.user);
        toast('登录成功，欢迎 ' + data.user.name);
      })
      .catch(function (e) { showLoginError(e.message); });
  }
  function showLoginError(msg) {
    var el = $('loginError');
    el.textContent = msg;
    el.hidden = false;
  }
  $('loginBtn').addEventListener('click', doLogin);
  $('loginPassword').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });

  /* ---------- 进入主界面（按角色显隐） ---------- */
  function enterApp(user) {
    state.user = user;
    $('loginView').hidden = true;
    $('appView').hidden = false;
    $('userName').textContent = user.name;
    $('userMeta').textContent = user.role === 'teacher'
      ? '教师 / 教务管理员 · ' + user.username
      : '学生 · 学号 ' + user.studentNo;
    // 前端显隐只是体验优化，真正的权限防线在后端（学生增删改/越权查他人一律 403）
    document.querySelectorAll('.teacher-only').forEach(function (el) {
      el.style.display = user.role === 'teacher' ? '' : 'none';
    });
    document.querySelectorAll('.student-only').forEach(function (el) {
      el.style.display = user.role === 'student' ? '' : 'none';
    });
    $('statTotalLabel').textContent = user.role === 'student' ? '本人成绩记录数' : '总记录数';
    showPanel('scores');
    refresh();
  }

  $('logoutBtn').addEventListener('click', function () {
    window.Api.logout().catch(function () {}).then(function () {
      window.Api.clearSession();
      state.user = null;
      $('appView').hidden = true;
      $('loginView').hidden = false;
      toast('已退出登录');
    });
  });

  /* ---------- 导航切换（成绩 / 学生档案 / 课程档案） ---------- */
  function showPanel(name) {
    document.querySelectorAll('.nav-item').forEach(function (el) {
      el.classList.toggle('active', el.dataset.nav === name);
    });
    $('panelScores').hidden = name !== 'scores';
    $('panelArchive').hidden = name === 'scores';
    if (name === 'students') loadArchive('students');
    if (name === 'courses') loadArchive('courses');
  }
  document.querySelector('.sidebar nav').addEventListener('click', function (e) {
    var btn = e.target.closest('.nav-item');
    if (btn) showPanel(btn.dataset.nav);
  });

  function loadArchive(kind) {
    var isStudents = kind === 'students';
    $('archiveTitle').textContent = isStudents ? '学生档案' : '课程档案';
    $('archiveThead').innerHTML = isStudents
      ? '<tr><th>学号</th><th>姓名</th><th>班级</th></tr>'
      : '<tr><th>课程号</th><th>课程名</th><th>学分</th><th>任课教师</th></tr>';
    var req = isStudents ? window.Api.listStudents() : window.Api.listCourses();
    req.then(function (rows) {
      $('archiveTbody').innerHTML = rows.map(function (r) {
        return isStudents
          ? '<tr><td>' + esc(r.studentNo) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.className) + '</td></tr>'
          : '<tr><td>' + esc(r.courseCode) + '</td><td>' + esc(r.courseName) + '</td><td>' + esc(r.credit) + '</td><td>' + esc(r.teacherName) + '</td></tr>';
      }).join('');
    }).catch(function (e) { toast(e.message, true); });
  }

  /* ---------- 筛选 + 局部刷新（表格与统计卡片同步） ---------- */
  function currentFilters() {
    return {
      studentNo: $('filterStudentNo').value.trim(),
      studentName: $('filterStudentName').value.trim(),
      courseName: $('filterCourseName').value.trim(),
      term: $('filterTerm').value.trim(),
      status: $('filterStatus').value,
    };
  }

  function refresh() {
    var params = currentFilters();
    // 列表与统计并行请求，任一失败都给出提示（如学生越权参数触发后端 403）
    return Promise.all([window.Api.listScores(params), window.Api.stats(params)])
      .then(function (results) {
        renderTable(results[0]);
        renderStats(results[1]);
      })
      .catch(function (e) { toast(e.message, true); });
  }

  function renderStats(s) {
    $('statTotal').textContent = s.total;
    $('statAverage').textContent = s.average;
    $('statMax').textContent = s.maxScore;
    $('statPassRate').textContent = s.passRate + '%';
    $('statCredits').textContent = s.earnedCredits + ' / ' + s.totalCredits;
  }

  function renderTable(rows) {
    state.rows = rows;
    var isTeacher = state.user && state.user.role === 'teacher';
    $('scoreTbody').innerHTML = rows.map(function (r) {
      var passed = Number(r.score) >= 60;
      return '<tr data-id="' + r.id + '">'
        + '<td>' + esc(r.studentNo) + '</td><td>' + esc(r.studentName) + '</td><td>' + esc(r.className) + '</td>'
        + '<td>' + esc(r.courseName) + '（' + esc(r.courseCode) + '）</td>'
        + '<td>' + esc(r.credit) + '</td><td>' + esc(r.term) + '</td>'
        + '<td class="' + (passed ? '' : 'score-fail') + '">' + esc(r.score) + '</td>'
        + '<td><span class="badge ' + (passed ? 'badge-pass' : 'badge-fail') + '">' + (passed ? '及格' : '不及格') + '</span></td>'
        + (isTeacher
          ? '<td class="row-actions"><button type="button" class="btn" data-action="edit">修改</button>'
            + '<button type="button" class="btn" data-action="delete">删除</button></td>'
          : '')
        + '</tr>';
    }).join('');
    $('emptyTip').hidden = rows.length > 0;
  }

  // 输入防抖筛选 + 按钮查询
  var debouncedRefresh = window.Validator.debounce(refresh, 300);
  ['filterStudentNo', 'filterStudentName', 'filterCourseName', 'filterTerm'].forEach(function (id) {
    $(id).addEventListener('input', debouncedRefresh);
  });
  $('filterStatus').addEventListener('change', refresh);
  $('searchBtn').addEventListener('click', refresh);
  $('resetBtn').addEventListener('click', function () {
    ['filterStudentNo', 'filterStudentName', 'filterCourseName', 'filterTerm'].forEach(function (id) { $(id).value = ''; });
    $('filterStatus').value = '';
    refresh();
  });
  $('exportBtn').addEventListener('click', function () {
    window.Api.downloadCsv(currentFilters())
      .then(function () { toast('CSV 已导出'); })
      .catch(function (e) { toast(e.message, true); });
  });

  /* ---------- 表格事件委托：用 closest 定位行数据 ---------- */
  $('scoreTbody').addEventListener('click', function (e) {
    var btn = e.target.closest('button[data-action]');
    if (!btn) return;
    var tr = btn.closest('tr[data-id]');
    var id = Number(tr.dataset.id);
    var row = state.rows.find(function (r) { return r.id === id; });
    if (!row) return;
    if (btn.dataset.action === 'edit') openEditModal(row);
    if (btn.dataset.action === 'delete') openConfirm(row);
  });

  /* ---------- 新增 / 修改弹窗 ---------- */
  function showFormError(msg) {
    var el = $('formError');
    el.textContent = msg || '';
    el.hidden = !msg;
  }
  function openAddModal() {
    state.editingId = null;
    $('modalTitle').textContent = '新增成绩';
    ['formStudentNo', 'formCourseCode', 'formTerm', 'formScore'].forEach(function (id) {
      $(id).value = '';
      $(id).disabled = false;
    });
    showFormError(null);
    $('scoreModal').hidden = false;
  }
  function openEditModal(row) {
    state.editingId = row.id;
    $('modalTitle').textContent = '修改分数';
    $('formStudentNo').value = row.studentNo;
    $('formCourseCode').value = row.courseCode;
    $('formTerm').value = row.term;
    $('formScore').value = row.score;
    // 修改时学号/课程/学期不可改，只改分数（与后端 PUT 接口契约一致）
    ['formStudentNo', 'formCourseCode', 'formTerm'].forEach(function (id) { $(id).disabled = true; });
    showFormError(null);
    $('scoreModal').hidden = false;
  }
  $('addBtn').addEventListener('click', openAddModal);
  $('modalCancel').addEventListener('click', function () { $('scoreModal').hidden = true; });

  $('modalSubmit').addEventListener('click', function () {
    var form = {
      studentNo: $('formStudentNo').value,
      courseCode: $('formCourseCode').value,
      term: $('formTerm').value,
      score: $('formScore').value,
    };
    // 前端前置校验（必填 + 0~100），后端仍会复检并返回 400/409
    var err = state.editingId
      ? window.Validator.validateScoreValue(form.score)
      : window.Validator.validateScoreForm(form);
    if (err) { showFormError(err); return; }

    var req = state.editingId
      ? window.Api.updateScore(state.editingId, Number(form.score))
      : window.Api.createScore({
          studentNo: form.studentNo.trim(),
          courseCode: form.courseCode.trim(),
          term: form.term.trim(),
          score: Number(form.score),
        });
    req.then(function () {
      $('scoreModal').hidden = true;
      toast(state.editingId ? '分数修改成功' : '成绩录入成功');
      refresh(); // AJAX 局部刷新表格 + 统计卡片
    }).catch(function (e) {
      // 409 重复 / 400 参数非法 / 404 学号课程不存在：留在弹窗内提示，不丢已填内容
      showFormError(e.message);
    });
  });

  /* ---------- 删除二次确认 ---------- */
  function openConfirm(row) {
    state.deletingId = row.id;
    $('confirmText').textContent = '确定要删除 ' + row.studentName + '（' + row.studentNo + '）'
      + row.term + ' 学期《' + row.courseName + '》的成绩（' + row.score + ' 分）吗？此操作不可恢复。';
    $('confirmModal').hidden = false;
  }
  $('confirmCancel').addEventListener('click', function () { $('confirmModal').hidden = true; });
  $('confirmOk').addEventListener('click', function () {
    window.Api.deleteScore(state.deletingId)
      .then(function () {
        $('confirmModal').hidden = true;
        toast('成绩记录已删除');
        refresh();
      })
      .catch(function (e) { toast(e.message, true); });
  });

  /* ---------- 恢复登录态 ---------- */
  var savedUser = window.Api.getUser();
  if (savedUser && window.Api.getToken()) enterApp(savedUser);
})();
