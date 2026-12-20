from pathlib import Path
from playwright.sync_api import sync_playwright
import os

os.environ['TEMP'] = os.environ['TMP'] = str(Path('.tmp').resolve())
with sync_playwright() as pw:
    chrome = pw.chromium.launch(channel='chrome')
    page = chrome.new_page(timezone_id="Europe/Vienna")
    page.route("http://127.0.0.1:18767/**", lambda r: r.fulfill(
        path=Path("static") / (r.request.url.partition('/static/')[2] or "index.html")))
    page.route_web_socket('**/ws*',lambda ws: None)
    page.clock.set_fixed_time("2026-12-19T08:30:00+01:00")
    page.goto("http://127.0.0.1:18767/")
    page.evaluate("""async () => {
      const ui = await import('/static/ui.js')
      ui.quota({primary:{left:100,reset:'2026-12-19T12:53:06+01:00'},
                secondary:{left:100,reset:'2026-12-25T15:40:08+01:00'}})
    }""")
    assert page.locator('#primary small span').last.inner_text() == '04:23:06'
    assert page.locator('#secondary small span').last.inner_text() == '6 T. 07:10:08'
    assert page.locator('#secondary time').inner_text() == '25.12. · 15:40:08'
    page.evaluate("document.body.classList.add('closed')")
    for width in [1280,931,768,530,481,421,420,390,320]:
        page.set_viewport_size(dict(width=width,height=720))
        assert page.locator('#limits').evaluate("""box => {
          const nodes = [box,...box.querySelectorAll('small, .line')]
          return box.getBoundingClientRect().right <= innerWidth &&
            nodes.every(n => n.scrollWidth <= n.clientWidth)
        }"""), width
        page.locator('#limits').screenshot(path=f'.tmp/limits{width}.png')
    chrome.close()
