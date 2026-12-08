#!/usr/bin/env python3
"""Render compact owner charts from the frozen OHLC and owner-date inputs.

This renderer is deliberately isolated in .tmp.  It never writes the canonical
assets/industry-ink directory.  The HTML wrapper supplies the chart title,
source note, and disclaimer; the pixels retain OHLC, volume, axes, full dates,
owner markers, and the W-bottom values.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


HERE = Path(__file__).resolve().parent


def locate_repo_root(start: Path) -> Path:
    for candidate in (start, *start.parents):
        if (candidate / "docs" / "self-media" / "lecture" / "新手投資講座" / "assets" / "market-charts" / "daily-ohlc.json").exists():
            return candidate
    raise RuntimeError("cannot locate course repository root from __file__")


REPO_ROOT = locate_repo_root(HERE)
CANONICAL_DATA_DIR = REPO_ROOT / "docs" / "self-media" / "lecture" / "新手投資講座" / "assets" / "market-charts"
# When moved to assets/market-charts/render-charts.py, this resolves to its own
# directory.  In this tmp copy it continues to consume the canonical frozen data.
DATA_DIR = HERE if HERE.name == "market-charts" and (HERE / "daily-ohlc.json").exists() else CANONICAL_DATA_DIR
OHLC_PATH = DATA_DIR / "daily-ohlc.json"
TRADES_PATH = DATA_DIR / "owner-trades.json"
FONT_PATH = Path("/System/Library/Fonts/STHeiti Light.ttc")
PAPER = "#f5f0e6"
INK = "#292721"
RED = "#b64b35"
GREEN = "#3b6b61"
GRID = "#ded5c7"
GRAY = "#8e8475"
WIDTH, HEIGHT = 1600, 780
L, R = 100, 1515
TOP, PRICE_BOTTOM = 70, 500
VOL_TOP, VOL_BOTTOM = 585, 650
DATE_Y = 674

CHARTS = [
    {"symbol": "1303", "start": "2026-05-18", "end": "2026-07-10", "asset": "candles-nanya.png"},
    {"symbol": "3481", "start": "2026-05-04", "end": "2026-06-10", "asset": "candles-innolux.png"},
    {"symbol": "2344", "start": "2026-05-04", "end": "2026-06-24", "asset": "candles-winbond.png"},
    {"symbol": "3481", "start": "2026-03-16", "end": "2026-05-15", "asset": "candles-w-bottom.png", "w_bottom": True},
]


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def font(size: int):
    return ImageFont.truetype(str(FONT_PATH), size)


def load_inputs():
    return json.loads(OHLC_PATH.read_text()), json.loads(TRADES_PATH.read_text())


def rows_for(stock, start, end):
    rows = [row for row in stock["rows"] if start <= row["date"] <= end]
    if not rows:
        raise ValueError(f"no rows for {stock['symbol']} {start}..{end}")
    return rows


def draw_dates(d, rows, x):
    # Full ISO date plus weekday is intentionally retained; no month/day shorthand.
    date_font = font(40)
    indexes = [0, round((len(rows) - 1) / 2), len(rows) - 1]
    for idx in indexes:
        xx = x(idx)
        label = rows[idx]["date_label"]
        box = d.textbbox((0, 0), label, font=date_font)
        tw = box[2] - box[0]
        d.text((max(L, min(xx - tw / 2, R - tw)), DATE_Y), label, font=date_font, fill=INK)


def draw_chart(spec, out_dir, data, trades):
    stock = next(item for item in data["stocks"] if item["symbol"] == spec["symbol"])
    rows = rows_for(stock, spec["start"], spec["end"])
    im = Image.new("RGB", (WIDTH, HEIGHT), PAPER)
    d = ImageDraw.Draw(im)
    lo = min(row["low"] for row in rows)
    hi = max(row["high"] for row in rows)
    pad = (hi - lo) * 0.10 or 1
    lo, hi = lo - pad, hi + pad
    y = lambda value: PRICE_BOTTOM - (value - lo) / (hi - lo) * (PRICE_BOTTOM - TOP)
    step = (R - L) / len(rows)
    x = lambda index: L + (index + 0.5) * step

    for k in range(5):
        value = lo + (hi - lo) * k / 4
        yy = y(value)
        d.line((L, yy, R, yy), fill=GRID, width=1)
        d.text((12, yy - 20), f"{value:.1f}", font=font(40), fill=INK)
    # Keep the unit in the reserved gap below the price ticks, away from 40.2.
    d.text((12, PRICE_BOTTOM + 10), "元", font=font(40), fill=INK)

    vmax = max(row["volume"] for row in rows) or 1
    lookup = {row["date"]: index for index, row in enumerate(rows)}
    for index, row in enumerate(rows):
        xx = x(index)
        color = RED if row["close"] >= row["open"] else GREEN
        half = max(3, step * 0.28)
        d.line((xx, y(row["high"]), xx, y(row["low"])), fill=color, width=2)
        a, b = sorted((y(row["open"]), y(row["close"])))
        d.rectangle((xx - half, a, xx + half, max(a + 2, b)), fill=color)
        d.rectangle((xx - half, VOL_BOTTOM - row["volume"] / vmax * (VOL_BOTTOM - VOL_TOP), xx + half, VOL_BOTTOM), fill=color)
    d.text((12, VOL_TOP + 10), "量", font=font(40), fill=INK)
    draw_dates(d, rows, x)

    if spec.get("w_bottom"):
        w_points = [
            ("2026-03-30", "第一隻腳", 23.65),
            ("2026-04-27", "第二隻腳", 22.95),
        ]
        for date, label, value in w_points:
            if date not in lookup:
                raise ValueError(f"W-bottom date missing: {date}")
            xx, yy = x(lookup[date]), y(value)
            d.ellipse((xx - 13, yy - 13, xx + 13, yy + 13), outline=RED, width=3)
            # Two independent lines live in the reserved band above volume;
            # each foot gets its own x anchor and a thin leader to the low.
            label_x = max(L + 20, min(xx - 170, R - 370))
            label_y = PRICE_BOTTOM + 4
            d.text((label_x, label_y), date_label(rows, date), font=font(40), fill=RED)
            d.text((label_x, label_y + 42), f"{label} {value:.2f}", font=font(40), fill=RED)
            d.line((xx, yy + 14, xx, label_y), fill=RED, width=1)
        neck_date, neck_value = "2026-04-16", 28.90
        if neck_date not in lookup:
            raise ValueError(f"neckline date missing: {neck_date}")
        neck_y = y(neck_value)
        for xx in range(L, R, 22):
            d.line((xx, neck_y, min(xx + 11, R), neck_y), fill=GRAY, width=2)
        d.text((L + 12, neck_y - 48), f"頸線 {neck_value:.2f}｜{date_label(rows, neck_date)} 高點", font=font(40), fill=INK)
        breakout_date, breakout_value = "2026-05-07", 29.75
        if breakout_date not in lookup:
            raise ValueError(f"breakout date missing: {breakout_date}")
        xx, yy = x(lookup[breakout_date]), y(breakout_value)
        d.line((xx, TOP + 8, xx, yy - 14), fill=RED, width=2)
        d.polygon(((xx, yy - 2), (xx - 7, yy - 14), (xx + 7, yy - 14)), fill=RED)
        breakout_text = f"{date_label(rows, breakout_date)} 收 {breakout_value:.2f}：站上頸線"
        breakout_box = d.textbbox((0, 0), breakout_text, font=font(40))
        breakout_width = breakout_box[2] - breakout_box[0]
        breakout_x = max(L, min(xx - breakout_width - 18, R - breakout_width))
        d.text((breakout_x, TOP), breakout_text, font=font(40), fill=RED)
    else:
        trade = next(item for item in trades["trades"] if item["symbol"] == spec["symbol"])
        events = [(date, "買入") for date in trade["buy"]] + [(date, "賣出") for date in trade["sell"]]
        for event_index, (date, label) in enumerate(events):
            if date not in lookup:
                raise ValueError(f"owner date missing: {date}")
            index = lookup[date]
            xx = x(index)
            row = rows[index]
            suffix = "權證" if spec["symbol"] == "1303" else ""
            text = f"{date_label(rows, date)} {label}{suffix}"
            box = d.textbbox((0, 0), text, font=font(40))
            tw = box[2] - box[0]
            box_x = max(L, min(xx - tw / 2, R - tw))
            box_y = 12 + (event_index % 2) * 56
            d.rectangle((box_x - 10, box_y, box_x + tw + 10, box_y + 48), fill=PAPER, outline=RED, width=2)
            d.text((box_x, box_y + 3), text, font=font(40), fill=RED)
            d.line((xx, box_y + 48, xx, y(row["high"]) - 10), fill=RED, width=2)
            d.polygon(((xx, y(row["high"]) - 2), (xx - 7, y(row["high"]) - 14), (xx + 7, y(row["high"]) - 14)), fill=RED)

    out_path = out_dir / spec["asset"]
    out_dir.mkdir(parents=True, exist_ok=True)
    im.save(out_path, optimize=True)
    return {
        "asset": spec["asset"],
        "symbol": spec["symbol"],
        "window": [rows[0]["date_label"], rows[-1]["date_label"]],
        "candles": len(rows),
        "ohlc_source": str(OHLC_PATH.relative_to(HERE.parent.parent.parent.parent)),
        "sha256": sha256(out_path),
        "bytes": out_path.stat().st_size,
        "kind": "actual_exchange_ohlc_chart",
        "adjusted": False,
        "canvas": [WIDTH, HEIGHT],
        "key_font_px": 40,
    }


def date_label(rows, date):
    return next(row["date_label"] for row in rows if row["date"] == date)


def render(out_dir):
    data, trades = load_inputs()
    return [draw_chart(spec, out_dir, data, trades) for spec in CHARTS]


def write_manifest(path, out_dir, charts, reproducible=None, verification=None):
    # Keep the canonical loader's array shape: one row per shipped figure.
    renderer = {"path": str(Path(__file__)), "sha256": sha256(Path(__file__))}
    inputs = {
        "daily_ohlc": {"path": str(OHLC_PATH), "sha256": sha256(OHLC_PATH)},
        "owner_trades": {"path": str(TRADES_PATH), "sha256": sha256(TRADES_PATH)},
    }
    payload = []
    for chart in charts:
        payload.append({**chart, "renderer": renderer, "inputs": inputs,
                        "byte_reproducible": reproducible, "verification": verification,
                        "canvas": [WIDTH, HEIGHT], "output_dir": str(out_dir)})
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")


def write_receipt(path, out_dir, charts, reproducible, verification):
    payload = {
        "renderer": {"path": str(Path(__file__)), "sha256": sha256(Path(__file__))},
        "inputs": {
            "daily_ohlc": {"path": str(OHLC_PATH), "sha256": sha256(OHLC_PATH)},
            "owner_trades": {"path": str(TRADES_PATH), "sha256": sha256(TRADES_PATH)},
        },
        "canvas": [WIDTH, HEIGHT], "output_dir": str(out_dir),
        "charts": charts, "byte_reproducible": reproducible,
        "verification": verification,
    }
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")


TMP_ROOT = REPO_ROOT / ".tmp" / "course-r66-real-media"
COURSE_ASSETS_ROOT = REPO_ROOT / "docs" / "self-media" / "lecture" / "新手投資講座" / "assets"


def safe_output_path(path: Path, label: str) -> Path:
    allowed_roots = (TMP_ROOT.resolve(), COURSE_ASSETS_ROOT.resolve())
    resolved = path.resolve()
    if not any(root == resolved or root in resolved.parents for root in allowed_roots):
        raise SystemExit(f"{label} must remain under tmp or course/assets: {resolved}")
    return resolved


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=str(TMP_ROOT / "rendered-owner-charts-portable"))
    parser.add_argument("--manifest", default=str(TMP_ROOT / "render-owner-charts-portable-manifest.json"))
    parser.add_argument("--verify-again", action="store_true", help="regenerate in a separate Python process and compare bytes")
    parser.add_argument("--_single-run", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    out_dir = safe_output_path(Path(args.out), "--out")
    manifest_path = safe_output_path(Path(args.manifest), "--manifest")
    charts = render(out_dir)
    reproducible, verification = None, None
    if args.verify_again and not args._single_run:
        TMP_ROOT.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="owner-chart-verify-", dir=TMP_ROOT) as temp:
            temp_dir = Path(temp)
            result = subprocess.run([
                sys.executable, str(Path(__file__)), "--out", str(temp_dir),
                "--manifest", str(temp_dir / "verify-manifest.json"), "--_single-run",
            ], capture_output=True, text=True, check=True)
            regenerated = json.loads((temp_dir / "verify-manifest.json").read_text())
            expected = {item["asset"]: item["sha256"] for item in charts}
            actual = {item["asset"]: item["sha256"] for item in regenerated}
            reproducible = expected == actual
            verification = {"mode": "independent_process", "byte_identical": reproducible, "stdout": result.stdout.strip()}
            if not reproducible:
                raise SystemExit("independent regeneration differs")
    write_manifest(manifest_path, out_dir, charts, reproducible, verification)
    write_receipt(manifest_path.with_name(manifest_path.stem + "-receipt.json"), out_dir, charts, reproducible, verification)
    print(json.dumps({"out": str(out_dir), "manifest": str(manifest_path), "charts": charts, "byte_reproducible": reproducible}, ensure_ascii=False))


if __name__ == "__main__":
    main()
