-- @author 汪英博
-- 学生成绩查询管理系统 数据库初始化脚本（一键导入即可运行）
-- 导入方式：mysql -u root -p < sql/init.sql
-- 测试账号（明文仅用于本地联调，库中只存 scrypt 加盐哈希）：
--   学生：用户名=学号（如 20240305061），密码 123456
--   教师：用户名 T001，密码 teacher123

CREATE DATABASE IF NOT EXISTS student_score_system
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE student_score_system;

-- 关键：强制客户端连接字符集为 utf8mb4，否则在 latin1 默认客户端下导入时
-- 中文会被双重编码入库（表现为姓名/课程名乱码、按中文筛选查不到）
SET NAMES utf8mb4;

-- 为保证可重复导入，先删子表再删父表
DROP TABLE IF EXISTS scores;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS courses;
DROP TABLE IF EXISTS students;

-- 学生表：student_no 唯一，作为身份识别与关联键
CREATE TABLE students (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_no VARCHAR(20)  NOT NULL COMMENT '学号',
  name       VARCHAR(50)  NOT NULL COMMENT '姓名',
  class_name VARCHAR(50)  NOT NULL COMMENT '班级',
  PRIMARY KEY (id),
  UNIQUE KEY uk_students_student_no (student_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='学生表';

-- 课程表：course_code 唯一，credit 支撑学分统计
CREATE TABLE courses (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  course_code  VARCHAR(20)  NOT NULL COMMENT '课程号',
  course_name  VARCHAR(100) NOT NULL COMMENT '课程名',
  credit       DECIMAL(4,1) NOT NULL COMMENT '学分',
  teacher_name VARCHAR(50)  NOT NULL COMMENT '任课教师',
  PRIMARY KEY (id),
  UNIQUE KEY uk_courses_course_code (course_code),
  CONSTRAINT chk_courses_credit CHECK (credit > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='课程表';

-- 登录账号表：学生账号绑定 student_no（后端据此做越权校验），教师 student_no 为空
-- password_hash 为 scrypt 加盐哈希（格式 salt:hash），不存明文密码
CREATE TABLE users (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username      VARCHAR(30)  NOT NULL COMMENT '登录名（学生为学号，教师为工号）',
  password_hash VARCHAR(255) NOT NULL COMMENT 'scrypt 加盐哈希 salt:hash',
  name          VARCHAR(50)  NOT NULL COMMENT '显示姓名',
  role          ENUM('student','teacher') NOT NULL COMMENT '角色',
  student_no    VARCHAR(20)  NULL COMMENT '学生账号绑定的学号',
  PRIMARY KEY (id),
  UNIQUE KEY uk_users_username (username),
  CONSTRAINT fk_users_student FOREIGN KEY (student_no)
    REFERENCES students (student_no) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='登录账号表';

-- 成绩表：联合唯一约束防重复录入，score 0~100 检查约束，外键保证引用完整性
CREATE TABLE scores (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_no  VARCHAR(20)  NOT NULL COMMENT '学号',
  course_code VARCHAR(20)  NOT NULL COMMENT '课程号',
  term        VARCHAR(20)  NOT NULL COMMENT '学期，如 2025-2026-1',
  score       DECIMAL(5,2) NOT NULL COMMENT '分数 0~100',
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_scores_student_course_term (student_no, course_code, term),
  CONSTRAINT chk_scores_score CHECK (score >= 0 AND score <= 100),
  CONSTRAINT fk_scores_student FOREIGN KEY (student_no)
    REFERENCES students (student_no) ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_scores_course FOREIGN KEY (course_code)
    REFERENCES courses (course_code) ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='成绩表';

-- ---------------- 初始化测试数据（示例数据） ----------------
INSERT INTO students (student_no, name, class_name) VALUES
  ('20240305061', '汪英博', '古腾堡24-1'),
  ('20240305062', '李小明', '古腾堡24-1'),
  ('20240305063', '王小红', '古腾堡24-1'),
  ('20240305064', '张小华', '古腾堡24-1'),
  ('20240305065', '刘小强', '古腾堡24-1');

INSERT INTO courses (course_code, course_name, credit, teacher_name) VALUES
  ('CS101', '前端开发高级编程', 3.0, '刘老师'),
  ('CS102', '操作系统',         3.5, '潘老师'),
  ('CS103', '离散数学',         3.0, '王老师'),
  ('CS104', '算法设计与分析',   3.0, '张老师'),
  ('CS105', '人工智能导论',     2.0, '邓老师');

-- 学生密码 123456 / 教师密码 teacher123 的 scrypt 加盐哈希
INSERT INTO users (username, password_hash, name, role, student_no) VALUES
  ('20240305061', '661f252f52af1c7f43720049544678f7:bff281d147eaa62c14d6127e26d14c9146b8437e61da35869bed15160dfa3843ba1dd14f2029e262a30b60b81a85d4c1eb6f6f7bed0af3aa68fe7bc16a1680b2', '汪英博', 'student', '20240305061'),
  ('20240305062', '661f252f52af1c7f43720049544678f7:bff281d147eaa62c14d6127e26d14c9146b8437e61da35869bed15160dfa3843ba1dd14f2029e262a30b60b81a85d4c1eb6f6f7bed0af3aa68fe7bc16a1680b2', '李小明', 'student', '20240305062'),
  ('20240305063', '661f252f52af1c7f43720049544678f7:bff281d147eaa62c14d6127e26d14c9146b8437e61da35869bed15160dfa3843ba1dd14f2029e262a30b60b81a85d4c1eb6f6f7bed0af3aa68fe7bc16a1680b2', '王小红', 'student', '20240305063'),
  ('T001', '663020ffb67193a9c1f39d0fb75f07c3:b0ca3aa1dba0b9dd3c8329ed2fc43192a1cda7bfcdf4e44ffd0d145facdb3ba00859f0c3c21557254bc00c2e10a5bbf5d797ace346f12df3fb348a518023dc67', '教务管理员', 'teacher', NULL);

-- 16 条成绩：覆盖正常/不及格(<60)/多课程/多学期
INSERT INTO scores (student_no, course_code, term, score) VALUES
  ('20240305061', 'CS101', '2025-2026-1', 92),
  ('20240305061', 'CS102', '2025-2026-1', 88),
  ('20240305061', 'CS103', '2025-2026-1', 85),
  ('20240305061', 'CS104', '2025-2026-1', 90),
  ('20240305061', 'CS105', '2025-2026-1', 95),
  ('20240305061', 'CS101', '2025-2026-2', 94),
  ('20240305062', 'CS101', '2025-2026-1', 76),
  ('20240305062', 'CS102', '2025-2026-1', 58),
  ('20240305062', 'CS103', '2025-2026-1', 69),
  ('20240305063', 'CS101', '2025-2026-1', 98),
  ('20240305063', 'CS102', '2025-2026-1', 91),
  ('20240305063', 'CS104', '2025-2026-2', 87),
  ('20240305064', 'CS103', '2025-2026-1', 45),
  ('20240305064', 'CS105', '2025-2026-1', 72),
  ('20240305065', 'CS102', '2025-2026-2', 81),
  ('20240305065', 'CS104', '2025-2026-2', 59);
