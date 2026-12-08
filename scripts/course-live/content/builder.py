"""JC-120 課程正式內容的受管建置（只用 Python 標準函式庫）。

由 live-edit/adapter.py 載入；adapter 與本檔都安裝在內容根之外、連接器不可寫的位置。
每次建置：
  1. 在內容根之外建立新的隔離暫存目錄（sandbox），一個目標一個 sandbox。
  2. 程式（.mjs/.js/.cjs 等）、凍結研究輸入只從受信安裝樹複製；受管工具（PDF、QR、連結政策）也複製進 sandbox。
  3. 內容只從內容根複製「該目標核准的輸入清單」；私人講稿與備課檔永不進 sandbox；不跟隨 symlink、不取隱藏檔。
     複製前後讀內容根 HEAD，期間有新 commit 就重來；複製的檔與該 commit 的 tree 逐檔比對，記在收據。
  4. 資料檔裡的檔案路徑先驗證只指向核准目錄。
  5. 以 macOS sandbox-exec 執行固定 node 產生器：斷網，只能讀 sandbox、node、node_modules、Chromium，
     只能寫 sandbox。沒有 sandbox-exec 時拒絕建置（除非安裝設定明寫 allow_unconfined）。
  6. 公開／講者 HTML 成品依 public-links.json 改成新站網址並自檢；QR 圖先換成新站網址；PDF 連結逐一檢查。
  7. 全部成功才把具名產物換進 <內容根>/live-build/<target>/；失敗保留上一版。
     連接器讀得到的 log 只有固定診斷代碼；原始輸出只寫到內容根外的 scratch/logs（0600）。
內容根裡的程式、package.json scripts、git 設定都不會被執行或載入。
"""

import errno
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import links  # noqa: E402

COURSE_REL = Path("lecture") / "新手投資講座"
OUTPUT_DIR = "live-build"
LOG_DIR = "_logs"
TOOLS = "_tools"

CONTENT_SUFFIXES = {
    ".json", ".md", ".html", ".htm", ".css", ".svg", ".png", ".jpg", ".jpeg",
    ".webp", ".gif", ".txt", ".csv", ".pdf", ".woff", ".woff2", ".ttf", ".otf", ".ico",
}
SKIP_COURSE_DIRS = {"完整備課網站驗收", "industry-map", "industry-map-rotation", "archive", "node_modules"}
# 私人講稿、備課與收據：任何目標都不帶進 sandbox。
PRIVATE_INPUTS = ["奎叔完整備課-*.html", "presenter-sync/notes-private.json", "完整備課網站驗收/**", "archive/**"]
ROOT_TREES = ("frozen-inputs",)
ROOT_LINKS = ("stock-reports", "podcast")
ROOT_FILES = ("package.json",)
RECEIPT_DIR = "完整備課網站驗收"
MATERIALS = "/invest-class/materials/"
PRESENTER = "/invest-class/presenter-sync/"

DECK_929_STEPS = [
    ("build-classroom-929.mjs", ["--write"]),
    ("build-classroom-929-route.mjs", ["--write"]),
    ("presenter-sync/build-deck.mjs", []),
]
DECK_929_INPUTS = [
    "分享教材/classroom.html", "分享教材/classroom-929.html", "分享教材/classroom-929-route.html",
    "分享教材/market-observer-929.html", "assets/factor-event-study/**", "assets/market-charts/**",
    "assets/industry-ink/**", "assets/after-class-929-qr.png", "assets/course-hub-929-qr.png",
    "stock-game-929/scenario.json", "stock-game-929/live-mode/join-qr.png", "stock-game-929/v2-mode/join-qr.png",
    "stock-game-929/v2-mode/ohlc-2615-v2.json", "stock-game-929/v2-mode/scenario-v2.json",
]
EVENT_STUDY = ("assets/factor-event-study/event-study-results-929.json", "assets/factor-event-study")
# 公開目標不帶私人教案：教案由 materials-public.mjs 在記憶體裡由 rounds.json 重產，從不落地。
MATERIALS_PUBLIC_INPUTS = [
    "課堂主稿.json", "research-model-manifest.json", "game-live/rounds.json", "game-live/projection.html",
    "game-live/controller.html", "assets/pen-game-resources.json", "assets/industry-ink/**",
]
MATERIALS_920_INPUTS = MATERIALS_PUBLIC_INPUTS + ["一支筆市場遊戲-15分鐘教案.md"]
MATERIALS_920_STEPS = [
    ("sync-current-prep-game.mjs", ["--write"]),
    ("build-course-materials.mjs", ["--require-figures", "--out", "{out}"]),
]

