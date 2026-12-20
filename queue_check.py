import json


def check_queue(browser,url):
    page=browser.new_page()
    sent=[]
    events=[]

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
                assert m['params']==dict(id='chat',turn='2')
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
    page.select_option('#mode','enterprise')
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
    page.wait_for_selector('#approval .choice')
    page.keyboard.press('Escape')
    assert page.is_disabled('#allow')
    assert page.input_value('#approval input')==''
    page.click('#approval .choice')
    page.fill('#approval input','B')
    page.wait_for_timeout(300)
    assert len(sent)==2
    assert page.input_value('#approval input')=='B'
    page.click('#allow')
    page.wait_for_selector('#approval',state='hidden')
    assert len(sent)==3 and sent[-1]['text']=='Name?\nB'
    assert page.input_value('#prompt')=='third'
    page.close()
