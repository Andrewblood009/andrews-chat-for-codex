import os
import subprocess
import time
from pathlib import Path
from urllib.request import urlopen
from urllib.error import URLError
from playwright.sync_api import sync_playwright

os.environ.update(TEMP=str(Path('.tmp').resolve()), TMP=str(Path('.tmp').resolve()),
                  ANDREWSCHAT_NO_BROWSER='1')
os.environ['ANDREWSCHAT_PORT'] = '18765'
url = "http://127.0.0.1:18765"
if not Path('.tmp/voice-test.wav').is_file():
    Path('.tmp').mkdir(exist_ok=True)
    subprocess.run(['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',
                    'tests/voice_fixture.ps1'], check=True)
proc = subprocess.Popen(['cmd.exe','/d','/c','start.bat'],stdin=subprocess.DEVNULL)
try:
    for _ in range(60):
        try:
            with urlopen(url, timeout=1) as response:
                response.read()
            break
        except URLError:
            time.sleep(.2)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome',args=[
            '--disable-background-networking','--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
            '--use-file-for-fake-audio-capture='+str(Path('.tmp/voice-test.wav').resolve())])
        page = browser.new_page()
        page.on('pageerror', lambda error: print('ERROR',error))
        page.on('console', lambda msg: print(msg.text[:120]) if msg.type=='error' else None)
        frames = []
        import json
        page.on('websocket', lambda ws: ws.on('framesent', lambda raw: frames.append(json.loads(raw)['action'])))
        page.goto(url)
        assert page.title() == "Andrew's Chat for Codex"
        assert page.locator(".brand span").inner_text() == page.title()
        page.wait_for_function("""() => document.querySelector('#model').options.length &&
            document.querySelector('#threads').textContent &&
            document.querySelector('#limits').textContent.includes('%')""")
        from work_check import check_workspace
        check_workspace(page, frames)
        print('Notice',page.locator('#notice').inner_text()[:250])
        print('Models, threads',page.locator('#model option').count(),page.locator('.row').count())
        assert page.locator('#model option').count()
        assert page.locator('#threads').inner_text()
        assert '%' in page.locator('#limits').inner_text()
        frames.clear()
        page.locator('#reload').click()
        assert page.locator('#reload span').evaluate("e => getComputedStyle(e).animationName") == 'rotate-arrow'
        assert page.locator('#reload').is_disabled()
        page.locator('#reload[aria-busy=false]').wait_for(timeout=15000)
        assert page.locator('#reload').is_enabled()
        assert frames == ['list']
        frames.clear()
        page.locator('#prompt').fill('Entwurf')
        page.locator('#effort').select_option(index=1)
        selection = page.locator('#effort').input_value()
        page.locator('#refresh').click()
        assert page.locator('#refresh span').evaluate("e => getComputedStyle(e).animationName") == 'rotate-arrow'
        assert page.locator('#refresh').is_disabled()
        page.locator('#refreshStatus.success').wait_for(timeout=15000)
        assert sorted(frames) == ['list','models','quota']
        assert page.locator('#prompt').input_value() == 'Entwurf'
        assert page.locator('#effort').input_value() == selection
        assert page.locator('#refresh').is_enabled()
        print('Live refresh', frames, page.locator('#refreshStatus').inner_text()[2:])
        page.locator('.suggest button').first.click()
        assert page.locator('#send').is_enabled()
        page.evaluate("""async () => {
          const chat = await import('/static/chat.js')
          chat.history([{id:'t',items:[{type:'userMessage',id:'u',content:[{type:'text',text:'Hi'}]}]}],()=>{})
          const push = (e,p)=>chat.stream('item/'+e,{turnId:'t',...p})
          push('agentMessage/delta',{itemId:'a',delta:'**Hallo**\\n\\n'})
          push('agentMessage/delta',{itemId:'a',delta:'|a|b|\\n|-|-|\\n|1|2|\\n\\n```python\\nprint(42)\\n```'})
          push('started',{item:{type:'commandExecution',id:'c',command:'echo hello'}})
          push('commandExecution/outputDelta',{itemId:'c',delta:'hello'})
          push('completed',{item:{type:'commandExecution',id:'c',exitCode:0}})
        }""")
        page.locator('article strong').wait_for()
        assert page.locator('article strong').inner_text()=='Hallo'
        assert page.locator('td').count()==2
        assert page.locator('.hljs-number').count()
        switch = page.get_by_role('switch', name='Schritte anzeigen', exact=True)
        for width in (1280, 620, 480, 390, 320):
            page.set_viewport_size(dict(width=width,height=800))
            effort = page.locator('#effort').bounding_box()
            steps = switch.bounding_box()
            assert steps['x'] >= effort['x'] + effort['width'], width
            assert abs(steps['y']-effort['y']) < 5, width
            assert steps['x'] + steps['width'] <= width, width
        page.set_viewport_size(dict(width=1280,height=800))
        assert page.locator('article details').is_hidden()
        assert page.locator('article.user').is_visible()
        assert page.locator('article strong').is_visible()
        switch.click()
        assert page.locator('article details').is_visible()
        assert 'Exit 0' in page.locator('article summary').inner_text()
        assert 'hello' in page.locator('article details pre').last.text_content()
        switch.click()
        page.evaluate('''async () => {
          const chat = await import('/static/chat.js')
          chat.stream('item/started',{turnId:'t',item:{type:'reasoning',id:'r',summary:['Test']}})
          chat.stream('turn/diff/updated',{turnId:'t',diff:'+example'})
        }''')
        assert page.locator('article.step:visible').count() == 0
        switch.click()
        assert page.locator('article.step:visible').count() == 3
        assert page.evaluate("localStorage.showSteps") == 'true'
        switch.click()
        page.evaluate("navigator.clipboard.writeText = async s => window.copied=s")
        page.locator('.answer > button.copy-answer:last-child').click()
        assert page.locator('.copy-answer').inner_text() == 'Kopiert'
        assert page.evaluate("window.copied") == '**Hallo**\n\n|a|b|\n|-|-|\n|1|2|\n\n```python\nprint(42)\n```'
        from answer_check import check_answers
        check_answers(page)
        frames.clear()
        page.evaluate(r"""async () => {
          const chat = await import('/static/chat.js')
          window.longText = Array.from({length:18},(_,i)=>'Zeile '+i).join('\n')
          chat.history([{id:'long',items:[{type:'userMessage',id:'u',
            content:[{type:'text',text:longText}]}]}],()=>{})
        }""")
        fold = page.locator('.user .fold')
        fold.wait_for(timeout=4000)
        preview = page.locator('.user .preview')
        assert 170 < preview.bounding_box()['height'] < 185
        preview.click()
        assert preview.bounding_box()['height'] > 400
        fold.click()
        page.locator('.user .line button').last.click()
        assert page.evaluate('window.copied === window.longText')
        assert fold.get_attribute('aria-expanded')=='false'
        assert frames==[]
        page.locator('#settingsOpen').click()
        page.locator('#timestamps').uncheck()
        page.locator('#usage').check()
        page.locator('#collapse').uncheck()
        assert preview.bounding_box()['height']>400
        page.locator('#collapse').check()
        assert page.locator('select:has(option[value=en])').count()==1
        assert page.locator('#settings #language').count()==1
        assert page.locator('#settings #prefSteps, #settings #steps').count()==0
        from language_check import check_languages
        check_languages(page)
        page.select_option('#language','en')
        page.get_by_text('Templates',exact=True).click()
        page.locator('#templateTitle').fill('Review')
        page.locator('#templateText').fill('Review this project.')
        page.locator('#saveTemplate').click()
        page.locator('#insertTemplate').click()
        assert 'Review this project.' in page.locator('#prompt').input_value()
        assert frames==[]
        page.click('#settingsOpen')
        page.select_option('#language','de')
        page.click('#settingsClose')
        page.locator('#prompt').fill('Test')
        page.locator('#mic').click()
        page.locator('#mic.recording').wait_for(timeout=5000)
        assert page.locator('#send').is_disabled()
        page.wait_for_timeout(4100)
        page.locator('#mic').click()
        dots = page.locator('#voiceInfo.transcribing')
        assert dots.evaluate("e=>getComputedStyle(e,'::after').animationName") == 'thinking-dots'
        page.locator('#dictation').wait_for(state='hidden',timeout=60000)
        assert dots.count() == 0
        transcript = page.locator('#prompt').input_value()
        print('Diktat',transcript,page.locator('#notice').inner_text())
        assert transcript.startswith('Test ') and 'projekt' in transcript.lower()
        page.keyboard.press('Alt+m')
        page.locator('#mic.recording').wait_for(timeout=5000)
        page.keyboard.press('Escape')
        assert page.locator('#prompt').input_value()==transcript
        from mock_browser import check_actions
        check_actions(browser, url)
        from queue_check import check_queue
        check_queue(browser,url)
        page.close()
        browser.close()
    assert proc.wait(timeout=15)==0
    print('Browser checks passed')
finally:
    if proc.poll() is None:
        proc.wait(timeout=20)
