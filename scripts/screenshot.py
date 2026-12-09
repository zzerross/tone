"""데스크톱/모바일 스크린샷과 콘솔 오류 확인.

먼저 저장소 루트에서 `python3 -m http.server 8000`을 띄운 뒤 실행한다.
Playwright(python)가 필요하다. 결과는 shots/ 에 저장된다 (git에는 올리지 않음).
"""
import asyncio
import os
import sys

from playwright.async_api import async_playwright

BASE = os.environ.get("BASE", "http://localhost:8000")
OUT = "shots"
SIZES = [(1280, 900, "desktop"), (390, 844, "mobile")]
PAGES = ["map", "chain"]


async def main():
    os.makedirs(OUT, exist_ok=True)
    problems = []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for w, h, tag in SIZES:
            page = await browser.new_page(viewport={"width": w, "height": h})
            page.on("pageerror", lambda e: problems.append(f"pageerror: {e}"))
            page.on("console", lambda m: problems.append(f"console {m.type}: {m.text}") if m.type == "error" and "fonts.g" not in (m.location or {}).get("url", "") else None)
            for name in PAGES:
                await page.goto(f"{BASE}/#{name}")
                await page.wait_for_timeout(800)
                path = f"{OUT}/{name}-{tag}.png"
                await page.screenshot(path=path, full_page=True)
                sw = await page.evaluate("document.documentElement.scrollWidth")
                if sw > w:
                    problems.append(f"{name}-{tag}: 가로 스크롤 발생 ({sw}px > {w}px)")
                print("saved", path)
        await browser.close()
    print("\n".join(problems) if problems else "문제 없음")
    sys.exit(1 if any(x.startswith("pageerror") or "가로 스크롤" in x for x in problems) else 0)


asyncio.run(main())
