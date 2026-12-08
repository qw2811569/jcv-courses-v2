#!/usr/bin/env python3
"""Rebuild the frozen event-candle input without mutating the source checkout."""
import argparse
import hashlib
import json
from datetime import date
from pathlib import Path

EXPECTED_NAMES = {
    "2337": "旺宏",
    "2408": "南亞科",
    "6669": "緯穎",
    "3481": "群創",
    "2344": "華邦電",
    "1301": "台塑",
    "2449": "京元電子",
}


def load(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    here = Path(__file__).resolve().parent
    course = here.parents[1] if here.name == "factor-event-study" else here.parents[2] / "docs/self-media/lecture/新手投資講座"
    factor = course / "assets/factor-event-study"
    market = course / "assets/market-charts"
    results = load(factor / "event-study-results.json")
    daily = load(market / "daily-ohlc.json")
    trades = load(market / "owner-trades.json")
    sources, by_symbol = [], {}
    for path in sorted((factor / "event-raw").glob("TWSE-*-*.json")):
        symbol = path.name.split("-")[1]
        if not symbol.isdigit():
            continue
        raw = load(path)
        fields = raw["fields"]
        sources.append({"path": str(path.relative_to(course)), "sha256": sha(path)})
        for row in raw["data"]:
            year, month, day = map(int, row[0].split("/"))
            dt = date(year + 1911, month, day)

            def number(label):
                return float(str(row[fields.index(label)]).replace(",", ""))

            try:
                candle = {
                    "date": dt.isoformat(),
                    "date_label": dt.strftime("%Y-%m-%d(%a)"),
                    "open": number("開盤價"),
                    "high": number("最高價"),
                    "low": number("最低價"),
                    "close": number("收盤價"),
                    "volume": number("成交股數"),
                }
            except ValueError:
                continue
            assert candle["low"] <= min(candle["open"], candle["close"]) <= max(
                candle["open"], candle["close"]
            ) <= candle["high"], (symbol, candle)
            by_symbol.setdefault(symbol, {})[candle["date"]] = candle

    for stock in daily["stocks"]:
        if stock["symbol"] not in by_symbol:
            continue
        for candle in stock["rows"]:
            previous = by_symbol[stock["symbol"]].get(candle["date"])
            if previous:
                assert all(abs(previous[key] - candle[key]) < 0.01 for key in ("open", "high", "low", "close", "volume")), (
                    stock["symbol"], candle["date"]
                )
            else:
                by_symbol[stock["symbol"]][candle["date"]] = candle

    for path in (factor / "event-study-results.json", market / "daily-ohlc.json", market / "owner-trades.json"):
        sources.append({"path": str(path.relative_to(course)), "sha256": sha(path)})

    charts = []
    for event in results["results"]:
        # This catches the high-cost identity failure requested in the brief:
        # 2408 is 南亞科; 南亞 is 1303.  The current frozen sample contains
        # 1301 台塑 and has no 1303 event, so no company is silently relabelled.
        expected = EXPECTED_NAMES.get(event["symbol"])
        assert expected == event["name"], (event["id"], event["symbol"], event["name"], expected)
        start, statistics_end = event["base_date"][:10], event["end_date"][:10]
        trade = next((item for item in trades["trades"] if item["symbol"] == event["symbol"]), None)
        owner_dates = (trade["buy"] + trade["sell"]) if trade else []
        display_end = max([statistics_end] + owner_dates)
        rows = [candle for day, candle in sorted(by_symbol[event["symbol"]].items()) if start <= day <= display_end]
        assert rows and rows[0]["date"] == start and rows[-1]["date"] == display_end, (event["id"], start, display_end)
        closes = {candle["date"]: candle["close"] for candle in rows}
        for series_point in event["series"]:
            assert abs(closes[series_point["date"]] - series_point["close"]) < 0.0001, (event["id"], series_point)
        points = []
        if trade:
            for label, key in (("買入", "buy"), ("賣出", "sell")):
                for day in trade[key]:
                    assert day in closes, (event["id"], day)
                    points.append({"date": day, "label": label})
        charts.append({
            "event": event,
            "rows": rows,
            "trades": points,
            "display_end": display_end,
            "statistics_end": statistics_end,
            "extended_for_owner_trades": display_end > statistics_end,
        })

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps({
        "sources": sources,
        "charts": charts,
        "identity_checks": {
            "2408": "南亞科",
            "1303": "南亞 (no frozen event in this 8-case sample)",
            "1301": "台塑",
        },
        "note": "OHLC from frozen TWSE raw files; owner dates only, not execution prices; extension beyond event window excluded from 3-month statistics",
    }, ensure_ascii=False, indent=2) + "\n")
    print(f"wrote {args.output} ({sha(args.output)})")


if __name__ == "__main__":
    main()
