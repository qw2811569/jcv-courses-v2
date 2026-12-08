"""JC-120 公開成品的連結正規化與自檢（只用標準函式庫）。

政策來自同目錄 public-links.json（受信、只在 repo 審查後改）。對每個公開／講者 HTML 成品：
- 站內絕對網址（新站或舊站 host）：路徑在核准清單 → 改成新站 HTTPS；不在 → 拿掉該連結（href）或判失敗（src）。
- 相對連結：以成品的站內位置解析；核准 → 保留；未核准 → 拿掉 href。
- loopback、file:、javascript:、drop_hosts → 拿掉 href／判失敗。
- 一支筆 API 字串 '/api/pen-game/…' → '/invest-class/api/pen-game/…'（Ops 契約：根層對外 404）。
- 舊站 QR 圖由 qr-png.mjs 在建置前換成新站網址。
自檢再掃一次最終文字：不得殘留舊站 host、loopback、file:、未核准站內路徑或根層 /api/。
<script>／<style> 內只做字串層的網址與 API 改寫，不動屬性。
"""

import html
import json
import posixpath
import re
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit

POLICY_FILE = Path(__file__).resolve().with_name("public-links.json")
LOOPBACK = re.compile(r"(?i)\b(?:127(?:\.\d{1,3}){3}|localhost|0\.0\.0\.0|\[::1\])\b")
ATTR = re.compile(r"""(\s)(href|src|action|formaction|poster)(\s*=\s*)("([^"]*)"|'([^']*)')""", re.I)
BLOCK = re.compile(r"(<script\b[^>]*>.*?</script\s*>|<style\b[^>]*>.*?</style\s*>)", re.I | re.S)
ROOT_API = re.compile(r"""(['"`])/api/""")
DROP_HOSTS = {"claude.ai"}
# presenter-sync/build-deck.mjs 固定插入的 <base>，讓講者頁的相對連結指回教材目錄。
SAFE_BASE = '<base href="/invest-class/materials/">'
SAFE_TOKEN = "\x00JC120_SAFE_BASE\x00"


def load_policy(path=POLICY_FILE):
    p = json.loads(Path(path).read_text("utf-8"))
    origin = p["origin"].rstrip("/")
    host = urlsplit(origin).hostname
    p["_origin"] = origin
    p["_host"] = host
    p["_own"] = {host} | set(p["legacy_hosts"])
    p["_approved"] = set(p["public_paths"]) | set(p["login_paths"])
    return p


def _host_of(url):
    try:
        return (urlsplit(url).hostname or "").lower()
    except ValueError:
        return ""


def classify(raw, policy, base_path, attr="href"):
    """回傳 ("keep"|"rewrite"|"drop", 新值)。raw 是屬性原文（可能含 &amp;）。
    src 類的相對路徑是同一份成品的本機資產（圖片），保留；連結（href）的相對路徑必須是核准頁。"""
    value = html.unescape(raw).strip()
    low = value.lower()
    if not value or value.startswith("#") or low.startswith(("data:", "mailto:", "tel:", "blob:")):
        return "keep", raw
    if "${" in value:  # 樣板字串，交給字串層
        return "keep", raw
    if low.startswith(("javascript:", "file:", "vbscript:")):
        return "drop", None
    try:
        parts = urlsplit(value)
    except ValueError:
        return "drop", None
    if parts.scheme and parts.scheme not in ("http", "https"):
        return "drop", None
    if parts.scheme or value.startswith("//"):
        host = (parts.hostname or "").lower()
        if LOOPBACK.fullmatch(host) or host in DROP_HOSTS or (parts.port and host in policy["_own"]):
            return "drop", None
        if host in policy["_own"]:
            path = policy["aliases"].get(unquote(parts.path), unquote(parts.path))
            if path not in policy["_approved"]:
                return "drop", None
            new = policy["_origin"] + quote(path, safe="/") + ("?" + parts.query if parts.query else "") + ("#" + parts.fragment if parts.fragment else "")
            if new == value:
                return "keep", raw
            return "rewrite", html.escape(new, quote=True)
        return "keep", raw
    if attr != "href":
        return "keep", raw
    resolved = urlsplit(urljoin("https://site" + base_path, value))
    path = unquote(resolved.path)
    aliased = policy["aliases"].get(path, path)
    if aliased != path and aliased in policy["_approved"]:
        new = (
            policy["_origin"]
            + quote(aliased, safe="/")
            + ("?" + resolved.query if resolved.query else "")
            + ("#" + resolved.fragment if resolved.fragment else "")
        )
        return "rewrite", html.escape(new, quote=True)
    if path in policy["_approved"]:
        return "keep", raw
    return "drop", None


