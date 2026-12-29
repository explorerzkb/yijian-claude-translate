import errno, os, socket, stat, subprocess, sys
from pathlib import Path

def check(info):
    def need(test,msg):
        if not test:raise RuntimeError(msg)
    for name,host in info['ns'].items():
        need(os.readlink('/proc/self/ns/'+name)!=host,'same namespace '+name)
    need(os.getpid()==1 and os.getuid()==os.getgid()==2000,'identity')
    need(socket.gethostname()=='mousebox','hostname')
    status=dict(line.split(':',1) for line in Path('/proc/self/status').read_text().splitlines() if ':' in line)
    need(all(int(status[k],16)==0 for k in ['CapBnd','CapEff','CapInh','CapPrm','CapAmb']),'caps')
    need(int(status['Seccomp'])==2 and int(status['NoNewPrivs'])==1,'seccomp')
    need(os.listdir('/home')==['mouse'] and not any(Path(p).exists() for p in
        ['/mnt','/run','/sys','/proc/sys','/proc/2','/home/mouse/.claude',info['marker']]),'host file exposure')
    need(os.path.samefile('/proc/1/root','/'),'wrong root')
    for fd in os.listdir('/proc/self/fd'):
        try: mode=os.fstat(int(fd)).st_mode
        except OSError:continue
        need(int(fd)<3 and not stat.S_ISSOCK(mode) and not os.isatty(int(fd)),'inherited fd')
    need(set(os.environ)<={'PATH','LANG','LC_ALL','TERM','TMPDIR','HOME','USER','LOGNAME','SHELL','CLAUDE_CONFIG_DIR'},'inherited environment')
    for domain in [40,17,16]:
        try: socket.socket(domain,socket.SOCK_STREAM)
        except PermissionError: continue
        raise RuntimeError('host socket family allowed')
    for family,address in [(2,('192.0.2.1',443)),(10,('2001:db8::1',443)),(2,('127.0.0.1',info['port']))]:
        with socket.socket(family,socket.SOCK_STREAM) as s:
            s.settimeout(0.3)
            result=s.connect_ex(address)
            need(result in ([errno.ECONNREFUSED] if address[0]=='127.0.0.1' else [errno.ENETUNREACH,errno.EHOSTUNREACH]),'unexpected connectivity '+str(result))
    with socket.socket() as server:
        server.bind(('127.0.0.1',0))
        server.listen()
        with socket.create_connection(server.getsockname()) as client,server.accept()[0] as peer:
            client.sendall(b'mouse')
            need(peer.recv(5)==b'mouse','local link')
    subprocess.run(['node','-e','if(process.getuid()!==2000 || process.env.HOME!=="/home/mouse")process.exit(1)'],check=True)
    print('PASS uid=2000 PID=1 isolated user/net/mnt/pid/uts/ipc, no capabilities, seccomp inherited, private root + PTY, no host FD')
    print('PASS loopback reachable; host sentinel refused; IPv4/IPv6 unreachable; VSOCK, packet and netlink denied',flush=True)
    def mux(*args):
        return subprocess.check_output(['tmux','-L','probe',*args],text=True,timeout=5)
    import time
    mux('new-session','-d','-x','90','-y','24','-s','verify','/bin/bash --noprofile --norc')
    mux('send-keys','-l','printf "\\x57\\x53\\x4c 中文回环\\n"')
    mux('send-keys','Enter')
    for _ in range(30):
        screen=mux('capture-pane','-p')
        if 'WSL 中文回环' in screen: break
        time.sleep(.05)
    mux('kill-server')
    need('WSL 中文回环' in screen,'terminal probe')
    print('PASS private devpts + tmux UTF-8 subprocess round trip',flush=True)

def paint():
    """Use actual PTY widths with a synthetic render host, without any CC."""
    import time
    def mux(*args):
        return subprocess.check_output(['tmux','-L','paint',*args],text=True,timeout=5)
    mux('new-session','-d','-x','110','-y','20','-s','paint','exec /usr/bin/node /lab/paint.mjs')
    try:
        for columns in [110,72,64,48,92]:
            mux('resize-window','-x',str(columns),'-y','20')
            for _ in range(50):
                page=mux('capture-pane','-p')
                if f'END {columns}' in page:break
                time.sleep(.06)
            else:raise RuntimeError('mock display did not settle')
            suffix='…  深思' if columns>=72 else '…'
            expected=['Cogitating'+suffix+' (12s · 300 tokens)',
                      'esc to interrupt'+(' · 中断' if columns>=72 else ''),
                      ('模型 · ' if columns>=72 else '')+'/model']
            if page.splitlines()[1:4]!=expected or page.count('touch /work/示例.md')!=1:
                raise RuntimeError('unexpected PTY wrapping or missing literal')
            rejoined=page.replace('\n','')
            if 'cogitate on a problem' not in rejoined or '请核对完整命令、目录和授权范围' not in rejoined:
                raise RuntimeError('missing local permission hint or word')
            if Path('/work/示例.md').exists():raise RuntimeError('fixture must be inert')
            print('mock PTY',columns,'|',*expected,sep=' ',flush=True)
    finally:
        subprocess.run(['tmux','-L','paint','kill-server'],capture_output=True,timeout=5)
    print('PASS synthetic render host in real PTY / CJK words / native labels / resize',flush=True)
