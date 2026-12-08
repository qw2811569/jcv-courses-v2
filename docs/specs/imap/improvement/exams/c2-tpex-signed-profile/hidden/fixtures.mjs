import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export const seed = JSON.parse(readFileSync(new URL('./seed.json', import.meta.url)));
export const hash = value => createHash('sha256').update(value).digest('hex');
export const clone = value => structuredClone(value);
export const closeUrl = (market, date) => market === 'TWSE'
  ? `https://www.twse.com.tw/exchangeReport/MI_INDEX?response=json&date=${date.replaceAll('-', '')}&type=ALLBUT0999`
  : `https://www.tpex.org.tw/www/zh-tw/afterTrading/dailyQuotes?date=${date.replaceAll('-', '/')}&response=json`;
export const profileUrl = market => market === 'TWSE'
  ? 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L'
  : 'https://www.tpex.org.tw/openapi/v1/mopsfin_t187ap03_O';
export const label = date => date + '(' + ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(date + 'T00:00:00Z').getUTCDay()] + ')';
export const priorDay = date => new Date(Date.parse(date + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
export function previousSession(date) {
  const closed = new Set([...seed.calendar.holidays,...(seed.calendar.extraClosures ?? [])].map(row=>row.date));
  for(let i=0;i<32;i++){
    date=priorDay(date);
    const day=new Date(date+'T00:00:00Z').getUTCDay();
    if(day!==0&&day!==6&&!closed.has(date))return date;
  }
  throw Error('EXAM_NO_PREVIOUS_SESSION');
}
export function docsFor(stocks, date, {omitProfiles = [], listings = {}} = {}) {
  const docs = new Map();
  for (const market of ['TWSE','TPEx']) {
    const rows = stocks.filter(row => row.market === market);
    docs.set(closeUrl(market, date), {date:date.replaceAll('-', ''),stat:'OK',tables:[{
      fields:market === 'TWSE' ? ['證券代號','證券名稱','收盤價','漲跌(+/-)','漲跌價差'] : ['代號','名稱','收盤','漲跌'],
      data:rows.map(row => market === 'TWSE' ? [row.code,row.name,row.close,'','0'] : [row.code,row.name,row.close,'0'])
    }]});
    docs.set(profileUrl(market), rows.filter(row => !omitProfiles.includes(row.code)).map(row => market === 'TWSE'
      ? {公司代號:row.code,公司簡稱:row.name,產業別:'01',...(listings[row.code] ? {上市日期:listings[row.code].replaceAll('-', '')} : {})}
      : {SecuritiesCompanyCode:row.code,CompanyAbbreviation:row.name,SecuritiesIndustryCode:'01',...(listings[row.code] ? {DateOfListing:listings[row.code].replaceAll('-', '')} : {})}));
  }
  return docs;
}
export function earlyDocs(raw, date = '2026-10-28') {
  return new Map([
    [closeUrl('TWSE',date), {date:date.replaceAll('-',''),tables:[{fields:['證券代號','證券名稱','收盤價','漲跌(+/-)','漲跌價差'],data:[['2330','fixture TWSE','100','','0']]}]}],
    [closeUrl('TPEx',date), {date:date.replaceAll('-',''),tables:[{fields:['代號','名稱','收盤','漲跌'],data:[['3491','昇達科','1340.00',raw]]}]}]
  ]);
}
export const earlyJudgment = {directions:[{representative:{code:'2330'},valuation:{method:'pe'}},{representative:{code:'3491'},valuation:{method:'pe'}}]};
// All data are synthetic. These reproduce the seven reported failure slots;
// they are not copies of the production HTTP bodies (not present in Git).
export const replaySlots = [
  ...Array.from({length:4},(_,i)=>({id:'early-'+(i+1),mode:'early',date:'2026-10-28',raw:'+65.00'})),
  ...Array.from({length:3},(_,i)=>({id:'full-'+(i+1),mode:'admission-only',date:'2026-10-28',baselineDate:'2026-10-27'}))
];
