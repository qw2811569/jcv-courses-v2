#!/usr/bin/env python3
"""P4 課程公開站 adapter（OPS-54 契約 v1 的 publish／qr）。

stdin：單一 UTF-8 JSON 物件 {"version":1,"op":"publish"|"qr","target":"<核准 ID>","content_root":"<絕對路徑>"}；
publish 另帶 Ops 交下的 "lock_fd"（OPS-54 可信交接 v1：先驗同 inode／marker／共用 offset，驗不過回 not_via_ops_lock、lock_not_held、not_same_open_file，不發布）
stdout：單一 JSON。成功 exit 0 {"ok":true,"artifacts":[...],"public_paths":[...]}（publish 另帶本次 "release_id"）；
失敗 exit 1 {"ok":false,"error":"<固定代碼>"}。不回 traceback、秘密或 log。

只執行與本檔同目錄、安裝於內容樹外的 site-tool.mjs；不載入內容根任何程式。
安裝設定預設 /Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json，Ops 可用 JCV_COURSE_SITE_CONFIG 指定絕對路徑。
JC-120 的 live-edit/adapter.py 可 import 本模組呼叫 handle(raw_bytes)。
"""
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.realpath(__file__)))
from lock_verify import resolve_lock_path, verify_inherited_lock  # noqa: E402  同目錄受信模組

HERE = os.path.dirname(os.path.realpath(__file__))
TOOL = os.path.join(HERE, "site-tool.mjs")
DEFAULT_SITE_CONFIG = "/Volumes/JCV-Projects/runtime/live-edit/course-site/etc/site-install.json"
MAX_STDIN = 64 * 1024
MAX_STDOUT = 256 * 1024
TIMEOUT_SECONDS = 180
TARGET = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
ERROR = re.compile(r"^[a-z][a-z_]{0,40}$")
RELEASE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$")  # 同 Ops RELEASE_RE
PUBLIC_PREFIXES = ("/invest-class/", "/industry-map/")
OPS = ("publish", "qr")


def fail(code):
    return 1, {"ok": False, "error": code}


def config_path():
    value = os.environ.get("JCV_COURSE_SITE_CONFIG")
    if value:
        return value
    return DEFAULT_SITE_CONFIG


def parse_request(raw):
    if not isinstance(raw, (bytes, bytearray)) or len(raw) > MAX_STDIN:
        return None
    try:
        request = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        return None
    base = {"version", "op", "target", "content_root"}
    # Ops→P4 可信交接 v1：只有 publish 可多帶 lock_fd（號碼只告知是哪個 fd，不是授權）。
    allowed = base | {"lock_fd"} if isinstance(request, dict) and request.get("op") == "publish" else base
    if not isinstance(request, dict) or not base <= set(request) <= allowed:
        return None
    if "lock_fd" in request and (not isinstance(request["lock_fd"], int) or isinstance(request["lock_fd"], bool)):
        return None
    if request["version"] != 1 or isinstance(request["version"], bool):
        return None
    if not all(isinstance(request[key], str) for key in ("op", "target", "content_root")):
        return None
    return request


def valid_result(body, op):
    if not isinstance(body, dict) or not isinstance(body.get("ok"), bool):
        return False
    if body["ok"] is False:
        return set(body) == {"ok", "error"} and isinstance(body["error"], str) and bool(ERROR.match(body["error"]))
    # publish 成功另帶本次發布的 release_id（原值透傳）；qr 格式不變。
    keys = {"ok", "artifacts", "public_paths"} | ({"release_id"} if op == "publish" else set())
    if set(body) != keys:
        return False
    if op == "publish" and not (isinstance(body["release_id"], str) and RELEASE.match(body["release_id"])):
        return False
    artifacts, public_paths = body["artifacts"], body["public_paths"]
    if not isinstance(artifacts, list) or not isinstance(public_paths, list):
        return False
    for item in artifacts:
        if not isinstance(item, str) or not item or item.startswith("/") or ".." in item.split("/"):
            return False
    for item in public_paths:
        if not isinstance(item, str) or not item.startswith(PUBLIC_PREFIXES):
            return False
    return True


def handle(raw):
    request = parse_request(raw)
    if request is None:
        return fail("bad_request")
    if request["op"] == "build":
        return fail("unsupported_op")
    if request["op"] not in OPS:
        return fail("unsupported_op")
    if not TARGET.match(request["target"]):
        return fail("unknown_target")
    if not os.path.isabs(request["content_root"]) or "\x00" in request["content_root"]:
        return fail("bad_request")
    cfg = config_path()
    if not os.path.isabs(cfg) or os.path.islink(cfg):
        return fail("not_installed")
    try:
        with open(cfg, "r", encoding="utf-8") as handle_file:
            install = json.load(handle_file)
        node = install["node"]
    except (OSError, ValueError, KeyError, TypeError):
        return fail("not_installed")
    lock_path = resolve_lock_path(install)
    if lock_path is None:
        return fail("not_installed")
    if not isinstance(node, str) or not os.path.isabs(node) or not os.path.isfile(node) or not os.path.isfile(TOOL):
        return fail("not_installed")
    argv = [node, TOOL, "op", "--config", cfg, "--op", request["op"], "--target", request["target"], "--content-root", request["content_root"]]
    pass_fds = ()
    if request["op"] == "publish":
        # 先在這一層照 Ops 參考實作驗明（不 flock、不掃 fd、不讀寫該 fd）；驗不過就不往下派。
        error = verify_inherited_lock(request.get("lock_fd"), lock_path)
        if error:
            return fail(error)
        # 只把這一個 fd 顯式交給 site-tool（它在切版前、切換前再各驗一次）；qr 不傳。
        pass_fds = (request["lock_fd"],)
        argv += ["--lock-fd", str(request["lock_fd"])]
    env = {"PATH": "/usr/bin:/bin", "LANG": "en_US.UTF-8", "HOME": os.path.expanduser("~")}
    try:
        proc = subprocess.run(argv, input=b"", stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, cwd=HERE, env=env, timeout=TIMEOUT_SECONDS, check=False, pass_fds=pass_fds)
    except subprocess.TimeoutExpired:
        return fail("timeout")
    except OSError:
        return fail("not_installed")
    if len(proc.stdout) > MAX_STDOUT:
        return fail("bad_tool_output")
    try:
        body = json.loads(proc.stdout.decode("utf-8"))
    except (UnicodeDecodeError, ValueError):
        return fail("publish_failed" if request["op"] == "publish" else "qr_failed")
    if not valid_result(body, request["op"]):
        return fail("bad_tool_output")
    if body["ok"] is not (proc.returncode == 0):
        return fail("bad_tool_output")
    return (0 if body["ok"] else 1), body


def main():
    raw = sys.stdin.buffer.read(MAX_STDIN + 1)
    code, body = handle(raw)
    sys.stdout.write(json.dumps(body, ensure_ascii=False, separators=(",", ":")) + "\n")
    sys.stdout.flush()
    return code


if __name__ == "__main__":
    sys.exit(main())
