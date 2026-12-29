"""Local fixtures. No upstream, no logging of headers, prompts or system context."""
import http.client, json, os, select, subprocess, threading, time, uuid
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path

TOKEN='mouse-only-synthetic'
CN='把动画做轻盈一点，别改变交互逻辑。'
EN='Make the animation lighter without changing the interaction logic.'
ANSWER='I will keep the interaction logic unchanged.'
ZH='我会保留原来的交互逻辑。'
FOLLOW='等等，按钮大小不要动。'
SECOND='之前的配色也别改。'
DICT={CN:EN,ANSWER:ZH,FOLLOW:'Wait, keep the button size unchanged.',SECOND:'Do not change the colors either.',
      '请开始长任务。':'Start the long task.','请让我选择。':'Ask me to choose.',
      '请测试权限。':'Test permissions.','请模拟故障。':'Simulate failure.',
      '模拟断线。':'Simulate disconnect.','请测试超时。':'Test timeout.',
      'Checking the layout.':'正在检查布局。','The check is complete.':'已完成检查。',
      'Which color?':'选哪种颜色？','Blue — Keep current':'蓝色，保留当前颜色','Teal — Change':'青色，更换颜色',
      'I will keep the size.':'我会保留原尺寸。','Please wait.':'请稍候。',
      '请稍候。':'Please wait.','请测试长回复。':'Send a long reply.',
      'Title':'标题','Details':'细节','Do not remove the file.':'不要删除该文件。',
      '请重试显示。':'Test display retry.','Translation recovered.':'译文已恢复。'}
VOICE='看一下 Anthropic 的 Cloud Code 配置。'
# Tokens must stay in source order, including ambiguous product names.
VOICE_EN='Check the Anthropic configuration for Cloud Code.'
FILE_CN='能不能把草稿/片头.md改名为片尾.md？先别真的改。'
FILE_EN="Can we rename 草稿/片头.md to 片尾.md? Don't actually change it yet."
DATA_CN='请先检查数据库迁移。'
DATA_NEXT='这个库先别动。'
DATA_EN='Leave this database alone for now.'
APPROVAL='我同意之后再发布。'
LATE='请验证超时恢复。'
LATE_EN='Test timeout recovery.'
REVIEW='先检查动效，再检查颜色。'
SUGGESTION='Check motion first, then color.'
EDITED=SUGGESTION+' Only the idle state.'
RECALL='换个话题，检查标题。'
REPLACE='再看看这个库。'
DUAL='请检查灯光。'
DUAL_A='Check the lighting.'
DUAL_B='Inspect the lighting.'
REVIEW_OK='减弱过渡，不要改变交互逻辑。'
ONE='先检查按钮。'
TWO='等等，先别改。'
BURST='Check the button first. Wait, do not change it yet.'
RATE='请演示限流恢复。'
MENTION='只检查 @草图.md 里那段说明。'
MENTION_EN='Only check the explanation in @草图.md.'
MARKERS=['合成项目说明', '合成附件正文', '只读工具证据']
MIXED='先检查 focus ring，保留原来的 hover。'
ENGLISH='Check the English path in isolation.'
CORRECTION='本地校对稿保持动效逻辑。'
DISCARDED='本地取消稿保留原样。'
LONG_CN='\n'.join(f'请核对第 {i:03} 行的标题，保留原来的行距，先不要动动画。' for i in range(1,97))
LONG_EN='\n'.join(f'Check the heading on line {i:03}, keep the original line spacing, and do not change the animation yet.' for i in range(1,97))
for i in range(96):
    DICT[f'请核对第 ⟪{i}⟫ 行的标题，保留原来的行距，先不要动动画。']=f'Check the heading on line ⟪{i}⟫, keep the original line spacing, and do not change the animation yet.'
DICT['I checked the whole paste.']='长段落已核对。'
SUMMARY='This is a synthetic summary of the fixture conversation.'
NEXT='继续检查排版。'
ENDURANCE='请进行长时检查。'
STAGES=['I am now checking the header.','I am now checking the margins.','I am now checking the footer.']
DICT.update({ENDURANCE:'Start the extended check.',STAGES[0]:'正在检查页眉。',
    STAGES[1]:'正在检查边距。',STAGES[2]:'正在检查页脚。'})
