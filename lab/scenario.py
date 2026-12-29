"""Run an ordinary CLI in a disposable terminal. No login or config seeding."""
import json, os, re, shutil, subprocess, threading, time
from pathlib import Path
from gateway import VOICE,VOICE_EN,FILE_CN,FILE_EN,DATA_CN,DATA_NEXT,DATA_EN,APPROVAL,LATE,LATE_EN
from gateway import start,configure,TOKEN,CN,EN,ANSWER,ZH,FOLLOW,SECOND,DICT
from gateway import REVIEW,SUGGESTION,EDITED,RECALL,REPLACE
from gateway import DUAL,DUAL_A,DUAL_B,NEXT,SERIES,ENDURANCE,STAGES
from gateway import REVIEW_OK,ONE,TWO,BURST,RATE
from gateway import MENTION,MENTION_EN,MIXED,ENGLISH,MARKERS,LONG_CN,LONG_EN
from gateway import CORRECTION,DISCARDED

terminal=('mouse','/work',None)

def mux(*args):
    name,cwd,env=terminal
    return subprocess.check_output(['tmux','-L',name,*args],text=True,cwd=cwd,env=env,timeout=5)
def screen():
    return mux('capture-pane','-p').strip()
def enter(text,pause=.15):
    mux('send-keys','-l',text)
    time.sleep(pause)
    mux('send-keys','Enter')
    return time.monotonic()
def need(ok,msg):
    if not ok:
        print('FAIL',msg,screen()[-1100:],flush=True)
        raise RuntimeError(msg)
    print('PASS',msg,flush=True)
def wait_for(token,seconds=8):
    deadline=time.monotonic()+seconds
    while time.monotonic()<deadline:
        page=screen()
        if any(t in page for t in (token if isinstance(token,tuple) else (token,))):return page
        time.sleep(.08)
    need(False,'missing '+str(token))
def launch(options):
    mux('new-session','-d','-s','lab','-x','110','-y','32','/bin/bash --noprofile --norc')
    enter('exec /usr/bin/claude --permission-mode default '+options)
    for i in range(30):
        time.sleep(.35)
        page=screen()
        if 'Choose the text style' in page or ('Security notes:' in page and 'Press Enter to continue' in page):
            mux('send-keys','Enter')
            time.sleep(.4)
        elif 'Yes, I trust this folder' in page and terminal[1] in ('/work','/work-two') and ('\n '+terminal[1]+'\n') in page:
            if '❯ No, exit' in page: mux('send-keys','Down')
            mux('send-keys','Enter')
            time.sleep(.5)
        elif '/effort' in page or 'for shortcuts' in page: return
    need(False,'unrecognized onboarding; no login performed')

def workers(profile='/profile'):
    # Only PIDs visible in this ephemeral PID namespace. No parent processes
    # or command lines are logged. Count only our own staged Node sidecar.
    ids=set()
    for item in Path('/proc').glob('[0-9]*'):
        try:
            if os.readlink(item/'exe')!='/usr/bin/node':continue
            argv=(item/'cmdline').read_bytes().split(b'\0')
            if os.fsencode(profile+'/mod/core/worker.mjs') in argv and b'--session' in argv:ids.add(item.name)
        except OSError:pass
    return ids
def close():
    mux('kill-server')
    time.sleep(.35)

def sample(server,source,expected,prewarm=False):
    n=len(server.events)
    initial=server.translations
    if prewarm:
        mux('send-keys','-l',source)
        time.sleep(.55)
        need(len(workers())==1 and initial==server.translations and len(server.events)==n,
             'local worker ready without transmitting draft before Enter')
        mux('send-keys','Enter')
        t=time.monotonic()
    else:t=enter(source,.55)
    seen={}
    for _ in range(160):
        page=screen()
        for v in [EN,ANSWER,ZH]:
            if v in page and v not in seen:seen[v]=round((time.monotonic()-t)*1000)
        if expected in seen and len(server.events)>n:break
        time.sleep(.04)
    need(expected in seen and len(server.events)>n,'terminal response')
    print('timing ms',{'translator': [round((v-t)*1000) for v in server.translation_start[initial:]],
                       'gateway':round((server.events[n][0]-t)*1000),'english_seen':seen.get(ANSWER),
                       'expected':seen[expected],'translation_requests':server.translations-initial},flush=True)

def series(server,variant):
    data=[]
    for source,english,answer,translated in SERIES:
        time.sleep(.4)
        n=len(server.events)
        baseline=server.translations
        target=answer if variant=='native' else translated
        seen=None
        t=enter(source,.35)
        for _ in range(160):
            page=screen()
            if answer in page and seen is None:seen=round((time.monotonic()-t)*1000)
            if target in page and len(server.events)>n:break
            time.sleep(.04)
        else:need(False,variant+' series missed '+target)
        elapsed=round((time.monotonic()-t)*1000)
        expected=source if variant=='native' else english
        delivered=server.events[n]
        if expected not in delivered[1] or len(server.events)!=n+1:
            need(False,variant+' series wrong turn')
        data.append({'gateway':round((delivered[0]-t)*1000),'english':seen,'target':elapsed,
                     'calls':server.translations-baseline})
    print('warm five ms',variant,json.dumps(data),flush=True)
    need(all(d['calls']==(0 if variant=='native' else 2) for d in data),variant+' five complete turns')

