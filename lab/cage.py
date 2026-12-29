"""Rootless WSL2/Ubuntu isolation. No client in the default probe."""
import argparse, ctypes as C, hashlib, json, os, re, shutil, socket, subprocess, sys, tempfile, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
BUILD337='e102f5752019657477a0f39f9c8eed2bab7bf99e6adbbe4be10f939a8990e282'
NS = ('user','net','mnt','pid','ipc','uts')
BASE = {'PATH':'/usr/bin:/bin:/usr/sbin:/sbin','LANG':'C.UTF-8','LC_ALL':'C.UTF-8'}
def require(value, why):
    if not value:
        raise RuntimeError(why)

def namespaces():
    return {k:os.readlink('/proc/self/ns/'+k) for k in NS}

def copy(src, dst):
    dst.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(src,dst)
    dst.chmod(0o555)

def copy_candidate(source,install,manifest):
    for line in (HERE/manifest).read_text().splitlines():
        sha,name=line.split()
        require(not Path(name).is_absolute() and '..' not in Path(name).parts,'unsafe manifest path')
        original=Path(source).absolute()/name
        require(original.is_file() and original.resolve(strict=True)==original,'candidate file missing or linked')
        target=install/name
        copy(original,target)
        require(hashlib.sha256(target.read_bytes()).hexdigest()==sha,'unexpected candidate source')

def prepare(root, client, candidate, expected=None, interaction=None):
    for name in ['tmp','dev/pts','dev/shm','proc','etc','work','home/mouse','lab','profile/mod','bin','usr/bin']:
        (root/name).mkdir(parents=True,exist_ok=True)
    for name in ['null','zero','random','urandom','tty']:
        (root/'dev'/name).touch()
        subprocess.run(['mount','--bind','/dev/'+name,str(root/'dev'/name)],check=True)
    subprocess.run(['mount','-t','devpts','devpts','-o','newinstance,ptmxmode=0666,mode=620',root/'dev/pts'],check=True)
    (root/'dev/ptmx').symlink_to('pts/ptmx')
    (root/'dev/fd').symlink_to('/proc/self/fd')
    subprocess.run(['mount','-t','proc','proc','-o','nosuid,nodev,noexec,subset=pid',root/'proc'],check=True)
    for key,content in {
        'passwd':'mouse:x:2000:2000:Lab:/home/mouse:/bin/bash\n',
        'group':'mouse:x:2000:\n',
        'hosts':'127.0.0.1 localhost mousebox\n::1 localhost\n',
        'nsswitch.conf':'passwd: files\ngroup: files\nhosts: files\n',
        'resolv.conf':''
    }.items():
        (root/'etc'/key).write_text(content)
    bins={'bin/bash':'/bin/bash','bin/sh':'/bin/dash','usr/bin/tmux':'/usr/bin/tmux',
          'usr/bin/python3':'/usr/bin/python3.12','usr/bin/node':shutil.which('node'),
          'usr/bin/env':'/usr/bin/env','usr/bin/pwd':'/usr/bin/pwd','usr/bin/true':'/usr/bin/true',
          'usr/bin/cat':'/usr/bin/cat','usr/bin/ls':'/usr/bin/ls',
          'usr/bin/touch':'/usr/bin/touch'} # Explicit permission fixture, never auto-approved
    libs={'/lib/x86_64-linux-gnu/'+x for x in ['libffi.so.8','libssl.so.3','libcrypto.so.3','libbz2.so.1.0','liblzma.so.5','librt.so.1','libseccomp.so.2','libdl.so.2','libpthread.so.0']}
    for dst,src in bins.items():
        copy(src,root/dst)
        # ldd only on trusted runtime/OS tools, never on a client or plugin file.
        deps=subprocess.check_output(['ldd',src],text=True)
        libs.update(re.findall(r'(/[^\s]+) \(0x',deps))
    for lib in libs: copy(lib,root/lib.lstrip('/'))
    for d in ['usr/lib/locale/C.utf8','usr/share/terminfo','usr/lib/python3.12']:
        shutil.copytree('/'+d,root/d,ignore=shutil.ignore_patterns('__pycache__','site-packages','dist-packages','test','ensurepip'))
    for name in ['probe.py','gateway.py','scenario.py','soak.py','comparison.py','restrict.py','paint.mjs','relay.py','practice.py']:
        if (HERE/name).exists(): copy(HERE/name,root/'lab'/name)
    mod=HERE.parent/'mod'
    for name in ['README.md','.claude-plugin/plugin.json','hooks/hooks.json','hooks/register.mjs',
                 'hooks/speech.mjs','hooks/channel.mjs','hooks/transcript.mjs','hooks/session.mjs',
                 'hooks/composer.mjs','hooks/correction.mjs','hooks/surfaces.mjs','hooks/lexicon.mjs',
                 'core/document.mjs','core/intent.mjs','core/context.mjs','core/provider.mjs','core/worker.mjs']:
        copy(mod/name,root/'profile/mod'/name)
    (root/'profile/mod/runtime.mjs').write_text((mod/'runtime.mjs').read_text().replace("nodePath = ''","nodePath = '/usr/bin/node'"))
    if candidate:
        copy_candidate(candidate,root/'candidate','cc-trans.sha256')
    if interaction:
        copy_candidate(interaction,root/'interaction','interaction.sha256')
    if client:
        src=Path(client)
        require(src.is_absolute() and src.is_file() and not src.is_symlink(),'provide a regular file, not a link')
        with src.open('rb') as f:
            require(f.read(4)==b'\x7fELF','expected Linux ELF')
        dst=root/'usr/bin/claude'
        copy(src,dst)
        def digest(p):
            with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
        copied=digest(dst)
        require(not dst.samefile(src) and digest(src)==copied,'copy verification failed')
        require(copied==expected,'unexpected client build')
        print('Verified separate client copy',copied[:16],flush=True)