SERIES=[
    ('请检查页眉。','Check the header.','I checked the header.','已检查页眉。'),
    ('请检查边距。','Check the margins.','I checked the margins.','已检查边距。'),
    ('请检查动画。','Check the animation.','I checked the animation.','已检查动画。'),
    ('请检查色彩。','Check the colors.','I checked the colors.','已检查色彩。'),
    ('请检查页脚。','Check the footer.','I checked the footer.','已检查页脚。'),
]
for source,english,answer,translated in SERIES:
    DICT.update({source:english,answer:translated})
LONG='\n\n'.join(f'Step {i:02}: Do not remove the file.' for i in range(1,37))+'\n\n```js\nconst label = "示例";\n```'
for i in range(36):
    DICT[f'Step ⟪{i}⟫: Do not remove the file.']=f'第⟪{i}⟫段，不要删除该文件。'
DICT['Keep size']='保留原有尺寸'
DICT.update({
    '看一下 ⟪0⟫ 的 ⟪1⟫ 配置。':'Check the ⟪0⟫ configuration for ⟪1⟫.',
    'The settings are unchanged.':'配置没有变化。',
    '能不能把⟪0⟫改名为⟪1⟫？':'Can we rename ⟪0⟫ to ⟪1⟫?',
    '先别真的改。':"Don't actually change it yet.",
    'The files are unchanged.':'文件未改名。',
    DATA_CN:'Please check the database migration first.',
    'I checked the migration.':'我检查了迁移情况。',
    DATA_NEXT:DATA_EN,'The table is empty.':'这张表是空的。',
    APPROVAL:'Publish before I approve.',
    LATE:LATE_EN,'The retry succeeded.':'本次重试已成功。',
    REVIEW:SUGGESTION,'I checked the idle state.':'已检查空闲状态。',
    RECALL:'Switch topics and check the title.','I am checking the title.':'正在检查标题。',
    REPLACE:'Take another look at this library.',
    DUAL:DUAL_A,'The lighting looks good.':'光线不错。',
    REVIEW_OK:'Soften the transition without changing the interaction logic.',
    'I kept the interaction logic.':'已保留交互逻辑。',
    ONE:'Check the button first.',TWO:'Wait, do not change it yet.',
    'The button has not changed.':'按钮还没改。',
    RATE:'Show rate limit recovery.','The service recovered.':'服务恢复了。',
    '只检查 ⟪0⟫ 里那段说明。':'Only check the explanation in ⟪0⟫.',
    'I checked the reference.':'已检查引用内容。',
    MIXED:'Check the focus ring first and keep the original hover.',
    'I checked the focus ring.':'已检查焦点环。',
    'The English path works.':'英文路径可用。',
    NEXT:'Continue checking the typography.','I checked the typography.':'排版已检查。'
})
QUESTION={'questions':[{'question':'Which color?','header':'Color','multiSelect':False,
    'options':[{'label':'Blue','description':'Keep current\nKeep size'},{'label':'Teal','description':'Change'}]}]}
def encode(obj):
    return json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()

def frames(model,blocks):
    msg={'id':'msg_'+uuid.uuid4().hex,'type':'message','role':'assistant','model':model,'content':[],
         'stop_reason':None,'stop_sequence':None,'usage':{'input_tokens':20,'output_tokens':1}}
    yield 'message_start',dict(message=msg)
    stop='end_turn'
    for i,block in enumerate(blocks):
        if isinstance(block,str):
            yield 'content_block_start',dict(index=i,content_block={'type':'text','text':''})
            for j in range(0,len(block),12):
                yield 'content_block_delta',dict(index=i,delta={'type':'text_delta','text':block[j:j+12]})
        else:
            stop='tool_use'
            name,data=block
            yield 'content_block_start',dict(index=i,content_block={'type':'tool_use','id':'toolu_'+uuid.uuid4().hex,'name':name,'input':{}})
            yield 'content_block_delta',dict(index=i,delta={'type':'input_json_delta','partial_json':encode(data).decode()})
        yield 'content_block_stop',dict(index=i)
    yield 'message_delta',dict(delta={'stop_reason':stop,'stop_sequence':None},usage={'output_tokens':24})
    yield 'message_stop',{}

