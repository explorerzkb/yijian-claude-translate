"""Fault injection for the lab launcher. No client is read or run."""
import contextlib
import hashlib
import importlib.util
import io
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch, call

spec=importlib.util.spec_from_file_location('mousebox',Path(__file__).with_name('cage.py'))
cage=importlib.util.module_from_spec(spec)
spec.loader.exec_module(cage)

class IsolationTests(unittest.TestCase):
    args=['client','--copy','/synthetic/no-such-client','--expected-sha256','a'*64]
    def test_invalid_or_mixed_modes_never_launch(self):
        for args in [['client'],['client','--copy','/synthetic'],['mock','--copy','/synthetic'],
                     ['probe','--soak','hour'],['mock','--interaction','/synthetic'],
                     self.args+['--endurance','--benchmark','forward'],
                     self.args+['--cc-trans','/synthetic','--soak','rehearsal'],
                     ['mock','--surfaces'],self.args+['--surfaces','--benchmark','forward'],
                     self.args+['--surfaces','--endurance'],self.args+['--interaction','/synthetic'],self.args[:-1]+['ab']]:
            with self.subTest(args=args),patch.object(cage,'launch') as start:
                with self.assertRaises(RuntimeError):cage.main(args)
                start.assert_not_called()
    def test_probe_failure_never_starts_client_stage(self):
        for mode in ([],['--surfaces'],['--endurance'],['--benchmark','reverse'],['--soak','hour']):
            with self.subTest(mode=mode),patch.object(cage,'launch',side_effect=RuntimeError('injected')) as start:
                with self.assertRaisesRegex(RuntimeError,'injected'):cage.main(self.args+mode)
                self.assertEqual(start.call_args_list,[call('mock',None)])
    @patch('sys.stdout',new_callable=io.StringIO)
    def test_play_only_with_pinned_copy_and_real_terminal(self,output):
        args=['client','--copy',str(Path.home()/'.local/share/claude/versions/2.1.337'),
              '--expected-sha256',cage.BUILD337,'--play']
        for case,tty in [(['mock','--play'],True),(self.args+['--play'],True),
                         (args+['--surfaces'],True),(args,False),(args+['--soak','hour'],True)]:
            with self.subTest(case=case),patch.object(cage.os,'isatty',return_value=tty),patch.object(cage,'launch') as start:
                with self.assertRaises(RuntimeError):cage.main(case)
                start.assert_not_called()
        with patch.object(cage.os,'isatty',return_value=True),patch.object(cage,'launch',side_effect=RuntimeError('fail')) as start:
            with self.assertRaisesRegex(RuntimeError,'fail'):cage.main(args)
            start.assert_called_once_with('mock',None)
        with patch.object(cage.os,'isatty',return_value=True),patch.object(cage,'launch') as start:
            cage.main(args)
            self.assertEqual(start.call_args_list[0],call('mock',None))
            self.assertEqual(start.call_args_list[1].args[:2],('client',args[2]))
            self.assertTrue(start.call_args_list[1].args[-2])
    def test_every_client_mode_requires_mock_first(self):
        for mode in ([],['--surfaces'],['--endurance'],['--benchmark','forward'],['--soak','hour']):
            with self.subTest(mode=mode),patch.object(cage,'launch') as start:
                cage.main(self.args+mode)
                self.assertEqual(start.call_args_list[0],call('mock',None))
                self.assertEqual(start.call_args_list[1].args[:2],('client','/synthetic/no-such-client'))
                self.assertEqual(start.call_count,2)
    def test_candidate_mismatch_links_and_traversal_are_rejected(self):
        with tempfile.TemporaryDirectory() as temp:
            base=Path(temp)
            src=base/'src'
            src.mkdir()
            (src/'file').write_bytes(b'fixture')
            (src/'link').symlink_to(src/'file')
            digest=hashlib.sha256(b'fixture').hexdigest()
            with patch.object(cage,'HERE',base):
                for name,checksum in [('link',digest),('../src/file',digest),('file','0'*64)]:
                    (base/'manifest').write_text(checksum+'  '+name)
                    with self.assertRaises(RuntimeError):cage.copy_candidate(src,base/'dst','manifest')
                (base/'manifest').write_text(digest+'  file')
                cage.copy_candidate(src,base/'clean','manifest')
                self.assertEqual((base/'clean/file').read_bytes(),b'fixture')
    def test_only_numeric_progress_is_printed_while_waiting(self):
        out=b'private\nsoak step 2 elapsed ms 5678\nsoak step 3 elapsed ms 6 unsafe\n'
        with patch.object(cage.subprocess,'Popen') as popen,contextlib.redirect_stdout(io.StringIO()) as stream:
            child=popen.return_value.__enter__.return_value
            child.communicate.side_effect=[subprocess.TimeoutExpired('test',1,output=out),
                                          subprocess.TimeoutExpired('test',1,output=out),(out,None)]
            cage.run_captured(['fixture'],{},3,True)
            self.assertEqual(stream.getvalue(),'checkpoint 2 elapsed ms 5678\n')
    def test_watchdog(self):
        settings=dict(stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,
                      start_new_session=True,env={},close_fds=True)
        with self.assertRaisesRegex(RuntimeError,'timed out'):
            cage.run_captured(['/bin/sleep','2'],settings,.1,True)
        r=cage.run_captured(['/bin/echo','fixture'],settings,3,True)
        self.assertEqual((r.returncode,r.stdout),(0,b'fixture\n'))

if __name__=='__main__':unittest.main()