def inside(root, info, client, action, candidate,interaction):
    require(os.getuid()==0 and os.getpid()==1,'namespace init only')
    require(all(namespaces()[k]!=info['ns'][k] for k in NS),'shared namespace')
    subprocess.run(['mount','--make-rprivate','/'],check=True)
    subprocess.run(['mount','-t','tmpfs','-o','size=1100m,mode=700,nosuid,nodev','tmpfs',root],check=True)
    socket.sethostname('mousebox')
    subprocess.run(['ip','link','set','lo','up'],check=True)
    links=json.loads(subprocess.check_output(['ip','-j','addr']))
    require([i['ifname'] for i in links]==['lo'],'unexpected interface')
    for flag in ['-4','-6']:
        require(not subprocess.check_output(['ip',flag,'route','show','default']),'default route')
    prepare(root,client,candidate,info.get("expected"),interaction)
    os.chdir(root)
    libc=C.CDLL(None,use_errno=True)
    require(libc.unshare(0x10000000)==0,'nested user namespace failed')
    for f in ['uid_map','gid_map']:
        Path('/proc/self/'+f).write_text('2000 0 1\n')
    require(os.getuid()==2000 and os.getgid()==2000,'user mapping')
    os.chroot('.')
    os.chdir('/work')
    # Drop every capability in this inner namespace before running any test code.
    for i in range(64): libc.prctl(24,i,0,0,0)
    hdr=(C.c_uint*2)(0x20080522,0)
    empty=(C.c_uint*6)()
    require(libc.capset(C.byref(hdr),C.byref(empty))==0,'capset')
    require(libc.prctl(38,1,0,0,0)==0,'no_new_privs')
    os.umask(0o077)
    env=dict(BASE,HOME='/home/mouse',USER='mouse',LOGNAME='mouse',SHELL='/bin/bash',TERM='xterm-256color',
             CLAUDE_CONFIG_DIR='/home/mouse/.claude',TMPDIR='/tmp')
    os.closerange(3,1048576)
    os.execve('/usr/bin/python3',['python3','-B','-E','-s','/lab/restrict.py',json.dumps(info),action],env)

def run_captured(cmd,options,limit,progress):
    # Like subprocess.run, but expose strictly numeric heartbeat milestones
    # during a long run. The only two reported fields are checkpoint and time.
    if not progress:return subprocess.run(cmd,**options,timeout=limit)
    until=time.monotonic()+limit
    observed=0
    with subprocess.Popen(cmd,**options) as child:
        try:
            while True:
                left=until-time.monotonic()
                if left<=0:raise RuntimeError('long test timed out')
                try:
                    out,_=child.communicate(timeout=min(15,left))
                    return subprocess.CompletedProcess(cmd,child.returncode,out)
                except subprocess.TimeoutExpired as pending:
                    found=re.findall(rb'^soak step (\d{1,2}) elapsed ms (\d{1,8})$',pending.output or b'',re.M)
                    for step,ms in found[observed:]:
                        print('checkpoint',int(step),'elapsed ms',int(ms),flush=True)
                    observed=len(found)
        except BaseException:
            child.kill() # unshare --kill-child also terminates the PID namespace
            child.wait()
            raise

