<!-- @author 汪英博 -->
# 学生成绩查询管理系统

《前端开发高级编程（JS）》期末综合项目：原生 HTML5 + CSS3 + 原生 JS（fetch/AJAX，无 Vue/React 等框架）+ Node.js（Express）+ MySQL，前后端分离。

## 小组成员

| 角色 | 姓名 | 学号 | 负责文件 | 负责模块 |
| --- | --- | --- | --- | --- |
| 角色4 数据库设计与测试（组长） | 汪英博 | 20240305061 | `sql/init.sql`、`db.js`、`tests/api.test.js`、`README.md` | 四表设计与唯一约束、参数化防注入、全链路自动化测试、部署文档 |
| 角色1 架构与界面交互 | 安梓萌 | 20240305067 | `public/index.html`、`public/styles/main.css`、`public/js/ui.js` | 页面布局与后台视觉、事件委托渲染、统计卡片局部联动、弹窗与 Toast |
| 角色2 前端异步与联调 | 高一卓 | 20240305041 | `public/js/api.js`、`public/js/validator.js` | fetch 封装与错误码捕获、防抖筛选、表单前置校验 |
| 角色3 后端服务与接口 | 张镕岩 | 20240305069 | `server.js`、`routes/*.js`、`middleware/auth.js` | Express 路由与 CORS、token 鉴权与角色中间件、越权 403 拦截 |

各核心文件顶部 `@author` 与上表负责人一一对应。AI 辅助情况见实训报告「AI 协同与纠偏案例」一节。

## 功能一览

- **双角色登录与权限隔离**：学生仅查本人成绩/总学分/平均分，后端校验学号归属，改参查他人返回 403；教师/教务管理员全量 CRUD。
- **成绩 CRUD（教师端）**：按学号/姓名/课程名/学期/及格状态组合筛选（输入防抖）；弹窗新增（必填 + 0~100 校验，同学生+课程+学期重复返回 409）；修改分数；删除二次确认。
- **统计看板**：总记录数、平均分、最高分、及格率，增删改/筛选后 AJAX 局部刷新（无整页刷新）；不及格（<60）标红徽章。
- **选做加分**：成绩 CSV 导出（按当前筛选）；学生/课程基础档案查看。

## 快速启动

前置：Node.js ≥ 18、MySQL ≥ 8.0（或 MariaDB ≥ 10.5）。

```bash
# 1. 导入数据库（一键建库建表 + 16 条初始化成绩数据）
mysql -u root -p < sql/init.sql

# 2. 配置数据库连接：复制 .env.example 为 .env，按本机 MySQL 修改
cp .env.example .env
#    修改位置：.env 中的 DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME / PORT
#    （.env 已被 .gitignore 忽略，不要把真实密码提交到 Git）

# 3. 安装依赖并启动
npm install
npm start
# 浏览器打开 http://127.0.0.1:3000
```

## 测试账号

| 角色 | 用户名 | 密码 |
| --- | --- | --- |
| 学生（汪英博） | `20240305061` | `123456` |
| 学生（李小明，示例数据） | `20240305062` | `123456` |
| 教师/教务管理员 | `T001` | `teacher123` |

密码在库中只存 scrypt 加盐哈希（`users.password_hash`，格式 `salt:hash`），上表为本地联调明文，正式环境务必修改。

## 运行自动化测试

```bash
npm start   # 先启动服务（另一终端）
npm test    # 覆盖登录、越权 403、筛选、新增 201、重复 409、105 分 400、修改、删除、统计、未登录 401 等
```


## API 一览