def records(exclude,home='/home/mouse'):
    for f in (Path(home)/'.claude/projects').glob('*/*.jsonl'):
        if f in exclude: continue
        for line in f.read_text().splitlines():
            r=json.loads(line)
            if r.get('type')=='system' and r.get('subtype')=='compact_boundary':
                yield 'boundary','compact'
            if r.get('type')=='attachment' and r.get('attachment',{}).get('type')=='queued_command':
                yield 'queued',r['attachment'].get('prompt')
            if r.get('type') in ('user','assistant'):
                body=r.get('message',{}).get('content')
                if isinstance(body,str): yield r['type'],body
                elif isinstance(body,list):
                    for item in body:
                        if item.get('type')=='text': yield r['type'],item['text']

def candidate_failure(server,variant):
    n=len(server.events)
    baseline=server.translations
    fixture='没有这条译文。'
    enter(fixture)
    time.sleep(2)
    count=len(server.events)-n
    raw=bool(count and server.matches[-1][fixture][1])
    print(variant,'input translation failure',{'gateway_requests':count,
          'raw_chinese':raw,'translation_requests':server.translations-baseline,
          'substitute':bool(count and server.matches[-1]['Input translation is unavailable.'][1]),
          'draft_in_composer':fixture in screen().rsplit('❯',1)[-1]},flush=True)

def check_voice(server,exclude):
    base=server.translations
    mux('send-keys','-l',VOICE)
    time.sleep(.65)
    page=screen()
    need('是 Claude Code 吗' in page,'local voice spelling hint before submission')
    need(VOICE in page and server.translations==base,'typing does not call translator by default')
    n=len(server.events)
    t=time.monotonic()
    mux('send-keys','Enter')
    wait_for('配置没有变化。')
    print('warm input ms',{'translator':round((server.translation_start[base]-t)*1000),
                           'gateway':round((server.events[n][0]-t)*1000)},flush=True)
    need(server.voice_exact and ('user',VOICE_EN) in list(records(exclude)),'proper name unchanged and no suggestion in transcript')
    mux('set-buffer',FILE_CN)
    mux('paste-buffer','-p')
    time.sleep(.4)
    mux('send-keys','Enter')
    wait_for('文件未改名。')
    need(server.files_exact and not server.file_leak and ('user',FILE_EN) in list(records(exclude)),
         'rename verb translated, both original paths local to translator')
    enter(DATA_CN)
    wait_for('我检查了迁移情况。')
    enter(DATA_NEXT)
    wait_for('这张表是空的。')
    need(server.topic_checks==[True,True] and ('user',DATA_EN) in list(records(exclude)),
         'one fixed topic label each way, no previous sentence sent')
    n=len(server.events)
    enter(APPROVAL)
    page=wait_for('授权人')
    need(APPROVAL in page and len(server.events)==n and ('user',DICT[APPROVAL]) not in list(records(exclude)),
         'reversed approval condition retained in composer and never dispatched')
    mux('send-keys','C-u')
    time.sleep(.35)

def check_materials(server,exclude):
    base=server.translations
    n=len(server.events)
    enter(ENGLISH)
    wait_for('英文路径可用。')
    need(len(server.events)==n+1 and server.translations==base+1 and server.direct[-1][4] and
         ('user',ENGLISH) in list(records(exclude)),'English passthrough, only the answer translated')
    enter(MIXED)
    wait_for('已检查焦点环。')
    need(server.direct[-1][2:4]==[False,True] and ('user',DICT[MIXED]) in list(records(exclude)),
         'mixed Chinese and English, intact technical terms')
    server.reference_pending=True
    mux('set-buffer',MENTION)
    mux('paste-buffer','-p')
    time.sleep(.45)
    mux('send-keys','Enter')
    wait_for('已检查引用内容。')
    server.reference_pending=False
    need(server.direct[-1][:2]==[False,True] and ('user',MENTION_EN) in list(records(exclude)),
         'English prompt retains the original @ reference')
    need(server.materials[-1]==[True,True,True] and not server.material_leak and server.translations==base+5,
         'CLAUDE.md, mentioned file and tool body reached the gateway but never the translator')
    for name,marker in zip(['CLAUDE.md','草图.md','example.txt'],MARKERS):
        if Path('/work',name).read_text()!=marker+'\n':raise RuntimeError('material changed')
    print('PASS all three project fixtures unchanged',flush=True)

