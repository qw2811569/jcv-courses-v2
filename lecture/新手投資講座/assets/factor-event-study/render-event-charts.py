#!/usr/bin/env python3
"""四張事件研究圖（events-turn / shortage / price / earnings.png）的來源程式。

原本這支住在 .tmp/course-r61-stage/render-events.py，把圖直接寫進
assets/industry-ink/。結果是那四張 PNG 在任何 manifest 裡都沒有雜湊：
唯一提到它們的地方是 builder 自己的 source-manifest.json，而那份是被稽核的那一面。
沒有出處的話，「頁面裡的 bytes == 磁碟上的 PNG」是兩個會被同一次重建一起換掉的
東西在互相對帳，證不出任何事。

所以這支搬到資料旁邊，並且：

  * 預設 **不會** 寫進 assets/industry-ink。要覆蓋已審圖必須明講 --out。
  * 輸出完全由輸入決定：資料檔、字型、Pillow 版本。三者都記進 manifest。
  * --check 拿重畫的結果去比對已出貨的 PNG，byte 不同時做像素比對並說清楚差在哪。

用法：
    python3 render-event-charts.py                       # 畫到 ./rendered/
    python3 render-event-charts.py --out /tmp/x          # 畫到指定目錄
    python3 render-event-charts.py --check               # 畫到暫存目錄後與已出貨的圖比對
    python3 render-event-charts.py --manifest            # 順便寫 event-chart-manifest.json

繪圖程式碼與 .tmp/course-r61-stage/render-events.py 逐行相同，只有輸入與輸出路徑
變成參數。座標、字級、顏色、字串一個字都沒有改——改了就不可能重現已出貨的圖。
"""
import argparse
import hashlib
import json
import platform
import shutil
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
import PIL

HERE = Path(__file__).resolve().parent
SHIPPED = HERE.parent / 'industry-ink'
FONT = '/System/Library/Fonts/STHeiti Light.ttc'
FACTORS = [('轉', 'turn'), ('缺', 'shortage'), ('漲', 'price'), ('財', 'earnings')]


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def render(data, out_dir, font_path=FONT):
    """與原版 render-events.py 逐行相同的繪圖，只有輸出目錄是參數。"""
    out_dir.mkdir(parents=True, exist_ok=True)
    def F(n):
        return ImageFont.truetype(font_path, n)
    ink = '#253d37'; red = '#ad4936'; green = '#386958'; paper = '#f7f3e9'; gray = '#74776d'
    written = []
    for fac, slug in FACTORS:
        im = Image.new('RGB', (1600, 950), paper); d = ImageDraw.Draw(im)
        d.text((65, 25), fac + '｜新聞出現以後，股價怎麼走？', font=F(45), fill=ink)
        for k, e in enumerate(x for x in data['results'] if x['factor'] == fac):
            left = 65 + k * 780; top = 110
            d.text((left, top), e['name'] + ' ' + e['symbol'], font=F(37), fill=ink)
            d.text((left, top + 55), e['date_label'], font=F(24), fill=gray)
            for i, t in enumerate([e['headline'][j:j + 18] for j in range(0, len(e['headline']), 18)]):
                d.text((left, top + 90 + i * 34), t, font=F(27), fill=ink)
            vals = [0] + [x['reference_adjusted_change_pct'] for x in e['series']]
            lo = min(-10, min(vals) - 8); hi = max(20, max(vals) + 10)
            x0 = left + 65; x1 = left + 655; y0 = top + 205; y1 = top + 500
            py = lambda v: y1 - (v - lo) / (hi - lo) * (y1 - y0)
            for v in [lo, 0, hi]:
                yy = py(v); d.line((x0, yy, x1, yy), fill='#d1ccbf', width=2)
                d.text((left, yy - 10), f'{v:.0f}%', font=F(20), fill=gray)
            pts = [(x0 + i / (len(vals) - 1) * (x1 - x0), py(v)) for i, v in enumerate(vals)]
            d.line(pts, fill=red, width=4)
            d.ellipse((pts[-1][0] - 6, pts[-1][1] - 6, pts[-1][0] + 6, pts[-1][1] + 6), fill=red)
            d.text((x0, y1 + 16), e['base_date'], font=F(19), fill=gray)
            d.text((x1 - 205, y1 + 16), e['end_date'], font=F(19), fill=gray)
            d.text((left, top + 570), '三個月期末', font=F(25), fill=ink)
            d.text((left + 290, top + 553), f"{e['reference_adjusted_change_pct']:+.2f}%", font=F(48),
                   fill=red if e['reference_adjusted_change_pct'] >= 0 else green)
            d.text((left, top + 630),
                   f"期間最高 {e['highest_close_change_pct']:+.2f}%  /  最低 {e['lowest_close_change_pct']:+.2f}%",
                   font=F(25), fill=ink)
            d.text((left, top + 675), f"未還原期末價差 {e['raw_price_change_pct']:+.2f}%", font=F(22), fill=gray)
        d.text((65, 850), 'TWSE日收盤｜發布前收盤為基準；三個日曆月｜除權息參考價調整，非精確含息總報酬', font=F(23), fill=gray)
        d.text((65, 888), '8個人工選取的歷史事件，每因子2例；不是全市場勝率，也不是新聞後可實現的買賣報酬。', font=F(23), fill=gray)
        target = out_dir / f'events-{slug}.png'
        im.save(target, optimize=True)
        written.append((f'events-{slug}.png', fac, target))
    return written


