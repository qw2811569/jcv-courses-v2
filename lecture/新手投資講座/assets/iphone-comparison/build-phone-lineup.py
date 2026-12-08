#!/usr/bin/env python3
"""把三張真實手機照片合成一張可嵌入投影的圖。

為什麼要合成成一張：`build-course-materials.mjs` 的 `clean()` 不放行 <img>
（allowlist 裡沒有），圖片進入頁面的唯一通道是結構化的 `figure` 欄位，而每張投影
只有一個 `figure` 槽。三張照片要出現在同一張投影上，就只能先合成。

為什麼不把 RAM／電池數字畫進圖裡：數字畫進 PNG 之後，任何 gate 都驗不到它。
主稿的 `.phone-specs` 已經帶著 128 MB／6 GB／8 GB 與電池 mAh，那是單一真相來源，
這張圖只負責「機器長什麼樣」。圖上只留年份與型號，其餘留在 HTML。

**不做等比縮放，也不宣稱等比。** 第一版我照機身高度（115 / 147.6 / 149.6 mm）
等比排了，然後看圖才發現那句話是假的：初代那張是斜放俯拍，畫面上的高度是透視
之後的高度，不是機身高度。三張照片的拍攝距離、角度、鏡頭都不同，本來就不能互相
量大小。所以改成三張等視覺高度並列，圖上明講「大小不可比較」——要比的是規格。

用法：
    python3 build-phone-lineup.py                 # 輸出到 ./rendered/
    python3 build-phone-lineup.py --out /tmp/x
    python3 build-phone-lineup.py --manifest      # 一併寫 phone-photo-manifest.json

預設 **不會** 寫進 assets/industry-ink。要放進出貨資產必須自己打出那個路徑。
"""
import argparse
import hashlib
import json
import platform
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps
import PIL

HERE = Path(__file__).resolve().parent
PHOTOS = HERE / 'photos'
SHIPPED = HERE.parent / 'industry-ink'
FONT = '/System/Library/Fonts/STHeiti Light.ttc'

PAPER = '#f4eee1'   # deck 的奶油紙色（body.deck --paper）
INK = '#191712'     # deck 的黑字（--ink）
BRICK = '#9e4527'   # deck 的磚紅（--brick）
MUTED = '#6d6555'

# crop 是 (left, top, right, bottom) 的比例，對 EXIF 轉正後的影像取。
# body_mm 是機身高度，用來決定三支在圖上的相對大小。
DEVICES = [
    {'key': 'orig-2007', 'file': 'orig-2007-candidate-a.jpg', 'year': '2007', 'name': '初代 iPhone',
     'body_mm': 115.0, 'crop': (0.09, 0.10, 0.93, 0.90), 'angled': True},
    {'key': '15-2023', 'file': '15-2023-candidate-a.jpg', 'year': '2023', 'name': 'iPhone 15',
     'body_mm': 147.6, 'crop': (0.020, 0.195, 0.245, 0.815)},
    {'key': '16pro-2024', 'file': '16pro-2024-candidate-c.jpg', 'year': '2024', 'name': 'iPhone 16 Pro',
     'body_mm': 149.6, 'crop': (0.205, 0.045, 0.775, 0.700)},
]


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def load_crop(device):
    im = ImageOps.exif_transpose(Image.open(PHOTOS / device['file'])).convert('RGB')
    w, h = im.size
    l, t, r, b = device['crop']
    return im.crop((int(w * l), int(h * t), int(w * r), int(h * b)))


