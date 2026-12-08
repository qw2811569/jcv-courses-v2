"""本批一次性公開原件封存；不用 FinMind、不載入 credentials。"""
import datetime
import hashlib
import json
from pathlib import Path
import sys
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parent
receipt = ROOT / 'http-receipts.json'
rows = json.loads(receipt.read_text()) if receipt.exists() else []
for item in json.loads(Path(sys.argv[1]).read_text()):
    name, url = item
    if (ROOT / 'raw' / name).exists():
        raise RuntimeError('Refuse to overwrite source: ' + name)
    at = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8)))
    row = dict(url=url, capturedAt=at.strftime('%Y-%m-%d(%a) %H:%M:%S %z'))
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(req, timeout=25) as r:
            data = r.read()
            row.update(httpStatus=r.status, finalUrl=r.url, contentType=r.headers.get('Content-Type'))
        target = ROOT / 'raw' / name
        target.write_bytes(data)
        row.update(file='raw/' + name, bytes=len(data), sha256=hashlib.sha256(data).hexdigest())
    except urllib.error.HTTPError as e:
        row.update(httpStatus=e.code, error=str(e))
    except Exception as e:
        row['error'] = str(e)
    rows.append(row)
    receipt.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + '\n')
    print(json.dumps(row, ensure_ascii=False), flush=True)
