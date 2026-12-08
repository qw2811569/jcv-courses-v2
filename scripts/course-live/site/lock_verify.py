#!/usr/bin/env python3
"""Ops→P4 publish 可信交接 v1 的 P4 驗證端（OPS-54 契約；Ops #68 335ebf3d live-edit/lock_handoff.py 參考實作）。

verify_inherited_lock() 原樣照 Ops 參考實作：不阻塞、不呼叫 flock（不取得原本沒持有的鎖、不解父鎖）、
不讀寫 lock_fd（不移動共用 offset，只用 lseek(fd, 0, SEEK_CUR) 查詢）。
鎖路徑只從受信 site-install.json 的 opsLockPath 讀取（預設 SSD 正式路徑
/Volumes/JCV-Projects/runtime/live-edit/state/locks/global.lock），
不讀 request 參數、不讀專用環境變數。號碼只是告知「是哪一個 fd」，授權來自 fd 本身。

命令列（site-tool 用）：lock_verify.py <fd> --config <site-install.json>，
該 fd 由呼叫端顯式繼承；stdout 一行 JSON {"ok":true} 或 {"ok":false,"error":...}。
"""
import json
import os
import stat
import sys

DEFAULT_LOCK_PATH = "/Volumes/JCV-Projects/runtime/live-edit/state/locks/global.lock"


def _inside(child, parent):
    parent_prefix = "/" if parent == "/" else parent.rstrip("/") + "/"
    return child == parent or child.startswith(parent_prefix)


def resolve_lock_path(install):
    """從已載入的受信 site-install.json 取出并驗證 opsLockPath；缺省回 SSD 預設值，不合規回 None。"""
    if not isinstance(install, dict):
        return None
    raw = install.get("opsLockPath")
    if raw is None:
        return DEFAULT_LOCK_PATH
    if (not isinstance(raw, str) or not raw or "\x00" in raw or not os.path.isabs(raw)
            or raw.startswith("//") or os.path.normpath(raw) != raw or raw.endswith("/")
            or ".." in raw.split("/")):
        return None
    content_root = install.get("contentRoot")
    if isinstance(content_root, str) and content_root and "\x00" not in content_root and os.path.isabs(content_root):
        norm_root = os.path.normpath(content_root)
        if _inside(raw, norm_root):
            return None
        if os.path.exists(content_root):
            real_root = os.path.realpath(content_root)
            parent = os.path.dirname(raw)
            if os.path.exists(parent):
                cand = os.path.join(os.path.realpath(parent), os.path.basename(raw))
                if _inside(cand, real_root):
                    return None
            if os.path.exists(raw) and _inside(os.path.realpath(raw), real_root):
                return None
    return raw


def load_lock_path(config_path):
    """從受信 site-install.json（不可為 symlink）讀取鎖路徑。失敗回 None。"""
    if (not isinstance(config_path, str) or not config_path or "\x00" in config_path
            or not os.path.isabs(config_path)):
        return None
    if os.path.islink(config_path) or not os.path.isfile(config_path):
        return None
    try:
        fd = os.open(config_path, os.O_RDONLY | os.O_NOFOLLOW)
    except OSError:
        return None
    try:
        with os.fdopen(fd, "r", encoding="utf-8") as handle:
            install = json.load(handle)
    except (OSError, ValueError):
        return None
    return resolve_lock_path(install)


def verify_inherited_lock(lock_fd, lock_path):
    """回傳 None 表示通過；否則回固定錯誤代碼。不阻塞、不呼叫 flock、不讀寫 lock_fd。"""
    if not isinstance(lock_path, str) or not lock_path or not os.path.isabs(lock_path):
        return 'not_via_ops_lock'
    if not isinstance(lock_fd, int) or isinstance(lock_fd, bool) or lock_fd < 3:
        return 'not_via_ops_lock'
    try:
        inherited = os.fstat(lock_fd)
        expected = os.stat(lock_path)
    except OSError:
        return 'not_via_ops_lock'
    if (not stat.S_ISREG(inherited.st_mode)
            or (inherited.st_dev, inherited.st_ino) != (expected.st_dev, expected.st_ino)):
        return 'not_via_ops_lock'
    try:
        probe = os.open(lock_path, os.O_RDONLY | os.O_CLOEXEC | os.O_NOFOLLOW)
    except OSError:
        return 'not_via_ops_lock'
    try:
        info = os.fstat(probe)
        if (info.st_dev, info.st_ino) != (expected.st_dev, expected.st_ino):
            return 'not_via_ops_lock'
        raw = os.pread(probe, 32, 0)
    finally:
        os.close(probe)
    try:
        marker = int(raw.strip() or b'0')
    except ValueError:
        return 'not_via_ops_lock'
    if marker <= 0:
        return 'lock_not_held'
    try:
        offset = os.lseek(lock_fd, 0, os.SEEK_CUR)
    except OSError:
        return 'not_via_ops_lock'
    if offset != marker:
        return 'not_same_open_file'
    return None


def main(argv):
    if len(argv) != 4 or not argv[1].isdigit() or argv[2] != "--config":
        error = 'not_via_ops_lock'
    else:
        fd = int(argv[1])
        lock_path = load_lock_path(argv[3])
        error = verify_inherited_lock(fd, lock_path) if lock_path else 'not_via_ops_lock'
    sys.stdout.write(json.dumps({"ok": True} if error is None else {"ok": False, "error": error}) + "\n")
    return 0 if error is None else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
