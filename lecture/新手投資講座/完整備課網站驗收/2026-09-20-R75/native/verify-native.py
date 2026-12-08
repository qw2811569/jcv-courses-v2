"""R68 Artifact 發布驗收：來源 vs 回讀逐 byte。

wrapper 是固定的前 355 + 後 15 bytes（memory: R64 起實測，只加不改）。
所以 raw[355:-15] 必須與 source 完全相同——不是「長度相符」，是 bytes 相同。
用法：
  python3 verify-native.py --source <src.html>                 # 發布前：印 sha/bytes
  python3 verify-native.py --source <src.html> --raw <rb.html> # 發布後：逐 byte 核
"""
import argparse, hashlib, json, sys
from pathlib import Path

PREFIX, SUFFIX = 355, 15
sha = lambda b: hashlib.sha256(b).hexdigest()

ap = argparse.ArgumentParser()
ap.add_argument('--source', required=True)
ap.add_argument('--raw')
a = ap.parse_args()

src = Path(a.source).read_bytes()
out = {'source': {'path': a.source, 'bytes': len(src), 'sha256': sha(src)}}

if a.raw:
    raw = Path(a.raw).read_bytes()
    core = raw[PREFIX:-SUFFIX]
    equal = core == src
    out['readback'] = {
        'path': a.raw, 'bytes': len(raw), 'sha256': sha(raw),
        'wrapper_prefix_bytes': PREFIX, 'wrapper_suffix_bytes': SUFFIX,
        'core_bytes': len(core), 'core_sha256': sha(core),
        'delta_bytes': len(raw) - len(src),
        'core_equals_source': equal,
    }
    if not equal:
        # 不只說不相等，指出第一個不同的位置，否則下一個人還要自己再找一次
        n = min(len(core), len(src))
        i = next((k for k in range(n) if core[k] != src[k]), n)
        out['readback']['first_diff_offset'] = i
        out['readback']['source_at'] = src[max(0, i-40):i+40].decode('utf8', 'replace')
        out['readback']['core_at'] = core[max(0, i-40):i+40].decode('utf8', 'replace')
    out['verdict'] = 'PASS' if equal and len(raw) - len(src) == PREFIX + SUFFIX else 'FAIL'

print(json.dumps(out, ensure_ascii=False, indent=1))
sys.exit(0 if out.get('verdict', 'PASS') == 'PASS' else 1)
