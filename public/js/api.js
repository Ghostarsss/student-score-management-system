/**
 * @author 汪英博
 * 前端 AJAX/fetch 请求层：统一封装、token 携带、res.ok 判断与错误码捕获。
 * 业务错误（400/401/403/404/409）与网络异常统一抛 Error(message)，
 * 由 ui.js 以 Toast/表单提示呈现；操作后只做局部 DOM 更新，绝不整页刷新。
 */
(function () {
  var TOKEN_KEY = 'score_system_token';
  var USER_KEY = 'score_system_user';

  function getToken() { return sessionStorage.getItem(TOKEN_KEY) || ''; }
  function setSession(token, user) {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  }
  function clearSession() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  }
  function getUser() {
    try { return JSON.parse(sessionStorage.getItem(USER_KEY) || 'null'); }
    catch (e) { return null; }
  }

  /**
   * 统一请求函数。
   * @param {string} path 接口路径，如 /api/scores
   * @param {{method?:string, body?:object, params?:object}} [options]
   * @returns {Promise<any>} 后端统一响应中的 data
   */
  function request(path, options) {
    options = options || {};
    var url = path;
    if (options.params) {
      var qs = new URLSearchParams();
      Object.keys(options.params).forEach(function (k) {
        var v = options.params[k];
        if (v !== undefined && v !== null && v !== '') qs.set(k, v);
      });
      var s = qs.toString();
      if (s) url += '?' + s;
    }
    var headers = { 'Content-Type': 'application/json' };
    var token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    return fetch(url, {
      method: options.method || 'GET',
      headers: headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (payload) {
        if (!res.ok) {
          var msg = (payload && payload.message) || ('请求失败（HTTP ' + res.status + '）');
          var err = new Error(msg);
          err.status = res.status;
          throw err;
        }
        return payload ? payload.data : null;
      });
    }).catch(function (err) {
      // fetch 本身抛错 = 网络异常（后端未启动/断网），给出可理解的提示
      if (err instanceof TypeError) throw new Error('网络异常：无法连接服务器，请确认后端已启动');
      throw err;
    });
  }

  /** CSV 导出：带 token 拉取 Blob 后触发浏览器下载 */
  function downloadCsv(params) {
    var qs = new URLSearchParams();
    Object.keys(params || {}).forEach(function (k) {
      if (params[k]) qs.set(k, params[k]);
    });
    return fetch('/api/scores/export.csv?' + qs.toString(), {
      headers: { Authorization: 'Bearer ' + getToken() },
    }).then(function (res) {
      if (!res.ok) throw new Error('导出失败（HTTP ' + res.status + '）');
      return res.blob();
    }).then(function (blob) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'scores.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(a.href);
    });
  }

  window.Api = {
    request: request,
    downloadCsv: downloadCsv,
    getToken: getToken,
    setSession: setSession,
    clearSession: clearSession,
    getUser: getUser,
    login: function (username, password, role) {
      return request('/api/auth/login', { method: 'POST', body: { username: username, password: password, role: role } });
    },
    logout: function () { return request('/api/auth/logout', { method: 'POST' }); },
    listScores: function (params) { return request('/api/scores', { params: params }); },
    stats: function (params) { return request('/api/scores/stats', { params: params }); },
    createScore: function (body) { return request('/api/scores', { method: 'POST', body: body }); },
    updateScore: function (id, score) { return request('/api/scores/' + id, { method: 'PUT', body: { score: score } }); },
    deleteScore: function (id) { return request('/api/scores/' + id, { method: 'DELETE' }); },
    listStudents: function () { return request('/api/students'); },
    listCourses: function () { return request('/api/courses'); },
  };
})();
