"""隔離驗證 docs/ops/course-live-site/patches/ops-app-w2-2.patch 與 proposals：

1. 驗證 patch 檔存在、格式完整、無脫敏佔位、舊內碟路徑、nvm 或禁止外部呼叫鏈。
2. 在隔離暫存目錄複製 runtime ops-app（OPS_APP_RUNTIME_DIR 或 .agy-context/pack-courses/live-edit-runtime），
   套用 ops-app-w2-2.patch（0 rej）。
3. 驗證 store.py adapter_env 白名單與越界拒絕、symlink python 支援，
   以及與本 repo live-edit/adapter.py -> site/adapter.py -> lock_verify.py -> site-tool.mjs 的實機交接。
4. 驗證 deploy.py render-launchd / check-plists / check-config 與無 AI 本機受鎖 CLI
   （build / publish / qr / undo，--via store 與 --via mcp、busy_try_later、禁埠/非 loopback 拒絕、零 token 外洩）。
"""

import hashlib
import importlib.util
import json
import os
import pathlib
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import unittest

HERE = pathlib.Path(__file__).resolve()
REPO = HERE.parents[4]
PATCH_PATH = REPO / "docs" / "ops" / "course-live-site" / "patches" / "ops-app-w2-2.patch"
DEFAULT_RUNTIME_DIR = REPO / ".agy-context" / "pack-courses" / "live-edit-runtime"
SITE_DIR = REPO / "scripts" / "course-live" / "site"


def _resolve_node():
    for cand in (
        os.environ.get("LIVE_EDIT_NODE"),
        os.environ.get("JCV_LIVE_NODE"),
        "/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node",
        shutil.which("node"),
    ):
        if cand and os.path.isabs(cand) and os.access(cand, os.X_OK):
            return cand
    return None


NODE = _resolve_node()


def _runtime_source_dir():
    override = os.environ.get("OPS_APP_RUNTIME_DIR")
    if override:
        p = pathlib.Path(override)
        return p if p.is_dir() else None
    return DEFAULT_RUNTIME_DIR if DEFAULT_RUNTIME_DIR.is_dir() else None


def _unredact_snapshot_for_test(ops_dir):
    """僅在測試暫存目錄把脫敏副本的 <REDACTED> 佔位換成測試可解析的本機讀檔式，絕不碰原檔。"""
    mcp_path = ops_dir / "mcp_server.py"
    mcp_txt = mcp_path.read_text("utf-8")
    if "<REDACTED>" in mcp_txt:
        mcp_txt = mcp_txt.replace("token = <REDACTED>'ascii').strip()", "token = path.read_text(encoding='ascii').strip()")
        mcp_txt = mcp_txt.replace("token = <REDACTED>'server']['token_file'])", "token = load_token(config['server']['token_file'])")
        mcp_path.write_text(mcp_txt, "utf-8")

    deploy_path = ops_dir / "deploy.py"
    dep_txt = deploy_path.read_text("utf-8")
    if "<REDACTED>" in dep_txt:
        dep_txt = dep_txt.replace("    token = <REDACTED>\n", "    token = secrets.token_urlsafe(32)\n")
        dep_txt = dep_txt.replace("token=<REDACTED>", "token=[A-Za-z0-9_-]{8,}")
        dep_txt = dep_txt.replace("        token = <REDACTED>\n", "        token = handle.read().strip()\n")
        dep_txt = dep_txt.replace("        <REDACTED>\n", "        init_token(args.path)\n")
        dep_txt = dep_txt.replace("password = <REDACTED>'password: ')", "password = getpass.getpass('password: ')")
        dep_txt = dep_txt.replace("password = <REDACTED>'\\n')", "password = sys.stdin.readline().rstrip('\\n')")
        deploy_path.write_text(dep_txt, "utf-8")

    router_path = ops_dir / "public_router.py"
    r_txt = router_path.read_text("utf-8")
    if "<REDACTED>" in r_txt:
        r_txt = r_txt.replace(
            "user, _, password = <REDACTED>, validate=True).decode('utf-8').partition(':')",
            "user, _, password = base64.b64decode(raw, validate=True).decode('utf-8').partition(':')"
        )
        r_txt = r_txt.replace("        token = <REDACTED>\n", "        token = 'stub'\n")
        r_txt = r_txt.replace(
            "route, token = <REDACTED>'mcp'], self.server.mcp_token",
            "route, token = self.server.upstreams['mcp'], self.server.mcp_token"
        )
        r_txt = r_txt.replace("<REDACTED>=True)", "skip_accept_encoding=True)")
        r_txt = r_txt.replace(
            "mcp_token = <REDACTED>'mcp_token_file']))",
            "mcp_token = load_mcp_token(os.path.expanduser(routes['mcp_token_file']))"
        )
        router_path.write_text(r_txt, "utf-8")


