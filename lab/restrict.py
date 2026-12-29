"""Install an inherited syscall filter after entering the private root."""
import ctypes as c, errno, json, os, sys
from pathlib import Path
if os.getpid()!=1 or os.getuid()!=2000 or not Path('/lab/probe.py').exists():
    raise SystemExit('only runs inside cage')
lib=c.CDLL('libseccomp.so.2')
lib.seccomp_init.restype=c.c_void_p
lib.seccomp_syscall_resolve_name.argtypes=[c.c_char_p]
ctx=c.c_void_p(lib.seccomp_init(0x7fff0000))
if not ctx: raise RuntimeError('seccomp_init')
class Arg(c.Structure):
    _fields_=[('index',c.c_uint),('op',c.c_uint),('a',c.c_uint64),('b',c.c_uint64)]
def deny(name,*args,code=errno.EPERM):
    nr=lib.seccomp_syscall_resolve_name(name.encode())
    if nr<0 or lib.seccomp_rule_add_array(ctx,0x50000|code,nr,len(args),(Arg*len(args))(*args)):
        raise RuntimeError('seccomp: '+name)
for call in ('unshare setns mount umount2 pivot_root chroot ptrace process_vm_writev process_vm_readv '
             'pidfd_getfd bpf keyctl add_key request_key io_uring_setup open_by_handle_at '
             'fsopen fsmount move_mount open_tree mount_setattr perf_event_open').split(): deny(call)
deny('clone3',code=errno.ENOSYS)
for flag in [0x20000,0x4000000,0x8000000,0x10000000,0x20000000,0x40000000]:
    deny('clone',Arg(0,7,flag,flag))
# Only UNIX, IPv4 and IPv6. This also excludes WSL host VSOCK and AF_PACKET.
for name in ['socket','socketpair']:
    deny(name,Arg(0,2,1,0))
    deny(name,Arg(0,6,10,0))
    for family in range(3,10): deny(name,Arg(0,4,family,0))
    for family in [2,10]: deny(name,Arg(0,4,family,0),Arg(1,7,15,3))
if lib.seccomp_load(ctx): raise RuntimeError('seccomp_load')
lib.seccomp_release(ctx)
import probe
options=json.loads(sys.argv[1])
probe.check(options)
if sys.argv[2]=='mock' or options.get('play'):
    import relay
    relay.self_test()
if sys.argv[2]=='mock':
    import gateway
    gateway.self_test()
    probe.paint()
elif sys.argv[2]=='client':
    import scenario
    scenario.run(endurance=options.get('endurance',False),soak_mode=options.get('soak'),
                 benchmark=options.get('benchmark'),surfaces=options.get('surfaces'),play=options.get('play',False))
