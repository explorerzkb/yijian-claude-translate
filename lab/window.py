"""Host end of an isolated, one-way screen and one-way keyboard."""
import json,os,re,select,signal,subprocess,termios,time,tty,unicodedata
import handbook

CSI='\x1b['
SGR=re.compile(r'\x1b\[[0-9;:]{0,80}m')
UNSAFE=re.compile(r'[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]')
FUNCTION={b'\x1bOP':1,b'\x1b[11~':1,b'\x1b[[A':1,b'\x1bOQ':2,b'\x1bOR':3,b'\x1bOS':4}
FUNCTION.update({f'\x1b[{n}~'.encode():i for i,n in enumerate((12,13,14,15,17,18,19,20,21),2)})
ENTER=CSI+'?1049h'+CSI+'?2004h'+CSI+'?7l'+CSI+'2J'
LEAVE=CSI+'0m'+CSI+'?7h'+CSI+'?2004l'+CSI+'?25h'+CSI+'?1049l'
MAX=2*1024*1024

def parse_frame(raw):
    """Only bounded rows and SGR can cross out. No OSC, DCS, queries or cursor movement."""
    if len(raw)>MAX:raise ValueError('oversize frame')
    frame=json.loads(raw.decode('utf-8'))
    if not isinstance(frame,list) or len(frame)!=6:raise ValueError('shape')
    w,h,x,y,show,rows=frame
    if (not all(type(v) is int for v in frame[:5]) or not 32<=w<=320 or not 9<=h<=120
        or not 0<=x<=w or not 0<=y<h or show not in (0,1) or not isinstance(rows,list)
        or len(rows)!=h):raise ValueError('dimensions')
    for row in rows:
        if not isinstance(row,str) or len(row)>65536:raise ValueError('bad row')
        plain=SGR.sub('',row)
        if len(plain)>w*10 or UNSAFE.search(plain):raise ValueError('unsafe terminal control')
    return frame

def strip(w):
    choices=[
        ' 离线模拟   F1 说明   Alt+Z 输入翻译   Alt+X 回复翻译   Alt+C 核对   F10 退出',
        ' 离线 F1说明 F7输入 F8回复 F9核对 F10退出',
        ' 离线 F1 说明 F9 看 F10 退出']
    return next(s for s in choices if sum(1+(unicodedata.east_asian_width(c) in 'WF') for c in s)<w)

def paint(frame,previous,footer=None):
    w,h,x,y,show,rows=frame
    reset=not previous or previous[:2]!=[w,h]
    out=[CSI+'?25l']
    if reset:out.append(CSI+'0m'+CSI+'2J')
    for i,row in enumerate(rows):
        if reset or row!=previous[-1][i]:
            out.append(f'{CSI}{i+1};1H{CSI}0m{CSI}2K'+row)
    if reset:
        out.append(f'{CSI}{h+1};1H{CSI}0;38;5;110m'+(footer or strip(w)))
    out.append(f'{CSI}0m{CSI}{y+1};{min(x+1,w)}H')
    if show:out.append(CSI+'?25h')
    return ''.join(out).encode()

def send(fd,data):
    buf=memoryview(data)
    while buf:buf=buf[os.write(fd,buf):]

class Keyboard:
    """A shortcut inside a bracketed paste is data, even across pipe reads."""
    def __init__(self):
        self.pasting=False
        self.tail=b''
    def packet(self,data):
        # Some terminal hosts coalesce adjacent keys into one read. CC can
        # skip ui.key for such a burst. Never turn F9 + an early Enter into
        # a normal submission. A pasted sequence remains literal data.
        single=data.rstrip(b'\r\n')
        if not self.pasting and (FUNCTION.get(single) in (1,7,8,9,10) or single in (b'\x1bz',b'\x1bx',b'\x1bc')):
            data=single
        key=FUNCTION.get(data)
        if not self.pasting:
            if key==10:return None
            if key==1:return b'guide'
        buf=self.tail+data
        for mark in re.findall(rb'\x1b\[20([01])~',buf):self.pasting=mark==b'0'
        self.tail=buf[-5:]
        return b'key '+data.hex().encode()+b'\n'

def size():
    w,h=os.get_terminal_size(1)
    if w<32 or h<10:return None
    return min(w,320),min(h-1,120)

def stream(proc,ready):
    reader,writer=proc.stdout.fileno(),proc.stdin.fileno()
    keyboard=Keyboard()
    guide=None
    buf=b''
    previous=frame=desired=restore=None
    until=time.monotonic()+55
    try:
        while True:
            if time.monotonic()>until:raise RuntimeError('terminal timed out')
            current=size()
            if desired!=current:
                desired=current
                previous=None
                if desired:
                    send(writer,('size %d %d\n'%desired).encode())
                elif restore:
                    send(1,(CSI+'2J'+CSI+'H'+CSI+'0m请把窗口拉大').encode())
            if frame and desired==tuple(frame[:2]):
                page=frame
                if guide is not None:
                    page,guide=handbook.screen(*desired,guide)
                if not restore:
                    restore=termios.tcgetattr(0)
                    tty.setraw(0,termios.TCSAFLUSH)
                    send(1,ENTER.encode())
                    until=time.monotonic()+7200
                if previous!=page:
                    footer=handbook.footer(desired[0]) if guide is not None else None
                    send(1,paint(page,previous,footer))
                    previous=page
                if ready:ready();ready=None
            active=restore and previous
            inputs=select.select([reader,0] if restore else [reader],[],[],.12)[0]
            if reader in inputs:
                data=os.read(reader,65536)
                if not data:raise RuntimeError('sandbox closed before clean exit')
                lines=(buf+data).split(b'\n')
                buf=lines.pop()
                if len(buf)>MAX:raise ValueError('too long')
                for line in lines:
                    if line==b'MOUSEBOX CLOSED' and restore:return
                    if line.startswith(b'MOUSEBOX '):
                        frame=parse_frame(line[9:])
            if 0 in inputs:
                raw=os.read(0,4096)
                if not raw:return
                packet=keyboard.packet(raw)
                if packet is None:return
                if packet==b'guide':
                    guide=0 if guide is None else None
                    previous=None
                elif guide is not None:
                    # Never let a key used to read the guide accept a
                    # permission prompt, cancel a task or submit a draft.
                    if not keyboard.pasting:
                        if raw==b'\x1b':guide=previous=None
                        else:guide=handbook.move(guide,raw)
                elif active:send(writer,packet)
    finally:
        if restore:
            try:send(1,LEAVE.encode())
            finally:termios.tcsetattr(0,termios.TCSAFLUSH,restore)

def foreground(cmd,options,ready):
    def stop(*_):raise KeyboardInterrupt
    handlers={sig:signal.signal(sig,stop) for sig in (signal.SIGHUP,signal.SIGTERM)}
    options.update(stdin=subprocess.PIPE,stderr=subprocess.DEVNULL,bufsize=0)
    try:
        with subprocess.Popen(cmd,**options) as proc:
            try:stream(proc,ready)
            finally:
                proc.stdin.close()
                try:proc.wait(timeout=1.5)
                except subprocess.TimeoutExpired:
                    proc.kill() # unshare --kill-child=KILL tears down the private PID namespace
                    proc.wait()
    finally:
        for sig,old in handlers.items():signal.signal(sig,old)