def build(out_path, width=1500, height=640):
    canvas = Image.new('RGB', (width, height), PAPER)
    draw = ImageDraw.Draw(canvas)
    font_year = ImageFont.truetype(FONT, 30)
    font_name = ImageFont.truetype(FONT, 34)
    font_foot = ImageFont.truetype(FONT, 22)

    # 三張等視覺高度並列。不照 body_mm 縮放——見檔頭：斜放那張的畫面高度
    # 不是機身高度，照它縮放會讓圖上的大小關係是假的。
    top_pad, label_block, foot = 26, 0, 26
    max_px = height - top_pad - label_block - foot
    col_w = width // 3
    placed = []
    for i, d in enumerate(DEVICES):
        crop = load_crop(d)
        target_h = max_px
        scale = target_h / crop.height
        target_w = int(crop.width * scale)
        if target_w > col_w - 60:                      # 寬度也要放得下
            scale = (col_w - 60) / crop.width
            target_w, target_h = col_w - 60, int(crop.height * scale)
        img = crop.resize((target_w, target_h), Image.LANCZOS)
        cx = col_w * i + col_w // 2
        # 僅為排版底部對齊，不代表真實機身高度比例。
        y = top_pad + (max_px - target_h)
        canvas.paste(img, (cx - target_w // 2, y))
        placed.append({**{k: d[k] for k in ('key', 'file', 'year', 'name', 'body_mm')},
                       'angled': bool(d.get('angled')), 'drawn_px': [target_w, target_h],
                       'column_center': cx, 'scaled_to_body_mm': False})
    # Model names, years, specifications and angle caveats are HTML text in
    # the lesson. They remain readable when the photographs are scaled down.
    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, quality=86, optimize=True, progressive=True)
    return placed


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', default=None, help='輸出目錄；預設 ./rendered/，永遠不會是 assets/industry-ink')
    ap.add_argument('--name', default='phone-lineup.jpg')
    ap.add_argument('--manifest', nargs='?', const=str(HERE / 'phone-photo-manifest.json'), default=None)
    ap.add_argument('--check', default=None,
                    help='拿重建的結果去比對已出貨的那一份（給路徑）。沒跑過這個，manifest 的 '
                         'byte_reproducible 只能是 null——不能拿「當下那張圖的雜湊」當再生證據。')
    args = ap.parse_args()

    out_dir = Path(args.out).resolve() if args.out else (HERE / 'rendered')
    if args.out is None and out_dir.resolve() == SHIPPED.resolve():
        raise SystemExit('拒絕在沒有 --out 的情況下寫進 assets/industry-ink')
    out_path = out_dir / args.name
    placed = build(out_path)

    sources = json.loads((HERE / 'photo-sources.json').read_text(encoding='utf-8')) \
        if (HERE / 'photo-sources.json').exists() else {}
    report = {
        'result': 'built',
        'out': str(out_path),
        'bytes': out_path.stat().st_size,
        'sha256': sha256(out_path),
        'under_figure_budget': out_path.stat().st_size <= 700_000,
        'devices': placed,
        'environment': {'python': platform.python_version(), 'pillow': PIL.__version__,
                        'font': {'path': FONT, 'sha256': sha256(FONT)}},
        'inputs': [{'file': d['file'], 'sha256': sha256(PHOTOS / d['file']),
                    'bytes': (PHOTOS / d['file']).stat().st_size} for d in DEVICES],
        'renderer': {'path': 'assets/iphone-comparison/build-phone-lineup.py', 'sha256': sha256(__file__)},
        'sources_file': {'path': 'assets/iphone-comparison/photo-sources.json',
                         'sha256': sha256(HERE / 'photo-sources.json') if (HERE / 'photo-sources.json').exists() else None},
        # null 代表「沒有跑過 --check」，不是「沒問題」。fail-closed。
        'byte_reproducible': None,
    }
    if args.check:
        shipped = Path(args.check).resolve()
        if not shipped.exists():
            report['check'] = {'shipped_present': False, 'path': str(shipped)}
        else:
            same = sha256(shipped)
            report['check'] = {'shipped_present': True, 'path': str(shipped),
                               'shipped_sha256': same, 'byte_identical': same == report['sha256']}
            report['byte_reproducible'] = same == report['sha256']
    report['files'] = [{'asset': args.name, 'sha256': report['sha256'], 'bytes': report['bytes']}]
    if args.manifest:
        Path(args.manifest).write_text(json.dumps({**report, 'sources': sources},
                                                  ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        report['manifest'] = args.manifest
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    main()