def check_correction(server):
    mux('resize-window','-x','110','-y','66')
    time.sleep(.35)
    n=len(server.events)
    base=server.translations
    enter('/zh fix')
    page=wait_for('本地订正 · 不发送')
    need('interaction logic' in page and ZH in page,'local pane shows English and the existing translation')
    time.sleep(.4)
    mux('send-keys','C-a','C-k')
    mux('send-keys','-l',CORRECTION)
    time.sleep(.45)
    mux('resize-window','-x','76','-y','24')
    time.sleep(.5)
    page=screen()
    need(CORRECTION in page and '本地订正 · 不发送' in page,'draft preserved during resize in local editor')
    mux('send-keys','Enter')
    time.sleep(.4)
    mux('resize-window','-x','110','-y','66')
    page=wait_for('〔本地订正〕')
    need('〔本地订正〕'+CORRECTION in page,'local correction replaces displayed prose and is labeled')
    enter('/zh fix')
    wait_for('本地订正 · 不发送')
    time.sleep(.3)
    mux('send-keys','C-a','C-k')
    mux('send-keys','-l',DISCARDED)
    time.sleep(.4)
    mux('send-keys','Escape')
    time.sleep(.5)
    page=screen()
    need('〔本地订正〕'+CORRECTION in page and DISCARDED not in page and '本地订正 · 不发送' not in page,
         'Escape discards the local edit')
    enter('/zh en')
    page=wait_for(ANSWER)
    need(CORRECTION not in page,'English original remains accessible after correction')
    enter('/zh zh')
    wait_for(CORRECTION)
    enter('/zh fix')
    wait_for('本地订正 · 不发送')
    time.sleep(.3)
    mux('send-keys','C-a','C-k','Enter')
    time.sleep(.5)
    page=screen()
    need(ZH in page and CORRECTION not in page and n==len(server.events) and base==server.translations,
         'clearing the field restores the automatic translation without requests or dispatch')
    mux('resize-window','-x','110','-y','32')

def check_large_paste(server,exclude):
    n=len(server.events)
    base=server.translations
    mux('set-buffer',LONG_CN)
    mux('paste-buffer','-p')
    time.sleep(.75)
    page=screen()
    need('Pasted text' in page and server.translations==base,'large paste folded by native editor, no draft transmission')
    mux('send-keys','Enter')
    wait_for('长段落已核对。',16)
    need(server.large==[[1,False,False]] and len(server.events)==n+1 and server.translations==base+4,
         '96 lines expanded, three batches and one task, no paste placeholder in gateway prompt')
    need(list(records(exclude)).count(('user',LONG_EN))==1,
         'entire 96-line English prompt with exact numbers and spacing on disk')

def check_review(server,exclude):
    n=len(server.events)
    base=server.translations
    enter('/zh check')
    wait_for('下条只核对英文')
    enter(REVIEW)
    wait_for('Tab 编辑英文')
    wait_for(SUGGESTION)
    need(len(server.events)==n and server.translations==base+1 and REVIEW in screen(),'review leaves original draft without dispatch')
    mux('send-keys','Tab')
    wait_for('英文草稿')
    time.sleep(.3)
    mux('send-keys','-l',EDITED[len(SUGGESTION):])
    wait_for(EDITED)
    need(len(server.events)==n,'native Tab accepts and edits without sending')
    mux('send-keys','Enter')
    wait_for('已检查空闲状态。')
    users=[v for k,v in records(exclude) if k=='user']
    seen=server.matches[-1]
    print('review gateway counts', [seen[v][1] for v in [REVIEW,SUGGESTION,EDITED,'Tab 编辑英文']],flush=True)
    need(users.count(EDITED)==1 and SUGGESTION not in users and len(server.events)==n+1
         and server.translations==base+2,'only manually edited English entered the turn')
    need(seen[REVIEW][1]==0 and seen[SUGGESTION][1]==seen[EDITED][1]==1 and seen['Tab 编辑英文'][1]==0,
         'review command arguments and local hint absent in next gateway conversation')
    time.sleep(.45)
    n=len(server.events)
    base=server.translations
    enter('/zh check')
    time.sleep(.6)
    enter(REVIEW_OK)
    page=wait_for('Soften the transition')
    need(REVIEW_OK in page and server.translations==base+1 and len(server.events)==n,
         'first Enter presents English only')
    time.sleep(.45)
    mux('send-keys','Enter')
    wait_for('已保留交互逻辑。')
    seen=server.matches[-1]
    need(len(server.events)==n+1 and server.translations==base+2 and seen[REVIEW_OK][1]==0
         and seen[DICT[REVIEW_OK]][1]==1 and REVIEW_OK in screen(),
         'second Enter reuses reviewed English once with Chinese echo')

