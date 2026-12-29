"""One continuous session, twelve synthetic Read tools. Inside the cage only."""
from pathlib import Path
import os, threading, time
from gateway import DICT
from scenario import launch, close, enter, need, records, wait_for, workers, mux

START='开始分组核对。'
FINISH='All groups have been checked.'
PROMPT='第 ⟪0⟫ 组只核对，不要修改。'
ENGLISH='For group ⟪0⟫, check only and do not make changes.'
STAGE='I am checking group ⟪0⟫.'
LABEL='正在核对第 ⟪0⟫ 组。'
COUNT=12
def numbered(template,i):
    return template.replace('⟪0⟫',f'{i:02}')
def material(i):
    return Path(f'/work/batch-{i:02}.txt')
def marker(i):
    return f'synthetic-material-{i:02}'

class Task:
    def __init__(self,hour):
        self.heartbeat=(30,10) if hour else (2,3)
        self.started=[threading.Event() for _ in range(COUNT+1)]
        self.observations=[]
    def respond(self,total,stream):
        # Do not retain an actual request or any text from the client.
        step=len(self.observations)
        if step>COUNT:return [FINISH]
        ids=range(1,COUNT+1)
        earlier=[numbered(ENGLISH,i) for i in range(1,step+1)]
        positions=[total.find(t) for t in earlier]
        checks=[stream,DICT[START] in total,START not in total,
                all(numbered(PROMPT,i) not in total for i in ids),
                all(total.count(numbered(ENGLISH,i))==int(i<=step) for i in ids),
                positions==sorted(positions),
                not step or marker(step) in total,
                all(numbered(LABEL,i) not in total for i in ids)]
        self.observations.append(checks)
        self.started[step].set()
        if step==COUNT:return [FINISH]
        return [numbered(STAGE,step+1),('Read',{'file_path':str(material(step+1))})]

def run(server,mode):
    if mode not in ('rehearsal','hour') or os.getpid()!=1 or os.getuid()!=2000 or os.uname().nodename!='mousebox':
        raise RuntimeError('cage only')
    hour=mode=='hour'
    DICT.update({START:'Start the grouped review.',FINISH:'所有分组核对完毕。',STAGE:LABEL,PROMPT:ENGLISH})
    for i in range(1,COUNT+1): material(i).write_text(marker(i)+'\n')
    server.long_task=task=Task(hour)
    launch('--plugin-dir /profile/mod')
    enter('/zh')
    wait_for('草稿预译关')
    start=enter(START)
    old=set()
    for i in range(1,COUNT+1):
        need(task.started[i-1].wait(15),'stream began '+str(i))
        wait_for(numbered(LABEL,i))
        active=workers()
        if len(active)!=1 or hour and active&old:need(False,'stage worker mismatch')
        old.update(active)
        mux('resize-window','-x',str([78,120,94][i%3]),'-y','30')
        if hour:
            # Different times within a task, always after the worker idle limit.
            time.sleep([54,113,207,251][i%4])
            need(not workers(),'worker asleep before follow-up '+str(i))
        before=server.translations
        enter(numbered(PROMPT,i))
        for _ in range(40):
            if server.translations>before:break
            time.sleep(.1)
        active=workers()
        if len(active)!=1 or hour and active&old:need(False,'follow-up worker mismatch')
        old.update(active)
        need(task.started[i].wait(320 if hour else 16),'tool result arrived '+str(i))
        if not all(task.observations[i]):print('soak flags',task.observations[i],flush=True)
        need(all(task.observations[i]),'ordered English history and latest tool marker '+str(i))
        print('soak step',i,'elapsed ms',round((time.monotonic()-start)*1000),flush=True)
    wait_for(DICT[FINISH])
    elapsed=round((time.monotonic()-start)*1000)
    rows=list(records(set()))
    need([v for k,v in rows if k=='queued']==[numbered(ENGLISH,i) for i in range(1,COUNT+1)],
         'twelve queued follow-ups appear once in order on disk')
    need(all(('assistant',numbered(STAGE,i)) in rows and material(i).read_text()==marker(i)+'\n'
             for i in range(1,COUNT+1)),'English stages, twelve files preserved')
    need(server.translations==2*COUNT+2 and server.main_pings==COUNT*task.heartbeat[0] and
         len(server.events)==COUNT+1 and all(task.observations[0]),'exact translation and primary request counts')
    if hour:need(elapsed>=3600000 and len(old)==COUNT*2,'one hour, unique stage and follow-up workers')
    print('soak totals',mode,elapsed,'ms',len(old),'workers',len(server.events),'main',
          server.translations,'translations',server.main_pings,'primary pings',flush=True)
    enter('/zh off')
    wait_for('翻译已关闭')
    time.sleep(.5)
    need(not workers(),'worker stopped after soak')
    close()
