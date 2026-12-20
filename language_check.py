def check_languages(page):
    picker = page.locator('#language')
    assert picker.locator('option').count() == 10
    prompt = page.locator('#prompt')
    prompt.evaluate("e=>e.value='Sprache'")
    for code in 'es pt fr ru id hi zh ja en de'.split():
        picker.select_option(code)
        assert page.evaluate('document.documentElement.lang') == code
        assert page.evaluate('localStorage.language') == code
        assert prompt.input_value() == 'Sprache'
        assert page.evaluate('''async () => {
          const {t}=await import('/static/locale.js')
          return document.querySelector('#prompt').placeholder===t('Nachricht an Codex …')
            && document.querySelector('#steps').textContent.trim()===t('Schritte anzeigen')
        }'''), code
    prompt.evaluate("e=>e.value=''")