def check_burst(server):
    n=len(server.events)
    mux('set-buffer',ONE)
    mux('paste-buffer','-p')
    need(server.burst_started.wait(4),'first paste begins a delayed preview')
    mux('set-buffer',TWO)
    mux('paste-buffer','-p')
    time.sleep(.15)
    mux('send-keys','Enter')
    wait_for('按钮还没改。')
    need(server.burst_finished.wait(3),'old preview completed after final paste')
    time.sleep(.5)
    seen=server.matches[-1]
    need(server.burst_sizes==[1,2] and len(server.events)==n+1 and seen[BURST][1]==1 and
         seen[DICT[ONE]][1]==seen[DICT[TWO]][1]==1 and seen[ONE][1]==seen[TWO][1]==0,
         'two spoken pastes combined, no stale or duplicate message')

def check_timeout(server,exclude):
    n=len(server.events)
    enter(RATE)
    wait_for('服务恢复了。')
    seen=server.matches[-1]
    need(server.limited==2 and len(server.events)==n+1 and seen[RATE][1]==0 and seen[DICT[RATE]][1]==1,
         'translator 429 retried once, one English dispatch')
    time.sleep(.45)
    n=len(server.events)
    t=enter(LATE)
    page=wait_for('翻译超时',12)
    print('blocked after ms',round(1000*(time.monotonic()-t)),flush=True)
    need(LATE in page and len(server.events)==n,'stalled translation leaves draft in composer')
    need(server.slow_done.wait(5),'mock generated a late reply')
    time.sleep(.5)
    need(LATE in screen() and len(server.events)==n and server.slow_calls==1 and
         ('user',LATE) not in list(records(exclude)),'no late submission and no automatic resend')
    mux('send-keys','Enter')
    wait_for('本次重试已成功。')
    need(server.slow_calls==2 and len(server.events)==n+1 and LATE_EN in server.events[-1][1]
         and server.matches[-1][LATE][1]==0 and server.matches[-1][LATE_EN][1]==1
         and list(records(exclude)).count(('user',LATE_EN))==1,'one explicit retry submitted English once')

def check_recall(server,exclude):
    server.gap=6
    queued=[v for k,v in records(exclude) if k=='queued']
    enter(RECALL)
    wait_for('正在检查标题。')
    n=len(server.events)
    baseline=server.matches[-1]
    enter(DATA_CN)
    time.sleep(1.2)
    mux('send-keys','Up')
    time.sleep(.55)
    page=screen()
    box=page.rsplit('❯',1)[-1]
    print('recalled draft language', 'zh' if DATA_CN in box else 'en' if DICT[DATA_CN] in box else 'unknown',flush=True)
    need(DATA_CN in box or DICT[DATA_CN] in box,'Up retrieved the queued prompt')
    mux('send-keys','C-u')
    time.sleep(.25)
    enter(REPLACE)
    for _ in range(130):
        if len(server.events)>n:break
        time.sleep(.08)
    time.sleep(.8)
    delta=[server.matches[-1][k][1]-baseline[k][1] for k in (DATA_CN,DICT[DATA_CN],REPLACE,DICT[REPLACE])]
    print('recall',{'main':len(server.events)-n,'delta':delta,'topic_present':server.replacement_topics},flush=True)
    need(len(server.events)==n+1 and delta==[0,0,0,1],'gateway sees replacement only')
    need([v for k,v in records(exclude) if k=='queued']==queued+[DICT[REPLACE]],'only replacement delivered on disk')
    need(server.replacement_topics==[False],'removed draft does not bias the next translation')
    server.gap=.05

def check_parallel(server,exclude):
    # Two tmux servers, home directories and local gateways. Nothing is
    # shared through the plugin. The mock waits for both requests on a barrier.
    global terminal
    original=terminal
    home=Path('/home/mouse-two')
    profile=Path('/profile-two')
    work=Path('/work-two')
    home.mkdir(mode=0o700)
    work.mkdir(mode=0o700)
    shutil.copytree('/profile/mod',profile/'mod')
    other=start()
    other.overrides={DUAL:DUAL_B,'The lighting looks good.':'灯光合适。'}
    base=configure(other,profile,work,'mock-two')
    env=dict(os.environ,HOME=str(home),CLAUDE_CONFIG_DIR=str(home/'.claude'),ANTHROPIC_BASE_URL=base)
    second=('mouse-two',str(work),env)
    try:
        terminal=second
        launch('--plugin-dir /profile-two/mod')
        enter('/zh')
        wait_for('草稿预译关')
        server.barrier=other.barrier=threading.Barrier(2)
        for target in (second,original):
            terminal=target
            mux('send-keys','-l',DUAL)
        time.sleep(.4)
        for target in (original,second):
            terminal=target
            mux('send-keys','Enter')
        wait_for('灯光合适。')
        terminal=original
        wait_for('光线不错。')
        one=workers()
        two=workers('/profile-two')
        need(len(one)==len(two)==1 and not one.intersection(two) and server.model_checked and other.model_checked,
             'two simultaneous clients use distinct config, gateway, model and worker')
        need(DUAL_A in server.events[-1][1] and DUAL_B not in server.events[-1][1] and DUAL_B in other.events[-1][1]
             and DUAL_A not in other.events[-1][1],'same source reached each local gateway in its own English variant')
        time.sleep(.5)
        a=[v for k,v in records(exclude) if k=='user']
        b=[v for k,v in records(set(),str(home)) if k=='user']
        need(DUAL_A in a and DUAL_B not in a and DUAL_B in b and DUAL_A not in b,
             'two independent transcripts')
        terminal=second
        enter('/zh off')
        wait_for('翻译已关闭')
        time.sleep(.55)
        need(workers()==one and not workers('/profile-two'),'second opt-out leaves first worker alive')
    finally:
        server.barrier=None
        terminal=second
        try:close()
        finally:
            terminal=original
            other.shutdown()
            other.server_close()

