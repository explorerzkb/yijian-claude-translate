"""Real PTY with temporary HOME and synthetic key. Does not launch a client."""
import os,tempfile,subprocess,pty,select
from pathlib import Path
with tempfile.TemporaryDirectory() as h:
 env={'HOME':h,'PATH':os.environ['PATH']}
 subprocess.run(['bash','bin/setup','cc'],env=env,check=True,stdout=subprocess.PIPE)
 profile=Path(h)/'.local/share/cc-translate/cc'
 app=str(profile/'start')
 for data,code in [(b'',3),(b'invalid',1),(b'sk-synthetic',0)]:
  a,b=pty.openpty()
  p=subprocess.Popen([app,'--key'],env=env,stdin=b,stdout=b,stderr=b)
  raw=b''
  while '空回车退出'.encode() not in raw:
   assert select.select([a],[],[],4)[0]
   raw+=os.read(a,4096)
  os.write(a,data+b'\n')
  assert p.wait(timeout=5)==code
  while select.select([a],[],[],0.15)[0]:raw+=os.read(a,4096)
  assert not data or data not in raw
  os.close(a);os.close(b)
 assert 'READY_LOCAL' in subprocess.check_output([app,'--doctor'],env=env,text=True)
 print('PASS PTY hidden synthetic secret, cancel, invalid, local status')
