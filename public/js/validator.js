/**
 * @author 汪英博
 * 前端表单前置校验：必填项、分数 0~100。
 * 注意：前端校验只为即时提示，后端仍做同样校验并以 400/409 返回，
 * 绕过前端直接发请求也无法写入非法数据（前后端双重防线）。
 */
(function () {
  function validateLogin(username, password) {
    if (!username || !username.trim()) return '请输入用户名（学生填学号，教师填工号）';
    if (!password) return '请输入密码';
    return null;
  }

  function validateScoreForm(form) {
    if (!form.studentNo || !form.studentNo.trim()) return '学号为必填项';
    if (!form.courseCode || !form.courseCode.trim()) return '课程号为必填项';
    if (!form.term || !form.term.trim()) return '学期为必填项';
    return validateScoreValue(form.score);
  }

  function validateScoreValue(score) {
    if (score === '' || score === null || score === undefined) return '分数为必填项';
    var n = Number(score);
    if (!Number.isFinite(n)) return '分数必须是数字';
    if (n < 0 || n > 100) return '分数必须在 0~100 之间';
    return null;
  }

  /** 防抖：筛选输入时延迟触发请求，避免每敲一个字发一次 AJAX */
  function debounce(fn, wait) {
    var timer = null;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(self, args); }, wait || 300);
    };
  }

  window.Validator = {
    validateLogin: validateLogin,
    validateScoreForm: validateScoreForm,
    validateScoreValue: validateScoreValue,
    debounce: debounce,
  };
})();