def check_compact(server,exclude):
    before=list(records(exclude)).count(('boundary','compact'))
    server.compacting=True
    try:
        enter('/compact')
        for _ in range(120):
            if list(records(exclude)).count(('boundary','compact'))>before:break
            time.sleep(.1)
        need(server.summaries>0 and list(records(exclude)).count(('boundary','compact'))>before,
             'native compact wrote a boundary with local mock summary')
        time.sleep(.6)
    finally:server.compacting=False
    enter(NEXT)
    wait_for('排版已检查。')
    need(server.after_compact and ('user',DICT[NEXT]) in list(records(exclude)),
         'English user message after compact, mock summary in gateway context')

def extended(server):
    launch('--plugin-dir /profile/mod')
    enter('/zh')
    wait_for('草稿预译关')
    prompts=[FOLLOW,SECOND,REPLACE]
    expected=[DICT[x] for x in prompts]
    old=set()
    started=enter(ENDURANCE)
    for index,(stage,prompt) in enumerate(zip(STAGES,prompts)):
        page=wait_for(DICT[stage],18)
        active=workers()
        need(len(active)==1 and not old.intersection(active),'translated stage '+str(index+1)+' with live session worker')
        old.update(active)
        at=time.monotonic()
        mux('resize-window','-x',str([86,114,76][index]),'-y','28')
        for _ in range(68):
            if not workers(): break
            time.sleep(.5)
        need(not workers(),'worker stopped after idle gap '+str(index+1))
        print('observed idle ms',round((time.monotonic()-at)*1000),flush=True)
        calls=server.translations
        enter(prompt)
        for _ in range(40):
            if server.translations>calls:break
            time.sleep(.1)
        need(server.translations==calls+1 and len(workers())==1 and not old.intersection(workers()),
             'fresh worker translated follow-up '+str(index+1)+' exactly once')
    wait_for('已完成检查。',18)
    time.sleep(.7)
    seen=server.matches[-1]
    delivered=[v for k,v in records(set()) if k=='queued']
    positions=[seen[x][0] for x in expected]
    need(delivered==expected and sorted(positions)==positions and all(seen[x][1]==1 for x in expected) and
         all(seen[x][1]==0 for x in prompts),'three English follow-ups delivered once in order, gateway and disk')
    print('extended counts',{'pings':server.pings,'main_pings':server.main_pings,'translations':server.translations,
          'checkpoints':server.checkpoints,'main':len(server.events),'requests':server.turn_trace},flush=True)
    need(server.main_pings==12,'three 40 second gaps in primary message stream')
    need(server.translations==8 and server.checkpoints==list(range(1,9)),'no extra translation requests')
    need(len(server.events)==2,'only start and tool response with tools present')
    print('extended ms',round((time.monotonic()-started)*1000),flush=True)
    close()

def check_surfaces(server):
    # Force a single public verb in this disposable session so the check
    # doesn't depend on sampling. The distributed plugin never sets it.
    fixture=Path('/tmp/word-fixture.json')
    with fixture.open('x') as f:
        json.dump({'spinnerVerbs':{'mode':'replace','verbs':['Cogitating']}},f)
    launch('--plugin-dir /profile/mod --settings /tmp/word-fixture.json')
    enter('/zh')
    wait_for('草稿预译关')
    mux('send-keys','-l','/mod')
    page=wait_for('模型 ·')
    need('model' in page and not server.events and not server.translations,'builtin command still visible, no dispatch')
    mux('send-keys','C-u')
    time.sleep(.4)
    need('/mod' not in screen().rsplit('❯',1)[-1],'command menu dismissed')
    entered,release,expired=(threading.Event() for _ in range(3))
    server.queue_hold=(entered,release,expired)
    try:
        enter('请开始长任务。')
        need(entered.wait(10),'suspended tool for display checks')
        wait_for('正在检查布局。')
        for width in [110,60,100]:
            mux('resize-window','-x',str(width),'-y','36')
            for _ in range(32):
                time.sleep(.08)
                lines=[x for x in screen().splitlines() if 'Cogitating' in x]
                if lines and ('深思' in lines[-1])==(width>=72):break
            else:need(False,'missing or stale spinner for width '+str(width))
            need(lines[-1].count('深思')==int(width>=72),'status word at '+str(width)+' columns')
        need(not expired.is_set() and server.translations==2,'resize did not use translation backend')
    finally:
        release.set()
        server.queue_hold=None
    wait_for('已完成检查。')
    before=(len(server.events),server.translations)
    enter('/zh words')
    page=wait_for('cogitate on a problem')
    need('深思' in page and before==(len(server.events),server.translations),'local status recall')
    enter('请测试权限。')
    page=wait_for('请核对完整命令')
    need('touch /work/synthetic-only' in page and 'Do you want to proceed?' in page,
         'native prompt, complete command and local explanation visible together')
    mux('send-keys','Escape')
    time.sleep(.8)
    need(not Path('/work/synthetic-only').exists() and not server.ui_leak,
         'original prompt declined, no known local annotations sent to either mock service')
    before=(len(server.events),server.translations)
    for key,label in [('M-z','输入原样发送'),('M-x','回复原文'),('M-z','输入自动翻译'),('M-x','回复中文')]:
        mux('send-keys',key)
        wait_for(label,3)
        time.sleep(.35)
    need(before==(len(server.events),server.translations),'Alt+Z/X toggle both directions without model calls')
    check_draft_key(server)
    close()

