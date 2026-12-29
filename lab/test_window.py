"""Offline tests for the boundaries of the hands-on console. No CC launch."""
import json,os,sys,tempfile,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parent))
import window,tryout,relay,practice,handbook

def frame(row='',x=0,h=12):
    return json.dumps([66,h,x,0,1,[row]+['']*11]).encode()

class WindowTests(unittest.TestCase):
    def test_terminal_control_rejected(self):
        for raw in ['\x1b]52;c;abc\x07','\x1b]8;;file:///tmp/x\x1b\\','\x1b[2J','\x1b[6n','\x1bPfoo',
                    '\x1b[?1049h','\u009b31m','\u202etxt','\rfoo','\n','\x00','\x1b[0;31m\x1b]0;pwn',
                    '\x1b['+'0'*120+'m','\udfff']:
            with self.subTest(raw=raw),self.assertRaises(ValueError):window.parse_frame(frame(raw))
    def test_no_out_of_bounds_cursor_or_frame(self):
        for raw in [frame(x=-2),frame(x=67),frame(x=True),frame(h=9),frame(h=200),b'{}',b'null',frame(row='z'*4096)]:
            with self.assertRaises(ValueError):window.parse_frame(raw)
    def test_cjk_color_and_repaint(self):
        colored='\x1b[38;5;20m中文\x1b[0m'
        before=window.parse_frame(frame(colored))
        self.assertIn(colored.encode(),window.paint(before,None))
        self.assertNotIn(colored.encode(),window.paint(before,before))
        self.assertIn('退出',window.strip(32))
        self.assertIn('输入翻译',window.strip(114))
    def test_only_guide_and_exit_intercepted(self):
        for seq,n in window.FUNCTION.items():
            data=window.Keyboard().packet(seq)
            if n in (1,7,8,9,10):self.assertEqual(window.Keyboard().packet(seq+b'\r'),data)
            if n==1:self.assertEqual(data,b'guide')
            elif n==10:self.assertIsNone(data)
            else:self.assertEqual(data,b'key '+seq.hex().encode()+b'\n')
    def test_alt_shortcuts_no_coalesced_enter(self):
        for key in (b'\x1bz',b'\x1bx',b'\x1bc'):
            keyboard=window.Keyboard()
            self.assertEqual(keyboard.packet(key+b'\r'),keyboard.packet(key))
            keyboard.packet(b'\x1b[200~')
            self.assertEqual(keyboard.packet(key+b'\r'),b'key '+key.hex().encode()+b'0d\n')
    def test_input_paste_split_and_emergency_exit(self):
        keyboard=window.Keyboard()
        for raw in (b'\x1b[2',b'00~',b'\x1bOQ',b'\x1b[20~\r',b'\x1b[21~',b'\x1d','输入'.encode(),b'\r\n',b'\x1b[20',b'1~'):
            self.assertEqual(keyboard.packet(raw),b'key '+raw.hex().encode()+b'\n')
        self.assertEqual(keyboard.packet(b'\x1d'),b'key 1d\n')
        self.assertIsNone(keyboard.packet(b'\x1b[21~'))
    def test_handbook_reflows_without_wide_character_overrun(self):
        for w,h in [(32,9),(48,14),(80,24),(103,32),(180,48),(320,120)]:
            pages=handbook.pages(w,h)
            self.assertLessEqual(handbook.width(handbook.footer(w)),w)
            self.assertLessEqual(handbook.width(window.strip(w)),w)
            self.assertGreaterEqual(len(pages),6)
            for i in range(len(pages)):
                picture,number=handbook.screen(w,h,i)
                window.parse_frame(json.dumps(picture).encode())
                self.assertEqual(i,number)
                for row in picture[-1]:
                    self.assertLessEqual(handbook.width(window.SGR.sub('',row)),w)
    def test_guide_does_not_forward_enter_or_escape_to_a_question(self):
        first=b'MOUSEBOX '+frame('draft')+b'\n'
        question=b'MOUSEBOX '+frame('Do you want to proceed?')+b'\n'
        events=iter([(7,first),(0,b'\x1bOP'),(0,b'\x1b[C'),(7,question),(0,b'\r'),
                     (0,b'\x1b[A'),(0,b'y'),(0,b'\x1b'),(0,b'\x1b[21~')])
        pending=[]
        def poll(*_):
            fd,data=next(events)
            pending.append(data)
            return [fd],[],[]
        proc=SimpleNamespace(stdout=SimpleNamespace(fileno=lambda:7),stdin=SimpleNamespace(fileno=lambda:9))
        with patch.object(window,'size',return_value=(66,12)),patch.object(window,'send') as sink,\
             patch.object(window.termios,'tcgetattr',return_value=[1]),patch.object(window.tty,'setraw'),\
             patch.object(window.termios,'tcsetattr'),patch.object(window.select,'select',side_effect=poll),\
             patch.object(window.os,'read',side_effect=lambda *_:pending.pop()):
            window.stream(proc,None)
        inbound=[data for (fd,data),kwargs in sink.call_args_list if fd==9]
        self.assertEqual(inbound,[b'size 66 12\n'])
        output=b''.join(data for (fd,data),kwargs in sink.call_args_list if fd==1).decode()
        self.assertLess(output.index('译见'),output.index('Do you want'))
        self.assertEqual(output.count('Do you want'),1)
    def test_no_sample_injection(self):
        with self.assertRaises(ValueError):relay.input_line(b'fill 3')
    def test_windows_command_is_fixed(self):
        with patch.dict(os.environ,WSL_DISTRO_NAME='Ubuntu;whoami'):
            with self.assertRaises(RuntimeError):tryout.command('cc-try-ready-abcdefgh')
        with patch.dict(os.environ,WSL_DISTRO_NAME='Ubuntu-24.04'):
            cmd=tryout.command('cc-try-ready-abcdefgh')
            self.assertIn('--exec',cmd)
            self.assertIn('-i',cmd)
            self.assertNotIn('claude',cmd)
            self.assertIn('new',cmd)
            self.assertNotIn('bash',cmd)
    def test_ready_requires_the_first_painted_frame(self):
        with tempfile.TemporaryDirectory(prefix='cc-try-ready-',dir='/tmp') as directory:
            p=Path(directory)
            def fake(ready):
                self.assertFalse((p/'ready').exists())
                ready()
                self.assertEqual((p/'ready').read_bytes(),b'')
            with patch.object(tryout,'run',side_effect=fake):tryout.opened(p.name)
        with tempfile.TemporaryDirectory(prefix='cc-try-ready-',dir='/tmp') as directory:
            p=Path(directory)
            with patch.object(tryout,'run',side_effect=RuntimeError('probe')),self.assertRaises(RuntimeError):
                tryout.opened(p.name)
            self.assertEqual([x.name for x in p.iterdir()],['stopped'])

if __name__=='__main__':unittest.main()