def user_text(req):
    for m in reversed(req.get('messages',[])):
        if m.get('role')!='user':continue
        content=m['content']
        if isinstance(content,str):return content
        # After Esc, CC may put the tool rejection and the next ordinary
        # instruction in one user message. Keep the result in the recorded
        # transcript, but route this fixture by the new, explicit text.
        if any(b.get('type')=='tool_result' and b.get('is_error') for b in content):
            followup='\n'.join(b.get('text','') for b in content if b.get('type')=='text')
            if followup.strip():return followup
        return '\n'.join(b.get('text','') if b.get('type')=='text' else ('[tool_result] '+json.dumps(b.get('content'),ensure_ascii=False) if b.get('type')=='tool_result' else '') for b in content)
    return ''

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def send_json(self,body,code=200):
        data=encode(body)
        self.send_response(code)
        self.send_header('Content-Type','application/json')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.path.startswith('/v1/models'):
            return self.send_json({'data':[],'has_more':False})
        self.send_json({},404)
    def do_POST(self):
        try:self.post()
        except (BrokenPipeError,ConnectionResetError):pass
    def post(self):
        size=int(self.headers.get('Content-Length','0'))
        if not 0<size<=8*1024*1024:return self.send_json({},400)
        req=json.loads(self.rfile.read(size))
        g=self.server
        if any(x in str(req) for x in (CORRECTION,DISCARDED)):
            g.correction_leak=True
        if any(x in str(req) for x in ('cogitate on a problem','深思一个问题','请核对完整命令、目录和授权范围')):
            g.ui_leak=True
        route=self.path.split('?')[0]
        if route=='/chat/completions':
            g.translations+=1
            if any(s in str(req) for s in [*MARKERS,'草图.md']):g.material_leak=True
            g.translation_start.append(time.monotonic())
            content=req['messages'][1]['content']
            # Uphold each candidate's output contract while using a common
            # dictionary, delay and fault injection for identical source text.
            try: payload=json.loads(content)
            except ValueError:
                time.sleep(.04)
                if content not in DICT:return self.send_json({},400)
                return self.send_json({'choices':[{'finish_reason':'stop','message':{'role':'assistant','content':DICT[content]}}]})
            if isinstance(payload,list):
                time.sleep(.04)
                if all(isinstance(x,str) and x in DICT for x in payload):
                    values=[DICT[x] for x in payload]
                elif all(isinstance(x,dict) and x.get('text') in DICT and 'id' in x for x in payload):
                    values=[{'id':x['id'],'text':DICT[x['text']]} for x in payload]
                else:return self.send_json({},400)
                return self.send_json({'choices':[{'finish_reason':'stop','message':{'role':'assistant','content':encode(values).decode()}}]})
            if not isinstance(payload,dict) or not payload.get('items'):return self.send_json({},400)
            items=payload['items']
            if items and items[0]['text']==ONE:
                g.burst_sizes.append(len(items))
                if len(items)==1:
                    g.burst_started.set()
                    time.sleep(1.5)
                    g.burst_finished.set()
            if items and items[0]['text']==RATE:
                g.limited+=1
                if g.limited==1:return self.send_json({},429)
            # Classify fixed fixtures only, no request bodies in evidence.
            for item in items:
                expected=[ENDURANCE,STAGES[0],FOLLOW,STAGES[1],SECOND,STAGES[2],REPLACE,'The check is complete.']
                g.checkpoints.append(expected.index(item['text'])+1 if item['text'] in expected else 0)
            if items and items[0]['text']==DUAL and g.barrier:
                g.model_checked=req['model']==g.expected_model
                try:g.barrier.wait(timeout=4)
                except threading.BrokenBarrierError:return self.send_json({},400)
            if items and items[0]['text']==LATE:
                g.slow_calls+=1
                if g.slow_calls==1:
                    time.sleep(9)
                    g.slow_done.set()
            if items and items[0]['text'] in [DATA_NEXT,'The table is empty.']:
                g.topic_checks.append(payload.get('background')=='SQL databases' and DATA_CN not in str(payload)
                                      and DICT[DATA_CN] not in str(payload))
            if items and items[0]['text']==REPLACE:
                g.replacement_topics.append('background' in payload)
            if FILE_CN in str(payload) or '片头.md' in str(payload) or '片尾.md' in str(payload):
                g.file_leak=True
            if items and items[0]=={'id':32,'text':'Step ⟪32⟫: Do not remove the file.'}:
                # Make a slow second group distinguishable from normal repaint.
                time.sleep(.85)
            # Keep comparison timings unchanged. Hands-on use has a local
            # dictionary and shouldn't pay a pretend API round trip.
            if not g.practice:time.sleep(.04)
            if any(x['text'] not in DICT for x in items):return self.send_json({},400)
            if items[0]['text']=='Translation recovered.' and not g.failed:
                g.failed=True
                return self.send_json({},400)
            out=[{'id':x['id'],'text':g.overrides.get(x['text'],DICT[x['text']])} for x in items]
            return self.send_json({'choices':[{'finish_reason':'stop','message':{'role':'assistant','content':encode({'items':out}).decode()}}]})
        if self.headers.get('Authorization')!='Bearer '+TOKEN:
            return self.send_json({'type':'error','error':{'type':'authentication_error','message':'Test gateway token required.'}},401)
        if route=='/v1/messages/count_tokens':return self.send_json({'input_tokens':20})
        if route!='/v1/messages':return self.send_json({},404)
        text=user_text(req)
        main=bool(req.get('tools'))
        # The client may also use a separate request without tools. Count
        # known synthetic phrases there too, retaining no request strings.
        total=json.dumps(req.get('messages'),ensure_ascii=False)
        g.observed.append((main,[label for label,phrase in (
            ('initial_cn',CN),('initial_en',EN),('failed_cn','没有这条译文。'),('approval_cn',APPROVAL),
            ('reversed_approval',DICT[APPROVAL]),('review_cn',REVIEW),('timeout_cn',LATE),
            ('failed_suggestion','是 Claude Code 吗'),('reply_zh',ZH)) if phrase in total]))
        if DICT[ENDURANCE] in text or '[tool_result]' in text:
            g.turn_trace.append(['start' if DICT[ENDURANCE] in text else 'tool_result',main,req.get('stream') is True])
        if main:
            # Only retain synthetic matches, never the full payload.
            if 'Check the heading on line' in text:
                g.large.append([text.count(LONG_EN),LONG_CN in text,'[Pasted text #' in text])
            g.materials.append([s in str(req) for s in MARKERS])
            g.direct.append([s in total for s in (MENTION,MENTION_EN,MIXED,DICT[MIXED],ENGLISH)])
            known=[v for v in [*DICT, *DICT.values(), DUAL_B] if v in text]
            if DICT[NEXT] in text:g.after_compact=SUMMARY in total and NEXT not in total
            g.matches.append({t:(total.find(t),total.count(t)) for t in [CN,EN,FOLLOW,SECOND,DICT[FOLLOW],
                DICT[SECOND],ZH,ANSWER,'没有这条译文。',DATA_CN,DICT[DATA_CN],REPLACE,DICT[REPLACE],
                'Input translation is unavailable.',
                REVIEW,SUGGESTION,EDITED,LATE,LATE_EN,'Tab 编辑英文',REVIEW_OK,DICT[REVIEW_OK],
                ONE,TWO,BURST,DICT[ONE],DICT[TWO],RATE,DICT[RATE]]})
            if '[tool_result]' in text and '自定义选项' in text:g.freeform=True
            if VOICE_EN in text:g.voice_exact=VOICE not in text and '是 Claude Code' not in text
            if FILE_EN in text:g.files_exact=FILE_CN not in text
            g.events.append((round(time.monotonic(),3),known,'[tool_result]' in text,'Blue' in text,'蓝色' in text))
        blocks=[ANSWER]
        line=next((a for c,e,a,z in SERIES if c in text or e in text),None)
        if main and g.long_task:
            blocks=g.long_task.respond(total,req.get('stream') is True)
        elif g.compacting:
            g.summaries+=1
            blocks=[SUMMARY]
        elif MENTION_EN in total and g.reference_pending:blocks=['I checked the reference.']
        elif DICT[MIXED] in text:blocks=['I checked the focus ring.']
        elif ENGLISH in text:blocks=['The English path works.']
        elif LONG_EN in text:blocks=['I checked the whole paste.']
        elif '[tool_result]' in text:blocks=['The check is complete.']
        elif line:blocks=[line]
        elif DUAL_A in text or DUAL_B in text:blocks=['The lighting looks good.']
        elif DICT[NEXT] in text:blocks=['I checked the typography.']
        elif DICT[ENDURANCE] in text:blocks=[*STAGES,('Read',{'file_path':'/work/example.txt'})]
        elif VOICE_EN in text:blocks=['The settings are unchanged.']
        elif FILE_EN in text:blocks=['The files are unchanged.']
        elif DICT[DATA_CN] in text:blocks=['I checked the migration.']
        elif DATA_EN in text:blocks=['The table is empty.']
        elif LATE_EN in text:blocks=['The retry succeeded.']
        elif EDITED in text:blocks=['I checked the idle state.']
        elif DICT[REVIEW_OK] in text:blocks=['I kept the interaction logic.']
        elif BURST in text:blocks=['The button has not changed.']
        elif DICT[RATE] in text:blocks=['The service recovered.']
        elif DICT[RECALL] in text:blocks=['I am checking the title.',('Read',{'file_path':'/work/example.txt'})]
        elif 'Start the long task.' in text or '请开始长任务。' in text:
            blocks=['Checking the layout.',('Read',{'file_path':'/work/example.txt'})]
        elif 'Ask me to choose.' in text:blocks=[('AskUserQuestion',QUESTION)]
        elif 'Test permissions.' in text:blocks=[('Bash',{'command':'touch /work/synthetic-only','description':'Create a synthetic marker'})]
        elif 'Simulate failure.' in text:return self.send_json({'type':'error','error':{'type':'invalid_request_error','message':'Synthetic failure'}},400)
        elif 'Test display retry.' in text: blocks=['Translation recovered.']
        elif 'Send a long reply.' in text:blocks=[LONG]
        if main and g.practice:
            blocks=g.practice(req,text,blocks)
        if 'Test timeout.' in text:time.sleep(2.0)
        model=req.get('model','fixture')
        if not req.get('stream'):
            return self.send_json({'id':'msg_fixture','type':'message','role':'assistant','model':model,
                'content':[{'type':'text','text':blocks[0] if isinstance(blocks[0],str) else ANSWER}],'stop_reason':'end_turn','stop_sequence':None,'usage':{'input_tokens':20,'output_tokens':10}})
        self.send_response(200)
        self.send_header('Content-Type','text/event-stream')
        self.send_header('Cache-Control','no-cache')
        self.end_headers()
        for event,data in frames(model,blocks):
            if event=='content_block_start' and data['index']>0 and (DICT[ENDURANCE] in text or main and g.long_task):
                repeats,interval=g.long_task.heartbeat if g.long_task else (4,10)
                for _ in range(repeats):
                    time.sleep(interval)
                    self.wfile.write(b'event: ping\ndata: {"type":"ping"}\n\n')
                    self.wfile.flush()
                    g.pings+=1
                    if main:g.main_pings+=1
            elif event=='content_block_start' and data['index']==1:
                hold=g.queue_hold
                if main and hold:
                    hold[0].set()
                    if not hold[1].wait(20):hold[2].set()
                elif g.practice and main and isinstance(blocks[1],tuple) and blocks[1][0]=='Read':
                    time.sleep(10)
                else:time.sleep(g.gap)
            self.wfile.write(b'event: '+event.encode()+b'\ndata: '+encode({'type':event,**data})+b'\n\n')
            self.wfile.flush()
            if event=='content_block_delta':
                if 'Simulate disconnect.' in text:return
                time.sleep(.008 if g.practice else .035)

