#!/usr/bin/env python3
"""只驗拒絕條件與封題比較邏輯；原生證據另見 dry-run-receipt.json。"""
import importlib.util
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('exam_runner', Path(__file__).with_name('runner.py'))
runner = importlib.util.module_from_spec(spec)
spec.loader.exec_module(runner)


class RunnerChecks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        (runner.ROOT / '.tmp').mkdir(exist_ok=True)

    def test_brief_git_commands_rejected_before_prepare(self):
        exam = 'jc16-env-allowlist'
        with tempfile.TemporaryDirectory(dir=runner.ROOT / '.tmp') as tmp:
            root = Path(tmp)
            (root / exam).mkdir()
            for index, instruction in enumerate(('git fetch origin', 'git merge SHA',
                    'git rev-parse HEAD', 'git checkout SHA', 'git log', 'git diff',
                    'GIT\nfetch origin')):
                with self.subTest(instruction=instruction):
                    (root / exam / 'README.md').write_text(
                        '## 給受測者\n' + runner.SPECS[exam]['startCommit'] + '\n' +
                        instruction + '\n## 出題者專用\nprivate')
                    with patch.object(runner, 'EXAMS', root), patch.object(runner, 'RUNS', root / 'runs'), \
                            patch.object(runner, 'archive', side_effect=AssertionError('no archive')), \
                            patch.object(runner, 'command', side_effect=AssertionError('no process')):
                        with self.assertRaisesRegex(ValueError, 'PREFLIGHT_REJECTED_BRIEF_GIT'):
                            runner.prepare(exam, 'h0', Path('/unused'), Path('/unused'), f'reject-{index}')
            self.assertFalse((root / 'runs').exists())

    def test_start_snapshot_has_fingerprint_and_reuse(self):
        with tempfile.TemporaryDirectory(dir=runner.ROOT / '.tmp') as tmp:
            env = runner.clean_env(Path(tmp), Path('/usr'))
            work = Path(tmp) / 'work'
            # 真正匯出設定的起點，連兩份原測試也必須存在。
            runner.archive(runner.SPECS['jc16-env-allowlist']['startCommit'], work, env)
            for name in ('fingerprint.mjs', 'reuse.mjs', 'fingerprint.test.mjs', 'reuse.test.mjs'):
                self.assertTrue((work / 'scripts/imap/e2e' / name).is_file(), name)
            runner.preflight(work)

    def test_rebuilt_start_tree_is_verified_and_conflicts_rejected(self):
        with tempfile.TemporaryDirectory(dir=runner.ROOT / '.tmp') as tmp:
            repo = Path(tmp)
            env = dict(runner.clean_env(repo, Path('/usr')), GIT_AUTHOR_NAME='Fixture', GIT_AUTHOR_EMAIL='fixture@example.invalid',
                       GIT_COMMITTER_NAME='Fixture', GIT_COMMITTER_EMAIL='fixture@example.invalid')

            def git(*args):
                return subprocess.check_output(['git', *args], cwd=repo, env=env, text=True).strip()

            git('init', '-q')
            (repo / 'common').write_text('base\n')
            git('add', 'common'); git('commit', '-qm', 'base')
            base = git('rev-parse', 'HEAD')
            (repo / 'left').write_text('left')
            git('add', 'left'); git('commit', '-qm', 'left')
            left = git('rev-parse', 'HEAD')
            git('checkout', '--detach', base)
            (repo / 'right').write_text('right')
            git('add', 'right'); git('commit', '-qm', 'right')
            right = git('rev-parse', 'HEAD')
            tree = git('merge-tree', '--write-tree', left, right)
            spec = dict(startCommit=left, startMergeCommit=right, startTree=tree)
            with patch.object(runner, 'ROOT', repo):
                self.assertEqual(runner.start_tree(spec, env), tree)
                self.assertEqual(runner.start_tree(spec, env), tree)
                runner.archive(tree, repo / 'work', env)
                self.assertEqual((repo / 'work/left').read_text(), 'left')
                self.assertEqual((repo / 'work/right').read_text(), 'right')
                with self.assertRaisesRegex(ValueError, 'tree SHA 不符'):
                    runner.start_tree(dict(spec, startTree='0' * 40), env)
                # 同一檔案兩邊不同內容，不能把衝突標記帶入考場。
                (repo / 'common').write_text('right\n')
                git('add', 'common'); git('commit', '-qm', 'right conflict')
                conflict_right = git('rev-parse', 'HEAD')
                git('checkout', '--detach', left)
                (repo / 'common').write_text('left\n')
                git('add', 'common'); git('commit', '-qm', 'left conflict')
                with self.assertRaisesRegex(RuntimeError, 'command failed'):
                    runner.start_tree(dict(startCommit=git('rev-parse', 'HEAD'),
                                          startMergeCommit=conflict_right, startTree=tree), env)

    def test_exited_parent_orphan_pipe_is_bounded_and_cannot_pass(self):
        script = ('import subprocess,sys; '
                  'p=subprocess.Popen([sys.executable,"-c","import time;time.sleep(30)"],start_new_session=True); '
                  'print(p.pid,flush=True)')
        started = time.monotonic()
        result = runner.command([sys.executable, '-c', script], runner.ROOT,
                                dict(PATH=os.defpath), timeout=0.3)
        self.assertLess(time.monotonic() - started, 2.5)
        self.assertTrue(result['timedOut'])
        self.assertEqual(result['exitCode'], 0)  # 父程序確實正常退出，仍不能當通過。
        self.assertFalse(runner.command_succeeded(result))
        self.assertFalse(result['cleanupIncomplete'])
        self.assertFalse((Path('/proc') / result['stdout'].strip()).exists())

    def test_normal_exit_cleans_orphan_without_inherited_pipe(self):
        script = ('import subprocess,sys; '
                  'p=subprocess.Popen([sys.executable,"-c","import time;time.sleep(30)"],start_new_session=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); '
                  'print(p.pid,flush=True)')
        result = runner.command([sys.executable, '-c', script], runner.ROOT,
                                dict(PATH=os.defpath), timeout=2)
        self.assertTrue(runner.command_succeeded(result))
        self.assertFalse((Path('/proc') / result['stdout'].strip()).exists())

    def test_only_new_empty_root_git_can_be_cleared(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            runner.preflight(work)
            (work / '.git').mkdir()
            self.assertTrue(runner.clear_new_empty_git(work)['removedEmptyCopy'])
            runner.preflight(work)
            (work / '.git').mkdir()
            (work / '.git/HEAD').write_text('keep')
            self.assertFalse(runner.clear_new_empty_git(work)['removedEmptyCopy'])
            self.assertEqual((work / '.git/HEAD').read_text(), 'keep')
            with self.assertRaisesRegex(ValueError, 'PREFLIGHT_REJECTED'):
                runner.preflight(work)

    def test_new_empty_root_codex_is_removed_before_submission(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            runner.preflight(work)  # 入口仍不接受任何現存專案設定層。
            (work / '.codex').mkdir()  # 原生無模型探測已重現的沙箱遮罩副作用。
            cleanup = getattr(runner, 'clear_new_empty_codex', None)
            self.assertIsNotNone(cleanup, 'missing post-sandbox empty .codex handling')
            receipt = cleanup(work)
            self.assertTrue(receipt['removedEmptyCopy'])
            self.assertTrue(receipt['creator'])
            self.assertFalse((work / '.codex').exists())
            runner.preflight(work)

    def test_nonempty_root_codex_is_preserved_and_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            runner.preflight(work)
            (work / '.codex').mkdir()
            config = work / '.codex/config.toml'
            config.write_text('# preserve this candidate configuration\n')
            cleanup = getattr(runner, 'clear_new_empty_codex', None)
            self.assertIsNotNone(cleanup, 'missing post-sandbox empty .codex handling')
            receipt = cleanup(work)
            self.assertFalse(receipt['removedEmptyCopy'])
            self.assertEqual(config.read_text(), '# preserve this candidate configuration\n')
            with self.assertRaisesRegex(ValueError, 'PREFLIGHT_REJECTED_PROJECT_CONFIG'):
                runner.preflight(work)

    def test_timeout_stops_child_in_another_session(self):
        script = ('import subprocess,sys,time; '
                  'p=subprocess.Popen([sys.executable,"-c","import time;time.sleep(30)"],start_new_session=True); '
                  'print(p.pid,flush=True);time.sleep(30)')
        result = runner.command([sys.executable, '-c', script], runner.ROOT,
                                dict(PATH=os.defpath), timeout=0.3)
        self.assertTrue(result['timedOut'])
        child = int(result['stdout'].strip())
        stat = Path('/proc') / str(child) / 'stat'
        # SIGKILL 到 Linux 完成回收之間有排程延遲；只等本測試的 child。
        deadline = time.monotonic() + 2
        while stat.exists():
            try:
                text = stat.read_text()
            except FileNotFoundError:
                break
            if text[text.rfind(')') + 2:].split()[0] in ('Z', 'X'):
                break
            self.assertLess(time.monotonic(), deadline, 'timed-out child still running')
            time.sleep(0.01)

    def test_nested_git_and_author_section_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            (work / 'nested').mkdir()
            (work / 'nested/.git').write_text('gitdir: elsewhere')
            with self.assertRaisesRegex(ValueError, 'PREFLIGHT_REJECTED'):
                runner.preflight(work)
            (work / 'nested/.git').unlink()
            (work / 'leak.md').write_text('## 出題者專用\nanswer')
            with self.assertRaisesRegex(ValueError, 'AUTHOR_SECTION'):
                runner.preflight(work)
            (work / 'leak.md').unlink()
            dependency = work / 'node_modules/example'
            dependency.mkdir(parents=True)
            (dependency / 'leak.md').write_text('## 出題者專用\nanswer')
            with self.assertRaisesRegex(ValueError, 'AUTHOR_SECTION'):
                runner.preflight(work)

    def test_environment_file_is_rejected_without_reading(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / '.env'
            path.touch()
            with patch.object(Path, 'read_bytes', side_effect=AssertionError('must not read')):
                with self.assertRaisesRegex(ValueError, 'ENV_FILE'):
                    runner.preflight(Path(tmp))

    def test_external_symlink_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / 'escape').symlink_to(Path(tmp).parent)
            with self.assertRaisesRegex(ValueError, 'EXTERNAL_LINK'):
                runner.preflight(Path(tmp))

    def test_model_gate_never_starts_a_process(self):
        with tempfile.TemporaryDirectory() as tmp:
            receipt = Path(tmp) / 'tool-boundary-accepted.json'
            with patch.object(runner, 'command', side_effect=AssertionError('no process')):
                for allow, file in [(False, None), (True, None), (True, receipt)]:
                    with self.assertRaisesRegex(ValueError, '模型停用'):
                        runner.execute('unused', 'model', allow, file)
                # 只模擬存在分支，不建立任何工具邊界收據檔。
                with patch.object(Path, 'is_file', return_value=True):
                    with self.assertRaisesRegex(ValueError, '沒有模型啟動實作'):
                        runner.execute('unused', 'model', True, receipt)

    def test_path_and_example_arm_rejected_before_prepare(self):
        with self.assertRaises(ValueError):
            runner.run_path('../escape')
        with self.assertRaisesRegex(ValueError, '不是正式臂'):
            runner.prepare('jc16-env-allowlist', 'example-variant', Path('/unused'), Path('/unused'))

    def test_noop_reference_uses_complete_start_baseline(self):
        jc16 = runner.expected('jc16-env-allowlist', 'fake-noop')['expected']
        c2 = runner.expected('c2-tpex-signed-profile', 'fake-noop')['expected']
        self.assertEqual(jc16['summary']['error'], 0)
        self.assertEqual(jc16['summary']['committed'], 14)
        self.assertTrue(jc16['summary']['controlsPassed'])
        self.assertEqual(c2['summary']['committed'], 5)
        self.assertTrue(c2['summary']['controlsPassed'])
        changed = dict(jc16, controls=[])
        self.assertNotEqual(jc16, changed)

    def test_mixed_reports_rejected_before_writing(self):
        with self.assertRaisesRegex(ValueError, '同一題'):
            runner.write_report([dict(exam='a'), dict(exam='b')], Path('/unused'))


if __name__ == '__main__':
    unittest.main(verbosity=2)
