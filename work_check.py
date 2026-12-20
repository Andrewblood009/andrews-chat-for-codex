from pathlib import Path
import base64


def check_workspace(page, frames):
    page.set_default_timeout(6000)
    frames.clear()
    assert page.locator('#workspaceOpen').is_visible()
    assert page.locator('#mode').count()==0
    page.click('#settingsOpen')
    page.click('[data-panel="workflow"]')
    page.check('#drafts')
    page.check('#queue')
    page.click('#settingsClose')
    page.fill('#prompt', 'Entwurf')
    assert page.evaluate('localStorage.getItem("draft.new."+document.querySelector("#cwd").value)') == 'Entwurf'
    page.fill('#prompt', '')
    assert not page.evaluate('localStorage.getItem("draft.new."+document.querySelector("#cwd").value)')
    png = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')
    page.set_input_files('#pictures',dict(name='pic.png',mimeType='image/png',buffer=png))
    page.wait_for_function("() => document.querySelector('#uploads img')?.naturalWidth===1")
    assert page.is_enabled('#send')
    page.click('#uploads button')
    assert frames == []
    page.fill('#cwd',str(Path.cwd()))
    page.click('#workspaceOpen')
    page.click('#workTabs button:text-is("Dateien")')
    page.locator('.entry').filter(has_text='workspace.py').first.click()
    assert page.input_value('#prompt').startswith('@workspace.py')
    page.fill('#prompt','')
    page.click('#workspaceOpen')
    page.click('#workTabs button:text-is("Git")')
    page.locator('#workBody pre').filter(has_text='##').wait_for()
    page.click('#workTabs button:text-is("Terminal")')
    page.fill('#consoleBody input','Write-Output (20+22)')
    page.once('dialog',lambda dialog:dialog.accept())
    page.press('#consoleBody input','Enter')
    page.locator('#consoleBody pre').filter(has_text='Exit 0').wait_for()
    assert '42' in page.inner_text('#consoleBody pre')
    page.click('#closeWork')
    page.fill('#prompt', '/rev')
    page.click('#suggestions button')
    assert 'Prüfe' in page.input_value('#prompt')
    page.fill('#prompt','')
    assert page.is_visible('#workspaceOpen')
    assert set(frames) == {'workspace'}
    page.set_default_timeout(30000)
