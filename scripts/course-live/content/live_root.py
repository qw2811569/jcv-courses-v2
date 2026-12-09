#!/usr/bin/env python3
"""JC-120：courses 正式內容根的初始化、驗證，以及受信 adapter 安裝（HA 執行；只用標準函式庫）。

  python3 live_root.py init    --source <repo 路徑或 URL> --commit <已審 SHA> --root /Volumes/JCV-Projects/runtime/live-edit/content/courses
  python3 live_root.py verify  --root /Volumes/JCV-Projects/runtime/live-edit/content/courses [--commit <基準 SHA>]
  python3 live_root.py install --source <repo> --commit <已審 SHA> --dest /Volumes/JCV-Projects/runtime/live-edit/course-adapters/courses [--node <node 絕對路徑>]
  python3 live_root.py prepare --source-dir <乾淨匯出> --release-dir <runtime_root>/releases/<sha> --sha <已審 SHA> [--node …]

init：從 source 完整 clone（保留真實歷史），在 commit 上開 live 分支，放 LIVE-GUIDE.md 並 commit。
      根已存在時絕不覆蓋：只回報狀態（ok／dirty／divergent／not_git…），exit 非零的情況不做任何寫入。
verify：只讀檢查（git 指令都加 -c core.fsmonitor= -c core.hooksPath=/dev/null）。
install：git archive 已審 SHA 的必要路徑到 <dest>/releases/<sha>，npm ci --ignore-scripts，
         寫 live-edit/runtime.json，再把 <dest>/current 換成新版；舊版保留可退回。
prepare：CD-2 拉取式 CD 用。從 cd_puller 匯出的乾淨原始碼複製與 install 相同的路徑，npm ci，寫 runtime.json；
         只建 release 目錄，不碰 current（切換由 cd-release.mjs activate 做）。
不 push、不改任何遠端、不碰開發 repo 的工作樹。輸出一行 JSON。
"""

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve()
# install 可用 `git show <SHA>:scripts/course-live/content/live_root.py | python3 - install ...` 執行，此時沒有所在 repo。
REPO = HERE.parents[3] if len(HERE.parents) > 3 else None
GUIDE_TEMPLATE = REPO / "live-edit" / "LIVE-GUIDE.md" if REPO else None
COURSE_REL = "lecture/新手投資講座"
EXCLUDE_LINE = "/live-build/"
GIT_SAFE = ["-c", "core.fsmonitor=", "-c", "core.hooksPath=/dev/null", "-c", "protocol.ext.allow=never"]
BOT = ["-c", "user.name=jcv-live-init", "-c", "user.email=jcv-live-init@localhost"]
INSTALL_PATHS = ["package.json", "package-lock.json", "live-edit", "scripts/course-live", "frozen-inputs",
                 "stock-reports", "podcast", COURSE_REL]
INSTALL_EXCLUDES = [COURSE_REL + "/" + d for d in ("完整備課網站驗收", "industry-map", "industry-map-rotation", "archive")]
# 產生器讀的 9/20 研究原始資料（只取 JSON），另外一包。
INSTALL_RESEARCH = ":(glob)" + COURSE_REL + "/完整備課網站驗收/*/research/**/*.json"
DEFAULT_NODE = "/Volumes/JCV-Projects/runtime/_toolchains/node-v24.13.1/bin/node"
DEFAULT_SCRATCH = "/Volumes/JCV-Projects/runtime/live-edit/course-site/scratch"
DEFAULT_PLAYWRIGHT_BROWSERS = "/Volumes/JCV-Projects/cache/ms-playwright"


