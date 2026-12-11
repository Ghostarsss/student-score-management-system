/**
 * @author 汪英博
 * 学生成绩查询管理系统 —— Express 服务入口。
 * 前后端分离：/api/* 为 RESTful 接口（统一 JSON { code, message, data }），
 * public/ 为原生 HTML5+CSS3+原生 JS 前端静态资源。
 */
const path = require('path');
const express = require('express');
const cors = require('cors');
const authRouter = require('./routes/auth');
const scoresRouter = require('./routes/scores');
const archivesRouter = require('./routes/archives');
const { fail } = require('./middleware/auth');

const app = express();
app.use(cors()); // 允许跨域（前后端分离联调）
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', authRouter);
app.use('/api/scores', scoresRouter);
app.use('/api', archivesRouter);

// 未匹配的 API 路由
app.use('/api', (req, res) => fail(res, 404, '接口不存在'));

// 全局异常处理：不把数据库/堆栈细节泄露给前端
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  return fail(res, 500, '服务器内部错误，请稍后再试');
});

const PORT = Number(process.env.PORT || 3000);
if (require.main === module) {
  app.listen(PORT, () => {
    console.log('学生成绩查询管理系统已启动: http://127.0.0.1:' + PORT);
  });
}

module.exports = app;
