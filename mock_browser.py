import json


def check_actions(browser, url):
    page = browser.new_page()
    calls = []

    def intercept(ws):
        def event(kind, data):
            ws.send(json.dumps(dict(event=kind, data=data)))

        def receive(raw):
            msg = json.loads(raw)
            action = msg['action']
            calls.append((action, msg['params']))
            result = None
            count = sum(a==action for a,_ in calls)
            if action=='list' and count==2:
                ws.send(json.dumps(dict(id=msg['id'],error='Verlauf offline')))
                return
            if action=='quota' and count==3:
                ws.send(json.dumps(dict(id=msg['id'],error='Offline')))
                return
            if action == 'list':
                result = [dict(id="orig",cwd="X:/demo",name="Demo" if count==1 else "Neu")]
            elif action == 'models':
                result = [dict(model="test", displayName="Test" if count==1 else "Update",
                               supportedReasoningEfforts=[dict(reasoningEffort="low")],
                               defaultReasoningEffort="low")]
            elif action == 'quota':
                result = dict(primary=dict(left=80-count),secondary=dict(left=70-count))
            elif action in ('resume','fork'):
                turns = [dict(id=t,items=[dict(id=t,type="userMessage",
                         content=[dict(type="text",text=t)])]) for t in ('one','two')]
                result = dict(id='orig' if action=='resume' else 'copy', cwd='X:/demo',
                              turns=turns if action=='resume' else turns[:1])
            elif action == 'send':
                result = 'new'
                event('turn/started', dict(threadId='copy',turn=dict(id='new')))
                event('thread/tokenUsage/updated',dict(threadId='copy',turnId='new',
                    tokenUsage=dict(last=dict(totalTokens=2500),modelContextWindow=10000)))
                questions = [dict(id="q1", header="Layout",question="Welche Ansicht?",
                                  options=[dict(label="Liste", description="Kompakt")]),
                             dict(id="q2",header="Titel",question="Welcher Titel?")]
                event('request',dict(id=10,method='item/tool/requestUserInput',
                                     params=dict(questions=questions,isBlocking=True,
                                                 threadId='copy',turnId='new')))
                event('request',dict(id=11,method='item/commandExecution/requestApproval',
                                     params=dict(command='echo ok')))
                event('request',dict(id=12,method='item/tool/requestUserInput',
                                     params=dict(questions=[dict(id='code',question='PIN?',isSecret=True)],
                                                 isBlocking=True, threadId='copy',turnId='new')))
            elif action == 'stop':
                event('turn/completed',dict(threadId='copy',turn=dict(id='new',status='interrupted')))
            ws.send(json.dumps(dict(id=msg['id'],result=result)))

        ws.on_message(receive)
        event('ready','X:/demo')

    page.route_web_socket('**/ws*', intercept)
    page.set_default_timeout(5000)
    page.goto(url)
    page.locator('#threads .row').wait_for()
    page.click('#settingsOpen')
    page.check('#usage')
    page.click('#settingsClose')
    page.locator('#reload').click()
    assert page.locator('#reload').is_disabled()
    page.get_by_text('Verlauf offline',exact=True).wait_for()
    assert page.locator('#reload').is_enabled()
    assert 'Demo' in page.locator('#threads').inner_text()
    page.locator('#refresh').click()
    page.locator('#refreshStatus.success').wait_for()
    assert page.locator('#primary b').inner_text() == '78 % frei'
    assert page.locator('#secondary progress').evaluate('e=>e.value') == 68
    assert page.locator('#model option').inner_text() == 'Update'
    page.locator('#refresh').click()
    page.locator('#refreshStatus.failed').wait_for()
    assert page.locator('#refresh').is_enabled()
    assert 'Offline' in page.locator('#notice').inner_text()
    count = len(calls)
    page.locator('.row button').last.click()
    page.locator('#pin').click()
    assert page.locator('.row.pinned').count()==1
    page.locator('.row button').last.click()
    page.locator('#pin').click()
    assert page.locator('.row.pinned').count()==0 and len(calls)==count
    page.get_by_text('Neu',exact=True).last.click()
    page.get_by_text('Bearbeiten',exact=True).last.click()
    assert page.locator('#prompt').input_value() == 'two'
    page.locator('#prompt').fill('changed')
    page.locator('#send').click()
    card = page.locator('#messages .question-card')
    card.locator('fieldset').first.wait_for()
    page.keyboard.press('Escape')
    page.wait_for_timeout(500)
    assert card.is_visible() and page.locator('#approval').is_hidden()
    assert card.locator('.reply').is_disabled()
    assert card.locator('[aria-pressed=true]').count()==0
    assert not any(a=='answer' for a,_ in calls)
    card.locator('.choice').click()
    assert card.locator('.reply').is_disabled()
    card.locator('fieldset input').last.fill('Mein Titel')
    page.keyboard.press('Enter')
    assert not any(a=='answer' for a,_ in calls)
    card.locator('.reply').click()
    page.get_by_text('Ablehnen',exact=True).click()
    assert 'Mein Titel' in page.inner_text('.question-summary')
    card.locator('input[type=password]').fill('secret-test')
    card.locator('.reply').click()
    card.wait_for(state='detached')
    assert 'secret-test' not in page.inner_text('#messages')
    assert page.input_value('#prompt')==''
    answers = [p for a,p in calls if a=='answer']
    assert answers[0]['answers']=={'q1':{'answers':['Liste']},'q2':{'answers':['Mein Titel']}}
    assert answers[1]['allow'] is False
    assert answers[2]==dict(key=12,allow=True,answers={'code':{'answers':['secret-test']}})
    busy = page.locator('#busy')
    assert busy.is_visible() and busy.inner_text() == 'Codex denkt'
    assert busy.evaluate("""el => {
        const row = el.parentElement, input = document.querySelector('.composer')
        const style = getComputedStyle(el)
        return row.nextElementSibling === input &&
          Math.abs(row.getBoundingClientRect().bottom - input.getBoundingClientRect().top) < 1 &&
          style.fontSize === '13px' && style.fontWeight === '400' &&
          getComputedStyle(el,'::before').content === 'none'
    }""")
    page.evaluate("""async () => {
      const {stream} = await import('/static/chat.js')
      window.think = e=>stream(e,{turnId:'new',item:{type:'reasoning',id:'r',summary:[]}})
      window.phase = (type)=>stream('item/started',{turnId:'new',item:{type,id:type,text:'Test'}})
      think('item/started')
    }""")
    for enabled in (False, True):
        assert page.locator('.thought-note').is_visible() == enabled
        assert busy.evaluate("e=>getComputedStyle(e).borderTopWidth") == '0px'
        assert busy.inner_text() == 'Codex denkt'
        page.evaluate("think('item/completed')")
        assert busy.inner_text() == 'Codex denkt'
        page.evaluate("phase('commandExecution')")
        assert busy.inner_text() == 'Codex arbeitet'
        page.evaluate("phase('agentMessage')")
        assert busy.inner_text() == 'Codex schreibt'
        page.click('#steps')
        assert busy.inner_text() == 'Codex schreibt'
        page.evaluate("think('item/started')")
    assert '25 %' in page.locator('#context').inner_text()
    assert page.locator('#busy').evaluate("e=>getComputedStyle(e,'::after').animationName")=='thinking-dots'
    page.locator('#prompt').fill('Meine Antwort')
    page.locator('#send').click()
    page.wait_for_function("() => !document.querySelector('#prompt').value")
    assert dict(calls)['steer']==dict(id='copy',turn='new',text='Meine Antwort')
    page.click('#settingsOpen')
    page.click('[data-panel="workflow"]')
    page.check('#queue')
    page.click('#settingsClose')
    page.fill('#prompt','Bitte später')
    page.click('#send')
    assert 'Bitte später' in page.inner_text('#queueList')
    assert sum(a=='send' for a,_ in calls)==1
    page.locator('#stop').click()
    page.locator('#notice').wait_for()
    page.wait_for_function("() => document.querySelector('#primary b').textContent === '76 % frei'")
    assert [a for a,_ in calls][-2:] == ['quota','list']
    assert page.locator('#busy').is_hidden()
    assert page.input_value('#prompt')=='Bitte später'
    assert page.inner_text('#queueList')==''
    assert sum(a=='send' for a,_ in calls)==1
    actions = dict(calls)
    assert actions['fork'] == {'id':'orig','last':'one'}
    assert actions['send']['text']=='changed' and actions['send']['id']=='copy'
    assert actions['stop']==dict(id='copy',turn='new')
    page.close()