# 具名目標。客戶端只能選 ID；輸入、步驟、參數、產物、連結檢查都寫死在這裡。
# 產物：(sandbox 路徑樣板, 成品檔名, audience, 站內位置或 None)。站內位置有值的 HTML 會做連結正規化與自檢。
# audience：public＝公開候選（實際公開由 publish 的受信清單決定）；presenter＝講者／主持登入；
#           private＝私人，絕不公開；internal＝中間檔或未核准公開的頁。
TARGETS = {
    "materials-920": {
        "title": "9/20 主稿 課堂主稿.json＋一支筆 rounds.json → 課堂投影、課後講義、一支筆投影（公開版）",
        "sources": ["課堂主稿.json", "game-live/rounds.json", "game-live/projection.html", "game-live/controller.html"],
        "inputs": MATERIALS_PUBLIC_INPUTS,
        "student_inputs": True,
        "steps": [("tool:materials-public.mjs", ["{course}", "{out}"])],
        "artifacts": [
            ("{out}/classroom.html", "classroom.html", "public", MATERIALS),
            ("{out}/after-class.html", "after-class.html", "public", MATERIALS),
            ("{out}/pen-market-game.html", "pen-market-game.html", "public", MATERIALS),
            # 主持控制台不在 Ops 對外路由（主持控制及 action 不開放）：只留內部，公開頁也不連它。
            ("{out}/pen-game-control.html", "pen-game-control.html", "internal", MATERIALS),
            ("{out}/source-manifest.json", "source-manifest.json", "internal", None),
        ],
    },
    "prep-920": {
        "title": "9/20 私人備課：課堂主稿.json＋rounds.json → 私人備課頁、一支筆教案（私人，不公開）",
        "sources": ["課堂主稿.json", "game-live/rounds.json"],
        "inputs": MATERIALS_920_INPUTS,
        "steps": MATERIALS_920_STEPS,
        "artifacts": [
            ("{out}/private.html", "private.html", "private", None),
            ("{course}/一支筆市場遊戲-15分鐘教案.md", "一支筆市場遊戲-15分鐘教案.md", "private", None),
        ],
    },
    "deck-929": {
        "title": "9/29 現場簡報：classroom.html（70 頁母版底稿）→ classroom-929 → 44 頁現場版 → 講者連動版",
        "sources": ["分享教材/classroom.html", "stock-game-929/scenario.json", EVENT_STUDY[0]],
        "inputs": DECK_929_INPUTS,
        "refs": [EVENT_STUDY],
        "qr": True,
        "steps": DECK_929_STEPS,
        "artifacts": [
            ("{course}/分享教材/classroom-929-route.html", "classroom-929-route.html", "internal", MATERIALS),
            ("{course}/presenter-sync/deck.html", "presenter-deck.html", "presenter", MATERIALS),
            ("{course}/分享教材/classroom-929.html", "classroom-929.html", "internal", None),
            ("{course}/9月29日-現場簡報頁碼對照.md", "9月29日-現場簡報頁碼對照.md", "private", None),
        ],
    },
    "factor-929": {
        "title": "9/29 四因子 20 例：assets/factor-event-study/*.json → factor-929.html（尚未列入公開清單）",
        "sources": [EVENT_STUDY[0]],
        "inputs": ["assets/factor-event-study/**"],
        "refs": [EVENT_STUDY],
        "steps": [("build-factor-929.mjs", ["--write"])],
        "artifacts": [("{course}/分享教材/factor-929.html", "factor-929.html", "internal", None)],
    },
    "student-pages": {
        "title": "學員頁：估值三把尺_九堂互動課.html → valuation-ai-ccl.html，並重建 course-hub.html",
        "sources": ["估值三把尺_九堂互動課.html", "current-materials-manifest.json", "分享教材/after-class.html"],
        "inputs": ["估值三把尺_九堂互動課.html", "current-materials-manifest.json", "stock-game-929/scenario.json", "分享教材/*.html"],
        "steps": [("build-course-hub.mjs", ["--write"])],
        "artifacts": [
            ("{course}/分享教材/valuation-ai-ccl.html", "valuation-ai-ccl.html", "public", MATERIALS),
            ("{course}/分享教材/course-hub.html", "course-hub.html", "public", MATERIALS),
        ],
    },
    "deck-929-pdf": {
        "title": "9/29 現場簡報 PDF（先跑 deck-929 的同一串產生器與連結檢查，再每頁 16:9 出 PDF）",
        "sources": ["分享教材/classroom.html"],
        "inputs": DECK_929_INPUTS + ["分享教材/assets/**"],
        "refs": [EVENT_STUDY],
        "qr": True,
        "steps": DECK_929_STEPS,
        "normalize": [("{course}/分享教材/classroom-929-route.html", MATERIALS)],
        "pdf": ("deck", "{course}/分享教材/classroom-929-route.html", "classroom-929-route.pdf", MATERIALS),
        "artifacts": [("{out}/classroom-929-route.pdf", "classroom-929-route.pdf", "internal", None)],
    },
    "student-pdf": {
        "title": "學員教材 PDF：估值三把尺_九堂互動課.html → A4",
        "sources": ["估值三把尺_九堂互動課.html"],
        "inputs": ["估值三把尺_九堂互動課.html"],
        "steps": [],
        "normalize": [("{course}/估值三把尺_九堂互動課.html", MATERIALS)],
        "pdf": ("a4", "{course}/估值三把尺_九堂互動課.html", "valuation-ai-ccl.pdf", MATERIALS),
        "artifacts": [("{out}/valuation-ai-ccl.pdf", "valuation-ai-ccl.pdf", "public", None)],
    },
    "enrollment-pdf": {
        "title": "招生簡章 PDF：新手投資講座-招生簡章-PDF版.html → A4（沿用頁面 @page）",
        "sources": ["新手投資講座-招生簡章-PDF版.html"],
        "inputs": ["新手投資講座-招生簡章-PDF版.html", "assets/*.png", "assets/*.jpg", "assets/*.jpeg", "assets/*.webp"],
        "steps": [],
        "normalize": [("{course}/新手投資講座-招生簡章-PDF版.html", MATERIALS)],
        "pdf": ("css", "{course}/新手投資講座-招生簡章-PDF版.html", "新手投資講座-招生簡章.pdf", MATERIALS),
        "artifacts": [("{out}/新手投資講座-招生簡章.pdf", "新手投資講座-招生簡章.pdf", "public", None)],
    },
}

