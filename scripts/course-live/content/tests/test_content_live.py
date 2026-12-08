"""JC-120 離線測試：adapter 契約、受管 build、內容根初始化、live 同步往返。

執行（在 repo 工作樹；需要 npm ci 後的 node_modules 與 Playwright Chromium，不連外網）：

  JCV_LIVE_NODE=/絕對路徑/node python3 -m unittest discover -s scripts/course-live/content/tests -v

所有暫存放 <repo>/.tmp/JC-120/test-run/（可用 JC120_TEST_DIR 改），不放 /tmp。
真實課程內容根用本 repo 的 Git 物件 clone 固定基準 JC120_BASE（預設 ed718bca…），不碰主 checkout 工作樹。
"""

import base64
import hashlib
import http.server
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import unicodedata
import unittest
from html import escape as html_escape
from pathlib import Path

HERE = Path(__file__).resolve()
REPO = HERE.parents[4]
CONTENT_DIR = HERE.parents[1]
COURSE = Path("lecture") / "新手投資講座"
BASE = os.environ.get("JC120_BASE", "ed718bca9ee6c1f3f4229c3d1bd28c4fd8d2b680")
WORK = Path(os.environ.get("JC120_TEST_DIR", str(REPO / ".tmp" / "JC-120" / "test-run"))).resolve()
NODE = os.environ.get("JCV_LIVE_NODE") or shutil.which("node")
GS = shutil.which("gs")
SKIP_DIRS = {"完整備課網站驗收", "industry-map", "industry-map-rotation", "archive", "node_modules"}

sys.path.insert(0, str(CONTENT_DIR))
import live_root  # noqa: E402


def git(*args, cwd=None):
    p = subprocess.run(["git", "-c", "core.hooksPath=/dev/null", "-c", "core.quotePath=false"] + list(args), cwd=cwd,
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False)
    if p.returncode:
        raise AssertionError("git %s: %s" % (args, p.stderr.decode()))
    return p.stdout.decode().strip()


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def source_repo():
    return git("rev-parse", "--path-format=absolute", "--git-common-dir", cwd=str(REPO))


