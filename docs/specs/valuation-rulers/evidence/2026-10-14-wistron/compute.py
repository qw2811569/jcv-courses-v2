"""緯創 3231 站牌與同業參考重算（STANDARD-v1 §6）。用法：python3 -I compute.py <本目錄>"""
import sys, json, glob, statistics
D = sys.argv[1]
AS_OF, PRICE = "2026-09-16", 183.0
rows = []
for f in sorted(glob.glob(D + "/bwibbu-3231/*.json")):
    d = json.load(open(f)); i = d["fields"].index("本益比")
    for r in d["data"]:
        y, m, dd = r[0].replace("年", "/").replace("月", "/").replace("日", "").split("/")
        rows.append(("%04d-%s-%s" % (int(y) + 1911, m, dd), r[i]))
rows.sort()
valid = [(d, float(v)) for d, v in rows if d <= AS_OF and v not in ("-", "", "0.00")]
win = valid[-240:]                      # 截至 as-of（含）最近 240 個有本益比的交易日
def pct(xs, p):                         # 線性內插（type 7）：h=(n-1)p
    xs = sorted(xs); h = (len(xs) - 1) * p; lo = int(h)
    return xs[lo] + (xs[min(lo + 1, len(xs) - 1)] - xs[lo]) * (h - lo)
pe_asof = dict(rows)[AS_OF]
eps = PRICE / float(pe_asof)
q = [pct([v for _, v in win], p) for p in (0.2, 0.5, 0.8)]
day = json.load(open(D + "/bwibbu_d-20260916-all.json")); f = day["fields"]
ci, pi = f.index("證券代號"), f.index("本益比")
peers = ["2382", "2356", "2317", "2324", "2376", "3706", "6669"]   # 已排除 3231 自己
pv = [float(r[pi]) for r in day["data"] if r[ci] in peers]
print({"window": [win[0][0], win[-1][0], len(win)], "peAsOf": pe_asof, "eps": round(eps, 4),
       "multiples": [round(x, 4) for x in q], "stations": [round(eps * x, 1) for x in q],
       "peerN": len(pv), "peerAvg": round(statistics.mean(pv), 4), "peerRef": round(eps * statistics.mean(pv), 1)})
