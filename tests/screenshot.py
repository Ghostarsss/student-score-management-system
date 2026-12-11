# @author 汪英博
# 界面截图脚本（Playwright + Chromium 无头浏览器）：登录页 / 教师看板 / 学生成绩页
# 前置：服务已启动（npm start），且已安装 playwright 与 chromium
# 运行：python3 tests/screenshot.py
import os
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:3000")
OUT = os.path.join(os.path.dirname(__file__), "..", "docs", "screenshots")
os.makedirs(OUT, exist_ok=True)
CHROME = os.environ.get("CHROME_PATH")  # 可选：指定已有 Chromium 可执行文件

with sync_playwright() as p:
    kwargs = {"executable_path": CHROME} if CHROME else {}
    browser = p.chromium.launch(**kwargs)
    page = browser.new_page(viewport={"width": 1440, "height": 900})

    # 1. 登录页
    page.goto(BASE)
    page.wait_for_selector("#loginBtn")
    page.screenshot(path=os.path.join(OUT, "01-登录页.png"))

    # 2. 教师看板（统计卡片 + 全量成绩表 + 不及格标红）
    page.click("#tabTeacher")
    page.fill("#loginUsername", "T001")
    page.fill("#loginPassword", "teacher123")
    page.click("#loginBtn")
    page.wait_for_selector("#scoreTbody tr")
    page.wait_for_timeout(3000)
    page.screenshot(path=os.path.join(OUT, "02-教师看板.png"))
    page.click("#logoutBtn")
    page.wait_for_selector("#loginBtn")

    # 3. 学生成绩页（仅本人成绩 + 总学分/平均分）
    page.click("#tabStudent")
    page.fill("#loginUsername", "20240305061")
    page.fill("#loginPassword", "123456")
    page.click("#loginBtn")
    page.wait_for_selector("#scoreTbody tr")
    page.wait_for_timeout(3000)
    page.screenshot(path=os.path.join(OUT, "03-学生成绩页.png"))

    browser.close()
print("screenshots saved to", os.path.abspath(OUT))
