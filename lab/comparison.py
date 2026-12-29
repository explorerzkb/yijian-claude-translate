"""Paired terminal observations in a disposable namespace, one plugin at a time."""
import json, os, time, threading
from pathlib import Path
from gateway import CN,EN,ANSWER,ZH,DICT,FOLLOW,SECOND
from scenario import need, sample, series, enter, screen, records, launch, close, mux, candidate_failure

def configure_ct(base):
    manifest=Path('/candidate/.claude-plugin/plugin.json')
    manifest.chmod(0o600)
    data=json.loads(manifest.read_text())
    for k,v in dict(language='zh',engine='openai',openaiBaseUrl=base,openaiModel='mock',
                    preview=False,fallback=False,view='translated').items():
        data['userConfig'][k]['default']=v
    manifest.write_text(json.dumps(data))

def configure_it(base):
    root=Path('/interaction/plugins/interaction-translator')
    manifest=root/'.claude-plugin/plugin.json'
    data=json.loads(manifest.read_text())
    for k,v in dict(backend='api',input_language='cn',language='en',claude_language='en',output_language='cn',
                    output_mode='display-only',output_trigger='auto',api_url_selection='手动输入',
                    api_url=base+'/chat/completions',api_model_selection='手动输入',model='mock',reasoning_effort='default').items():
        data['userConfig'][k]['default']=v
    manifest.chmod(0o600)
    manifest.write_text(json.dumps(data))

def observe_queue(server,name,exclude):
    # Begin typing while the gateway withholds the tool call. Waiting until
    # a plugin paints its translated progress could miss the entire turn.
    started,release,timeout=(threading.Event() for _ in range(3))
    server.queue_hold=(started,release,timeout)
    count=len(server.events)
    try:
        enter('请开始长任务。')
        need(started.wait(10),name+' paused between progress and tool')
        seen={}
        t=time.monotonic()
        while time.monotonic()-t<1.8:
            page=screen()
            for text in ('Checking the layout.','正在检查布局。'):
                if text in page and text not in seen:seen[text]=round(1000*(time.monotonic()-t))
            time.sleep(.05)
        enter(FOLLOW)
        time.sleep(.65)
        mux('send-keys','-l',SECOND)
        time.sleep(.3)
        mux('send-keys','C-x','Enter')
        time.sleep(1)
        stayed=len(server.events)==count+1 and not timeout.is_set()
    finally:
        release.set()
        server.queue_hold=None
    need(stayed,name+' still in the same primary turn before release')
    until=time.monotonic()+12
    while time.monotonic()<until:
        page=screen()
        if len(server.events)>count+1 and ('已完成检查。' in page or 'The check is complete.' in page):break
        time.sleep(.1)
    time.sleep(1.0)
    last=server.matches[-1]
    rows=list(records(exclude))
    queued=[v for k,v in rows if k=='queued']
    a,b=DICT[FOLLOW],DICT[SECOND]
    observation=dict(main=len(server.events)-count,
        english_once_ordered=last[a][1]==last[b][1]==1 and last[a][0]<last[b][0],
        chinese_count=last[FOLLOW][1]+last[SECOND][1],queued_rows=len(queued),
        disk_queued_english=queued==[a,b],disk_queued_chinese=queued==[FOLLOW,SECOND],
        ordinary_english=('user',EN) in rows and ('assistant',ANSWER) in rows,
        visible_chinese=FOLLOW in screen() and SECOND in screen(),
        progress_en_ms=seen.get('Checking the layout.'),progress_zh_ms=seen.get('正在检查布局。'))
    print('queue sample',name,json.dumps(observation),flush=True)
    need(observation['main']==2 and len(queued)==2,name+' two rows actually queued')
    if name=='prototype':
        need(observation['english_once_ordered'] and not observation['chinese_count'] and
             observation['disk_queued_english'] and observation['visible_chinese'],'prototype English queue, Chinese echo')
    if name=='native':need(observation['chinese_count']==2 and observation['disk_queued_chinese'],'native queue unchanged')

def run(server,base,order):
    if os.getpid()!=1 or os.getuid()!=2000 or os.uname().nodename!='mousebox':raise RuntimeError('cage only')
    choices=[('native','')]
    if Path('/candidate').exists():
        configure_ct(base)
        choices.append(('cc-trans','--plugin-dir /candidate'))
    if Path('/interaction').exists():
        configure_it(base)
        choices.append(('interaction','--plugin-dir /interaction/plugins/interaction-translator'))
    choices.append(('prototype','--plugin-dir /profile/mod'))
    if order=='reverse':choices.reverse()
    print('trial order',order,flush=True)
    for name,options in choices:
        exclude=set(Path('/home/mouse/.claude/projects').glob('*/*.jsonl'))
        if name=='interaction':os.environ['TRANSLATOR_API_KEY']='synthetic-translator-only'
        try:launch(options)
        finally:os.environ.pop('TRANSLATOR_API_KEY',None)
        time.sleep(.5)
        sample(server,CN,ANSWER if name=='native' else ZH)
        expected=CN if name=='native' else EN
        need(server.matches[-1][expected][1]==1,name+' expected ordinary message at local gateway')
        series(server,name)
        observe_queue(server,name,exclude)
        if name!='native':candidate_failure(server,name)
        close()