def git(args, cwd=None, check=True):
    p = subprocess.run(["git"] + GIT_SAFE + args, cwd=cwd, stdin=subprocess.DEVNULL,
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if check and p.returncode:
        raise RuntimeError("git %s failed: %s" % (args[0], p.stderr.decode("utf-8", "replace").strip()[-300:]))
    return p.stdout.decode("utf-8", "replace").strip(), p.returncode


def out(code, **obj):
    obj.setdefault("ok", code == 0)
    print(json.dumps(obj, ensure_ascii=False))
    return code


def sha_ok(s):
    return bool(re.fullmatch(r"[0-9a-f]{40}", s or ""))


def inspect(root, commit=None):
    """回傳內容根狀態字典（只讀）。"""
    r = Path(root)
    if not r.exists():
        return {"state": "missing"}
    if r.is_symlink() or not r.is_dir():
        return {"state": "not_dir"}
    top, rc = git(["rev-parse", "--show-toplevel"], cwd=str(r), check=False)
    if rc or Path(top).resolve() != r.resolve():
        return {"state": "not_git" if any(r.iterdir()) else "empty"}
    head, _ = git(["rev-parse", "HEAD"], cwd=str(r), check=False)
    branch, _ = git(["symbolic-ref", "--quiet", "--short", "HEAD"], cwd=str(r), check=False)
    status, _ = git(["status", "--porcelain=v1", "--untracked-files=normal"], cwd=str(r))
    info = {
        "state": "ok",
        "head": head,
        "branch": branch or None,
        "dirty_entries": len([x for x in status.splitlines() if x.strip()]),
        "guide": (r / "LIVE-GUIDE.md").is_file(),
        "course_dir": (r / COURSE_REL).is_dir() and not (r / COURSE_REL).is_symlink(),
    }
    exclude = Path(git(["rev-parse", "--git-path", "info/exclude"], cwd=str(r))[0])
    exclude = exclude if exclude.is_absolute() else r / exclude
    info["live_build_ignored"] = exclude.is_file() and EXCLUDE_LINE in exclude.read_text("utf-8").splitlines()
    if commit:
        _, has = git(["cat-file", "-e", commit + "^{commit}"], cwd=str(r), check=False)
        if has:
            info["baseline"] = "unknown_commit"
        else:
            _, anc = git(["merge-base", "--is-ancestor", commit, "HEAD"], cwd=str(r), check=False)
            info["baseline"] = "contained" if anc == 0 else "divergent"
    problems = []
    if info["dirty_entries"]:
        problems.append("uncommitted_changes")
    if info["branch"] != "live":
        problems.append("not_on_live_branch")
    if not info["guide"]:
        problems.append("guide_missing")
    if not info["course_dir"]:
        problems.append("course_dir_missing")
    if not info["live_build_ignored"]:
        problems.append("live_build_not_ignored")
    if commit and info.get("baseline") != "contained":
        problems.append("baseline_" + info.get("baseline", "unknown"))
    info["problems"] = problems
    return info


def cmd_init(a):
    if not sha_ok(a.commit):
        return out(64, error="commit_must_be_full_sha")
    if GUIDE_TEMPLATE is None or not GUIDE_TEMPLATE.is_file():
        return out(64, error="run_init_from_installed_release")
    root = Path(os.path.expanduser(a.root))
    if not root.is_absolute():
        return out(64, error="root_must_be_absolute")
    state = inspect(root, a.commit)
    if state["state"] == "ok":
        # 已存在：不覆蓋、不 reset、不 checkout；只回報。
        return out(0 if not state["problems"] else 10, action="kept_existing", **state)
    if state["state"] not in ("missing", "empty"):
        return out(11, action="refused", **state)
    root.parent.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix="." + root.name + ".init-", dir=str(root.parent)))
    try:
        git(["clone", "--no-checkout", "--quiet", a.source, str(tmp / "repo")])
        repo = tmp / "repo"
        git(["cat-file", "-e", a.commit + "^{commit}"], cwd=str(repo))
        git(["switch", "--quiet", "--create", "live", "--no-track", a.commit], cwd=str(repo))
        exclude = repo / ".git" / "info" / "exclude"
        exclude.parent.mkdir(parents=True, exist_ok=True)
        with open(exclude, "a", encoding="utf-8") as f:
            f.write("\n# JC-120: build products are regenerated, not versioned\n%s\n" % EXCLUDE_LINE)
        guide = repo / "LIVE-GUIDE.md"
        if not guide.exists():
            shutil.copyfile(GUIDE_TEMPLATE, guide)
            git(["add", "--", "LIVE-GUIDE.md"], cwd=str(repo))
            git(BOT + ["commit", "--quiet", "--no-verify", "-m", "live-edit: add LIVE-GUIDE.md (JC-120 init)"], cwd=str(repo))
        if root.exists():
            root.rmdir()  # 只會是空目錄
        os.rename(repo, root)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    state = inspect(root, a.commit)
    return out(0 if not state["problems"] else 12, action="created", baseline_commit=a.commit, **state)


