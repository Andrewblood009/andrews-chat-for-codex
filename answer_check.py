def check_answers(page):
    switch = page.locator('#steps')
    full = page.locator('.copy-answer')
    assert full.count() == 1
    switch.click()
    full.click()
    copied = page.evaluate('window.copied')
    assert copied.startswith('**Hallo**')
    assert 'echo hello\nhello\nExit-Code: 0' in copied
    assert '### Denkschritte\n\nTest' in copied and copied.endswith('+example')
    assert copied.index('echo hello') < copied.index('Denkschritte')
    switch.click()
    page.evaluate("""async () => {
      const chat = await import('/static/chat.js')
      const user = id => ({type:'userMessage',id,content:[{type:'text',text:'Question '+id}]})
      const text = (id,text,phase) => ({type:'agentMessage',id,text,phase})
      chat.history([
        {id:'1',items:[user('a'), text('b','First answer','final_answer')]},
        {id:'2',items:[user('a'), text('b','Checking','commentary'),
          {id:'c',type:'reasoning',summary:['Summary']},
          {id:'d',type:'fileChange',changes:[{path:'app.js',diff:'+abc'}]},
          text('e','**Done**','final_answer')]}
      ],()=>{})
      chat.stream('item/agentMessage/delta',{turnId:'3',itemId:'f',delta:'Extra'})
    }""")
    page.get_by_text('Extra',exact=True).wait_for()
    assert full.count() == 2
    assert page.get_by_text('Checking',exact=True).is_visible()
    full.first.click()
    assert page.evaluate('window.copied') == 'First answer'
    full.last.click()
    assert page.evaluate('window.copied') == 'Checking\n\n**Done**\n\nExtra'
    switch.click()
    full.last.click()
    copied = page.evaluate('window.copied')
    assert copied.startswith('Checking\n\n') and copied.endswith('**Done**\n\nExtra')
    assert 'Summary' in copied and 'app.js\n+abc' in copied
    assert 'Question' not in copied and 'First answer' not in copied
    page.evaluate("""async () => {
      const chat = await import('/static/chat.js')
      const push = item=>chat.stream('item/completed',{turnId:'3',item})
      push({type:'userMessage',id:'next',content:[{type:'text',text:'New task'}]})
      push({type:'agentMessage',id:'last',text:'Last answer'})
    }""")
    assert full.count() == 3
    full.last.click()
    assert page.evaluate('window.copied') == 'Last answer'
    switch.click()

    page.evaluate("""async () => {
      const chat = await import('/static/chat.js')
      chat.history([],()=>{})
      window.emit = (event,data)=>chat.stream(event,{turnId:'live',...data})
      window.part = (id,text)=>({type:'agentMessage',id,text,phase:'commentary'})
      emit('item/started',{item:part('one','')})
      emit('item/agentMessage/delta',{itemId:'one',delta:'Pruefe'})
    }""")
    page.get_by_text('Pruefe',exact=True).wait_for()
    page.evaluate("""() => {
      emit('item/agentMessage/delta',{itemId:'one',delta:' die Dateien.'})
      emit('item/completed',{item:part('one','')})
      emit('item/agentMessage/delta',{itemId:'two',delta:'Teste jetzt.'})
    }""")
    page.get_by_text('Teste jetzt.',exact=True).wait_for()
    assert page.get_by_text('Pruefe die Dateien.',exact=True).is_visible()
    assert page.locator('.model-text .line b').all_text_contents() == ['Agent (Codex)','Agent (Codex)']
    assert page.locator('.model-text > .line button').count() == 0
    page.evaluate("""() => {
      emit('turn/completed',{turn:{id:'live',items:[
        part('one','Pruefe die Dateien.'),part('two','Teste jetzt.'),
        {...part('three','Fertig.'),phase:'final_answer'}]}})
    }""")
    assert page.locator('.model-text:visible').count() == 3
    assert page.get_by_text('Text kopieren',exact=True).count() == 0
    assert page.locator('.message-time').count()==3
    page.click('#settingsOpen')
    page.select_option('#language','en')
    page.click('#settingsClose')
    assert page.locator('#steps').inner_text()=='Show steps'
    assert page.locator('.copy-answer').inner_text()=='Copy full answer'
    assert page.locator('#primary b').inner_text().endswith('% left')
    assert page.locator('#prompt').get_attribute('placeholder')=='Message Codex …'
    assert page.evaluate('localStorage.language')=='en'
    page.click('#settingsOpen')
    page.select_option('#language','de')
    page.click('#settingsClose')
    assert full.count() == 1
    full.click()
    assert page.evaluate('window.copied') == 'Pruefe die Dateien.\n\nTeste jetzt.\n\nFertig.'
    page.evaluate("""async () => {
      const chat = await import('/static/chat.js')
      chat.history([{id:'t',startedAt:1700000000,completedAt:1700000005,items:[
        {type:'userMessage',content:[{text:'Hello'}],id:'u',startedAtMs:1700000001000},
        {type:'agentMessage',id:'a',text:'Hi',phase:'final_answer'}]}],()=>{})
    }""")
    assert page.locator('.user time').get_attribute('datetime') == '2023-11-14T22:13:21.000Z'
    assert page.locator('.model-text time').inner_text().startswith('≈')
    switch.click()
    page.evaluate(r"""async () => {
      const chat = await import('/static/chat.js')
      chat.history([],()=>{})
      window.command = 'echo '+ 'a'.repeat(360) + '\nWrite-Output second'
      emit('item/started',{item:{id:'cmd',type:'commandExecution',command:window.command}})
      emit('item/started',{item:{id:'r',type:'reasoning',summary:[]}})
    }""")
    assert page.locator('article.step:visible').count()==2
    thinking = page.locator('.thinking .thought-label')
    assert thinking.inner_text()=='Codex denkt'
    widths = thinking.evaluate("""async el=>{
      const a=el.getAnimations({subtree:true})[0]
      a.pause()
      const sizes=[120,570,1020,1470].map(ms=>{
        a.currentTime=ms
        return parseFloat(getComputedStyle(el,'::after').width)
      })
      a.play()
      return sizes
    }""")
    assert widths[0]<widths[1]<widths[2] and widths[0]==widths[3]
    preview = page.locator('.command-preview')
    for width in (1280,390):
        page.set_viewport_size(dict(width=width,height=800))
        assert preview.evaluate('e=>e.clientHeight<25 && e.scrollWidth<=e.clientWidth')
        assert 'second' not in preview.inner_text()
    page.set_viewport_size(dict(width=1280,height=800))
    preview.click()
    page.evaluate(r"""() => {
      emit('item/commandExecution/outputDelta',{itemId:'cmd',delta:'line1\\nline2'})
      emit('item/reasoning/summaryTextDelta',{itemId:'r',summaryIndex:0,delta:'**Plan**'})
      emit('item/completed',{item:{id:'r',type:'reasoning',summary:[]}})
    }""")
    page.locator('article details').last.locator('summary').click()
    assert page.locator('article details strong').inner_text()=='Plan'
    assert page.locator('article details[open]').count()==2
    assert page.locator('.thinking').count()==0
    page.evaluate("""() => {
      emit('item/started',{item:{id:'empty',type:'reasoning',summary:[]}})
      emit('turn/completed',{turn:{id:'live',items:[]}})
    }""")
    assert page.locator('.thought-note').inner_text()=='Denkschritt ohne Zusammenfassung'
    assert page.locator('.thought-note details,.thinking').count()==0
    page.click('#settingsOpen')
    page.select_option('#language','en')
    page.click('#settingsClose')
    assert page.locator('.thought-note').inner_text()=='Reasoning step without a summary'
    page.click('#settingsOpen')
    page.select_option('#language','de')
    page.click('#settingsClose')
    assert page.locator('article pre code').first.text_content()==page.evaluate('window.command')
    assert page.locator('article pre code').last.text_content()=='line1\\nline2'
    switch.click()