# 作業系統執行時（dyld、CoreText、Chromium）需要讀的系統位置；都不是使用者或內容資料。
SYSTEM_READ = ("/System", "/usr", "/bin", "/sbin", "/Library/Fonts", "/Library/Preferences", "/private/etc",
               "/private/var/db/timezone", "/private/var/db/dyld", "/private/var/folders", "/dev")
STEP_TIMEOUT = 600
LOCK_WAIT = 300
SNAPSHOT_TRIES = 3


class BuildError(Exception):
    def __init__(self, code, detail=None):
        super().__init__(code)
        self.code = code
        self.detail = detail or []


# ---------- 安裝樹設定 ----------

def install_root():
    return Path(__file__).resolve().parents[3]


DEFAULT_NODE = "/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node"
DEFAULT_SCRATCH = "/Volumes/JCV-Projects/runtime/live-edit/course-site/scratch"
DEFAULT_PLAYWRIGHT_BROWSERS = "/Volumes/JCV-Projects/cache/ms-playwright"


def runtime_config(root):
    """讀安裝樹內 live-edit/runtime.json（由 HA 安裝時寫入；內容根改不到）。"""
    cfg = {}
    p = root / "live-edit" / "runtime.json"
    if p.is_file():
        try:
            cfg = json.loads(p.read_text("utf-8"))
        except (OSError, ValueError):
            raise BuildError("bad_runtime_config")
    node = (
        cfg.get("node")
        or os.environ.get("LIVE_EDIT_NODE")
        or os.environ.get("JCV_LIVE_NODE")
        or (DEFAULT_NODE if os.access(DEFAULT_NODE, os.X_OK) else None)
        or shutil.which("node")
    )
    if not node or not os.path.isabs(node) or not os.access(node, os.X_OK):
        raise BuildError("node_missing")
    scratch = cfg.get("scratch") or os.environ.get("JCV_LIVE_SCRATCH") or DEFAULT_SCRATCH
    browsers = cfg.get("playwright_browsers") or os.environ.get("PLAYWRIGHT_BROWSERS_PATH") or DEFAULT_PLAYWRIGHT_BROWSERS
    return {"node": node, "scratch": scratch, "browsers": browsers, "installed_from": cfg.get("installed_from"),
            "allow_unconfined": cfg.get("allow_unconfined") is True}


# ---------- 內容根 ----------

def _inside(child, parent):
    try:
        child.relative_to(parent)
        return True
    except ValueError:
        return False


def validate_content_root(raw, trusted_root):
    if not isinstance(raw, str) or not raw or "\x00" in raw or not os.path.isabs(raw):
        raise BuildError("bad_content_root")
    given = Path(raw)
    if given.is_symlink() or not given.is_dir():
        raise BuildError("bad_content_root")
    root = given.resolve()
    if not (root / ".git").exists() or not (root / "LIVE-GUIDE.md").is_file():
        raise BuildError("bad_content_root")
    course = root / COURSE_REL
    for part in (root / "lecture", course):
        if part.is_symlink() or not part.is_dir():
            raise BuildError("bad_content_root")
    trusted = trusted_root.resolve()
    if _inside(root, trusted) or _inside(trusted, root):
        raise BuildError("unsafe_path")
    return root


def _git_dir(root):
    git = root / ".git"
    if git.is_file():
        m = re.match(r"gitdir:\s*(.+)", git.read_text("utf-8").strip())
        if not m:
            return None
        g = Path(m.group(1))
        return g if g.is_absolute() else (root / g).resolve()
    return git


def read_head(root):
    """直接讀 .git 檔案取得目前 commit，不執行 git。"""
    try:
        git = _git_dir(root)
        if git is None:
            return None, None
        head = (git / "HEAD").read_text("utf-8").strip()
        if not head.startswith("ref:"):
            return (head if re.fullmatch(r"[0-9a-f]{40}", head) else None), None
        ref = head[4:].strip()
        branch = ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref
        ref_file = git / ref
        if ref_file.is_file():
            sha = ref_file.read_text("utf-8").strip()
            return (sha if re.fullmatch(r"[0-9a-f]{40}", sha) else None), branch
        packed = git / "packed-refs"
        if packed.is_file():
            for line in packed.read_text("utf-8").splitlines():
                parts = line.split()
                if len(parts) == 2 and parts[1] == ref and re.fullmatch(r"[0-9a-f]{40}", parts[0]):
                    return parts[0], branch
        return None, branch
    except OSError:
        return None, None


def commit_blobs(root, commit):
    """固定的唯讀 git 指令：列出 commit 在課程目錄的 blob。關掉 hooks／fsmonitor，不跑 filter。"""
    if not commit:
        return None
    env = {"PATH": "/usr/bin:/bin:/opt/homebrew/bin", "GIT_CONFIG_NOSYSTEM": "1", "HOME": "/nonexistent",
           "GIT_TERMINAL_PROMPT": "0", "LC_ALL": "C"}
    try:
        p = subprocess.run(["git", "-c", "core.fsmonitor=", "-c", "core.hooksPath=/dev/null", "-c", "core.quotePath=false",
                            "ls-tree", "-r", "-z", "--full-tree", commit, "--", str(COURSE_REL)],
                           cwd=str(root), env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                           stderr=subprocess.DEVNULL, timeout=60)
    except (OSError, subprocess.TimeoutExpired):
        return None
    if p.returncode:
        return None
    out = {}
    prefix = str(COURSE_REL) + "/"
    for rec in p.stdout.split(b"\0"):
        if not rec:
            continue
        meta, _, name = rec.partition(b"\t")
        parts = meta.split()
        # 只收一般檔（100644／100755）；symlink（120000）不會被複製，也不算預期輸入。
        if len(parts) == 3 and parts[1] == b"blob" and parts[0] in (b"100644", b"100755"):
            n = name.decode("utf-8", "replace")
            if n.startswith(prefix):
                out[n[len(prefix):]] = parts[2].decode()
    return out