def cmd_verify(a):
    root = Path(os.path.expanduser(a.root))
    if a.commit and not sha_ok(a.commit):
        return out(64, error="commit_must_be_full_sha")
    state = inspect(root, a.commit)
    if state["state"] != "ok":
        return out(11, **state)
    return out(0 if not state["problems"] else 10, **state)


def cmd_install(a):
    if not sha_ok(a.commit):
        return out(64, error="commit_must_be_full_sha")
    node = a.node
    if not node or not os.path.isabs(node) or not os.access(node, os.X_OK):
        return out(64, error="node_must_be_absolute_executable")
    dest = Path(os.path.expanduser(a.dest))
    if not dest.is_absolute():
        return out(64, error="dest_must_be_absolute")
    release = dest / "releases" / a.commit
    # CD-2 切換後舊 current 指向 CD 的 runtime_root/current；這時 install 會把它換回舊目錄（等於退回切換），一律拒絕。
    cur = dest / "current"
    if cur.is_symlink() and Path(os.readlink(cur)).parent != dest / "releases":
        return out(66, error="current_managed_by_cd", current=os.readlink(cur))
    if release.exists():
        return out(13, error="release_exists", release=str(release))
    (dest / "releases").mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix="." + a.commit[:12] + "-", dir=str(dest / "releases")))
    try:
        if not os.path.isdir(a.source):
            return out(64, error="source_must_be_local_repo_path")
        tree = tmp / "tree"
        tree.mkdir()
        specs = [INSTALL_PATHS + [":(exclude)" + x for x in INSTALL_EXCLUDES], [INSTALL_RESEARCH]]
        for n, spec in enumerate(specs):
            tar = tmp / ("src%d.tar" % n)
            git(["-C", a.source, "archive", "--format=tar", "-o", str(tar), a.commit, "--"] + spec)
            with tarfile.open(tar) as t:
                for m in t.getmembers():
                    if m.name.startswith("/") or ".." in Path(m.name).parts:
                        raise RuntimeError("unsafe archive member")
                t.extractall(tree)  # noqa: S202 — 已檢查成員路徑；來源是已審 commit
            tar.unlink()
        npm = Path(node).parent / "npm"
        env = {"PATH": str(Path(node).parent) + ":/usr/bin:/bin", "HOME": os.environ.get("HOME", "")}
        p = subprocess.run([str(npm), "ci", "--ignore-scripts", "--no-audit", "--no-fund"], cwd=str(tree), env=env,
                           stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        if p.returncode:
            return out(14, error="npm_ci_failed", tail=p.stdout.decode("utf-8", "replace")[-400:])
        scratch = os.path.expanduser(a.scratch or DEFAULT_SCRATCH)
        browsers = os.path.expanduser(a.browsers or DEFAULT_PLAYWRIGHT_BROWSERS)
        if not os.path.isabs(scratch) or not os.path.isabs(browsers):
            return out(64, error="runtime_paths_must_be_absolute")
        runtime = {
            "node": node,
            "scratch": scratch,
            "playwright_browsers": browsers,
            "installed_from": a.commit,
        }
        (tree / "live-edit" / "runtime.json").write_text(json.dumps(runtime, indent=2) + "\n", "utf-8")
        os.rename(tree, release)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    current = dest / "current"
    previous = os.readlink(current) if current.is_symlink() else None
    link_tmp = dest / (".current-%d" % os.getpid())
    os.symlink(str(release), link_tmp)
    os.replace(link_tmp, current)
    return out(0, release=str(release), current=str(current), previous=previous,
               adapter=str(current / "live-edit" / "adapter.py"))


def _prepare_ignore(source):
    """copytree ignore：沿用 INSTALL_EXCLUDES（相對 source 的路徑）。"""
    excluded = {os.path.normpath(os.path.join(source, x)) for x in INSTALL_EXCLUDES}

    def ignore(directory, names):
        return {n for n in names if os.path.normpath(os.path.join(directory, n)) in excluded}
    return ignore


def cmd_prepare(a):
    if not sha_ok(a.sha):
        return out(64, error="commit_must_be_full_sha")
    node = a.node
    if not node or not os.path.isabs(node) or not os.access(node, os.X_OK):
        return out(64, error="node_must_be_absolute_executable")
    source = Path(a.source_dir)
    release = Path(a.release_dir)
    if not source.is_absolute() or not release.is_absolute():
        return out(64, error="paths_must_be_absolute")
    if source.is_symlink() or not source.is_dir() or (source / ".git").exists():
        return out(64, error="source_dir_must_be_clean_export")
    # 一般版目錄名＝完整 SHA；HA 第一次切換用 bootstrap-<sha12>（同 CD-1），避免日後 CD 撞到已存在的 releases/<sha>。
    if release.name not in (a.sha, "bootstrap-" + a.sha[:12]) or release.parent.name != "releases":
        return out(64, error="release_dir_must_be_releases_sha")
    if os.path.lexists(release):
        return out(13, error="release_exists", release=str(release))
    release.parent.mkdir(parents=True, exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix="." + a.sha[:12] + "-", dir=str(release.parent)))
    try:
        tree = tmp / "tree"
        tree.mkdir()
        for rel in INSTALL_PATHS:
            src = source / rel
            if src.is_symlink():
                os.symlink(os.readlink(src), tree / rel)
            elif src.is_dir():
                shutil.copytree(src, tree / rel, symlinks=True, ignore=_prepare_ignore(str(source)))
            elif src.is_file():
                (tree / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, tree / rel)
            else:
                return out(65, error="missing_install_path", path=rel)
        pattern = INSTALL_RESEARCH.split(":(glob)", 1)[1]
        for src in sorted(source.glob(pattern)):
            if src.is_symlink() or not src.is_file():
                continue
            rel = src.relative_to(source)
            (tree / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, tree / rel)
        npm = Path(node).parent / "npm"
        env = {"PATH": str(Path(node).parent) + ":/usr/bin:/bin", "HOME": os.environ.get("HOME", "")}
        p = subprocess.run([str(npm), "ci", "--ignore-scripts", "--no-audit", "--no-fund"], cwd=str(tree), env=env,
                           stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        if p.returncode:
            return out(14, error="npm_ci_failed", tail=p.stdout.decode("utf-8", "replace")[-400:])
        scratch = os.path.expanduser(a.scratch or DEFAULT_SCRATCH)
        browsers = os.path.expanduser(a.browsers or DEFAULT_PLAYWRIGHT_BROWSERS)
        if not os.path.isabs(scratch) or not os.path.isabs(browsers):
            return out(64, error="runtime_paths_must_be_absolute")
        runtime = {"node": node, "scratch": scratch, "playwright_browsers": browsers, "installed_from": a.sha}
        (tree / "live-edit" / "runtime.json").write_text(json.dumps(runtime, indent=2) + "\n", "utf-8")
        os.rename(tree, release)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return out(0, release=str(release), installed_from=a.sha)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("init")
    p.add_argument("--source", required=True)
    p.add_argument("--commit", required=True)
    p.add_argument("--root", required=True)
    p = sub.add_parser("verify")
    p.add_argument("--root", required=True)
    p.add_argument("--commit")
    p = sub.add_parser("install")
    p.add_argument("--source", required=True)
    p.add_argument("--commit", required=True)
    p.add_argument("--dest", required=True)
    p.add_argument("--node", default=DEFAULT_NODE)
    p.add_argument("--scratch", default=DEFAULT_SCRATCH)
    p.add_argument("--browsers", default=DEFAULT_PLAYWRIGHT_BROWSERS)
    p = sub.add_parser("prepare")
    p.add_argument("--source-dir", required=True)
    p.add_argument("--release-dir", required=True)
    p.add_argument("--sha", required=True)
    p.add_argument("--node", default=DEFAULT_NODE)
    p.add_argument("--scratch", default=DEFAULT_SCRATCH)
    p.add_argument("--browsers", default=DEFAULT_PLAYWRIGHT_BROWSERS)
    a = ap.parse_args(argv)
    try:
        return {"init": cmd_init, "verify": cmd_verify, "install": cmd_install, "prepare": cmd_prepare}[a.cmd](a)
    except RuntimeError as e:
        return out(20, error="git_or_io_failed", detail=str(e)[:300])


if __name__ == "__main__":
    sys.exit(main())