统一响应格式 `{ code, message, data }`；状态码：200 成功、201 创建、400 参数非法、401 未登录、403 无权限、404 不存在、409 重复冲突。除登录外均需请求头 `Authorization: Bearer <token>`。

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | 公开 | 登录 `{username, password, role}`，返回 token 与用户信息 |
| POST | `/api/auth/logout` | 登录 | 退出登录（销毁 token） |
| GET | `/api/auth/me` | 登录 | 当前用户信息 |
| GET | `/api/scores` | 登录 | 成绩列表，支持 `studentNo/studentName/courseName/term/status(pass\|fail)` 组合筛选；学生强制本人，指定他人学号 403 |
| GET | `/api/scores/stats` | 登录 | 统计：总数/平均分/最高分/及格率/已获学分（与筛选联动） |
| GET | `/api/scores/export.csv` | 教师 | 按当前筛选导出 CSV |
| POST | `/api/scores` | 教师 | 新增成绩 `{studentNo, courseCode, term, score}`，重复 409、分数非法 400、学号/课程不存在 404 |
| PUT | `/api/scores/:id` | 教师 | 修改分数 `{score}` |
| DELETE | `/api/scores/:id` | 教师 | 删除成绩（前端二次确认） |
| GET | `/api/students` | 教师 | 学生档案列表 |
| GET | `/api/courses` | 登录 | 课程档案列表 |

## 目录结构

```text
student-score-system/
├── server.js            # Express 入口：CORS、静态资源、路由挂载、全局异常处理
├── db.js                # MySQL 连接池 + .env 加载，参数化查询封装
├── routes/
│   ├── auth.js          # 登录/登出/当前用户
│   ├── scores.js        # 成绩筛选/统计/新增/修改/删除/CSV 导出（含越权拦截）
│   └── archives.js      # 学生/课程档案查看
├── middleware/
│   └── auth.js          # token 鉴权、角色校验、scrypt 密码校验、统一响应
├── public/
│   ├── index.html       # 登录视图 + 主应用视图（侧边栏/看板/表格/弹窗）
│   ├── styles/main.css  # 现代后台样式
│   └── js/
│       ├── api.js       # fetch 封装：token、res.ok、错误码捕获
│       ├── validator.js # 表单前置校验（必填、0~100）+ 防抖
│       └── ui.js        # 视图切换、事件委托渲染、统计联动、弹窗/Toast
├── sql/init.sql         # 建库建表（唯一约束/外键/CHECK）+ 初始化数据
├── tests/api.test.js    # 全链路 API 自动化测试
└── 小组分工与项目实训报告.docx
```

## 安全设计

- 所有 SQL 使用 mysql2 参数化占位符（`?`），用户输入只进参数数组，严禁字符串拼接，防 SQL 注入。
- 密码 scrypt 加盐哈希存储，常数时间比较；登录失败统一提示防账号枚举；密码/哈希永不回传前端。
- 权限在后端强制：学生查询强制绑定本人学号、增删改一律 403，不依赖前端隐藏按钮。
- 重复录入由应用层提示（409）+ 数据库联合唯一约束 `UNIQUE(student_no, course_code, term)` 双重拦截；分数范围由前后端校验 + 数据库 `CHECK (0~100)` 兜底。

## 常见问题（本地部署踩坑记录）

以下问题均在 macOS + Docker Desktop 本地部署时实际遇到过，按排查顺序记录。

### 1. Docker 容器在跑，但连不上 MySQL：`ERROR 2003 (HY000): Can't connect to MySQL server on '127.0.0.1:3306' (61)`

原因：用 Docker Desktop 界面启动 `mysql:latest` 时没有填宿主机端口（Host port），容器虽然 `Up`，但端口没有映射到本机。用 `docker ps` 检查，`PORTS` 一列只有 `3306/tcp, 33060/tcp`、没有 `0.0.0.0:3306->3306/tcp`，就是没映射；此时容器名通常也是随机的（如 `kind_almeida`），说明 Container name 同样没填上。

解决：删掉重跑，用命令启动更不容易填错（33060 端口不需要映射，Volumes 不需要填）：

```bash
docker rm -f kind_almeida   # 换成 docker ps 里看到的实际容器名
docker run -d --name mysql-score -p 3306:3306 \
  -e MYSQL_ROOT_PASSWORD=123456 \
  -e MYSQL_DATABASE=student_score_system \
  mysql:latest
```