# ---------- sandbox ----------

def _walk(base, skip_top=True):
    """逐檔列出 base 底下的一般檔案（相對路徑）；不跟隨 symlink，略過隱藏項目。回傳 (檔案清單, 略過的 symlink 數)。"""
    files, skipped = [], 0
    for dirpath, dirnames, filenames in os.walk(base, followlinks=False):
        rel_dir = Path(dirpath).relative_to(base)
        keep = []
        for d in dirnames:
            full = Path(dirpath) / d
            if d.startswith(".") or d == "node_modules" or (skip_top and rel_dir == Path(".") and d in SKIP_COURSE_DIRS):
                continue
            if full.is_symlink():
                skipped += 1
                continue
            keep.append(d)
        dirnames[:] = sorted(keep)
        for f in sorted(filenames):
            full = Path(dirpath) / f
            if f.startswith("."):
                continue
            if full.is_symlink():
                skipped += 1
                continue
            if full.is_file():
                files.append(rel_dir / f)
    return files, skipped


def _is_content(rel):
    return rel.suffix.lower() in CONTENT_SUFFIXES


_PATTERN_CACHE = {}


def _glob_re(pattern):
    """`*` 不跨資料夾，`**` 跨資料夾。"""
    if pattern not in _PATTERN_CACHE:
        out, i = "", 0
        while i < len(pattern):
            if pattern.startswith("**", i):
                out += ".*"
                i += 2
            elif pattern[i] == "*":
                out += "[^/]*"
                i += 1
            elif pattern[i] == "?":
                out += "[^/]"
                i += 1
            else:
                out += re.escape(pattern[i])
                i += 1
        _PATTERN_CACHE[pattern] = re.compile(out + r"\Z")
    return _PATTERN_CACHE[pattern]


def _match(rel, patterns):
    s = rel.as_posix()
    return any(_glob_re(p).match(s) for p in patterns)


def _blob_sha1(data):
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def copy_code(trusted, sandbox):
    sb_course = sandbox / COURSE_REL
    sb_course.mkdir(parents=True)
    files, _ = _walk(trusted / COURSE_REL)
    for rel in files:
        if not _is_content(rel):
            dst = sb_course / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(trusted / COURSE_REL / rel, dst)
    for name in ROOT_FILES:
        if (trusted / name).is_file():
            shutil.copyfile(trusted / name, sandbox / name)
    for name in ROOT_TREES:
        if (trusted / name).is_dir():
            shutil.copytree(trusted / name, sandbox / name, symlinks=True)
    for name in ROOT_LINKS:
        link = trusted / name
        if link.is_symlink():
            target = os.readlink(link)
            if os.path.isabs(target) or ".." in Path(target).parts:
                raise BuildError("bad_install")
            os.symlink(target, sandbox / name)
    receipts = trusted / COURSE_REL / RECEIPT_DIR
    if receipts.is_dir() and not receipts.is_symlink():
        for research in sorted(receipts.glob("*/research")):
            if research.is_symlink() or not research.is_dir():
                continue
            rfiles, _ = _walk(research, skip_top=False)
            for rel in rfiles:
                if rel.suffix.lower() == ".json":
                    dst = sb_course / research.relative_to(trusted / COURSE_REL) / rel
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copyfile(research / rel, dst)
    if (trusted / "node_modules").is_dir():
        os.symlink((trusted / "node_modules").resolve(), sandbox / "node_modules")
    tools = sandbox / TOOLS
    tools.mkdir()
    here = Path(__file__).resolve().parent
    for name in ("render-pdf.mjs", "qr-png.mjs", "public-links.json", "materials-public.mjs", "public-hooks.mjs"):
        shutil.copyfile(here / name, tools / name)


# ---------- 公開建置的學員版輸入 ----------
SPEAKER_CUE = re.compile(r'<aside class="speaker-cue">[\s\S]*?</aside>')
LESSON_TOP = {"title", "asOf", "updated", "timing", "sections", "extensions", "qa", "sources", "handoff",
              "calculators", "asOfNote", "candidateAuthority", "storyVersion"}
LESSON_SECTION = {"answer", "figure", "figures", "html", "id", "lead", "minutes", "publicStageHtml", "question",
                  "readingDiagramSlides", "reviewSlide", "slide", "sources", "time", "title"}
LESSON_EXTENSION = {"audience", "figure", "html", "id", "lead", "publicSummary", "rulerAuthority", "sources", "title"}
STAGE_PLACEHOLDER = "<p>（講者口條不在公開建置）</p>"


def _strip_cues(v):
    return SPEAKER_CUE.sub("", v) if isinstance(v, str) else v