def provenance(data_path, font_path=FONT):
    data = json.loads(Path(data_path).read_text(encoding='utf-8'))
    return {
        'renderer': {'path': str(Path(__file__).resolve().relative_to(HERE.parent.parent)), 'sha256': sha256(__file__)},
        'data': {'path': str(Path(data_path).resolve().name), 'sha256': sha256(data_path),
                 # 這一格是資料自己宣告的上游輸入雜湊，由 build-event-study.py 寫入。
                 # 它讓這條鏈再往上接一層，而不是停在「這份結果檔」。
                 'input_sha256': data.get('input_sha256'), 'as_of': data.get('as_of')},
        'environment': {'python': platform.python_version(), 'pillow': PIL.__version__,
                        'platform': f'{platform.system()} {platform.release()} {platform.machine()}',
                        'font': {'path': font_path, 'bytes': Path(font_path).stat().st_size, 'sha256': sha256(font_path)}},
    }


def pixel_compare(a, b):
    """byte 不同的時候才問的問題：畫出來的東西一樣嗎？"""
    ia, ib = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    if ia.size != ib.size:
        return {'identical': False, 'reason': f'尺寸不同 {ia.size} vs {ib.size}'}
    pa, pb = ia.tobytes(), ib.tobytes()
    if pa == pb:
        return {'identical': True, 'differing_pixels': 0, 'max_channel_delta': 0}
    diff = [abs(x - y) for x, y in zip(pa, pb) if x != y]
    return {'identical': False, 'differing_subpixels': len(diff), 'total_subpixels': len(pa),
            'max_channel_delta': max(diff), 'mean_channel_delta': round(sum(diff) / len(diff), 4)}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--data', default=str(HERE / 'event-study-results.json'))
    ap.add_argument('--out', default=None,
                    help='輸出目錄。預設 ./rendered/，永遠不會是已出貨的 assets/industry-ink；'
                         '要覆蓋已審圖就得自己打出那個路徑。')
    ap.add_argument('--check', action='store_true', help='畫到暫存目錄後與已出貨的四張 PNG 比對')
    ap.add_argument('--manifest', nargs='?', const=str(HERE / 'event-chart-manifest.json'), default=None,
                    help='把出處鏈寫成 event-chart-manifest.json')
    args = ap.parse_args()

    data_path = Path(args.data).resolve()
    data = json.loads(data_path.read_text(encoding='utf-8'))
    prov = provenance(data_path)

    tmp = None
    if args.check and args.out is None:
        tmp = tempfile.mkdtemp(prefix='event-charts-')
        out_dir = Path(tmp)
    else:
        out_dir = Path(args.out).resolve() if args.out else (HERE / 'rendered')
    if out_dir.resolve() == SHIPPED.resolve() and args.out is None:
        sys.exit('拒絕在沒有 --out 的情況下寫進 assets/industry-ink')

    written = render(data, out_dir)
    report = {'result': 'rendered', 'out_dir': str(out_dir), 'provenance': prov, 'files': []}

    for name, fac, target in written:
        row = {'asset': name, 'factor': fac, 'bytes': target.stat().st_size, 'sha256': sha256(target)}
        if args.check:
            shipped = SHIPPED / name
            if not shipped.exists():
                row['check'] = {'shipped_present': False}
            else:
                same = sha256(shipped)
                row['check'] = {'shipped_present': True, 'shipped_sha256': same,
                                'byte_identical': same == row['sha256']}
                if same != row['sha256']:
                    row['check']['pixels'] = pixel_compare(target, shipped)
                    row['check']['shipped_bytes'] = shipped.stat().st_size
        report['files'].append(row)

    if args.check:
        byte_ok = all(f['check'].get('byte_identical') for f in report['files'] if 'check' in f)
        pixel_ok = all(f['check'].get('byte_identical') or f['check'].get('pixels', {}).get('identical')
                       for f in report['files'] if 'check' in f)
        report['byte_reproducible'] = byte_ok
        report['pixel_reproducible'] = pixel_ok

    if args.manifest:
        manifest = {
            'kind': 'event_study_chart',
            'built_by': 'render-event-charts.py, from assets/factor-event-study/event-study-results.json',
            'reproduce': 'python3 assets/factor-event-study/render-event-charts.py --check',
            **prov,
            # byte_reproducible 只有在真的跑過 --check 並相符時才會是 true。
            # 沒跑過就留 null——不能拿「現在磁碟上那張 PNG 的雜湊」當再生證據，
            # 那正是這份 manifest 要取代掉的東西。
            'byte_reproducible': report.get('byte_reproducible'),
            'pixel_reproducible': report.get('pixel_reproducible'),
            'files': [{'asset': f['asset'], 'factor': f['factor'], 'bytes': f['bytes'], 'sha256': f['sha256']}
                      for f in report['files']],
        }
        Path(args.manifest).write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        report['manifest'] = args.manifest

    print(json.dumps(report, ensure_ascii=False, indent=1))
    if tmp:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
