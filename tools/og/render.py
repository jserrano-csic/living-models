"""Render the link-preview images in assets/og/.

The build copies these images to the website. Run this script after adding a card or changing a page's look.
It needs Python, Playwright, and a Chromium-based browser:
    pip install playwright && python -m playwright install chromium
    npm run build && python tools/og/render.py
A card without its own image falls back to assets/og/living-models.png.
"""
import asyncio
import os
import sys
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "og"
DIST = ROOT / "dist"


async def main(browser_path=None):
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=browser_path) if browser_path else await p.chromium.launch()
        # The project image, in the two sizes that link previews and GitHub expect.
        for w, h, name in [(1200, 630, "living-models.png"), (1280, 640, "github-social-preview.png")]:
            page = await browser.new_page(viewport={"width": w, "height": h})
            await page.goto((ROOT / "tools" / "og" / "preview.html").as_uri())
            await page.wait_for_timeout(500)
            await page.screenshot(path=str(OUT / name))
            await page.close()
        # One image per card: the first screen of its page, after the simulation has run for a few seconds.
        page = await browser.new_page(viewport={"width": 1200, "height": 630})
        for html in sorted(DIST.glob("*.html")):
            if html.name == "index.html":
                continue
            await page.goto(html.as_uri())
            await page.wait_for_timeout(6000)
            await page.screenshot(path=str(OUT / f"{html.stem}.jpg"), type="jpeg", quality=82)
            print("rendered", html.stem)
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("CHROME_PATH")))
