import json


def check_queue(browser,url):
    page=browser.new_page()
    sent=[]
    events=[]
    stops=[]

    def intercept(ws):
        def event(name,**data):
            ws.send(json.dumps(dict(event=name,data=data)))

        def receive(raw):
            m=json.loads(raw)
            a=m['action']
            result=None
            if a=='list':
                result=[]
            if a=='models':
                result=[dict(model='test',displayName='Test',supportedReasoningEfforts=[])]
            if a=='quota':
                result={}
            if a=='new':
                result=dict(id='chat',cwd='X:/demo',turns=[])
            if a=='stop':
                stops.append(m['params'])
                if m['params']['turn']=='2':
                    ws.send(json.dumps(dict(event='resolved',data=8)))
                    event('turn/completed',threadId='chat',turn=dict(id='2',status='interrupted'))
            assert a!='answer'
            if a=='send':
                sent.append(m['params'])
                result=str(len(sent))
                event('turn/started',threadId='chat',turn=dict(id=result))
            ws.send(json.dumps(dict(id=m['id'],result=result)))
        events.append(event)
        ws.on_message(receive)
        ws.send(json.dumps(dict(event='ready',data='X:/demo')))

    page.route_web_socket('**/ws*',intercept)
    page.set_default_timeout(5000)
    page.goto(url)
    page.click('#settingsOpen')
    page.click('[data-panel="workflow"]')
    page.check('#queue')
    page.click('#settingsClose')
    page.fill('#prompt','first')
    page.click('#send')
    page.wait_for_selector('#stop')
    page.fill('#prompt','second')
    page.click('#send')
    page.fill('#prompt','third')
    assert len(sent)==1
    events[0]('turn/completed',threadId='chat',turn=dict(id='1',status='completed'))
    page.wait_for_selector('#queueList button',state='detached')
    page.wait_for_selector('#stop')
    assert [s['text'] for s in sent]==['first','second']
    assert page.input_value('#prompt')=='third'
    events[0]('request',id=8,method='item/tool/requestUserInput',
              params=dict(threadId='chat',turnId='2',isBlocking=False,questions=[
                  dict(id='q',header='Name',question='Name?',options=[dict(label='A',description='')])]))
    card=page.locator('#messages .question-card')
    card.locator('.choice').wait_for()
    page.keyboard.press('Escape')
    assert card.locator('.reply').is_disabled()
    assert card.locator('input').input_value()==''
    card.locator('.choice').click()
    card.locator('input').fill('B')
    page.wait_for_timeout(300)
    assert len(sent)==2
    assert card.locator('input').input_value()=='B'
    assert card.locator('[aria-pressed=true]').count()==0
    card.locator('.reply').click()
    card.wait_for(state='detached')
    assert len(sent)==3 and sent[-1]['text']=='Name?\nB'
    assert page.input_value('#prompt')=='third'
    page.click('#send')
    page.fill('#prompt','draft')
    item=dict(type='agentMessage',id='async',delivery='async',phase='final_answer',
              text='Farbe?\n- Rot\n- Blau\n\nGröße?',
              questions=[dict(title='Farbe?',options=['Rot','Blau']),dict(title='Größe?',options=None)])
    events[0]('item/started',threadId='chat',turnId='3',item=item)
    card.locator('.choice').last.wait_for()
    assert card.locator('[aria-pressed=true]').count()==0
    assert page.inner_text('#messages').count('Farbe?')==1
    card.locator('.choice').first.click()
    card.locator('.choice').first.click()
    assert card.locator('[aria-pressed=true]').count()==0 and card.locator('.reply').is_disabled()
    card.locator('.choice').last.click()
    assert card.locator('input').first.input_value()==''
    card.locator('input').last.fill('M')
    events[0]('item/completed',threadId='chat',turnId='3',item=item)
    page.wait_for_timeout(100)
    assert card.locator('.reply').is_disabled()
    assert stops==[dict(id='chat',turn=t) for t in ('2','3')]
    events[0]('turn/completed',threadId='chat',turn=dict(id='3',status='completed',items=[item]))
    page.wait_for_selector('.question-card .reply:enabled')
    assert card.locator('[aria-pressed=true]').inner_text()=='Blau'
    assert card.locator('input').last.input_value()=='M'
    page.press('#prompt','Enter')
    page.wait_for_timeout(150)
    assert len(sent)==3 and page.is_disabled('#send') and page.is_disabled('#new')
    assert page.input_value('#prompt')=='draft\n\nthird'
    card.locator('.reply').click()
    card.wait_for(state='detached')
    assert len(sent)==4 and sent[-1]['text']=='Farbe?\nBlau\n\nGröße?\nM'
    assert sent[-1]['id']=='chat' and page.input_value('#prompt')=='draft\n\nthird'
    events[0]('turn/completed',threadId='chat',turn=dict(id='4',status='completed',items=[item]))
    card.locator('.choice').last.wait_for()
    assert card.locator('[aria-pressed=true]').count()==0
    assert card.locator('.reply').is_disabled()
    card.get_by_text('Schließen',exact=True).click()
    card.wait_for(state='detached')
    assert len(stops)==2 and len(sent)==4 and page.is_enabled('#send')
    page.close()