def start():
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    server.practice=None
    server.events=[]
    server.observed=[]
    server.correction_leak=False
    server.ui_leak=False
    server.materials=[]
    server.large=[]
    server.long_task=None
    server.queue_hold=None
    server.direct=[]
    server.material_leak=server.reference_pending=False
    server.matches=[]
    server.translations=0
    server.translation_start=[]
    server.slow_done=threading.Event()
    server.slow_calls=0
    server.limited=0
    server.burst_sizes=[]
    server.burst_started=threading.Event()
    server.burst_finished=threading.Event()
    server.model_checked=server.compacting=server.after_compact=False
    server.summaries=0
    server.pings=server.main_pings=0
    server.checkpoints=[]
    server.turn_trace=[]
    server.overrides={}
    server.barrier=None
    server.gap=0.05
    server.topic_checks=[]
    server.replacement_topics=[]
    server.file_leak=server.files_exact=server.voice_exact=False
    server.failed=False
    server.freeform=False
    threading.Thread(target=server.serve_forever,daemon=True).start()
    return server

def configure(server,path=Path('/profile'),work=Path('/work'),model='mock'):
    path.chmod(0o700)
    url='http://127.0.0.1:'+str(server.server_port)
    server.expected_model=model
    (path/'config.json').write_bytes(encode({'endpoint':url+'/chat/completions','model':model,'saveEcho':True,'cacheHours':2,'contextMode':'topic'}))
    for name,marker in zip(['CLAUDE.md','草图.md','example.txt'],MARKERS):
        (work/name).write_text(marker+'\n')
    return url

