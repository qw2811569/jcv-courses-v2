#!/usr/bin/env python3
"""Ops→P4 publish 可信交接 v1 的 P4 驗證端（OPS-54 契約；Ops #68 335ebf3d live-edit/lock_handoff.py 參考實作）。

verify_inherited_lock() 原樣照 Ops 參考實作：不阻塞、不呼叫 flock（不取得原本沒持有的鎖、不解父鎖）、
不讀寫 lock_fd（不移動共用 offset，只用 lseek(fd, 0, SEEK_CUR) 查詢）。
LOCK_PATH 是本檔固定常數，寫法與 Ops 預設 state_dir（~/.local/state/jcv-live-edit）相同；
不讀 request 參數、不讀專用環境變數。號碼只是告知「是哪一個 fd」，授權來自 fd 本身。

命令列（site-tool 用）：lock_verify.py <fd>，該 fd 由呼叫端顯式繼承；stdout 一行 JSON {"ok":true} 或 {"ok":false,"error":...}。
"""
import json
import os
import stat
import sys

LOCK_PATH = os.path.join(os.path.expanduser("~"), ".local", "state", "jcv-live-edit", "locks", "global.lock")


def verify_inherited_lock(lock_fd, lock_path):
    """回傳 None 表示通過；否則回固定錯誤代碼。不阻塞、不呼叫 flock、不讀寫 lock_fd。"""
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
    try:
        fd = int(argv[1]) if len(argv) == 2 and argv[1].isdigit() else None
    except ValueError:
        fd = None
    error = verify_inherited_lock(fd, LOCK_PATH) if fd is not None else 'not_via_ops_lock'
    sys.stdout.write(json.dumps({"ok": True} if error is None else {"ok": False, "error": error}) + "\n")
    return 0 if error is None else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