def student_lesson(data):
    """課堂主稿.json 的學員版：只留公開頁會用到的欄位（白名單）。
    講者口條 stageHtml 換成固定佔位字（產生器只檢查它存在且不等於學員摘要，公開頁用 publicStageHtml）；
    coach、私人延伸、speaker-cue、updated 的私人後半段都拿掉。私欄缺少或型別不對都不影響。"""
    if not isinstance(data, dict):
        raise BuildError("bad_input_json", ["json:課堂主稿.json"])
    out = {k: v for k, v in data.items() if k in LESSON_TOP}
    if isinstance(out.get("updated"), str):
        out["updated"] = out["updated"].split("｜")[0]
    sections = []
    for s in data.get("sections") or []:
        if not isinstance(s, dict):
            continue
        t = {k: _strip_cues(v) for k, v in s.items() if k in LESSON_SECTION}
        if "stageHtml" in s:
            t["stageHtml"] = STAGE_PLACEHOLDER
        sections.append(t)
    out["sections"] = sections
    out["extensions"] = [{k: _strip_cues(v) for k, v in x.items() if k in LESSON_EXTENSION}
                         for x in (data.get("extensions") or [])
                         if isinstance(x, dict) and x.get("audience") != "private" and x.get("private") is not True]
    return out


def student_pen_resources(data):
    """一支筆主持資源只給私人備課頁用；學員版只留來源與版本。"""
    d = data if isinstance(data, dict) else {}
    return {"source": d.get("source") if isinstance(d.get("source"), str) else "",
            "version": d.get("version") if isinstance(d.get("version"), str) else "",
            "game": "", "projection": "", "projectionJS": ""}


STUDENT_VARIANTS = {"課堂主稿.json": student_lesson, "assets/pen-game-resources.json": student_pen_resources}