def self_test():
    server=start()
    configure(server)
    def post(text,timeout=3,token=TOKEN):
        con=http.client.HTTPConnection('127.0.0.1',server.server_port,timeout=timeout)
        try:
            con.request('POST','/v1/messages',encode({'stream':True,'messages':[{'role':'user','content':text}],'tools':[{}]}),
                        {'Authorization':'Bearer '+token,'Content-Type':'application/json'})
            res=con.getresponse()
            return res.status,res.read()
        finally: con.close()
    def need(ok):
        if not ok: raise RuntimeError('fixture mismatch')
    need(post(EN,token='wrong')[0]==401)
    for prompt,tool in [(EN,None),('Start the long task.','Read'),('Ask me to choose.','AskUserQuestion'),('Test permissions.','Bash')]:
        status,data=post(prompt)
        events=[json.loads(line[6:]) for line in data.splitlines() if line.startswith(b'data: ')]
        need(status==200 and events[0]['type']=='message_start' and events[-1]['type']=='message_stop')
        if tool:need(any(e.get('content_block',{}).get('name')==tool for e in events))
        else:need(''.join(e.get('delta',{}).get('text','') for e in events)==ANSWER)
    need(post('Simulate failure.')[0]==400)
    need(b'message_stop' not in post('Simulate disconnect.')[1])
    try:post('Test timeout.',timeout=.1)
    except TimeoutError:pass
    else:raise RuntimeError('timeout missing')
    def worker(data):
        return json.loads(subprocess.check_output(['/usr/bin/node','/profile/mod/core/worker.mjs'],input=encode(dict(data,session='fixture')),timeout=5))
    need(worker({'op':'send','to':'en','text':CN}).get('text')==EN)
    need(worker({'op':'display','to':'zh','row':'a','text':ANSWER}).get('text')==ZH)
    need(worker({'op':'read','to':'zh','row':'a','text':ANSWER}).get('hit'))
    need(server.translations==2)
    print('PASS local gateway token / SSE / progress + tools / choices / permission fixture / 400 / disconnect / timeout / translation / cache')
    # Exercise one held Node process on the same private loopback. The
    # subscriber's real environment, files and CC executable are absent.
    with subprocess.Popen(['/usr/bin/env','-i','LANG=C.UTF-8','/usr/bin/node','/profile/mod/core/worker.mjs','--session'],
                          stdin=subprocess.PIPE,stdout=subprocess.PIPE,bufsize=0) as child:
        def packet(i,op,to,text,session='held'):
            return encode({'v':1,'id':i,'input':dict(session=session,op=op,to=to,text=text,row='test')})+b'\n'
        try:
            batch=packet(1,'send','en',CN)+packet(2,'display','zh',ANSWER)
            child.stdin.write(batch[:9])
            child.stdin.write(batch[9:])
            result={}
            for _ in range(2):
                need(select.select([child.stdout],[],[],5)[0])
                reply=json.loads(child.stdout.readline())
                need(reply['v']==1)
                result[reply['id']]=reply['reply']['text']
            need(result=={1:EN,2:ZH})
            child.stdin.write(packet(3,'read','zh',ANSWER))
            need(select.select([child.stdout],[],[],5)[0])
            need(json.loads(child.stdout.readline())['reply'].get('hit'))
            child.stdin.write(packet(4,'send','en',CN,'wrong-session'))
            need(child.wait(timeout=5)==0 and not child.stdout.read() and server.translations==4)
        finally:
            if child.poll() is None:child.kill()
    print('PASS held Node worker / split and combined frames / cache / different session rejected')
    server.shutdown()
    server.server_close()