def _free_port():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _git(cwd, *args):
    p = subprocess.run(
        ["git", "-c", "core.hooksPath=/dev/null", "-c", "user.name=t", "-c", "user.email=t@t",
         "-c", "commit.gpgsign=false", "-C", str(cwd), *args],
        capture_output=True, text=True, check=False,
    )
    if p.returncode != 0:
        raise AssertionError(f"git {' '.join(args)} failed: {p.stderr}")
    return p.stdout.strip()


def _seed_course_content(content_root):
    site_cfg = json.loads((SITE_DIR / "site-config.json").read_text("utf-8"))
    built_from = {
        "course-hub.html": "分享教材/course-hub.html",
        "valuation-ai-ccl.html": "分享教材/valuation-ai-ccl.html",
        "classroom.html": "分享教材/classroom.html",
        "after-class.html": "分享教材/after-class.html",
    }
    builds = {}
    for entry in site_cfg["publish"]["course-public"]:
        if "source" in entry:
            dst = content_root / entry["source"]
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(REPO / entry["source"], dst)
        elif "build" in entry:
            tgt = entry["build"]["target"]
            fname = entry["build"]["file"]
            builds.setdefault(tgt, {})[fname] = (REPO / "lecture" / "新手投資講座" / built_from[fname]).read_bytes()

    _git(content_root, "init", "--quiet", "-b", "live")
    info_dir = content_root / ".git" / "info"
    info_dir.mkdir(parents=True, exist_ok=True)
    (info_dir / "exclude").write_text("/live-build/\n/site-output/\n", "utf-8")
    (content_root / "LIVE-GUIDE.md").write_text("# test guide\n", "utf-8")
    _git(content_root, "add", "-A")
    _git(content_root, "commit", "--quiet", "--no-verify", "-m", "seed")
    _write_builds(content_root, builds)
    return builds


def _write_builds(content_root, builds):
    head = _git(content_root, "rev-parse", "HEAD")
    for target, files in builds.items():
        bdir = content_root / "live-build" / target
        bdir.mkdir(parents=True, exist_ok=True)
        artifacts = []
        for name, data in files.items():
            (bdir / name).write_bytes(data)
            artifacts.append({
                "path": f"live-build/{target}/{name}",
                "audience": "public",
                "bytes": len(data),
                "sha256": hashlib.sha256(data).hexdigest(),
            })
        receipt = {
            "target": target,
            "ok": True,
            "source_commit": head,
            "source_matches_commit": True,
            "source_content_sha256": "b" * 64,
            "built_at": "2026-12-08T00:00:00Z",
            "artifacts": artifacts,
        }
        (bdir / "build-receipt.json").write_text(json.dumps(receipt, indent=2), "utf-8")


class PatchFormatTests(unittest.TestCase):
    def test_patch_exists_and_clean(self):
        self.assertTrue(PATCH_PATH.is_file(), f"missing {PATCH_PATH}")
        text = PATCH_PATH.read_text("utf-8")
        self.assertIn("--- a/store.py", text)
        self.assertIn("+++ b/store.py", text)
        self.assertIn("--- a/deploy.py", text)
        self.assertIn("+++ b/deploy.py", text)
        self.assertNotIn("<" + "REDACTED>", text)
        self.assertNotIn("~" + "/app/", text)
        self.assertNotIn("~" + "/.nvm", text)
        self.assertNotIn("codex_" + "apps", text)