def check_draft_key(server):
    """Only synthesized keyboard events, never the handed-off terminal."""
    mux('resize-window','-x','110','-y','42')
    time.sleep(.4)
    baseline=server.translations
    count=len(server.events)
    mux('send-keys','-l',REVIEW_OK)
    time.sleep(.45)
    need(server.translations==baseline,'finished Chinese draft, no request yet')
    mux('send-keys','M-c')
    page=wait_for('Tab 改英文')
    need(REVIEW_OK in page and DICT[REVIEW_OK] in page and len(server.events)==count and
         server.translations==baseline+1,'Alt+C shows English above the intact draft, no dispatch')
    mux('send-keys','Enter')
    wait_for('已保留交互逻辑。')
    time.sleep(.5)
    seen=server.matches[-1]
    need(len(server.events)==count+1 and seen[DICT[REVIEW_OK]][1]==1 and seen[REVIEW_OK][1]==0
         and server.translations==baseline+2,'one Enter confirms the Alt+C translation once')
    mux('send-keys','-l',REVIEW)
    time.sleep(.25)
    mux('send-keys','F9')
    wait_for(SUGGESTION)
    mux('send-keys','Tab')
    wait_for('英文草稿')
    mux('send-keys','-l',EDITED[len(SUGGESTION):])
    time.sleep(.45)
    need(EDITED in screen() and len(server.events)==count+1,'F9 then Tab edits English without sending it')
    mux('send-keys','Enter')
    wait_for('已检查空闲状态。')
    time.sleep(.4)
    values=[v for k,v in records(set()) if k=='user']
    need(values.count(EDITED)==1 and SUGGESTION not in values and REVIEW not in values and
         len(server.events)==count+2,'manual version only in synthetic user history')
    n=len(server.events)
    base=server.translations
    mux('send-keys','-l',ONE)
    time.sleep(.35)
    mux('send-keys','F9')
    wait_for('正在核对英文')
    mux('send-keys','Enter')
    page=wait_for(DICT[ONE])
    time.sleep(.45)
    need(ONE in page and 'Tab 改英文' in page and len(server.events)==n and server.translations==base+1,
         'early Enter during F9 preview keeps the draft, no dispatch or duplicate translation')
    mux('send-keys','C-u')
    time.sleep(.35)
    mux('send-keys','-l',TWO)
    time.sleep(.35)
    need(DICT[ONE] not in screen() and TWO in screen(),'editing invalidates the old F9 suggestion')
    mux('send-keys','F9')
    wait_for(DICT[TWO])
    mux('send-keys','F9')
    wait_for('已退出核对')
    need(TWO in screen() and len(server.events)==n,'F9 cancellation leaves the draft untouched')
    mux('send-keys','C-u')
    time.sleep(.4)
    entered,release,expired=(threading.Event() for _ in range(3))
    server.queue_hold=(entered,release,expired)
    try:
        enter('请开始长任务。')
        need(entered.wait(10),'active turn held for F9 follow-up')
        mux('send-keys','-l',FOLLOW)
        time.sleep(.35)
        mux('send-keys','F9')
        page=wait_for(DICT[FOLLOW])
        need(FOLLOW in page and len(server.events)==n+1,'F9 review while busy, no early submission')
        mux('send-keys','Enter')
        wait_for('Queued')
    finally:
        release.set()
        server.queue_hold=None
    for _ in range(80):
        if len(server.events)==n+2:break
        time.sleep(.1)
    need(not expired.is_set() and len(server.events)==n+2 and server.matches[-1][DICT[FOLLOW]][1]==1 and
         server.matches[-1][FOLLOW][1]==0,'confirmed F9 follow-up reached the local gateway once in English')

