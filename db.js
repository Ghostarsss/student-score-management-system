/**
 * @author 汪英博
 * 数据库连接池与 .env 加载。
 * 安全约定：所有业务 SQL 一律使用 mysql2 参数化占位符（?），
 * 用户输入只作为参数数组传入，严禁字符串拼接 SQL，防 SQL 注入。
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

// 极简 .env 加载（不引入额外依赖）：仅填充尚未设置的环境变量
(function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
})();

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'student_score_system',
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
});

/** 参数化查询封装：sql 中只允许 ? 占位符，params 为参数数组。 */
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

module.exports = { pool, query };
