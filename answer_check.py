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
    assert page.locator('.model-text .line b').all_text_contents() == ['Codex','Codex']
    assert page.locator('.model-text > .line button').count() == 0
    page.evaluate("""() => {
      emit('turn/completed',{turn:{id:'live',items:[
        part('one','Pruefe die Dateien.'),part('two','Teste jetzt.'),
        {...part('three','Fertig.'),phase:'final_answer'}]}})
    }""")
    assert page.locator('.model-text:visible').count() == 3
    assert page.get_by_text('Text kopieren',exact=True).count() == 0
    assert full.count() == 1
    full.click()
    assert page.evaluate('window.copied') == 'Pruefe die Dateien.\n\nTeste jetzt.\n\nFertig.'