def run(endurance=False,soak_mode=None,benchmark=None,surfaces=False,play=False):
    if not (os.getpid()==1 and os.getuid()==2000 and os.getcwd()=='/work' and os.uname().nodename=='mousebox'):
        raise SystemExit('cage only')
    server=start()
    base=configure(server)
    os.environ.update(ANTHROPIC_BASE_URL=base,ANTHROPIC_AUTH_TOKEN=TOKEN)
    result=subprocess.run(['/usr/bin/claude','plugin','validate','/profile/mod'],stdin=subprocess.DEVNULL,capture_output=True,text=True,timeout=20)
    if result.returncode:
        print('Validation exit',result.returncode,flush=True)
        for line in (result.stdout+'\n'+result.stderr).splitlines()[:35]:
            if not any(x in line.lower() for x in ['auth','cookie','bearer','token','key=','password']):
                print(line.replace(TOKEN,'[redacted]')[:280],flush=True)
        raise RuntimeError('plugin validation failed')
    print('PASS plugin validate (local profile only)')
    if play:
        import relay
        return relay.play(server)
    if surfaces:return check_surfaces(server)
    if benchmark:
        import comparison
        return comparison.run(server,base,benchmark)
    if soak_mode:
        import soak
        return soak.run(server,soak_mode)
    if endurance:return extended(server)
    print('Native')
    launch('')
    sample(server,CN,ANSWER)
    need(server.matches[-1][CN][1]==1,'native control received original Chinese')
    series(server,'native')
    close()
    if Path('/candidate').exists():
        print('CC Trans 7352da0')
        from comparison import configure_ct
        configure_ct(base)
        launch('--plugin-dir /candidate')
        sample(server,CN,ZH)
        need(server.matches[-1][EN][1]==1,'candidate received English')
        series(server,'cc-trans')
        candidate_failure(server,'cc-trans')
        close()
    exclude=set(Path('/home/mouse/.claude/projects').glob('*/*.jsonl'))
    seen_before=len(server.observed)
    print('CC Translate prototype')
    plugin='--plugin-dir /profile/mod'
    launch(plugin)
    enter('/zh')
    wait_for('草稿预译关')
    sample(server,CN,ZH,prewarm=True)
    need(CN in screen() and EN not in screen(),'Chinese user echo')
    need(len(workers())==1,'one session worker after initial reply')
    matches=server.matches[-1]
    need(matches[EN][1]==1 and matches[CN][1]==0,'gateway English only')
    time.sleep(.5)
    rows=list(records(exclude))
    need(('user',EN) in rows and ('assistant',ANSWER) in rows and ('user',CN) not in rows and ('assistant',ZH) not in rows,'English transcript')
    count=server.translations
    mux('send-keys','C-o')
    page=wait_for(EN)
    print('ctrl+o assistant', 'English' if ANSWER in page else 'Chinese' if ZH in page else 'unknown')
    mux('send-keys','C-o')
    wait_for(CN)
    wait_for(ZH)
    need(server.translations==count,'Ctrl+O exposes original English input and returns without translation calls')
    enter('/zh both')
    wait_for(ANSWER)
    need(ZH in screen(),'bilingual')
    enter('/zh zh')
    time.sleep(.3)
    check_correction(server)
    series(server,'prototype')
    time.sleep(.7)
    count=server.translations
    close()
    launch(plugin+' --continue')
    last,_,_,translated=SERIES[-1]
    wait_for(translated)
    page=wait_for(last)
    need(last in page and server.translations==count,'resume with cached answer and original prompt, no translation API')
    held=workers()
    enter('/zh preview')
    wait_for('预译已开启')
    n=server.translations
    mux('send-keys','-l','请稍候。')
    time.sleep(1.2)
    need(server.translations==n+1,'one debounced request before enter')
    mux('send-keys','Enter')
    time.sleep(1.5)
    need(server.translations==n+2,'reuse exact preview plus one response')
    need(len(held)==1 and workers()==held,'same single worker across resume reads, preview and reply')
    check_burst(server)
    enter('/zh preview')
    time.sleep(.6)
    check_review(server,exclude)
    server.gap=4
    enter('请开始长任务。')
    wait_for('正在检查布局。')
    enter(FOLLOW)
    time.sleep(.55)
    mux('send-keys','-l',SECOND)
    time.sleep(.3)
    mux('send-keys','C-x','Enter')
    wait_for('已完成检查。',12)
    time.sleep(.6)
    matches=server.matches[-1]
    a,b=DICT[FOLLOW],DICT[SECOND]
    need(matches[a][1]==matches[b][1]==1 and matches[a][0]<matches[b][0] and
         matches[FOLLOW][1]==matches[SECOND][1]==0,'Enter and Ctrl+X Enter follow-ups once and in order, gateway')
    need([text for kind,text in records(exclude) if kind=='queued']==[a,b],'two English queued_command bodies on disk')
    need(FOLLOW in screen() and SECOND in screen(),'Chinese echoes after delivery')
    enter('请让我选择。')
    page=wait_for('选哪种颜色')
    need('Blue' in page and '蓝色' in page and '自填内容将原样发送' in page and ' / 保留原有尺寸' in page and '�' not in page,
         'native choice with translated multiline descriptions')
    wait_for(('Enter to select','enter to select'))
    time.sleep(.55)
    n=len(server.events)
    mux('send-keys','Enter')
    for _ in range(60):
        if len(server.events)>n:break
        time.sleep(.08)
    need(len(server.events)==n+1 and server.events[-1][2:]==(True,True,False),'answer value Blue, no translated label')
    time.sleep(1)
    enter('请让我选择。')
    wait_for(('Type something.','Type something else'))
    time.sleep(.55)
    mux('send-keys','Down','Down')
    time.sleep(.3)
    enter('自定义选项')
    time.sleep(1.6)
    need(server.freeform,'free-form remains an untouched tool result')
    n=len(server.events)
    enter('没有这条译文。')
    page=wait_for('未提交')
    need('没有这条译文。' in page and len(server.events)==n,'failed translation retained draft, no dispatch')
    mux('send-keys','C-u')
    time.sleep(.3)
    enter('请重试显示。')
    page=wait_for('原文 · 翻译服务')
    need('Translation recovered.' in page,'output failure keeps original')
    n=len(server.events)
    enter('/zh retry')
    wait_for('译文已恢复。')
    need(len(server.events)==n,'display retry without resubmitting')
    mux('resize-window','-x','76','-y','24')
    time.sleep(.5)
    base=server.translations
    t=enter('请测试长回复。')
    page=wait_for('后文翻译中',14)
    first=round(1000*(time.monotonic()-t))
    need('第32段' in page and '第33段' not in page and '示例' not in page,'one verified prefix, visibly incomplete')
    page=wait_for('示例')
    print('long response ms',{'first':first,'full':round(1000*(time.monotonic()-t))},flush=True)
    need('示例' in page and '后文翻译中' not in page and server.translations==base+3,
         'long reply with code at 76 columns, no extra translation request')
    mux('resize-window','-x','110','-y','108')
    time.sleep(.7)
    page=wait_for('第01段')
    need(re.findall(r'第(\d{2})段',page)==[f'{i:02}' for i in range(1,37)] and
         'const label = "示例";' in page and server.translations==base+3,
         'all 36 numbered paragraphs displayed once in order, code unchanged after resize')
    mux('resize-window','-x','110','-y','32')
    time.sleep(.4)
    # Real bracketed paste to the prompt, including a preserved code block.
    pasted='请稍候。\n\n```js\nconst title = "菜单";\n```'
    mux('set-buffer',pasted)
    mux('paste-buffer','-p')
    time.sleep(.55)
    mux('send-keys','Enter')
    time.sleep(2)
    paste_body=[v for k,v in records(exclude) if k=='user' and '菜单' in v]
    need(paste_body==[pasted.replace('请稍候。','Please wait.')],'bracketed paste translated, fenced code intact')
    check_voice(server,exclude)
    check_materials(server,exclude)
    check_large_paste(server,exclude)
    check_recall(server,exclude)
    check_timeout(server,exclude)
    check_parallel(server,exclude)
    check_compact(server,exclude)
    n=server.translations
    enter('请模拟故障。')
    wait_for('Synthetic failure')
    time.sleep(.6)
    need(server.translations==n+1,'native API error left intact, not sent to translator')
    enter('请测试权限。')
    page=wait_for('Do you want to proceed?')
    time.sleep(.5)
    need('touch /work/synthetic-only' in page,'permission prompt retains command')
    mux('send-keys','Escape')
    time.sleep(.7)
    need(not Path('/work/synthetic-only').exists(),'decline from native prompt')
    enter('/zh off')
    wait_for('翻译已关闭')
    time.sleep(.45)
    need(not workers(),'session worker stopped on opt-out')
    observed=server.observed[seen_before:]
    other=[hits for main,hits in observed if not main]
    unexpected=sorted(set(x for _,hits in observed for x in hits if x!='initial_en'))
    print('prototype messages',{'with_tools':len(observed)-len(other),'without_tools':len(other),
        'aux_contains_first_en':sum('initial_en' in hits for hits in other),'other_fixture_flags':unexpected},flush=True)
    need(not unexpected,'no tested raw prompts, display translation, suggestion or refused content in observed messages')
    files=[*Path('/home/mouse/.claude').rglob('*.jsonl'),*Path('/profile/cache').glob('*.json')]
    need(not server.correction_leak and all(token.encode() not in f.read_bytes()
         for f in files for token in (CORRECTION,DISCARDED)),
         'no saved or cancelled edit in gateway calls, translator requests, transcript, input history or cache')
    close()