def _student_bytes(rel, data):
    try:
        parsed = json.loads(data.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        raise BuildError("bad_input_json", ["json:" + rel])
    return (json.dumps(STUDENT_VARIANTS[rel](parsed), ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def copy_inputs(content_root, sandbox, patterns, student=False):
    """只複製核准輸入；回傳 ({相對路徑: (sha256, git blob)}, 略過的 symlink 數)。
    student=True（公開目標）時，課堂主稿.json 與 pen-game-resources.json 只寫學員版進暫存區；
    收據的 hash 仍記內容根原檔，才能和 commit 比對。"""
    src_course = content_root / COURSE_REL
    files, skipped = _walk(src_course)
    copied = {}
    for rel in files:
        if not _is_content(rel) or not _match(rel, patterns) or _match(rel, PRIVATE_INPUTS):
            continue
        data = (src_course / rel).read_bytes()
        dst = sandbox / COURSE_REL / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        dst.write_bytes(_student_bytes(rel.as_posix(), data) if student and rel.as_posix() in STUDENT_VARIANTS else data)
        copied[rel.as_posix()] = (hashlib.sha256(data).hexdigest(), _blob_sha1(data))
    return copied, skipped


def _current_inputs(content_root, patterns):
    """內容根此刻符合輸入清單的檔案與 sha256（不複製）。"""
    src_course = content_root / COURSE_REL
    files, _ = _walk(src_course)
    out = {}
    for rel in files:
        if _is_content(rel) and _match(rel, patterns) and not _match(rel, PRIVATE_INPUTS):
            out[rel.as_posix()] = hashlib.sha256((src_course / rel).read_bytes()).hexdigest()
    return out


def snapshot(content_root, sandbox, patterns, student=False):
    """複製內容並綁定同一個 commit。
    複製前後 HEAD 不同、或複製完再讀一次內容根發現檔案集合或內容變了，就整份重來；三次都不穩回 source_changed。"""
    for _ in range(SNAPSHOT_TRIES):
        before = read_head(content_root)
        target_dir = sandbox / COURSE_REL
        for rel in list(_walk(target_dir)[0]):
            if _is_content(rel):
                (target_dir / rel).unlink()
        copied, skipped = copy_inputs(content_root, sandbox, patterns, student)
        after = read_head(content_root)
        stable = before == after and _current_inputs(content_root, patterns) == {r: h for r, (h, _) in copied.items()}
        if stable:
            return before, copied, skipped
        time.sleep(0.5)
    raise BuildError("source_changed")


def compare_with_commit(content_root, commit, patterns, copied):
    """拿完整的預期輸入集合（該 commit tree 裡符合清單的一般檔）比對實際複製的檔：缺少、多出、內容不同都算不相符。"""
    blobs = commit_blobs(content_root, commit)
    if blobs is None:
        return None
    expected = {r: b for r, b in blobs.items()
                if _is_content(Path(r)) and _match(Path(r), patterns) and not _match(Path(r), PRIVATE_INPUTS)}
    missing = sorted(set(expected) - set(copied))
    extra = sorted(set(copied) - set(expected))
    changed = sorted(r for r in set(expected) & set(copied) if expected[r] != copied[r][1])
    return {"matches": not (missing or extra or changed), "missing_inputs": missing,
            "untracked_inputs": extra, "changed_inputs": changed, "expected_count": len(expected)}


def validate_refs(sandbox, refs):
    """資料檔內的 path 欄位只能指向同一核准目錄內、已帶進 sandbox 的檔案。"""
    course = (sandbox / COURSE_REL).resolve()
    for data_rel, base_rel in refs:
        base = (course / base_rel).resolve()
        try:
            data = json.loads((course / data_rel).read_text("utf-8"))
        except (OSError, ValueError):
            raise BuildError("bad_input_json", ["json:" + data_rel])
        bad = []

        def walk(o):
            if isinstance(o, dict):
                for k, v in o.items():
                    if k in ("path", "source_receipt") and isinstance(v, str):
                        p = Path(v)
                        ok = (not p.is_absolute() and ".." not in p.parts and "\\" not in v
                              and _inside((base / p).resolve(), base))
                        if not ok:
                            bad.append(k)
                    else:
                        walk(v)
            elif isinstance(o, list):
                for v in o:
                    walk(v)
        walk(data)
        if bad:
            raise BuildError("unsafe_input_reference", ["ref:" + data_rel])


def sandbox_profile(sandbox, cfg, trusted):
    def q(p):
        return '"%s"' % str(p).replace("\\", "\\\\").replace('"', '\\"')
    node_prefix = Path(os.path.realpath(cfg["node"])).parents[1]
    allow_read = [sandbox, node_prefix, Path(cfg["browsers"]).resolve()]
    # 使用者安裝的字型（例如 Noto Sans TC）：CoreText 會直接回這裡的檔案，不給讀 PDF 會缺中文字。
    fonts = Path.home() / "Library" / "Fonts"
    if fonts.is_dir():
        allow_read.append(fonts.resolve())
    nm = trusted / "node_modules"
    if nm.exists():
        allow_read.append(nm.resolve())
    # 預設不准讀；只開 sandbox、執行依賴（node、node_modules、Chromium、字型）與作業系統執行時需要的系統目錄。
    allow_read += [Path(p) for p in SYSTEM_READ]
    return (
        "(version 1)\n(allow default)\n"
        "(deny network-outbound (remote ip))\n"
        "(deny network-inbound (local ip))\n"
        "(deny file-read*)\n"
        '(allow file-read* (literal "/") %s)\n'
        "(allow file-read-metadata)\n"
        '(deny file-write* (require-not (require-any (subpath %s) (subpath "/dev") (subpath "/private/var/folders"))))\n'
        % (" ".join("(subpath %s)" % q(p) for p in allow_read), q(sandbox))
    )


def _command(argv, sandbox, cfg, trusted):
    exe = "/usr/bin/sandbox-exec"
    if sys.platform == "darwin" and os.path.exists(exe):
        prof = sandbox / "offline.sb"
        prof.write_text(sandbox_profile(sandbox, cfg, trusted), "utf-8")
        return [exe, "-f", str(prof)] + argv, True
    if cfg.get("allow_unconfined"):
        return argv, False
    raise BuildError("sandbox_unavailable")


DIAG = [
    ("read_denied", re.compile(rb"EPERM|Operation not permitted")),
    ("missing_input", re.compile(rb"ENOENT")),
    ("json_syntax", re.compile(rb"SyntaxError")),
    ("assertion_failed", re.compile(rb"AssertionError|ERR_ASSERTION")),
    ("figure_missing", re.compile(rb"--require-figures")),
    ("network_blocked", re.compile(rb"ECONNREFUSED|EHOSTUNREACH|ENETUNREACH")),
]


def classify_output(raw):
    codes = [code for code, pat in DIAG if pat.search(raw)]
    return codes or ["unclassified"]


class Logs:
    """connector：固定診斷（寫進內容根）；raw：原始輸出（只寫內容根外 scratch/logs）。"""

    def __init__(self):
        self.connector = []
        self.raw = bytearray()

    def step(self, label, rc, raw, confined):
        self.raw += ("$ %s\n" % label).encode("utf-8") + raw + ("\nexit %d\n" % rc).encode()
        line = "step %s: %s%s" % (label, "ok" if rc == 0 else "exit %d" % rc, " [offline sandbox]" if confined else "")
        if rc:
            line += " diagnosis=" + ",".join(classify_output(raw))
        self.connector.append(line)

    def note(self, line):
        self.connector.append(line)


def run_step(argv, sandbox, env, logs, label, cfg, trusted):
    cmd, confined = _command(argv, sandbox, cfg, trusted)
    try:
        proc = subprocess.run(cmd, cwd=str(sandbox), env=env, stdin=subprocess.DEVNULL,
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=STEP_TIMEOUT)
    except subprocess.TimeoutExpired:
        logs.step(label, 124, b"timeout", confined)
        raise BuildError("build_timeout")
    out = proc.stdout.replace(str(sandbox).encode("utf-8"), b"<sandbox>")
    logs.step(label, proc.returncode, b"\n".join(out.splitlines()[-200:]), confined)
    return proc.returncode


def _fmt(s, sandbox, out):
    return s.replace("{course}", str(sandbox / COURSE_REL)).replace("{out}", str(out))


def _sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def check_pdf(path, report, policy):
    data = Path(path).read_bytes()
    pages = len(re.findall(rb"/Type\s*/Page(?![a-zA-Z])", data))
    if not data.startswith(b"%PDF-") or b"%%EOF" not in data[-1024:] or pages < 1:
        raise BuildError("pdf_invalid", ["pdf_structure"])
    if report.get("pages") != pages or report.get("problems"):
        raise BuildError("pdf_invalid", ["pdf_render_check"])
    bad = links.check_pdf_links(links.pdf_uris(data), policy)
    if bad:
        raise BuildError("pdf_link_check_failed", sorted({"pdf_link:" + b.split(":", 1)[0] for b in bad}))
    return pages


def normalize_artifact(path, base_path, policy):
    text = Path(path).read_text("utf-8")
    new, stats = links.normalize_html(text, policy, base_path)
    if stats["bad_src"]:
        raise BuildError("public_link_check_failed", ["unpublished_src:%d" % len(stats["bad_src"])])
    problems = links.check_html(new, policy, base_path)
    if problems:
        # 只回問題類型（固定代碼），不把成品裡的路徑或網址片段寫進連接器讀得到的 log。
        raise BuildError("public_link_check_failed", sorted({p.split(":", 1)[0] for p in problems}))
    if new != text:
        Path(path).write_text(new, "utf-8")
    return {k: v for k, v in stats.items() if k != "bad_src"}


# ---------- 鎖與輸出 ----------

class Lock:
    def __init__(self, path):
        self.path = path
        self.fd = None

    def __enter__(self):
        import fcntl
        self.fd = os.open(str(self.path), os.O_RDWR | os.O_CREAT, 0o600)
        deadline = time.time() + LOCK_WAIT
        while True:
            try:
                fcntl.flock(self.fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return self
            except OSError as e:
                if e.errno not in (errno.EAGAIN, errno.EACCES) or time.time() > deadline:
                    os.close(self.fd)
                    raise BuildError("busy")
                time.sleep(1)

    def __exit__(self, *exc):
        os.close(self.fd)


def _safe_dir(path, root):
    cur = root
    for part in path.relative_to(root).parts:
        cur = cur / part
        if cur.is_symlink() or (cur.exists() and not cur.is_dir()):
            raise BuildError("unsafe_path")
        if not cur.exists():
            cur.mkdir()
    return cur


def write_connector_log(content_root, target, lines):
    logs = _safe_dir(content_root / OUTPUT_DIR / LOG_DIR, content_root)
    p = logs / (target + ".log")
    if p.is_symlink():
        raise BuildError("unsafe_path")
    tmp = logs / (".%s.log.%d" % (target, os.getpid()))
    tmp.write_text("\n".join(lines) + "\n", "utf-8")
    os.replace(tmp, p)
    return "%s/%s/%s.log" % (OUTPUT_DIR, LOG_DIR, target)


def write_raw_log(scratch, target, data):
    d = scratch / "logs"
    d.mkdir(mode=0o700, exist_ok=True)
    p = d / (target + ".log")
    fd = os.open(str(p), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "wb") as f:
        f.write(bytes(data))


def publish_outputs(content_root, target, files, receipt):
    base = _safe_dir(content_root / OUTPUT_DIR, content_root)
    final = base / target
    if final.is_symlink() or (final.exists() and not final.is_dir()):
        raise BuildError("unsafe_path")
    staging = Path(tempfile.mkdtemp(prefix=".%s.staging-" % target, dir=str(base)))
    old = None
    try:
        for src, name in files:
            shutil.copyfile(src, staging / name)
        (staging / "build-receipt.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n", "utf-8")
        os.chmod(staging, 0o755)
        if final.exists():
            old = base / (".%s.old-%d" % (target, os.getpid()))
            os.rename(final, old)
        os.rename(staging, final)
    except BaseException:
        if old is not None and old.exists() and not final.exists():
            os.rename(old, final)
        shutil.rmtree(staging, ignore_errors=True)
        raise
    if old is not None:
        shutil.rmtree(old, ignore_errors=True)
    return ["%s/%s/%s" % (OUTPUT_DIR, target, name) for _, name in files] + ["%s/%s/build-receipt.json" % (OUTPUT_DIR, target)]


# ---------- 入口 ----------

def build(target, content_root_raw):
    """回傳 (exit_code, result_dict)。不丟例外到呼叫端。"""
    if not isinstance(target, str) or target not in TARGETS:
        return 2, {"ok": False, "error": "unknown_target"}
    spec = TARGETS[target]
    trusted = install_root()
    content_root = None
    scratch = None
    logs = Logs()
    try:
        content_root = validate_content_root(content_root_raw, trusted)
        cfg = runtime_config(trusted)
        scratch = Path(cfg["scratch"])
        scratch.mkdir(parents=True, exist_ok=True)
        scratch = scratch.resolve()
        if _inside(scratch, content_root) or _inside(content_root, scratch):
            raise BuildError("unsafe_path")
        missing = [s for s in spec["sources"] if not (content_root / COURSE_REL / s).is_file()]
        if missing:
            raise BuildError("missing_source", ["missing:" + m for m in missing])
        with Lock(scratch / "courses-build.lock"):
            return _build_locked(target, spec, trusted, content_root, cfg, scratch, logs)
    except BuildError as e:
        result = {"ok": False, "error": e.code}
        if content_root is not None:
            try:
                lines = logs.connector + ["error %s" % e.code] + ["detail %s" % d for d in e.detail]
                result["log"] = write_connector_log(content_root, target, lines)
            except (BuildError, OSError):
                pass
        if scratch is not None and logs.raw:
            try:
                write_raw_log(scratch, target, logs.raw)
            except OSError:
                pass
        return 3, result
    except Exception:  # noqa: BLE001 — 不回 traceback
        return 3, {"ok": False, "error": "internal_error"}


def _build_locked(target, spec, trusted, content_root, cfg, scratch, logs):
    policy = links.load_policy()
    sandbox = Path(tempfile.mkdtemp(prefix="build-%s-" % target, dir=str(scratch))).resolve()
    try:
        _command(["true"], sandbox, cfg, trusted)  # 沒有隔離就在動手前拒絕
        copy_code(trusted, sandbox)
        (head, branch), copied, skipped = snapshot(content_root, sandbox, spec["inputs"], bool(spec.get("student_inputs")))
        validate_refs(sandbox, spec.get("refs", []))
        out = sandbox / "out"
        out.mkdir()
        (sandbox / "home").mkdir()
        (sandbox / "tmp").mkdir()
        env = {
            "PATH": os.path.dirname(cfg["node"]) + ":/usr/bin:/bin",
            "HOME": str(sandbox / "home"),
            "TMPDIR": str(sandbox / "tmp"),
            "LANG": "en_US.UTF-8",
            "PLAYWRIGHT_BROWSERS_PATH": cfg["browsers"],
            "NODE_OPTIONS": "",
        }
        for src_t, *_ in spec["artifacts"]:
            Path(_fmt(src_t, sandbox, out)).parent.mkdir(parents=True, exist_ok=True)
        tools = sandbox / TOOLS
        qr_map = None
        if spec.get("qr"):
            qr_map = {rel: links.public_url(p, policy) for rel, p in policy["qr"].items()}
            mapping = sandbox / "qr-map.json"
            mapping.write_text(json.dumps(qr_map), "utf-8")
            rc = run_step([cfg["node"], str(tools / "qr-png.mjs"), str(sandbox / COURSE_REL), str(mapping)],
                          sandbox, env, logs, "qr-png", cfg, trusted)
            if rc:
                raise BuildError("build_step_failed")
        for script, args in spec["steps"]:
            exe = tools / script[5:] if script.startswith("tool:") else sandbox / COURSE_REL / script
            argv = [cfg["node"], str(exe)] + [_fmt(a, sandbox, out) for a in args]
            rc = run_step(argv, sandbox, env, logs, ("node %s %s" % (script, " ".join(args))).strip(), cfg, trusted)
            if rc != 0:
                raise BuildError("build_step_failed")
        link_report = {}
        for src_t, base_path in spec.get("normalize", []):
            link_report[Path(src_t).name] = normalize_artifact(_fmt(src_t, sandbox, out), base_path, policy)
        for src_t, name, audience, base_path in spec["artifacts"]:
            if base_path and name.endswith(".html"):
                link_report[name] = normalize_artifact(_fmt(src_t, sandbox, out), base_path, policy)
        pdf_report = None
        if spec.get("pdf"):
            kind, src, name, base_path = spec["pdf"]
            report_path = sandbox / "pdf-report.json"
            argv = [cfg["node"], str(tools / "render-pdf.mjs"), "--kind", kind, "--in", _fmt(src, sandbox, out),
                    "--out", str(out / name), "--report", str(report_path), "--allow-root", str(sandbox / COURSE_REL),
                    "--policy", str(tools / "public-links.json"), "--base-path", base_path]
            rc = run_step(argv, sandbox, env, logs, "render-pdf %s %s" % (kind, name), cfg, trusted)
            if report_path.is_file():
                pdf_report = json.loads(report_path.read_text("utf-8"))
                logs.note("pdf pages=%s problems=%d blocked_external=%d links=%d" % (
                    pdf_report.get("pages"), len(pdf_report.get("problems", [])),
                    len(pdf_report.get("blocked_external_requests", [])), pdf_report.get("pdf_link_count", 0)))
            if rc != 0 or pdf_report is None:
                raise BuildError("pdf_invalid", ["pdf_render_check"])
            check_pdf(out / name, pdf_report, policy)
        files, meta = [], []
        for src_t, name, audience, _ in spec["artifacts"]:
            src = Path(_fmt(src_t, sandbox, out))
            if src.is_symlink() or not src.is_file():
                raise BuildError("missing_artifact", ["artifact:" + name])
            files.append((src, name))
            meta.append({"path": "%s/%s/%s" % (OUTPUT_DIR, target, name), "audience": audience,
                         "bytes": src.stat().st_size, "sha256": _sha(src)})
        cmp_ = compare_with_commit(content_root, head, spec["inputs"], copied)
        fp = hashlib.sha256("".join("%s\0%s\n" % (r, h) for r, (h, _) in sorted(copied.items())).encode()).hexdigest()
        receipt = {
            "target": target,
            "title": spec["title"],
            "ok": True,
            "built_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "source_commit": head,
            "source_branch": branch,
            "source_matches_commit": cmp_["matches"] if cmp_ else None,
            "uncommitted_inputs": (cmp_["changed_inputs"] + cmp_["untracked_inputs"] + cmp_["missing_inputs"]) if cmp_ else None,
            "source_vs_commit": cmp_,
            "source_content_sha256": fp,
            "inputs": {"count": len(copied), "files": {r: h for r, (h, _) in sorted(copied.items())}},
            "note": "source_commit 與內容快照在同一次讀取綁定。source_matches_commit 只有在該 commit 應有的輸入全部到齊、沒有多出、內容逐檔相同時才是 true；source_vs_commit 分列缺少、多出（未追蹤）、內容不同的輸入。",
            "code_commit": cfg.get("installed_from"),
            "skipped_symlinks": skipped,
            "student_variant_inputs": sorted(r for r in copied if r in STUDENT_VARIANTS) if spec.get("student_inputs") else [],
            "qr": qr_map,
            "links": link_report,
            "artifacts": meta,
            "pdf": pdf_report,
        }
        rels = publish_outputs(content_root, target, files, receipt)
        logs.note("ok source_commit=%s matches_commit=%s" % (head, receipt["source_matches_commit"]))
        try:
            write_connector_log(content_root, target, logs.connector)
            write_raw_log(scratch, target, logs.raw)
        except (BuildError, OSError):
            pass
        return 0, {"ok": True, "artifacts": rels, "public_paths": [], "source_commit": head}
    finally:
        shutil.rmtree(sandbox, ignore_errors=True)


def describe_targets():
    return {k: {"title": v["title"], "artifacts": [{"path": "%s/%s/%s" % (OUTPUT_DIR, k, n), "audience": a} for _, n, a, _ in v["artifacts"]]}
            for k, v in TARGETS.items()}