若用界面启动，必须填：Container name `mysql-score`、3306/tcp 左侧 Host port `3306`、环境变量 `MYSQL_ROOT_PASSWORD=123456` 与 `MYSQL_DATABASE=student_score_system`。若 3306 被本机已有 MySQL 占用，改用 `-p 3307:3306`，同时把 `.env` 的 `DB_PORT` 改为 `3307`。

注意：MySQL 容器第一次启动要初始化十几秒，`docker ps` 显示 `Up` 后立刻连接仍可能失败，等半分钟再连；容器起不来或反复退出时看 `docker logs mysql-score`，最常见原因是没设 `MYSQL_ROOT_PASSWORD`。

### 2. 页面能打开，但登录提示「服务器内部错误，请稍后再试」

原因：前端页面是静态文件，能打开只说明 Node 服务起来了，不代表数据库正常。登录是第一次查数据库（查 `users` 表），数据库连不上、表不存在或账号不对时，后端统一返回 500「服务器内部错误」，真实原因打印在 `npm start` 的终端里，先看那里。

最常见的情况是**数据库是空的**：Docker 的 `MYSQL_DATABASE=student_score_system` 只会建一个空库，不会建表、更不会写入教师/学生账号和成绩数据；重建容器后旧容器里的数据也不会自动带过来。必须手动导入初始化脚本（建库 + 四张表 + 测试账号 + 16 条成绩，可重复导入，但会删表重建、清空已有数据）：

```bash
mysql -h 127.0.0.1 -P 3306 -u root -p123456 < sql/init.sql
```

导入后验证（应看到 `students`、`courses`、`users`、`scores` 四张表，`users` 里有 `T001 / teacher`，成绩 16 条）：

```sql
USE student_score_system;
SHOW TABLES;
SELECT username, role FROM users;
SELECT COUNT(*) FROM scores;
```

### 3. `.env` 没改或改完没重启

`.env.example` 里的 `DB_PASSWORD` 是占位值，必须改成与 MySQL 容器一致的密码（上例为 `123456`），`DB_NAME`、`DB_PORT` 也要与实际一致。`.env` 只在服务启动时加载，改完必须在 `npm start` 终端按 `Ctrl+C` 停掉再重新 `npm start`，否则仍用旧配置。

### 4. 按终端报错对症排查

| 终端报错 | 含义 | 处理 |
| --- | --- | --- |
| `ECONNREFUSED 127.0.0.1:3306` | 容器没跑或端口没映射 | `docker ps` 查状态与 `PORTS`，见问题 1 |
| `Access denied for user 'root'` | `.env` 密码与容器不一致 | 改 `.env` 的 `DB_PASSWORD` 后重启服务 |
| `Table 'student_score_system.users' doesn't exist` | 空库未导入 | 执行问题 2 的导入命令 |
| `Unknown database 'student_score_system'` | 库不存在 | 同上，`init.sql` 会一并建库 |

排查顺序：`docker ps`（容器与端口）→ 导入 `sql/init.sql` 并用上面的 SQL 验证 → 核对 `.env` → 重启 `npm start` → 用教师账号 `T001 / teacher123` 登录。

## 已知局限

- token 为服务端内存 session，服务重启后需重新登录；多实例部署需改用 Redis/数据库存 session。
- 学生/课程档案目前为查看（只读），未做档案新增/编辑表单；成绩新增时学号/课程号需手工填写（不存在时后端 404 提示）。
- 统计中的“总学分”为已通过（≥60）课程学分和，与修读学分一并展示；未做加权平均分（GPA）换算。
- 示例学生（李小明等）与成绩为初始化测试数据，正式使用前应替换为真实数据并修改默认密码。
- 未做分页：数据量大时列表与 CSV 导出需加分页/流式导出。