@unittest.skipUnless(_runtime_source_dir() is not None, "runtime ops-app source dir not available")
class OpsAppPatchedTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = pathlib.Path(tempfile.mkdtemp(prefix="w2-2-ops-test-")).resolve()
        cls.ops_dir = cls.tmp / "ops-app"
        cls.ops_dir.mkdir(mode=0o755)
        src_dir = _runtime_source_dir()
        for name in ("store.py", "deploy.py", "lock_handoff.py", "public_router.py", "mcp_server.py"):
            shutil.copyfile(src_dir / name, cls.ops_dir / name)
        patch_res = subprocess.run(
            ["patch", "-p1", "--batch", "--forward", "-d", str(cls.ops_dir), "-i", str(PATCH_PATH)],
            capture_output=True, text=True, check=False,
        )
        if patch_res.returncode != 0:
            raise AssertionError(f"patch failed: {patch_res.stdout}\n{patch_res.stderr}")
        rejs = list(cls.ops_dir.glob("*.rej"))
        if rejs:
            raise AssertionError(f"unexpected .rej files: {rejs}")
        _unredact_snapshot_for_test(cls.ops_dir)

        sys.path.insert(0, str(cls.ops_dir))
        cls.store_mod = importlib.import_module("store")
        cls.deploy_mod = importlib.import_module("deploy")
        cls.mcp_mod = importlib.import_module("mcp_server")

        # 建立穩定 symlink python（模擬 /opt/homebrew/opt/python@3.14/bin/python3.14 -> Cellar）
        cls.py_link_dir = cls.tmp / "opt-python"
        cls.py_link_dir.mkdir()
        cls.py_link = cls.py_link_dir / "python3.14"
        os.symlink(os.path.realpath(sys.executable), cls.py_link)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def _make_isolated_env(self, name, with_real_course_adapter=True, with_stub_env_echo=False):
        root = self.tmp / name
        root.mkdir(parents=True, exist_ok=True)
        home = root / "empty-home"
        home.mkdir(mode=0o700)
        state_dir = root / "ops-state"
        state_dir.mkdir(mode=0o700)
        secrets_dir = root / "secrets"
        secrets_dir.mkdir(mode=0o700)
        token_val = f"test_ops_token_{name}_" + ("a" * 32)
        token_file = secrets_dir / "mcp-token"
        token_file.write_text(token_val + "\n", "ascii")
        os.chmod(token_file, 0o600)

        routes_file = root / "routes.json"
        outer = json.loads((SITE_DIR / "outer-routes.json").read_text("utf-8"))
        routes_payload = {
            "public_origin": "https://mac-mini.taila0e378.ts.net",
            "upstreams": {"courses": "127.0.0.1:18201", "mcp": "127.0.0.1:18209"},
            "mcp_token_file": str(token_file),
            "routes": [
                {"id": "mcp", "upstream": "mcp", "methods": ["POST"], "access": "public", "mcp_endpoint": True},
                *outer["routes"],
            ],
        }
        routes_file.write_text(json.dumps(routes_payload), "utf-8")

        courses_root = root / "courses-content"
        builds = _seed_course_content(courses_root)

        public_root = root / "course-public"
        runtime_root = root / "course-runtime"
        course_state = root / "course-state"
        course_secrets = root / "course-secrets"
        course_logs = root / "course-logs"
        course_etc = root / "course-etc"
        for d in (public_root, runtime_root, course_state, course_secrets, course_logs, course_etc):
            d.mkdir(mode=0o700 if d in (course_secrets, course_state) else 0o755)
        site_cfg_file = course_etc / "site-install.json"
        ops_lock_path = state_dir / "locks" / "global.lock"
        node_bin = NODE or "/usr/bin/true"
        site_install = {
            "version": 1,
            "python": os.path.realpath(sys.executable),
            "contentRoot": str(courses_root),
            "publicRoot": str(public_root),
            "runtimeRoot": str(runtime_root),
            "stateRoot": str(course_state),
            "secretsDir": str(course_secrets),
            "logsDir": str(course_logs),
            "opsLockPath": str(ops_lock_path),
            "node": node_bin,
            "mapRoot": None,
            "forwardedProto": "https",
            "allowedHosts": ["mac-mini.taila0e378.ts.net"],
        }
        site_cfg_file.write_text(json.dumps(site_install, indent=2), "utf-8")

        adapter_path = str(REPO / "live-edit" / "adapter.py")
        seen_env_file = root / "seen-env.json"
        if with_stub_env_echo:
            stub = root / "stub_adapter.py"
            stub.write_text(
                "import json, os, pathlib, sys\n"
                "req = json.loads(sys.stdin.read())\n"
                "keys = ('JCV_COURSE_SITE_CONFIG', 'PLAYWRIGHT_BROWSERS_PATH', 'LIVE_EDIT_NODE', 'JCV_LIVE_SCRATCH', 'GITHUB_TOKEN')\n"
                "seen = {k: os.environ.get(k) for k in keys}\n"
                f"pathlib.Path({str(seen_env_file)!r}).write_text(json.dumps(seen), 'utf-8')\n"
                "out = {'ok': True, 'artifacts': [], 'public_paths': []}\n"
                "if req['op'] == 'publish':\n"
                "    out['release_id'] = 'rel-stub-1'\n"
                "    out['public_paths'] = ['/invest-class/materials/course-hub.html']\n"
                "elif req['op'] == 'qr':\n"
                "    out['public_paths'] = ['/invest-class/materials/course-hub.html']\n"
                "print(json.dumps(out))\n",
                "utf-8",
            )
            adapter_path = str(stub)

        ops_cfg_file = root / "ops-config.json"
        browsers_dir = root / "ms-playwright"
        browsers_dir.mkdir()
        ops_cfg = {
            "server": {
                "listen": "127.0.0.1",
                "port": 18209,
                "python": str(self.py_link),
                "state_dir": str(state_dir),
                "token_file": str(token_file),
                "routes_file": str(routes_file),
                "public_origin": "https://mac-mini.taila0e378.ts.net",
                "adapter_env": {
                    "PLAYWRIGHT_BROWSERS_PATH": str(browsers_dir),
                    "LIVE_EDIT_NODE": "/opt/test/server-node",
                },
            },
            "repos": {
                "courses": {
                    "root": str(courses_root),
                    "public": True,
                    "public_prefixes": ["/invest-class/", "/industry-map/"],
                    "adapter": adapter_path,
                    "adapter_timeout": 120,
                    "adapter_path_env": "/usr/bin:/bin",
                    "adapter_env": {
                        "JCV_COURSE_SITE_CONFIG": str(site_cfg_file),
                        "LIVE_EDIT_NODE": node_bin,
                    },
                    "targets": {
                        "build": ["student-pages", "enrollment-pdf"],
                        "publish": ["course-public"],
                        "qr": {"course-hub": "/invest-class/materials/course-hub.html"},
                    },
                }
            },
        }
        ops_cfg_file.write_text(json.dumps(ops_cfg, indent=2), "utf-8")
        return {
            "root": root,
            "home": home,
            "state_dir": state_dir,
            "token_val": token_val,
            "token_file": token_file,
            "courses_root": courses_root,
            "builds": builds,
            "public_root": public_root,
            "site_cfg_file": site_cfg_file,
            "ops_cfg_file": ops_cfg_file,
            "ops_cfg": ops_cfg,
            "browsers_dir": browsers_dir,
            "seen_env_file": seen_env_file,
            "node_bin": node_bin,
        }

    def test_store_adapter_env_validation_and_whitelist(self):
        S = self.store_mod
        env_info = self._make_isolated_env("env-val", with_stub_env_echo=True)
        node_val = env_info["node_bin"]
        # 允許 5 個白名單鍵
        valid = S.validate_adapter_env({
            "JCV_COURSE_SITE_CONFIG": str(env_info["site_cfg_file"]),
            "PLAYWRIGHT_BROWSERS_PATH": str(env_info["browsers_dir"]),
            "LIVE_EDIT_NODE": node_val,
            "JCV_LIVE_NODE": node_val,
            "JCV_LIVE_SCRATCH": str(env_info["root"] / "scratch"),
        })
        self.assertEqual(len(valid), 5)

        # 拒絕未核准鍵／秘密鍵
        for bad_key in ("GITHUB_TOKEN", "AWS_SECRET_ACCESS_KEY", "PYTHONPATH", "LD_PRELOAD", "PATH", "HOME", "FOO"):
            with self.assertRaises(ValueError, msg=bad_key):
                S.validate_adapter_env({bad_key: "/tmp/x"})

        # 拒絕非正規絕對路徑、'/' 或含換行
        for bad_val in ("/", "relative/path", "/tmp/a/../b", "/tmp/trailing/", "//double/slash", "/tmp/x\nEVIL=1", ""):
            with self.assertRaises(ValueError, msg=repr(bad_val)):
                S.validate_adapter_env({"JCV_COURSE_SITE_CONFIG": bad_val})

        # 拒絕 repos.<name>.adapter_env 值落在 content_root 之內
        bad_cfg = json.loads(json.dumps(env_info["ops_cfg"]))
        bad_cfg["repos"]["courses"]["adapter_env"]["JCV_COURSE_SITE_CONFIG"] = str(env_info["courses_root"] / "site-install.json")
        with self.assertRaises(ValueError):
            S.Store(bad_cfg)

        # 拒絕 server.adapter_env 值落在 content_root 之內
        bad_srv_env = json.loads(json.dumps(env_info["ops_cfg"]))
        bad_srv_env["server"]["adapter_env"]["PLAYWRIGHT_BROWSERS_PATH"] = str(env_info["courses_root"] / "browsers")
        with self.assertRaises(ValueError):
            S.Store(bad_srv_env)

        # 拒絕 server.python symlink 本體落在 content_root 之內
        bad_py_cfg = json.loads(json.dumps(env_info["ops_cfg"]))
        inside_py = env_info["courses_root"] / "py-link"
        os.symlink(os.path.realpath(sys.executable), inside_py)
        bad_py_cfg["server"]["python"] = str(inside_py)
        with self.assertRaises(ValueError):
            S.Store(bad_py_cfg)

    def test_symlink_python_render_and_check_plists(self):
        S = self.store_mod
        D = self.deploy_mod
        env_info = self._make_isolated_env("symlink-py", with_stub_env_echo=True)
        self.assertEqual(S.configured_interpreter(str(self.py_link)), str(self.py_link))
        self.assertEqual(S.resolve_interpreter(str(self.py_link)), os.path.realpath(sys.executable))

        plists_dir = env_info["root"] / "launchd"
        log_dir = env_info["root"] / "logs"
        rc = D.main([
            "render-launchd",
            "--install-dir", str(self.ops_dir),
            "--config", str(env_info["ops_cfg_file"]),
            "--routes", env_info["ops_cfg"]["server"]["routes_file"],
            "--log-dir", str(log_dir),
            "--out", str(plists_dir),
        ])
        self.assertEqual(rc, 0)
        import plistlib
        mcp_plist = plistlib.loads((plists_dir / "com.jcv.live-edit.mcp.plist").read_bytes())
        self.assertEqual(mcp_plist["ProgramArguments"][0], str(self.py_link))
        rc_chk = D.main(["check-plists", str(plists_dir), "--install-dir", str(self.ops_dir), "--config", str(env_info["ops_cfg_file"])])
        self.assertEqual(rc_chk, 0)
        rc_cfg = D.main(["check-config", str(env_info["ops_cfg_file"])])
        self.assertEqual(rc_cfg, 0)

    def test_real_handover_integration_with_courses_adapter(self):
        """真實端到端：patched store.py (adapter_env) -> live-edit/adapter.py -> site/adapter.py -> lock_verify.py -> site-tool.mjs"""
        if not NODE:
            self.skipTest("node missing")
        env_info = self._make_isolated_env("real-handover", with_real_course_adapter=True)
        S = self.store_mod
        old_home = os.environ.get("HOME")
        os.environ["HOME"] = str(env_info["home"])
        try:
            st = S.Store(env_info["ops_cfg"])
            pub = st.run_adapter("courses", "publish", "course-public")
            self.assertEqual(pub["ok"], True)
            self.assertRegex(pub["release_id"], r"^[A-Za-z0-9][A-Za-z0-9._:-]+$")
            current = (env_info["public_root"] / "current").resolve().name
            self.assertEqual(pub["release_id"], current)
            self.assertIn("https://mac-mini.taila0e378.ts.net/invest-class/materials/course-hub.html", pub["urls"])
            self.assertFalse((env_info["home"] / ".local").exists(), "must not rely on ~/.local/state")

            qr_res = st.run_adapter("courses", "qr", "course-hub")
            self.assertEqual(qr_res["ok"], True)
            self.assertEqual(qr_res["urls"], ["https://mac-mini.taila0e378.ts.net/invest-class/materials/course-hub.html"])
        finally:
            if old_home is None:
                os.environ.pop("HOME", None)
            else:
                os.environ["HOME"] = old_home

    def _run_deploy_cli(self, env_info, args):
        env = {
            "PATH": "/usr/bin:/bin",
            "HOME": str(env_info["home"]),
            "LANG": "C.UTF-8",
            "LC_ALL": "C.UTF-8",
        }
        p = subprocess.run(
            [str(self.py_link), "-B", str(self.ops_dir / "deploy.py"), *args],
            env=env, capture_output=True, text=True, timeout=60,
        )
        self.assertNotIn(env_info["token_val"], p.stdout)
        self.assertNotIn(env_info["token_val"], p.stderr)
        self.assertNotIn("/mcp/", p.stdout)
        self.assertNotIn("/mcp/", p.stderr)
        return p.returncode, p.stdout.strip(), p.stderr.strip()

    def test_deploy_cli_via_store_and_rollback_and_busy_lock(self):
        if not NODE:
            self.skipTest("node missing")
        env_info = self._make_isolated_env("cli-store", with_real_course_adapter=True)
        # 1. 初次發布 A
        rc, out, err = self._run_deploy_cli(env_info, [
            "publish", "--config", str(env_info["ops_cfg_file"]), "--via", "store", "--target", "course-public"
        ])
        self.assertEqual(rc, 0, (out, err))
        rel_a = json.loads(out)["release_id"]
        commit_a = _git(env_info["courses_root"], "rev-parse", "HEAD")

        # 2. 改稿 B + 重建 + 發布 B
        target_html = env_info["courses_root"] / "lecture" / "新手投資講座" / "分享教材" / "arrival.html"
        target_html.write_text("<p>W22-EDIT-B</p>", "utf-8")
        _git(env_info["courses_root"], "add", "-A")
        _git(env_info["courses_root"], "commit", "--quiet", "--no-verify", "-m", "edit B")
        commit_b = _git(env_info["courses_root"], "rev-parse", "HEAD")
        _write_builds(env_info["courses_root"], env_info["builds"])
        rc, out, err = self._run_deploy_cli(env_info, [
            "publish", "--config", str(env_info["ops_cfg_file"]), "--via", "store", "--target", "course-public"
        ])
        self.assertEqual(rc, 0, (out, err))
        rel_b = json.loads(out)["release_id"]
        self.assertNotEqual(rel_a, rel_b)

        # 3. 無 AI undo --mode restore 回退到 A
        rc, out, err = self._run_deploy_cli(env_info, [
            "undo", "--config", str(env_info["ops_cfg_file"]), "--via", "store", "--commit", commit_a, "--mode", "restore"
        ])
        self.assertEqual(rc, 0, (out, err))
        undo_res = json.loads(out)
        self.assertTrue(undo_res["ok"])
        self.assertNotEqual(_git(env_info["courses_root"], "rev-parse", "HEAD"), commit_b)
        self.assertNotIn("W22-EDIT-B", target_html.read_text("utf-8"))

        # 4. 重建並再次發布，取得新 release_id
        _write_builds(env_info["courses_root"], env_info["builds"])
        rc, out, err = self._run_deploy_cli(env_info, [
            "publish", "--config", str(env_info["ops_cfg_file"]), "--via", "store", "--target", "course-public"
        ])
        self.assertEqual(rc, 0, (out, err))
        self.assertNotEqual(json.loads(out)["release_id"], rel_b)

        # 5. 其他行程持鎖時，--via store 必須回 busy_try_later
        lock_file = env_info["state_dir"] / "locks" / "global.lock"
        holder = subprocess.Popen(
            [sys.executable, "-c",
             "import fcntl,os,sys; fd=os.open(sys.argv[1],os.O_RDWR|os.O_CREAT,0o600); "
             "fcntl.flock(fd,fcntl.LOCK_EX); print('locked',flush=True); sys.stdin.read()",
             str(lock_file)],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True,
        )
        try:
            self.assertEqual(holder.stdout.readline().strip(), "locked")
            rc, out, _ = self._run_deploy_cli(env_info, [
                "publish", "--config", str(env_info["ops_cfg_file"]), "--via", "store", "--target", "course-public"
            ])
            self.assertEqual(rc, 1)
            self.assertEqual(json.loads(out)["error"], "busy_try_later")
        finally:
            holder.stdin.close()
            holder.stdout.close()
            holder.wait(timeout=10)

    def test_deploy_cli_via_mcp_and_guards(self):
        env_info = self._make_isolated_env("cli-mcp", with_stub_env_echo=True)
        port = _free_port()
        srv = self.mcp_mod.make_server(env_info["ops_cfg"], env_info["token_val"], port=port)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        try:
            # build / publish / qr / undo 經本機 loopback MCP 成功且不印 token
            for cmd, extra in (
                ("build", ["--target", "enrollment-pdf"]),
                ("publish", ["--target", "course-public"]),
                ("qr", ["--target", "course-hub"]),
            ):
                rc, out, err = self._run_deploy_cli(env_info, [
                    cmd, "--config", str(env_info["ops_cfg_file"]), "--via", "mcp", "--mcp", f"127.0.0.1:{port}", *extra
                ])
                self.assertEqual(rc, 0, (cmd, out, err))
                payload = json.loads(out)
                self.assertTrue(payload["ok"])
                if cmd == "publish":
                    self.assertEqual(payload["release_id"], "rel-stub-1")
            # 驗證 server.adapter_env 傳入且 repos.courses.adapter_env 覆蓋生效、無秘密鍵外洩
            seen = json.loads(env_info["seen_env_file"].read_text("utf-8"))
            self.assertEqual(seen["PLAYWRIGHT_BROWSERS_PATH"], str(env_info["browsers_dir"]))
            self.assertEqual(seen["JCV_COURSE_SITE_CONFIG"], str(env_info["site_cfg_file"]))
            self.assertEqual(seen["LIVE_EDIT_NODE"], env_info["node_bin"])
            self.assertIsNone(seen["GITHUB_TOKEN"])

            head = _git(env_info["courses_root"], "rev-parse", "HEAD")
            (env_info["courses_root"] / "note.txt").write_text("x\n", "utf-8")
            _git(env_info["courses_root"], "add", "-A")
            _git(env_info["courses_root"], "commit", "--quiet", "--no-verify", "-m", "tmp")
            rc, out, err = self._run_deploy_cli(env_info, [
                "undo", "--config", str(env_info["ops_cfg_file"]), "--via", "mcp", "--mcp", f"127.0.0.1:{port}",
                "--commit", head, "--mode", "restore"
            ])
            self.assertEqual(rc, 0, (out, err))
            self.assertTrue(json.loads(out)["ok"])

            # 拒絕禁用埠與非 loopback
            for bad_ep in ("127.0.0.1:18080", "127.0.0.1:8443", "192.168.1.10:18209"):
                rc, out, err = self._run_deploy_cli(env_info, [
                    "build", "--config", str(env_info["ops_cfg_file"]), "--via", "mcp", "--mcp", bad_ep, "--target", "student-pages"
                ])
                self.assertNotEqual(rc, 0, bad_ep)
                self.assertIn("refuse:", err)
        finally:
            srv.shutdown()
            srv.server_close()

        # daemon 停掉後回傳 mcp_unreachable，提示 --via store，且無 token 外洩
        rc, out, err = self._run_deploy_cli(env_info, [
            "build", "--config", str(env_info["ops_cfg_file"]), "--via", "mcp", "--mcp", f"127.0.0.1:{port}", "--target", "student-pages"
        ])
        self.assertEqual(rc, 2)
        res = json.loads(out)
        self.assertEqual(res["error"], "mcp_unreachable")
        self.assertIn("--via store", res["hint"])

        # 已連上並送出請求後發生逾時或斷線：不得誤報 mcp_unreachable 或叫人重試 --via store
        import time
        for mode, expected_err in (("timeout", "mcp_timeout"), ("drop", "mcp_transport_error")):
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as srv_sock:
                srv_sock.bind(("127.0.0.1", 0))
                srv_sock.listen(1)
                ep_port = srv_sock.getsockname()[1]

                def serve_once(sock=srv_sock, m=mode):
                    conn, _ = sock.accept()
                    try:
                        conn.recv(4096)
                        if m == "timeout":
                            time.sleep(2.5)
                    finally:
                        conn.close()

                th = threading.Thread(target=serve_once, daemon=True)
                th.start()
                code, reply = self.deploy_mod._call_mcp_tool(
                    env_info["ops_cfg"], "publish", {"repo": "courses", "target": "course-public"},
                    endpoint=f"127.0.0.1:{ep_port}", timeout=0.5,
                )
                th.join(timeout=5)
            self.assertEqual(code, 2, (mode, reply))
            self.assertEqual(reply["error"], expected_err, (mode, reply))
            self.assertNotIn("--via store", reply.get("hint", ""))
            self.assertIn("check public page", reply.get("hint", ""))


if __name__ == "__main__":
    unittest.main()
