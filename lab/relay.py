"""Runs only in the cage. No attached host TTY, sockets or file transfers."""
import json,os,select,stat,subprocess,sys,time

def mux(*args, data=b''):
    return subprocess.check_output(['/usr/bin/tmux','-L','mouse',*args],
                                   input=data,stderr=subprocess.DEVNULL,timeout=3)

def picture():
    raw=mux('capture-pane','-p','-e',';','display-message','-p',
            '#{cursor_x} #{cursor_y} #{cursor_flag} #{pane_width} #{pane_height}')
    lines=raw.decode('utf-8','replace').removesuffix('\n').split('\n')
    x,y,show,w,h=map(int,lines.pop().split())
    if len(lines)!=h:raise RuntimeError('incomplete tmux snapshot')
    return [w,h,x,y,show,lines]

def keys(data):
    # "-" uses a pipe, not command-line arguments. -r preserves every
    # byte, including native bracketed-paste delimiters and newlines.
    mux('load-buffer','-b','bridge','-',';','paste-buffer','-b','bridge','-d','-r',data=data)

def input_line(line):
    kind,body=line.split(b' ',1)
    if kind==b'size':
        w,h=map(int,body.split())
        if not (32<=w<=320 and 9<=h<=120):raise ValueError('size')
        mux('resize-window','-x',str(w),'-y',str(h))
    elif kind==b'key' and 0<len(body)<=8192:
        keys(bytes.fromhex(body.decode('ascii')))
    else:raise ValueError('unknown event')

def serve():
    if os.getpid()!=1 or not all(stat.S_ISFIFO(os.fstat(i).st_mode) for i in (0,1)):
        raise RuntimeError('expected two private pipes')
    sys.stdout.flush()
    last=None
    pending=b''
    active=deadline=time.monotonic()
    while True:
        if select.select([0],[],[],max(0,deadline-time.monotonic()))[0]:
            chunk=os.read(0,65536)
            if not chunk:return
            pending+=chunk
            events=pending.split(b'\n')
            pending=events.pop()
            if len(pending)>8200:raise RuntimeError('input too long')
            for line in events:input_line(line)
            active=time.monotonic()
            deadline=min(deadline,active+.012)
        if time.monotonic()<deadline:continue
        try:frame=picture()
        except subprocess.CalledProcessError:
            print('MOUSEBOX CLOSED',flush=True)
            return
        if frame!=last:
            print('MOUSEBOX '+json.dumps(frame,ensure_ascii=False,separators=(',',':')),flush=True)
            last=frame
            active=time.monotonic()
        # 25 fps for activity. Idle costs only four captures per second.
        deadline=time.monotonic()+(.04 if time.monotonic()-active<1.2 else .25)

def play(server):
    from scenario import launch,enter,wait_for
    import gateway,practice
    practice.install(gateway.DICT)
    server.practice=practice.response
    from pathlib import Path
    Path('/home/mouse/.tmux.conf').write_text('set -g focus-events on\n')
    launch('--plugin-dir /profile/mod --settings /tmp/words.json')
    enter('/zh')
    wait_for('中文实验模式 · zh · 草稿预译关')
    keys(practice.FIRST.encode())
    wait_for(practice.FIRST)
    if server.events or server.translations:raise RuntimeError('unexpected submission')
    try:serve()
    finally:
        subprocess.run(['/usr/bin/tmux','-L','mouse','kill-server'],input=b'',capture_output=True,timeout=3)

def self_test():
    """Private PTY byte round trip and resize, before any client can run."""
    import hashlib
    body='中文\x1b[A\x1b[200~\r\n保留\x1b[201~'.encode()
    digest=hashlib.sha256(body).hexdigest()
    cmd=('exec /usr/bin/python3 -I -B -c \'import tty,os,time,hashlib;tty.setraw(0);'
         'print("ready",flush=True);'
         'print(hashlib.sha256(os.read(0,256)).hexdigest(),flush=True);time.sleep(6)\'')
    mux('new-session','-d','-x','90','-y','24','-s','bridge',cmd)
    try:
        for expected in ('ready',digest):
            for i in range(40):
                frame=picture()
                if expected in ''.join(frame[-1]):break
                time.sleep(.04)
            else:raise RuntimeError('private terminal bridge probe')
            if expected=='ready':input_line(b'key '+body.hex().encode())
        input_line(b'size 64 16')
        if picture()[:2]!=[64,16]:raise RuntimeError('private terminal size')
    finally:mux('kill-server')
    print('PASS hands-on relay in private PTY / UTF-8 / cursor keys / bracketed paste / resize',flush=True)
