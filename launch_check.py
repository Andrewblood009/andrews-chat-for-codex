"""Exercise the actual startup path with Windows URL handling redirected to a test browser."""
import os
import subprocess
import sys
import time
from pathlib import Path
from urllib.request import urlopen
from urllib.error import URLError

from playwright.sync_api import sync_playwright

os.environ.update(ANDREWSCHAT_PORT="18766", TEMP=str(Path(".tmp").resolve()),
                  TMP=str(Path(".tmp").resolve()))
os.environ.pop("ANDREWSCHAT_NO_BROWSER", None)
url = "http://127.0.0.1:18766"
instrument = """
import os,runpy
os.startfile=lambda url: print("OPEN",url,flush=True)
runpy.run_path("server.py",run_name="__main__")
"""
with sync_playwright() as pw:
    chrome = pw.chromium.launch(channel="chrome", args=["--disable-background-networking"])
    proc = subprocess.Popen([sys.executable, "-c", instrument, "--open"],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    try:
        log = proc.stdout.readline() + proc.stdout.readline()
        assert "OPEN "+url in log, log
        tab = chrome.new_context().new_page()
        tab.goto(url)
        ready = "() => document.querySelector('#model').options.length > 0"
        tab.wait_for_function(ready)
        print(tab.locator("#model option").all_text_contents())
        assert subprocess.run(["cmd.exe","/d","/c","start.bat"], timeout=8,
                              stdin=subprocess.DEVNULL,
                              env={**os.environ,"ANDREWSCHAT_NO_BROWSER":"1"}).returncode == 0
        tab.reload()
        tab.wait_for_function(ready)
        other = tab.context.new_page()
        other.goto(url)
        other.wait_for_function(ready)
        other.close()
        tab.wait_for_timeout(1300)
        assert proc.poll() is None
        start = time.monotonic()
        tab.close()
        log += proc.communicate(timeout=10)[0]
        print(log, "Exit after", round(time.monotonic()-start,2), "s")
        assert proc.returncode == 0 and log.count("OPEN ") == 1
        try:
            urlopen(url, timeout=1)
        except URLError:
            pass
        else:
            raise AssertionError("Server still reachable")
    finally:
        chrome.close()
        if proc.poll() is None:
            proc.terminate()
            proc.wait()