def _rewrite_strings(text, policy, stats):
    hosts = "|".join(re.escape(h) for h in sorted(policy["_own"]))
    pat = re.compile(r"(?:https?:)?(?://)?\b(%s)(:\d+)?(/[^\s\"'<>()\\`]*)?" % hosts)

    def sub(m):
        host, port, rest = m.group(1), m.group(2), m.group(3) or ""
        if host == policy["_host"] and not port and m.group(0).startswith("https://"):
            return m.group(0)
        path = unquote(rest.split("?", 1)[0].split("#", 1)[0])
        path = policy["aliases"].get(path, path)
        if port or path not in policy["_approved"]:
            stats["unresolved"] += 1
            return m.group(0)
        stats["strings"] += 1
        tail = rest[len(rest.split("?", 1)[0].split("#", 1)[0]):]
        return policy["_origin"] + quote(path, safe="/") + tail
    text = pat.sub(sub, text)
    for old, new in policy["api_rewrites"].items():
        for q in ("'", '"', "`"):
            n = text.count(q + old + q)
            if n:
                stats["api"] += n
                text = text.replace(q + old + q, q + new + q)
    return text


def normalize_html(text, policy, base_path):
    stats = {"rewritten": 0, "dropped": 0, "strings": 0, "api": 0, "unresolved": 0, "bad_src": []}

    def attr(m):
        name = m.group(2).lower()
        raw = m.group(5) if m.group(5) is not None else m.group(6)
        action, new = classify(raw, policy, base_path, name)
        if action == "keep":
            return m.group(0)
        if action == "rewrite":
            stats["rewritten"] += 1
            q = '"' if m.group(5) is not None else "'"
            return m.group(1) + m.group(2) + m.group(3) + q + new + q
        if name == "href":
            stats["dropped"] += 1
            return m.group(1) + "data-link-removed"
        stats["bad_src"].append(html.unescape(raw)[:120])
        return m.group(0)

    legacy_hosts = "|".join(re.escape(h) for h in sorted(policy["legacy_hosts"]))
    removed_legacy_anchor = re.compile(
        r"<a\b[^>]*\bdata-link-removed\b[^>]*>\s*(?:https?:)?(?://)?(?:%s)(?::\d+)?/[^\s<]*\s*</a>"
        % legacy_hosts,
        re.I,
    ) if legacy_hosts else None

    text = text.replace(SAFE_BASE, SAFE_TOKEN)
    pieces = BLOCK.split(text)
    out = []
    for i, piece in enumerate(pieces):
        if i % 2 == 0:
            piece = ATTR.sub(attr, piece)
            if removed_legacy_anchor is not None:
                piece = removed_legacy_anchor.sub("<span>連結待核准</span>", piece)
        out.append(_rewrite_strings(piece, policy, stats))
    return "".join(out).replace(SAFE_TOKEN, SAFE_BASE), stats


def check_html(text, policy, base_path):
    """回傳問題清單（空＝通過）。直接檢查成品本身。"""
    problems = []
    text = text.replace(SAFE_BASE, "")
    for h in policy["legacy_hosts"]:
        if h in text:
            problems.append("legacy_host:%s" % h)
    if LOOPBACK.search(text):
        problems.append("loopback")
    if re.search(r"(?i)\bfile:/", text):
        problems.append("file_url")
    for m in ROOT_API.finditer(text):
        before = text[:m.start()].rstrip()
        if not before.endswith("+"):  # base + '/api/…' 是相對服務前綴的接法，不算根層
            problems.append("root_api_path")
            break
    origin = re.escape(policy["_origin"])
    for m in re.finditer(origin + r"(/[^\s\"'<>()\\`]*)?", text):
        path = unquote((m.group(1) or "/").split("?", 1)[0].split("#", 1)[0])
        if path not in policy["_approved"]:
            problems.append("unapproved_own_path:%s" % path[:80])
    for i, piece in enumerate(BLOCK.split(text)):
        if i % 2:
            continue
        for m in ATTR.finditer(piece):
            raw = m.group(5) if m.group(5) is not None else m.group(6)
            action, _ = classify(raw, policy, base_path, m.group(2).lower())
            if action != "keep":
                problems.append("link_%s:%s" % (m.group(2).lower(), html.unescape(raw)[:80]))
    return sorted(set(problems))


def check_pdf_links(uris, policy):
    problems = []
    for u in uris:
        low = u.lower()
        host = _host_of(u)
        if low.startswith("file:"):
            problems.append("file_url")
        elif not low.startswith(("http://", "https://", "mailto:")):
            problems.append("bad_scheme:%s" % u[:40])
        elif host in policy["legacy_hosts"]:
            problems.append("legacy_host")
        elif LOOPBACK.fullmatch(host or "x"):
            problems.append("loopback")
        elif host == policy["_host"]:
            path = unquote(urlsplit(u).path)
            if path not in policy["_approved"]:
                problems.append("unapproved_own_path:%s" % path[:80])
    return sorted(set(problems))


def pdf_uris(data):
    """抽出 PDF 連結標註的 /URI 字串（Chromium 不壓縮註記物件）。"""
    out = []
    for m in re.finditer(rb"/URI\s*\(((?:\\.|[^\\)])*)\)", data):
        s = re.sub(rb"\\(.)", rb"\1", m.group(1))
        out.append(s.decode("latin-1"))
    return out


def public_url(path, policy):
    if path not in policy["_approved"]:
        raise ValueError("unapproved path")
    return policy["_origin"] + quote(path, safe="/")


def base_dir(path):
    return posixpath.dirname(path) + "/"
