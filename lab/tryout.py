"""Local terminal entry point; the only client path goes through cage.main."""
import os,pwd,re,shutil,stat,subprocess,sys,tempfile,time
from pathlib import Path
HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE))
import cage

def run(ready=None):
    if not os.isatty(0) or not os.isatty(1):
        raise RuntimeError('需要交互终端')
    client=Path.home()/'.local/share/claude/versions/2.1.337'
    cage.main(['client','--copy',str(client),'--expected-sha256',cage.BUILD337,'--play'],ready)
    print('已退出离线体验。临时环境已关闭。')

def command(token):
    # The Windows app execution alias is resolved by cmd /d (AutoRun off).
    # No free user arguments, cmd metacharacters, profiles or login shells.
    user=pwd.getpwuid(os.getuid())
    node=shutil.which('node')
    if not node:raise RuntimeError('node')
    distro=os.environ.get('WSL_DISTRO_NAME','')
    args=[distro,user.pw_name,user.pw_dir,str(Path(node).resolve().parent),str(HERE),token]
    if not all(re.fullmatch(r'[a-zA-Z0-9_./-]+',arg) for arg in args):
        raise RuntimeError('unsupported Windows launch path')
    return ['/mnt/c/Windows/System32/cmd.exe','/d','/c','wt.exe','-w','new','new-tab',
            '--title','Yi-Jian-Offline','--suppressApplicationTitle','--tabColor','#437D79',
            'wsl.exe','--distribution',distro,'--user',user.pw_name,'--cd','/tmp','--exec',
            '/usr/bin/env','-i','HOME='+user.pw_dir,'LANG=C.UTF-8','TERM=xterm-256color',
            'PATH='+cage.BASE['PATH']+':'+args[3],'/usr/bin/python3','-I','-B',str(HERE/'tryout.py'),
            '--opened',token]

def open_window():
    with tempfile.TemporaryDirectory(prefix='cc-try-ready-',dir='/tmp') as directory:
        location=Path(directory)
        result=subprocess.run(command(location.name),stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,
                              stderr=subprocess.DEVNULL,cwd='/mnt/c/Windows/System32',timeout=12)
        if result.returncode:raise RuntimeError('Windows Terminal')
        for _ in range(350):
            if (location/'ready').exists():
                print('译见 · Yi-Jian-Offline 已显示隔离终端。')
                return
            if (location/'stopped').exists():break
            time.sleep(.2)
        raise RuntimeError('no ready signal')

def opened(token):
    if not re.fullmatch('cc-try-ready-[a-z0-9_]{8}',token):raise RuntimeError('token')
    location=Path('/tmp')/token
    st=location.lstat()
    if not stat.S_ISDIR(st.st_mode) or st.st_uid!=os.getuid() or stat.S_IMODE(st.st_mode)!=0o700:
        raise RuntimeError('invalid handshake')
    # Publish only one bit, once, after the first validated frame has been
    # drawn. No key events, screen contents, PIDs or session paths go back.
    announced=False
    def ready():
        nonlocal announced
        with (location/'ready').open('xb'):pass
        announced=True
    try:run(ready)
    finally:
        if not announced and location.is_dir():
            with (location/'stopped').open('xb'):pass

if __name__=='__main__':
    try:
        if sys.argv[1:] in (['--help'],['-h']):
            import handbook
            print(handbook.source().rstrip())
        elif sys.argv[1:]==['--window']:open_window()
        elif len(sys.argv)==3 and sys.argv[1]=='--opened':opened(sys.argv[2])
        elif len(sys.argv)==1:run()
        else:raise SystemExit('用法 bash bin/try [--window | --help]')
    except KeyboardInterrupt:raise SystemExit(130)
    except (OSError,RuntimeError,ValueError,subprocess.SubprocessError):
        print('离线体验已停止。未切换到正式客户端。可先用 bash bin/check 检查本地环境。',file=sys.stderr)
        raise SystemExit(1)
