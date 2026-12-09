"""CD-2：live_root.py prepare（cd_puller 的 prepare_release）。npm 換成假的，只驗複製範圍、排除與 runtime.json。"""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
LIVE_ROOT = HERE.parent / "live_root.py"
COURSE = "lecture/新手投資講座"
SHA = "e" * 40


def write(path, text="x"):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, "utf-8")


class PrepareTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="cd2-prepare-"))
        src = self.src = self.tmp / "source"
        for rel in ["package.json", "package-lock.json", "live-edit/adapter.py", "scripts/course-live/site/cd-release.mjs",
                    "frozen-inputs/self-media/x.md", COURSE + "/stock-game-929/server.mjs", COURSE + "/presenter-sync/deck.html",
                    COURSE + "/industry-map/render/page-v3.mjs", COURSE + "/archive/old.html",
                    COURSE + "/完整備課網站驗收/2026-09-20/research/a/b.json", COURSE + "/完整備課網站驗收/2026-09-20/research/a/c.md",
                    COURSE + "/完整備課網站驗收/receipt.json", "docs/not-installed.md"]:
            write(src / rel)
        os.symlink("frozen-inputs/self-media", src / "stock-reports")
        os.symlink("frozen-inputs/self-media", src / "podcast")
        bin_dir = self.tmp / "bin"
        bin_dir.mkdir()
        self.node = bin_dir / "node"
        write(self.node, "#!/bin/sh\nexit 0\n")
        write(bin_dir / "npm", "#!/bin/sh\nmkdir -p node_modules && echo ok > node_modules/.npm-ci\n")
        os.chmod(self.node, 0o755)
        os.chmod(bin_dir / "npm", 0o755)
        self.releases = self.tmp / "runtime" / "course-site" / "releases"

    def run_prepare(self, release, sha=SHA):
        p = subprocess.run([sys.executable, "-I", "-B", str(LIVE_ROOT), "prepare", "--source-dir", str(self.src),
                            "--release-dir", str(release), "--sha", sha, "--node", str(self.node)],
                           capture_output=True, text=True)
        return p.returncode, json.loads(p.stdout.strip().splitlines()[-1])

    def test_copies_install_paths_and_skips_excluded(self):
        release = self.releases / SHA
        code, body = self.run_prepare(release)
        self.assertEqual(code, 0, body)
        self.assertEqual(body["release"], str(release))
        for rel in ["package.json", "live-edit/adapter.py", "scripts/course-live/site/cd-release.mjs", COURSE + "/stock-game-929/server.mjs",
                    COURSE + "/完整備課網站驗收/2026-09-20/research/a/b.json", "node_modules/.npm-ci"]:
            self.assertTrue((release / rel).is_file(), rel)
        for rel in [COURSE + "/industry-map", COURSE + "/archive", COURSE + "/完整備課網站驗收/receipt.json",
                    COURSE + "/完整備課網站驗收/2026-09-20/research/a/c.md", "docs"]:
            self.assertFalse(os.path.lexists(release / rel), rel)
        self.assertEqual(os.readlink(release / "stock-reports"), "frozen-inputs/self-media")
        runtime = json.loads((release / "live-edit/runtime.json").read_text("utf-8"))
        self.assertEqual(runtime["installed_from"], SHA)
        self.assertEqual(runtime["node"], str(self.node))
        self.assertEqual(sorted(p.name for p in self.releases.iterdir()), [SHA], "暫存目錄要清掉")

    def test_bootstrap_name_and_refusals(self):
        code, body = self.run_prepare(self.releases / ("bootstrap-" + SHA[:12]))
        self.assertEqual(code, 0, body)
        code, body = self.run_prepare(self.releases / ("bootstrap-" + SHA[:12]))
        self.assertEqual((code, body["error"]), (13, "release_exists"))
        code, body = self.run_prepare(self.releases / ("f" * 40))
        self.assertEqual((code, body["error"]), (64, "release_dir_must_be_releases_sha"))
        code, body = self.run_prepare(self.releases / SHA, sha="not-a-sha")
        self.assertEqual((code, body["error"]), (64, "commit_must_be_full_sha"))
        (self.src / ".git").mkdir()
        code, body = self.run_prepare(self.releases / SHA)
        self.assertEqual((code, body["error"]), (64, "source_dir_must_be_clean_export"))


    def test_install_refuses_after_cd_cutover(self):
        dest = self.tmp / "legacy" / "courses"
        (dest / "releases").mkdir(parents=True)
        cd_current = self.tmp / "runtime" / "course-site" / "current"
        os.symlink(str(cd_current), dest / "current")
        p = subprocess.run([sys.executable, "-I", "-B", str(LIVE_ROOT), "install", "--source", str(self.src), "--commit", SHA,
                            "--dest", str(dest), "--node", str(self.node)], capture_output=True, text=True)
        body = json.loads(p.stdout.strip().splitlines()[-1])
        self.assertEqual((p.returncode, body["error"]), (66, "current_managed_by_cd"))
        self.assertEqual(os.readlink(dest / "current"), str(cd_current))
        self.assertEqual(list((dest / "releases").iterdir()), [])


if __name__ == "__main__":
    unittest.main()