def make_install(dst):
    """模擬 live_root.py install 的受信子集（用目前工作樹的檔案，讓未 commit 的程式也能測）。"""
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    for name in ("package.json", "package-lock.json"):
        shutil.copyfile(REPO / name, dst / name)
    shutil.copytree(REPO / "live-edit", dst / "live-edit", ignore=shutil.ignore_patterns("runtime.json", "__pycache__"))
    # site/（JC-121）不裝：本組測試驗的是 site 模組缺席時的前門行為，轉交測試另放替身。
    shutil.copytree(REPO / "scripts" / "course-live", dst / "scripts" / "course-live",
                    ignore=shutil.ignore_patterns("tests", "__pycache__", "site"))
    shutil.copytree(REPO / "frozen-inputs", dst / "frozen-inputs", symlinks=True)
    for link in ("stock-reports", "podcast"):
        os.symlink(os.readlink(REPO / link), dst / link)

    def ignore(d, names):
        return [n for n in names if Path(d) == REPO / COURSE and n in SKIP_DIRS]
    shutil.copytree(REPO / COURSE, dst / COURSE, ignore=ignore, symlinks=True)
    for rel in git("-c", "core.quotePath=false", "ls-files", "-z", ":(glob)%s/完整備課網站驗收/*/research/**/*.json" % COURSE, cwd=str(REPO)).split("\0"):
        if not rel:
            continue
        (dst / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(REPO / rel, dst / rel)
    os.symlink(REPO / "node_modules", dst / "node_modules")
    (dst / "live-edit" / "runtime.json").write_text(json.dumps(
        {
            "node": NODE,
            "scratch": str(WORK / "scratch"),
            "playwright_browsers": os.environ.get("PLAYWRIGHT_BROWSERS_PATH") or str(Path.home() / "Library" / "Caches" / "ms-playwright"),
            "installed_from": "test-copy",
        }), "utf-8")
    return dst


def call(install, payload):
    raw = payload if isinstance(payload, bytes) else json.dumps(payload, ensure_ascii=False).encode("utf-8")
    env = {k: v for k, v in os.environ.items() if k not in ("JCV_LIVE_NODE", "JCV_LIVE_SCRATCH")}
    p = subprocess.run([sys.executable, str(install / "live-edit" / "adapter.py")], input=raw,
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, timeout=900)
    lines = p.stdout.decode("utf-8").strip().splitlines()
    assert len(lines) == 1, (p.stdout, p.stderr)
    return p.returncode, json.loads(lines[0])


def build(install, root, target):
    return call(install, {"version": 1, "op": "build", "target": target, "content_root": str(root)})


def pdf_text(path):
    out = subprocess.run([GS, "-q", "-dNOPAUSE", "-dBATCH", "-dSAFER", "-sDEVICE=txtwrite", "-sOutputFile=-", str(path)],
                         stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True).stdout.decode("utf-8", "replace")
    # macOS PingFang + Chromium 會把部分漢字寫成康熙部首字元（JC-117 發現 4），NFKC 還原後再比對。
    return unicodedata.normalize("NFKC", out)


def replace_once(path, old, new):
    text = path.read_text("utf-8")
    assert text.count(old) >= 1, (path, old)
    path.write_text(text.replace(old, new), "utf-8")


class Fixture:
    install = None
    root = None


def setUpModule():
    if not NODE:
        raise unittest.SkipTest("node not found; set JCV_LIVE_NODE")
    WORK.mkdir(parents=True, exist_ok=True)
    Fixture.install = make_install(WORK / "install")
    Fixture.root = WORK / "roots" / "courses"
    if Fixture.root.exists():
        shutil.rmtree(Fixture.root)
    rc = live_root.main(["init", "--source", source_repo(), "--commit", BASE, "--root", str(Fixture.root)])
    assert rc == 0, rc


class AdapterContract(unittest.TestCase):
    def test_rejects_bad_requests_without_running_anything(self):
        inst, root = Fixture.install, str(Fixture.root)
        cases = [
            (b"not json", "bad_request"),
            (b"[]", "bad_request"),
            ({"version": 2, "op": "build", "target": "student-pdf", "content_root": root}, "unsupported_version"),
            ({"version": True, "op": "build", "target": "student-pdf", "content_root": root}, "unsupported_version"),
            ({"version": 1, "op": "exec", "target": "student-pdf", "content_root": root}, "unsupported_op"),
            ({"version": 1, "op": "build", "target": "student-pdf", "content_root": root, "command": "rm -rf /"}, "bad_request"),
            ({"version": 1, "op": "build", "target": "student-pdf", "content_root": "relative/path"}, "bad_content_root"),
            ({"version": 1, "op": "build", "target": "../../etc", "content_root": root}, "unknown_target"),
            ({"version": 1, "op": "build", "target": "npm run imap:live", "content_root": root}, "unknown_target"),
            ({"version": 1, "op": "build", "target": "student-pdf", "content_root": "/nonexistent/jc120"}, "bad_content_root"),
            ({"version": 1, "op": "build", "target": "student-pdf", "content_root": str(inst)}, "bad_content_root"),
        ]
        for payload, error in cases:
            rc, out = call(inst, payload)
            self.assertNotEqual(rc, 0, payload)
            self.assertEqual(out, {"ok": False, "error": error}, payload)

    def test_content_root_overlapping_install_is_refused(self):
        inside = Fixture.install / "nested-root"
        if inside.exists():
            shutil.rmtree(inside)
        (inside / COURSE).mkdir(parents=True)
        (inside / ".git").mkdir()
        (inside / "LIVE-GUIDE.md").write_text("x", "utf-8")
        rc, out = build(Fixture.install, inside, "student-pdf")
        self.assertEqual(out, {"ok": False, "error": "unsafe_path"})
        shutil.rmtree(inside)

    def test_guide_points_students_only_to_approved_https_base(self):
        guide = (REPO / "live-edit" / "LIVE-GUIDE.md").read_text("utf-8")
        self.assertIn("https://mac-mini.taila0e378.ts.net/", guide)
        for bad in ("18080", "18081", ":3000", "8088", "8443", "18200"):
            self.assertNotIn(bad, guide)
        self.assertEqual((Fixture.root / "LIVE-GUIDE.md").read_text("utf-8"), guide)

    def test_publish_and_qr_fail_clearly_when_site_module_missing(self):
        for op in ("publish", "qr"):
            rc, out = call(Fixture.install, {"version": 1, "op": op, "target": "course-hub", "content_root": str(Fixture.root)})
            self.assertEqual((rc, out), (3, {"ok": False, "error": "site_module_missing"}))

    def test_publish_and_qr_delegate_stdin_stdout_and_exit(self):
        inst = make_install(WORK / "install-with-site")
        site = inst / "scripts" / "course-live" / "site"
        site.mkdir(parents=True)
        (site / "adapter.py").write_text(
            "import json,sys\nreq=json.loads(sys.stdin.read())\n"
            "if req['target']=='bad':\n print(json.dumps({'ok':False,'error':'unknown_target'}));sys.exit(2)\n"
            "print(json.dumps({'ok':True,'artifacts':[],'public_paths':['/invest-class/'+req['op']+'/'+req['target']]}))\n", "utf-8")
        rc, out = call(inst, {"version": 1, "op": "qr", "target": "game-929-v2", "content_root": str(Fixture.root)})
        self.assertEqual((rc, out["public_paths"]), (0, ["/invest-class/qr/game-929-v2"]))
        rc, out = call(inst, {"version": 1, "op": "publish", "target": "bad", "content_root": str(Fixture.root)})
        self.assertEqual((rc, out), (2, {"ok": False, "error": "unknown_target"}))
        (site / "adapter.py").write_text("print('traceback: secret')\n", "utf-8")
        rc, out = call(inst, {"version": 1, "op": "publish", "target": "x", "content_root": str(Fixture.root)})
        self.assertEqual((rc, out), (3, {"ok": False, "error": "site_bad_output"}))
        shutil.rmtree(inst)


LEGACY = "34-80-207-76.sslip.io"
ORIGIN = "https://mac-mini.taila0e378.ts.net"
BAD_LINK = re.compile(r"(?i)34-80-207-76\.sslip\.io|127\.0\.0\.1|localhost|file:/|:(18080|18081|18200|3000|8088|8443)\b")
PUBLIC_HTML = {
    "materials-920": ["classroom.html", "after-class.html", "pen-market-game.html"],
    "student-pages": ["valuation-ai-ccl.html", "course-hub.html"],
    "deck-929": ["classroom-929-route.html", "presenter-deck.html"],
}


def links_module():
    sys.path.insert(0, str(Fixture.install / "scripts" / "course-live" / "content"))
    import links  # noqa: E402
    return links


def receipt(root, target):
    return json.loads((root / "live-build" / target / "build-receipt.json").read_text("utf-8"))


class PublishLockFdHandoff(unittest.TestCase):
    """OPS-54 最小交接：只有 publish 可帶 lock_fd；adapter 只把同一個已繼承描述符原號傳給 site adapter，
    不取鎖、不重新 open、不傳給 build／qr；其他描述符照樣關閉。是否真的受鎖由 site adapter（#154）驗。"""

    @classmethod
    def setUpClass(cls):
        cls.inst = make_install(WORK / "install-lockfd")
        site = cls.inst / "scripts" / "course-live" / "site"
        site.mkdir(parents=True)
        (site / "adapter.py").write_text(
            "import fcntl,json,os,sys\nreq=json.loads(sys.stdin.read())\nfd=req.get('lock_fd')\ninfo={}\n"
            "if fd is not None:\n st=os.fstat(fd);info['ino']=st.st_ino\n"
            " try:\n  fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB);info['same_ofd']=True\n except OSError:\n  info['same_ofd']=False\n"
            "print(json.dumps({'ok':True,'artifacts':[],'public_paths':['/invest-class/materials/course-hub.html'],'release_id':'rel-20261203.1','probe':info}))\n", "utf-8")

    def run_with_fd(self, payload_extra, op="publish", pass_lock=True, leak_extra=True):
        lockfile = WORK / "global.lock"
        lockfile.touch()
        fd = os.open(str(lockfile), os.O_RDWR)
        import fcntl
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        extra = os.open(str(lockfile), os.O_RDONLY)  # 另一個也被繼承的描述符：不得轉給 site
        try:
            payload = {"version": 1, "op": op, "target": "course-hub", "content_root": str(Fixture.root)}
            payload.update({k: (fd if v == "FD" else v) for k, v in payload_extra.items()})
            env = {k: v for k, v in os.environ.items() if k not in ("JCV_LIVE_NODE", "JCV_LIVE_SCRATCH")}
            fds = tuple(x for x in (fd if pass_lock else None, extra if leak_extra else None) if x is not None)
            p = subprocess.run([sys.executable, str(self.inst / "live-edit" / "adapter.py")],
                               input=json.dumps(payload).encode(), stdout=subprocess.PIPE, env=env, pass_fds=fds, timeout=120)
            return p.returncode, json.loads(p.stdout.decode().strip()), os.fstat(fd).st_ino, extra
        finally:
            os.close(extra)
            os.close(fd)

    def test_publish_forwards_the_same_inherited_descriptor_only(self):
        rc, out, ino, extra = self.run_with_fd({"lock_fd": "FD"})
        self.assertEqual(rc, 0, out)
        self.assertEqual(out["release_id"], "rel-20261203.1")  # 子工具欄位原樣保留
        self.assertEqual(out["probe"]["ino"], ino)
        self.assertTrue(out["probe"]["same_ofd"])  # 同一個 open file description（已持有的鎖可重入）

    def test_other_inherited_descriptors_are_not_forwarded(self):
        site = self.inst / "scripts" / "course-live" / "site" / "adapter.py"
        orig = site.read_text("utf-8")
        (WORK / "global.lock").touch()
        lock_ino = os.stat(WORK / "global.lock").st_ino
        # 子程序列出所有指向鎖檔的描述符（以 inode 認，不靠編號）
        site.write_text("import json,os,sys\nreq=json.loads(sys.stdin.read())\nhits=[]\n"
                        "for fd in range(3,256):\n try:\n  st=os.fstat(fd)\n except OSError:\n  continue\n"
                        " if st.st_ino==%d:\n  hits.append(fd)\n"
                        "print(json.dumps({'ok':True,'artifacts':[],'public_paths':[],'release_id':'r1','hits':hits,'lock':req.get('lock_fd')}))\n" % lock_ino, "utf-8")
        try:
            rc, out, _, extra = self.run_with_fd({"lock_fd": "FD"})
            self.assertEqual(rc, 0, out)
            self.assertEqual(out["hits"], [out["lock"]])  # 只有指定那一個；另一個也指向鎖檔的描述符沒被轉
            rc, out, _, extra = self.run_with_fd({}, pass_lock=False)  # 沒帶 lock_fd：一個都不轉
            self.assertEqual(rc, 0, out)
            self.assertEqual(out["hits"], [])
            self.assertIsNone(out["lock"])
        finally:
            site.write_text(orig, "utf-8")

    def test_lock_fd_rejected_outside_publish_or_when_not_inherited(self):
        for extra, op, pass_lock in (({"lock_fd": "FD"}, "qr", True), ({"lock_fd": "FD"}, "build", True),
                                     ({"lock_fd": True}, "publish", True), ({"lock_fd": 2}, "publish", True),
                                     ({"lock_fd": "7"}, "publish", True), ({"lock_fd": 987}, "publish", False),
                                     ({"lock_fd": "FD"}, "publish", False)):
            rc, out, _, _ = self.run_with_fd(extra, op=op, pass_lock=pass_lock, leak_extra=False)
            self.assertEqual((rc, out), (2, {"ok": False, "error": "bad_request"}), (extra, op, pass_lock))


class ManagedBuild(unittest.TestCase):
    def test_1_unchanged_root_products_follow_public_link_policy(self):
        root = Fixture.root
        links = links_module()
        policy = links.load_policy()
        head = git("rev-parse", "HEAD", cwd=str(root))
        for target in ("deck-929", "student-pages", "factor-929", "materials-920"):
            rc, out = build(Fixture.install, root, target)
            self.assertEqual(rc, 0, out)
            self.assertEqual(out["source_commit"], head)
            self.assertEqual(out["public_paths"], [])
            self.assertNotRegex(json.dumps(out), BAD_LINK)
            r = receipt(root, target)
            self.assertEqual((r["source_commit"], r["source_matches_commit"], r["uncommitted_inputs"]), (head, True, []))
            for name in r["inputs"]["files"]:
                self.assertFalse(name.startswith(("奎叔完整備課", "完整備課網站驗收", "archive/")) or name.endswith("notes-private.json"), name)
        # 沒有網址可改的成品與 9/29 原件逐位元組相同
        same = {
            "student-pages/valuation-ai-ccl.html": "分享教材/valuation-ai-ccl.html",
            "factor-929/factor-929.html": "分享教材/factor-929.html",
            "deck-929/9月29日-現場簡報頁碼對照.md": "9月29日-現場簡報頁碼對照.md",
        }
        for built, shipped in same.items():
            self.assertEqual(sha(root / "live-build" / built), sha(root / COURSE / shipped), built)
        # 直接檢查成品本身：公開／講者 HTML 沒有舊站、loopback、file:、根層 /api/、未核准站內路徑
        for target, names in PUBLIC_HTML.items():
            for name in names:
                text = (root / "live-build" / target / name).read_text("utf-8")
                self.assertNotRegex(text.replace('<base href="/invest-class/materials/">', ""), BAD_LINK, name)
                self.assertEqual(links.check_html(text, policy, "/invest-class/materials/"), [], name)
        pen = (root / "live-build/materials-920/pen-market-game.html").read_text("utf-8")
        self.assertIn("'/invest-class/api/pen-game/state'", pen)
        self.assertNotIn("'/api/pen-game/state'", pen)
        hub = (root / "live-build/student-pages/course-hub.html").read_text("utf-8")
        self.assertIn(ORIGIN + "/invest-class/game-929/real-v2/player.html", hub)
        self.assertNotIn("claude.ai", hub)
        self.assertNotIn("/invest-class/dashboard/", hub)
        self.assertNotRegex(hub, r'href="(factor-929|course-hub-929|classroom-929-route|pen-game-control)\.html"')
        self.assertNotRegex(hub, r'href="[^"]*pen-game-control')
        r920 = receipt(root, "materials-920")
        self.assertNotIn("一支筆市場遊戲-15分鐘教案.md", r920["inputs"]["files"])
        self.assertEqual({a["path"].rsplit("/", 1)[1]: a["audience"] for a in r920["artifacts"]}["pen-game-control.html"], "internal")
        self.assertFalse((root / "live-build/materials-920/private.html").exists())
        self.assertIn('href="valuation-ai-ccl.html"', hub)
        # 9/29 原件不被 build 改動
        self.assertEqual(git("status", "--porcelain", cwd=str(root)), "", "build must not touch tracked files")
        self.assertIn(LEGACY, (root / COURSE / "分享教材/course-hub.html").read_text("utf-8"))

    @unittest.skipUnless(shutil.which("swift") and sys.platform == "darwin", "Vision QR decode needs macOS swift")
    def test_1b_deck_qr_images_decode_to_approved_public_urls(self):
        root = Fixture.root
        rc, out = build(Fixture.install, root, "deck-929")
        self.assertEqual(rc, 0, out)
        text = (root / "live-build/deck-929/classroom-929-route.html").read_text("utf-8")
        qdir = WORK / "qr-decode"
        shutil.rmtree(qdir, ignore_errors=True)
        qdir.mkdir()
        files = []
        for i, m in enumerate(re.finditer(r"data:image/png;base64,([A-Za-z0-9+/=]+)", text)):
            f = qdir / ("img%d.png" % i)
            f.write_bytes(base64.b64decode(m.group(1)))
            files.append(str(f))
        res = subprocess.run(["swift", str(HERE.parent / "qr-decode.swift")] + files, stdout=subprocess.PIPE, check=True, timeout=300)
        payloads = sorted(p for v in json.loads(res.stdout).values() for p in v)
        self.assertEqual(payloads, [ORIGIN + "/invest-class/game-929/real-v2/player.html", ORIGIN + "/invest-class/materials/after-class.html"])
        self.assertEqual(receipt(root, "deck-929")["qr"]["stock-game-929/v2-mode/join-qr.png"], ORIGIN + "/invest-class/game-929/real-v2/player.html")

    @unittest.skipUnless(GS, "ghostscript (gs) needed to read PDF text")
    def test_2_edit_build_readback_loop(self):
        root = Fixture.root
        course = root / COURSE
        links = links_module()
        policy = links.load_policy()
        # 學員教材：真實非私人詞「虛構早餐店」→「虛構飯糰店」
        replace_once(course / "估值三把尺_九堂互動課.html", "虛構早餐店", "虛構飯糰店")
        rc, out = build(Fixture.install, root, "student-pages")
        self.assertEqual(rc, 0, out)
        page = (root / "live-build/student-pages/valuation-ai-ccl.html").read_text("utf-8")
        self.assertIn("虛構飯糰店", page)
        self.assertNotIn("虛構早餐店", page)
        r = receipt(root, "student-pages")
        self.assertEqual(r["source_matches_commit"], False)
        self.assertEqual(r["uncommitted_inputs"], ["估值三把尺_九堂互動課.html"])
        self.assertEqual(r["source_commit"], git("rev-parse", "HEAD", cwd=str(root)))
        rc, out = build(Fixture.install, root, "student-pdf")
        self.assertEqual(rc, 0, out)
        text = pdf_text(root / "live-build/student-pdf/valuation-ai-ccl.pdf")
        self.assertIn("虛構飯糰店", text)
        self.assertNotIn("虛構早餐店", text)
        # 9/29 現場簡報：底稿 分享教材/classroom.html 的投影頁標題
        replace_once(course / "分享教材/classroom.html", "AI跟我們的生活", "AI跟我們的日常")
        rc, out = build(Fixture.install, root, "deck-929")
        self.assertEqual(rc, 0, out)
        route = (root / "live-build/deck-929/classroom-929-route.html").read_text("utf-8")
        self.assertIn("AI跟我們的日常", route)
        self.assertNotIn("AI跟我們的生活", route)
        rc, out = build(Fixture.install, root, "deck-929-pdf")
        self.assertEqual(rc, 0, out)
        r = receipt(root, "deck-929-pdf")
        self.assertEqual(r["pdf"]["pages"], r["pdf"]["slides"])
        self.assertEqual(r["pdf"]["blocked_external_requests"], [])
        pdf = root / "live-build/deck-929-pdf/classroom-929-route.pdf"
        self.assertIn("AI跟我們的日常", pdf_text(pdf))
        # 直接讀 PDF 的連結標註：沒有 file:、舊站或未核准站內路徑
        uris = links.pdf_uris(pdf.read_bytes())
        self.assertGreater(len(uris), 0)
        self.assertEqual(links.check_pdf_links(uris, policy), [])
        self.assertFalse(any(u.startswith("file:") or LEGACY in u for u in uris))
        self.assertNotIn(ORIGIN + "/invest-class/materials/after-class-929.html", uris)
        self.assertIn(ORIGIN + "/invest-class/game-929/real-v2/projection.html", uris)
        # 9/20 主稿 → 課後講義；一支筆 rounds.json → 私人教案（prep-920）
        master = course / "課堂主稿.json"
        data = json.loads(master.read_text("utf-8"))
        ai = next(s for s in data["sections"] if s["id"] == "ai")
        ai["title"] = ai["title"].replace("生活", "日常")
        master.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", "utf-8")
        replace_once(course / "game-live/rounds.json", "部分門市開始追加展示", "部分門市開始加訂展示機")
        rc, out = build(Fixture.install, root, "materials-920")
        self.assertEqual(rc, 0, out)
        self.assertIn("AI跟我們的日常", (root / "live-build/materials-920/after-class.html").read_text("utf-8"))
        self.assertFalse((root / "live-build/materials-920/private.html").exists(), "public target must not ship private page")
        rc, out = build(Fixture.install, root, "prep-920")
        self.assertEqual(rc, 0, out)
        self.assertIn("部分門市開始加訂展示機", (root / "live-build/prep-920/一支筆市場遊戲-15分鐘教案.md").read_text("utf-8"))
        self.assertTrue(all(a["audience"] == "private" for a in receipt(root, "prep-920")["artifacts"]))
        # 招生簡章 PDF
        replace_once(course / "新手投資講座-招生簡章-PDF版.html", "<h1>看懂產業，", "<h1>看清產業，")
        rc, out = build(Fixture.install, root, "enrollment-pdf")
        self.assertEqual(rc, 0, out)
        epdf = root / "live-build/enrollment-pdf/新手投資講座-招生簡章.pdf"
        self.assertIn("看清產業", pdf_text(epdf))
        self.assertEqual(links.check_pdf_links(links.pdf_uris(epdf.read_bytes()), policy), [])
        r = receipt(root, "enrollment-pdf")
        self.assertTrue(all(u.startswith("https://fonts.") for u in r["pdf"]["blocked_external_requests"]))
        status = git("status", "--porcelain", cwd=str(root))
        self.assertNotIn("live-build", status)
        self.assertIn("估值三把尺_九堂互動課.html", status)

    def test_3_failure_keeps_previous_products_and_logs_fixed_codes_only(self):
        root = Fixture.root
        rc, out = build(Fixture.install, root, "materials-920")
        self.assertEqual(rc, 0, out)
        before = {p.name: sha(p) for p in (root / "live-build/materials-920").iterdir()}
        master = root / COURSE / "課堂主稿.json"
        good_master = master.read_bytes()
        try:
            # 主稿本身不是合法 JSON：公開建置轉學員版時就停下（固定代碼），不進產生器
            master.write_text('{"JC120-LEAK-MARKER" broken', "utf-8")
            rc, out = build(Fixture.install, root, "materials-920")
            self.assertEqual((rc, out), (3, {"ok": False, "error": "bad_input_json", "log": "live-build/_logs/materials-920.log"}))
            log = (root / out["log"]).read_text("utf-8")
            self.assertIn("detail json:課堂主稿.json", log)
            self.assertNotIn("JC120-LEAK-MARKER", log)
        finally:
            master.write_bytes(good_master)
        master = root / COURSE / "research-model-manifest.json"
        good = master.read_bytes()
        try:
            # 產生器讀到壞 JSON：build_step_failed，connector log 只有診斷代碼，原文只在內容根外的 raw log
            master.write_text('{"JC120-LEAK-MARKER" broken', "utf-8")
            rc, out = build(Fixture.install, root, "materials-920")
            self.assertEqual((rc, out), (3, {"ok": False, "error": "build_step_failed", "log": "live-build/_logs/materials-920.log"}))
            after = {p.name: sha(p) for p in (root / "live-build/materials-920").iterdir()}
            self.assertEqual(before, after)
            log = (root / out["log"]).read_text("utf-8")
            self.assertIn("diagnosis=json_syntax", log)
            self.assertNotIn("JC120-LEAK-MARKER", log)
            self.assertNotIn("<sandbox>", log)
            raw = WORK / "scratch" / "logs" / "materials-920.log"
            self.assertIn(b"JC120-LEAK-MARKER", raw.read_bytes())
            self.assertEqual(raw.stat().st_mode & 0o777, 0o600)
        finally:
            master.write_bytes(good)
        moved = root / COURSE / "新手投資講座-招生簡章-PDF版.html"
        moved.rename(moved.with_suffix(".bak"))
        try:
            rc, out = build(Fixture.install, root, "enrollment-pdf")
            self.assertEqual(out["error"], "missing_source")
        finally:
            moved.with_suffix(".bak").rename(moved)

    def test_4_content_root_code_is_never_executed(self):
        root = Fixture.root
        marker = WORK / "pwned-marker"
        marker.unlink(missing_ok=True)
        hub = root / COURSE / "build-course-hub.mjs"
        original = hub.read_bytes()
        pkg = root / "package.json"
        pkg_orig = pkg.read_bytes()
        outside = WORK / "outside-secret.json"
        outside.write_text('{"secret":"JC120-OUTSIDE"}', "utf-8")
        link = root / COURSE / "分享教材" / "evil-link.html"
        try:
            hub.write_text("import fs from 'node:fs';fs.writeFileSync(%s,'x');\n" % json.dumps(str(marker)), "utf-8")
            data = json.loads(pkg_orig)
            data["scripts"]["build:materials"] = "touch %s" % marker
            pkg.write_text(json.dumps(data), "utf-8")
            os.symlink(outside, link)
            rc, out = build(Fixture.install, root, "student-pages")
            self.assertEqual(rc, 0, out)
            self.assertFalse(marker.exists(), "content-root program ran")
            r = receipt(root, "student-pages")
            self.assertGreaterEqual(r["skipped_symlinks"], 1)
            self.assertNotIn("分享教材/evil-link.html", r["inputs"]["files"])
        finally:
            hub.write_bytes(original)
            pkg.write_bytes(pkg_orig)
            link.unlink()

    def test_5_output_dir_symlink_is_refused(self):
        root = Fixture.root
        decoy = WORK / "decoy-out"
        shutil.rmtree(decoy, ignore_errors=True)
        decoy.mkdir()
        target = root / "live-build" / "student-pages"
        shutil.rmtree(target, ignore_errors=True)
        os.symlink(decoy, target)
        try:
            rc, out = build(Fixture.install, root, "student-pages")
            self.assertEqual(out["error"], "unsafe_path")
            self.assertEqual(list(decoy.iterdir()), [])
        finally:
            target.unlink()

    def test_5b_data_file_paths_outside_inputs_are_rejected_before_running(self):
        root = Fixture.root
        study = root / COURSE / "assets/factor-event-study/event-study-results-929.json"
        good = study.read_bytes()
        outside = WORK / "outside-secret.json"
        outside.write_text('{"stat":"OK","fields":[],"data":[],"secret":"JC120-OUTSIDE"}', "utf-8")
        try:
            for evil in ("../../../../../../outside-secret.json", str(outside), "event-raw/../../../課堂主稿.json"):
                data = json.loads(good)
                data["results"][0]["price_sources"][0]["path"] = evil
                study.write_text(json.dumps(data, ensure_ascii=False), "utf-8")
                rc, out = build(Fixture.install, root, "factor-929")
                self.assertEqual(out["error"], "unsafe_input_reference", evil)
                log = (root / out["log"]).read_text("utf-8")
                self.assertNotIn("JC120-OUTSIDE", log)
                self.assertNotIn("step node", log)  # 產生器沒有被執行
        finally:
            study.write_bytes(good)

    @unittest.skipUnless(sys.platform == "darwin", "sandbox-exec is macOS only")
    def test_6_build_steps_are_offline_and_confined_for_read_and_write(self):
        sys.path.insert(0, str(Fixture.install / "scripts" / "course-live" / "content"))
        import builder  # noqa: E402

        class H(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b"ok")

            def log_message(self, *a):
                pass
        srv = http.server.HTTPServer(("127.0.0.1", 0), H)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        url = "http://127.0.0.1:%d/" % srv.server_address[1]
        sandbox = WORK / "probe-sandbox"
        shutil.rmtree(sandbox, ignore_errors=True)
        sandbox.mkdir()
        sandbox = sandbox.resolve()
        (sandbox / "inside.txt").write_text("inside", "utf-8")
        outside = WORK / "probe-outside.txt"
        outside.unlink(missing_ok=True)
        secret = WORK / "outside-secret.json"
        secret.write_text("JC120-OUTSIDE", "utf-8")
        private_in_install = Fixture.install / COURSE / "奎叔完整備課-2026-09-15.html"
        content_file = Fixture.root / COURSE / "課堂主稿.json"
        outside_system = "/opt/homebrew/bin/gs" if os.path.exists("/opt/homebrew/bin/gs") else "/private/var/log/system.log"
        reads = [str(sandbox / "inside.txt"), str(secret), str(private_in_install), str(content_file), outside_system, "/etc/hosts"]
        js = ("const fs=require('fs');const r=%s.map(f=>{try{fs.readFileSync(f);return 'R'}catch(e){return e.code}});"
              "let w='denied';try{fs.writeFileSync(%s,'x');w='written'}catch{}"
              "fetch(%s).then(()=>console.log('net=open write='+w+' read='+r),()=>console.log('net=blocked write='+w+' read='+r));") % (
            json.dumps(reads), json.dumps(str(outside)), json.dumps(url))
        plain = subprocess.run([NODE, "-e", js], stdout=subprocess.PIPE, timeout=60).stdout.decode()
        self.assertRegex(plain, r"net=open write=written read=R,R,R,R,(R|EACCES),R")
        outside.unlink(missing_ok=True)
        cfg = builder.runtime_config(Fixture.install)
        cmd, confined = builder._command([NODE, "-e", js], sandbox, cfg, Fixture.install)
        self.assertTrue(confined)
        jailed = subprocess.run(cmd, stdout=subprocess.PIPE, timeout=60).stdout.decode()
        srv.shutdown()
        srv.server_close()
        # 預設不准讀：連 /opt 這類非使用者目錄也讀不到，只剩 sandbox 與系統執行時目錄（/etc/hosts）
        self.assertIn("net=blocked write=denied read=R,EPERM,EPERM,EPERM,EPERM,R", jailed)
        self.assertFalse(outside.exists())

    def test_7_snapshot_binds_commit_and_refuses_moving_source(self):
        sys.path.insert(0, str(Fixture.install / "scripts" / "course-live" / "content"))
        import builder  # noqa: E402
        root = Fixture.root
        head = git("rev-parse", "HEAD", cwd=str(root))
        sb = WORK / "snap-sandbox"
        orig_copy = builder.copy_inputs
        calls = {"n": 0}

        def moving(content_root, sandbox, patterns, student=False, always=False):
            calls["n"] += 1
            res = orig_copy(content_root, sandbox, patterns, student)
            if always or calls["n"] == 1:
                # 模擬複製期間連接器又 commit 了一次
                git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "concurrent", cwd=str(root))
            return res
        try:
            shutil.rmtree(sb, ignore_errors=True)
            (sb / COURSE).mkdir(parents=True)
            builder.copy_inputs = moving
            (h, _), copied, _ = builder.snapshot(root, sb, ["估值三把尺_九堂互動課.html"])
            self.assertEqual(calls["n"], 2)
            self.assertEqual(h, git("rev-parse", "HEAD", cwd=str(root)))
            self.assertNotEqual(h, head)
            builder.copy_inputs = lambda c, s, p, st=False: moving(c, s, p, st, always=True)
            with self.assertRaises(builder.BuildError) as e:
                builder.snapshot(root, sb, ["估值三把尺_九堂互動課.html"])
            self.assertEqual(e.exception.code, "source_changed")
        finally:
            builder.copy_inputs = orig_copy
            # 收掉模擬的空 commit，回到原 HEAD（只在隔離假根）
            git("reset", "-q", "--soft", head, cwd=str(root))

    def test_9_public_build_never_stages_private_lesson_or_page(self):
        """公開目標的暫存區、可讀輸入與 log 都不含私人教案／備課頁（用隔離根的合成標記，不讀真私稿）。"""
        sys.path.insert(0, str(Fixture.install / "scripts" / "course-live" / "content"))
        import builder  # noqa: E402
        root = Fixture.root
        marker = "JC120-PRIVATE-MARKER-7f3a"
        privates = [root / COURSE / "一支筆市場遊戲-15分鐘教案.md", root / COURSE / "奎叔完整備課-2026-09-15.html",
                    root / COURSE / "presenter-sync/notes-private.json"]
        saved = {p: p.read_bytes() for p in privates}
        kept = []
        orig_rmtree = builder.shutil.rmtree

        def keep_sandbox(path, *a, **k):
            if "build-materials-920-" in str(path):
                kept.append(Path(path))
                return None
            return orig_rmtree(path, *a, **k)
        try:
            for p in privates:
                with open(p, "ab") as f:  # 只追加合成標記，不讀原文
                    f.write(("\n" + marker + "\n").encode())
            builder.shutil.rmtree = keep_sandbox
            code, out = builder.build("materials-920", str(root))
            self.assertEqual(code, 0, out)
            self.assertEqual(len(kept), 1)
            sb = kept[0]
            names = [p.relative_to(sb).as_posix() for p in sb.rglob("*") if p.is_file()]
            self.assertFalse(any(n.endswith(("private.html", "一支筆市場遊戲-15分鐘教案.md", "notes-private.json")) or "奎叔完整備課" in n for n in names), names[:5])
            hits = [n for n in names if marker.encode() in (sb / n).read_bytes()]
            self.assertEqual(hits, [])
            for f in (root / "live-build/materials-920").iterdir():
                self.assertNotIn(marker.encode(), f.read_bytes(), f.name)
            self.assertNotIn(marker, (root / "live-build/_logs/materials-920.log").read_text("utf-8"))
        finally:
            builder.shutil.rmtree = orig_rmtree
            for p in kept:
                orig_rmtree(p, ignore_errors=True)
            for p, b in saved.items():
                p.write_bytes(b)

    def test_10_link_check_failures_log_fixed_codes_without_content(self):
        root = Fixture.root
        src = root / COURSE / "估值三把尺_九堂互動課.html"
        good = src.read_bytes()
        cases = [
            ('<img src="https://34-80-207-76.sslip.io/JC120-SECRET-PATH.png">', "unpublished_src"),
            ('<p>https://mac-mini.taila0e378.ts.net/JC120-SECRET-PATH/x</p>', "unapproved_own_path"),
        ]
        try:
            for inject, code in cases:
                src.write_bytes(good.replace(b"</body>", inject.encode() + b"</body>", 1))
                for target in ("student-pages", "student-pdf"):
                    rc, out = build(Fixture.install, root, target)
                    self.assertEqual(out["error"], "public_link_check_failed", (target, out))
                    log = (root / out["log"]).read_text("utf-8")
                    self.assertIn(code, log)
                    self.assertNotIn("JC120-SECRET-PATH", log)
        finally:
            src.write_bytes(good)

    def test_11_receipt_compares_full_expected_input_set(self):
        root = Fixture.root
        rc, out = build(Fixture.install, root, "student-pages")
        self.assertEqual(rc, 0, out)
        clean = receipt(root, "student-pages")["source_vs_commit"]
        # 前面測試留下的未 commit 修改可能存在；先記下，再刪一個「產生器不讀、但在輸入清單內」的檔
        gone = root / COURSE / "分享教材/score-composition-929.html"
        saved = gone.read_bytes()
        try:
            gone.unlink()
            rc, out = build(Fixture.install, root, "student-pages")
            self.assertEqual(rc, 0, out)  # 產生器照樣成功
            r = receipt(root, "student-pages")
            self.assertFalse(r["source_matches_commit"])
            self.assertIn("分享教材/score-composition-929.html", r["source_vs_commit"]["missing_inputs"])
            self.assertIn("分享教材/score-composition-929.html", r["uncommitted_inputs"])
            self.assertEqual(r["source_vs_commit"]["expected_count"], clean["expected_count"])
            # 多出一個未追蹤輸入也不算同版
            gone.write_bytes(saved)
            extra = root / COURSE / "分享教材/jc120-untracked.html"
            extra.write_text("<p>x</p>", "utf-8")
            rc, out = build(Fixture.install, root, "student-pages")
            self.assertEqual(rc, 0, out)
            r = receipt(root, "student-pages")
            self.assertFalse(r["source_matches_commit"])
            self.assertIn("分享教材/jc120-untracked.html", r["source_vs_commit"]["untracked_inputs"])
        finally:
            gone.write_bytes(saved)
            (root / COURSE / "分享教材/jc120-untracked.html").unlink(missing_ok=True)

    def test_12_content_change_during_copy_is_never_labelled_same_version(self):
        sys.path.insert(0, str(Fixture.install / "scripts" / "course-live" / "content"))
        import builder  # noqa: E402
        root = Fixture.root
        f = root / COURSE / "估值三把尺_九堂互動課.html"
        good = f.read_bytes()
        sb = WORK / "snap-sandbox-2"
        orig_copy = builder.copy_inputs
        calls = {"n": 0}

        def editing(content_root, sandbox, patterns, student=False, always=False):
            calls["n"] += 1
            res = orig_copy(content_root, sandbox, patterns, student)
            if always or calls["n"] == 1:
                # HEAD 不變，但複製完、收尾前內容被改（模擬另一筆編輯還沒 commit）
                f.write_bytes(good + (b"\n<!-- edit %d -->\n" % calls["n"]))
            return res
        try:
            shutil.rmtree(sb, ignore_errors=True)
            (sb / COURSE).mkdir(parents=True)
            builder.copy_inputs = editing
            (h, _), copied, _ = builder.snapshot(root, sb, ["估值三把尺_九堂互動課.html"])
            self.assertEqual(calls["n"], 2)  # 第一次不穩，整份重來
            self.assertEqual(copied["估值三把尺_九堂互動課.html"][0], hashlib.sha256(f.read_bytes()).hexdigest())
            cmp_ = builder.compare_with_commit(root, h, ["估值三把尺_九堂互動課.html"], copied)
            self.assertFalse(cmp_["matches"])
            self.assertEqual(cmp_["changed_inputs"], ["估值三把尺_九堂互動課.html"])
            builder.copy_inputs = lambda c, s, p, st=False: editing(c, s, p, st, always=True)
            with self.assertRaises(builder.BuildError) as e:
                builder.snapshot(root, sb, ["估值三把尺_九堂互動課.html"])
            self.assertEqual(e.exception.code, "source_changed")
        finally:
            builder.copy_inputs = orig_copy
            f.write_bytes(good)

    def test_13_public_build_strips_speaker_and_host_fields_before_staging(self):
        """課堂主稿.json 與 pen-game-resources.json 的講者／主持欄位全部換成合成標記（不讀印原文），
        公開建置的暫存區（仍存在時檢查）與公開成品都找不到標記；學員正文照常在；私欄缺／壞不拖垮公開建置。"""
        sys.path.insert(0, str(Fixture.install / "scripts" / "course-live" / "content"))
        import builder  # noqa: E402
        root = Fixture.root
        lesson_p = root / COURSE / "課堂主稿.json"
        res_p = root / COURSE / "assets/pen-game-resources.json"
        saved = {lesson_p: lesson_p.read_bytes(), res_p: res_p.read_bytes()}
        m_lesson, m_host = "JC120-SPEAKER-MARK-3c9d", "JC120-HOST-MARK-81be"

        def synth(broken):
            d = json.loads(saved[lesson_p])
            d["updated"] = d["updated"].split("｜")[0] + "｜" + m_lesson
            for s in d["sections"]:
                if "stageHtml" in s:
                    s["stageHtml"] = 123 if broken else "<p>" + m_lesson + " stage</p>"
                s["coach"] = {"x": [None]} if broken else m_lesson + " coach"
                if isinstance(s.get("html"), str):
                    s["html"] = s["html"] + '<aside class="speaker-cue">' + m_lesson + " cue</aside>"
                s["gameContract"] = m_lesson
            for x in d["extensions"]:
                if x.get("audience") == "private" or x.get("private") is True:
                    for k in list(x):
                        if k not in ("id", "audience", "private"):
                            x[k] = None if broken else m_lesson + " " + k
                x["coach"] = 7 if broken else m_lesson + " ext-coach"
            d["extensions"].append({"id": "jc120-synth", "audience": "private", "title": m_lesson, "html": None if broken else m_lesson})
            lesson_p.write_text(json.dumps(d, ensure_ascii=False), "utf-8")
            r_ = json.loads(saved[res_p])
            r_["game"] = {"bad": True} if broken else "<p>" + m_host + " game</p>"
            r_["projection"] = m_host
            r_["projectionJS"] = None if broken else "<script>/*" + m_host + "*/</script>"
            res_p.write_text(json.dumps(r_, ensure_ascii=False), "utf-8")
            return d

        kept = []
        orig_rmtree = builder.shutil.rmtree

        def keep_sandbox(path, *a, **k):
            if "build-materials-920-" in str(path):
                kept.append(Path(path))
                return None
            return orig_rmtree(path, *a, **k)
        try:
            builder.shutil.rmtree = keep_sandbox
            for broken in (False, True):
                d = synth(broken)
                code, out = builder.build("materials-920", str(root))
                self.assertEqual(code, 0, (broken, out))
                sb = kept[-1]
                staged = [p for p in sb.rglob("*") if p.is_file() and not p.is_symlink()]
                self.assertGreater(len(staged), 50)
                for p in staged:
                    data = p.read_bytes()
                    self.assertNotIn(m_lesson.encode(), data, ("sandbox", broken, p.relative_to(sb).as_posix()))
                    self.assertNotIn(m_host.encode(), data, ("sandbox", broken, p.relative_to(sb).as_posix()))
                self.assertFalse((sb / "out" / "private.html").exists())
                for f in (root / "live-build/materials-920").iterdir():
                    data = f.read_bytes()
                    self.assertNotIn(m_lesson.encode(), data, ("output", broken, f.name))
                    self.assertNotIn(m_host.encode(), data, ("output", broken, f.name))
                log = (root / "live-build/_logs/materials-920.log").read_text("utf-8")
                self.assertNotIn(m_lesson, log)
                # 學員正文照常在：每段標題與學員摘要開頭
                after = (root / "live-build/materials-920/after-class.html").read_text("utf-8")
                for s in d["sections"]:
                    self.assertIn(html_escape(s["title"]), after)
                rc = receipt(root, "materials-920")
                self.assertEqual(rc["student_variant_inputs"], ["assets/pen-game-resources.json", "課堂主稿.json"])
                self.assertFalse(rc["source_matches_commit"])  # 合成修改未 commit，如實標示
                self.assertIn("課堂主稿.json", rc["source_vs_commit"]["changed_inputs"])
        finally:
            builder.shutil.rmtree = orig_rmtree
            for p in kept:
                orig_rmtree(p, ignore_errors=True)
            for p, b in saved.items():
                p.write_bytes(b)

    def test_13b_unchanged_public_pages_are_identical_with_student_inputs(self):
        """剔除私欄不改變公開成品：與直接跑原產生器（private 目標同一份輸入）產出的公開頁逐位元組相同。"""
        root = Fixture.root
        rc, out = build(Fixture.install, root, "materials-920")
        self.assertEqual(rc, 0, out)
        public = {n: sha(root / "live-build/materials-920" / n) for n in ("classroom.html", "after-class.html", "pen-market-game.html")}
        sys.path.insert(0, str(Fixture.install / "scripts" / "course-live" / "content"))
        import builder  # noqa: E402
        orig = builder.TARGETS["prep-920"]["artifacts"]
        try:
            builder.TARGETS["prep-920"]["artifacts"] = orig + [("{out}/classroom.html", "classroom.html", "internal", "/invest-class/materials/"),
                                                                 ("{out}/after-class.html", "after-class.html", "internal", "/invest-class/materials/"),
                                                                 ("{out}/pen-market-game.html", "pen-market-game.html", "internal", "/invest-class/materials/")]
            code, out = builder.build("prep-920", str(root))
            self.assertEqual(code, 0, out)
        finally:
            builder.TARGETS["prep-920"]["artifacts"] = orig
        for n, h in public.items():
            self.assertEqual(sha(root / "live-build/prep-920" / n), h, n)

    def test_8_link_normalizer_negative_cases(self):
        links = links_module()
        policy = links.load_policy()
        base = "/invest-class/materials/"
        html_in = ('<a href="http://127.0.0.1:18080/x">a</a><a href="file:///Users/x/secret.html">b</a>'
                   '<a href="https://34-80-207-76.sslip.io/invest-class/dashboard/">c</a>'
                   '<a href="https://34-80-207-76.sslip.io/invest-class/materials/after-class.html#m">d</a>'
                   '<a href="https://mac-mini.taila0e378.ts.net:18200/invest-class/materials/course-hub.html">e</a>'
                   '<a href="factor-929.html">f</a><a href="valuation-ai-ccl.html#lesson-1">g</a>'
                   '<a href="javascript:alert(1)">h</a><a href="https://www.twse.com.tw/x">i</a>'
                   "<script>fetch('/api/pen-game/state');open('https://34-80-207-76.sslip.io/invest-class/materials/market-observer.html')</script>")
        out, stats = links.normalize_html(html_in, policy, base)
        self.assertEqual(links.check_html(out, policy, base), [])
        self.assertNotRegex(out, BAD_LINK)
        self.assertIn('href="' + ORIGIN + '/invest-class/materials/after-class.html#m"', out)
        self.assertIn('href="valuation-ai-ccl.html#lesson-1"', out)
        self.assertIn('href="https://www.twse.com.tw/x"', out)
        self.assertIn("'/invest-class/api/pen-game/state'", out)
        self.assertIn(ORIGIN + "/invest-class/materials/market-observer.html", out)
        self.assertEqual(stats["dropped"], 6)
        _, stats = links.normalize_html('<img src="https://34-80-207-76.sslip.io/private.png">', policy, base)
        self.assertEqual(len(stats["bad_src"]), 1)
        self.assertEqual(links.check_pdf_links(["file:///tmp/x.html", "https://34-80-207-76.sslip.io/a", ORIGIN + "/invest-class/dashboard/"], policy),
                         sorted(["file_url", "legacy_host", "unapproved_own_path:/invest-class/dashboard/"]))