def launch(action,client,candidate=None,expected=None,endurance=False,soak=None,interaction=None,benchmark=None,surfaces=False,play=False,ready=None):
    # A real listener in the original network must be unreachable to the test user.
    node=shutil.which('node')
    require(node and Path(node).is_absolute(),'node not found')
    with tempfile.TemporaryDirectory(prefix='mouse-',dir='/tmp') as temp,socket.socket() as marker:
        root=Path(temp)/'root'
        root.mkdir()
        marker.bind(('127.0.0.1',0))
        marker.listen(1)
        marker.setblocking(False)
        info={'expected':expected,'endurance':endurance,'soak':soak,'benchmark':benchmark,'surfaces':surfaces,'play':play,
              'ns':namespaces(),'port':marker.getsockname()[1],'marker':str(Path(temp)/'host-only')}
        Path(info['marker']).write_text('sentinel')
        cmd=['unshare','--user','--map-root-user','--mount','--pid','--fork','--kill-child=KILL','--mount-proc',
             '--net','--ipc','--uts','/usr/bin/python3','-I','-B',str(HERE/'cage.py'),'_inside',str(root),json.dumps(info),client or '',action,candidate or '',interaction or '']
        options=dict(env={**BASE,'PATH':BASE['PATH']+':'+str(Path(node).parent)},close_fds=True,
            stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,start_new_session=True)
        if play:
            sys.path.insert(0,str(HERE))
            from window import foreground
            foreground(cmd,options,ready)
        else:
            p=run_captured(cmd,options,3990 if soak=='hour' else 240 if endurance else 180,bool(soak))
            # Never pass raw control sequences from a client into the real terminal.
            print(''.join(c for c in p.stdout.decode(errors='replace') if c=='\n' or c.isprintable()))
            require(p.returncode==0,'cage failed')
        try: marker.accept()
        except BlockingIOError: return
        raise RuntimeError('cage reached host')

def main(argv=None,ready=None):
    parser=argparse.ArgumentParser()
    parser.add_argument('action',choices=['probe','mock','client'],nargs='?',default='probe')
    parser.add_argument('--copy')
    parser.add_argument('--expected-sha256',help='required for client, verify a known build before executing its copy')
    parser.add_argument('--cc-trans',help='optional checkout of midagedev/cc-trans @ 7352da0')
    parser.add_argument('--interaction',help='optional checkout of whiteCcinn/claude-interaction-translator @ 58a29a2')
    parser.add_argument('--benchmark',choices=('forward','reverse'),help='client only, compare baselines at the same SSE boundary')
    parser.add_argument('--surfaces',action='store_true',help='client only, fixed status word, narrow terminal and permission wrapper')
    parser.add_argument('--play',action='store_true',help='hands-on terminal for the verified 2.1.337 copy, local fixtures only')
    parser.add_argument('--endurance',action='store_true',help='client only, three long gaps and queued prompts')
    parser.add_argument('--soak',choices=('rehearsal','hour'),help='client only, twelve tool steps in a single task')
    args=parser.parse_args(argv)
    if args.play:
        require(args.action=='client' and not any([args.surfaces,args.cc_trans,args.interaction,args.endurance,args.soak,args.benchmark]),
                'play requires client alone')
        require(args.expected_sha256==BUILD337 and args.copy==str(Path.home()/'.local/share/claude/versions/2.1.337'),
                'play only supports the pinned 2.1.337 Linux build')
        require(os.isatty(0) and os.isatty(1),'play requires a terminal')
    require(not args.surfaces or (args.action=='client' and not any([
        args.cc_trans,args.interaction,args.endurance,args.soak,args.benchmark])),'surface checks require client alone')
    require(not args.cc_trans or args.action=='client','candidate only with client')
    require(not args.interaction or (args.action=='client' and not args.soak and not args.endurance),'comparison requires short client mode')
    require(not args.interaction or args.benchmark,'--interaction requires --benchmark')
    require(not args.benchmark or (args.action=='client' and not args.soak and not args.endurance),'benchmark requires short client mode')
    require(not args.endurance or (args.action=='client' and not args.cc_trans),'endurance requires client alone')
    require(not args.soak or (args.action=='client' and not args.cc_trans and not args.endurance),'soak requires client alone')
    require((args.action=='client')==bool(args.copy),'only client requires --copy')
    if args.action=='client':
        require(bool(re.fullmatch('[a-f0-9]{64}',args.expected_sha256 or '')),'client requires --expected-sha256')
    else: require(not args.expected_sha256,'only client accepts --expected-sha256')
    if args.play:
        import contextlib, io
        print('离线体验   1/2   检查独立网络、文件、终端和本地模拟服务…',flush=True)
        with contextlib.redirect_stdout(io.StringIO()):
            launch('mock',None)
        print('离线体验   2/2   在新环境复查隔离，校验临时副本和中文插件…',flush=True)
    elif args.action=='client':launch('mock',None)
    launch(args.action,args.copy,args.cc_trans,args.expected_sha256,args.endurance,args.soak,args.interaction,args.benchmark,args.surfaces,args.play,ready)

if __name__=='__main__':
    if sys.argv[1:2]==['_inside']:
        inside(Path(sys.argv[2]),json.loads(sys.argv[3]),sys.argv[4],sys.argv[5],sys.argv[6],sys.argv[7])
        raise RuntimeError('unexpected return from isolated bootstrap')
    main()
