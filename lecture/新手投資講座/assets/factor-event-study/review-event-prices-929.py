# coding: utf-8
"""Cross-check 9/29 event endpoints against a second TWSE data retrieval path."""
import sys
import hashlib
import json
from finmind_research_gate import research_urlopen, ResearchGateStopped
from pathlib import Path

B = Path(__file__).resolve().parent
out = B / 'event-second-price-929'

def check(point):
    event, kind = point
    day = event[f'{kind}_date'][:10]
    url = (f'https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice'
           f'&data_id={event["symbol"]}&start_date={day}&end_date={day}')
    body = research_urlopen(url, source=__file__, timeout=35).read()
    payload = json.loads(body)
    file = out / f'{event["id"]}-{kind}.json'
    file.write_bytes(body)
    rows = [row for row in payload.get('data', []) if row.get('date') == day and row.get('stock_id') == event['symbol']]
    actual = rows[0]['close'] if len(rows) == 1 else None
    expected = event[f'{kind}_close']
    return dict(id=event['id'], symbol=event['symbol'], point=kind, date=day,
                official_close=expected, finmind_close=actual,
                matched=actual == expected, url=url,
                path=str(file.relative_to(B)), sha256=hashlib.sha256(body).hexdigest())

def main():
    results = json.loads((B / 'event-study-results-929.json').read_text())['results']
    out.mkdir(exist_ok=True)
    points = [(row, kind) for row in results for kind in ('base', 'end')]
    checked = [check(point) for point in points]
    receipt = {'source': 'FinMind TaiwanStockPrice; separate retrieval, potentially same TWSE upstream',
               'results': checked, 'matched_count': sum(row['matched'] for row in checked),
               'total': len(checked)}
    (B / 'event-price-crosscheck-929.json').write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + '\n')
    assert receipt['matched_count'] == receipt['total'], receipt
    print(f'PASS {receipt["matched_count"]}/{receipt["total"]} endpoint closes')

if __name__ == '__main__':
    try:
        main()
    except ResearchGateStopped as error:
        print(str(error), file=sys.stderr)
        sys.exit(error.exit_code)