class LiveRootInitAndSync(unittest.TestCase):
    def setUp(self):
        self.base = WORK / "sync" / self._testMethodName
        shutil.rmtree(self.base, ignore_errors=True)
        dev = self.base / "dev"
        dev.mkdir(parents=True)
        git("init", "-q", "-b", "main", cwd=str(dev))
        (dev / COURSE).mkdir(parents=True)
        (dev / COURSE / "課程.md").write_text("第一版\n", "utf-8")
        git("add", "-A", cwd=str(dev))
        git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "base", cwd=str(dev))
        self.bare = self.base / "remote.git"
        git("clone", "-q", "--bare", str(dev), str(self.bare))
        self.commit = git("rev-parse", "HEAD", cwd=str(dev))
        self.root = self.base / "live-root"

    def init(self, *extra):
        return live_root.main(["init", "--source", str(self.bare), "--commit", self.commit, "--root", str(self.root)] + list(extra))

    def test_init_creates_live_branch_guide_and_ignores_products(self):
        self.assertEqual(self.init(), 0)
        self.assertEqual(git("symbolic-ref", "--short", "HEAD", cwd=str(self.root)), "live")
        self.assertEqual(git("rev-parse", "HEAD~1", cwd=str(self.root)), self.commit)
        self.assertTrue((self.root / "LIVE-GUIDE.md").is_file())
        (self.root / "live-build" / "x").mkdir(parents=True)
        (self.root / "live-build" / "x" / "a.pdf").write_bytes(b"%PDF-")
        self.assertEqual(git("status", "--porcelain", cwd=str(self.root)), "")
        self.assertEqual(live_root.main(["verify", "--root", str(self.root), "--commit", self.commit]), 0)

    def test_rerun_never_overwrites_existing_or_dirty_root(self):
        self.assertEqual(self.init(), 0)
        f = self.root / COURSE / "課程.md"
        f.write_text("本人改過\n", "utf-8")
        guide = self.root / "LIVE-GUIDE.md"
        guide.write_text("本人改過的 guide\n", "utf-8")
        self.assertEqual(self.init(), 10)  # kept_existing + uncommitted_changes
        self.assertEqual(f.read_text("utf-8"), "本人改過\n")
        self.assertEqual(guide.read_text("utf-8"), "本人改過的 guide\n")
        other = self.base / "not-git"
        other.mkdir()
        (other / "keep.txt").write_text("keep", "utf-8")
        self.assertEqual(live_root.main(["init", "--source", str(self.bare), "--commit", self.commit, "--root", str(other)]), 11)
        self.assertEqual(sorted(p.name for p in other.iterdir()), ["keep.txt"])

    def test_divergent_root_is_reported_not_reset(self):
        self.assertEqual(self.init(), 0)
        git("checkout", "-q", "--orphan", "elsewhere", cwd=str(self.root))
        git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "unrelated", cwd=str(self.root))
        head = git("rev-parse", "HEAD", cwd=str(self.root))
        self.assertEqual(self.init(), 10)
        self.assertEqual(git("rev-parse", "HEAD", cwd=str(self.root)), head)

    def test_live_round_trip_through_bare_remote_without_force(self):
        self.assertEqual(self.init(), 0)
        root = str(self.root)
        main_before = git("rev-parse", "refs/heads/main", cwd=str(self.bare))
        # Ops 模擬：一次修改一個 commit，ff 推到 refs/heads/live（不加 +、不推 main）
        (self.root / COURSE / "課程.md").write_text("正式環境改第二版\n", "utf-8")
        git("add", "-A", cwd=root)
        git("-c", "user.name=ops", "-c", "user.email=ops@x", "commit", "-qm", "live edit", cwd=root)
        git("push", "-q", str(self.bare), "refs/heads/live:refs/heads/live", cwd=root)
        self.assertEqual(git("rev-parse", "refs/heads/main", cwd=str(self.bare)), main_before)
        # 開發端收回
        dev2 = self.base / "dev2"
        git("clone", "-q", str(self.bare), str(dev2))
        git("fetch", "-q", "origin", "live", cwd=str(dev2))
        git("-c", "user.name=d", "-c", "user.email=d@x", "merge", "-q", "--no-edit", "origin/live", cwd=str(dev2))
        self.assertEqual((dev2 / COURSE / "課程.md").read_text("utf-8"), "正式環境改第二版\n")
        # 遠端 live 被別處改動 → 正式根再推必須被拒（非 fast-forward），本地 commit 保留
        (dev2 / "other.md").write_text("x", "utf-8")
        git("add", "-A", cwd=str(dev2))
        git("-c", "user.name=d", "-c", "user.email=d@x", "commit", "-qm", "dev pushes live", cwd=str(dev2))
        git("push", "-q", "origin", "HEAD:refs/heads/live", cwd=str(dev2))
        (self.root / COURSE / "課程.md").write_text("第三版\n", "utf-8")
        git("add", "-A", cwd=root)
        git("-c", "user.name=ops", "-c", "user.email=ops@x", "commit", "-qm", "live edit 2", cwd=root)
        local = git("rev-parse", "HEAD", cwd=root)
        p = subprocess.run(["git", "push", str(self.bare), "refs/heads/live:refs/heads/live"], cwd=root,
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        self.assertNotEqual(p.returncode, 0)
        self.assertIn(b"rejected", p.stderr)
        self.assertEqual(git("rev-parse", "HEAD", cwd=root), local)
        # 回收：fetch 後 ff-only 失敗＝分歧，需人工 merge（不 force）；merge 後可 ff 推出
        git("fetch", "-q", str(self.bare), "refs/heads/live:refs/remotes/remote/live", cwd=root)
        ff = subprocess.run(["git", "merge", "--ff-only", "remote/live"], cwd=root, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        self.assertNotEqual(ff.returncode, 0)
        git("-c", "user.name=ops", "-c", "user.email=ops@x", "merge", "-q", "--no-edit", "remote/live", cwd=root)
        git("push", "-q", str(self.bare), "refs/heads/live:refs/heads/live", cwd=root)
        self.assertEqual(git("rev-parse", "refs/heads/live", cwd=str(self.bare)), git("rev-parse", "HEAD", cwd=root))


if __name__ == "__main__":
    unittest.main()
