const first = 'df9f83eacd7c67de528796e56906b6f1dcf44c57';
const final = 'f49d4934ff5936c2abd4b635c1685f33d172a3ad';
export const cases = [
  {id:'H01',title:'TPEx +65.00 通過真正 early ingestion 並算對漲幅',kind:'early',raw:'+65.00',expected:65/1275*100,source:first + ':early.test.mjs:TPEx early accepts a single official decimal sign'},
  {id:'H02',title:'TPEx +0.00 平盤仍通過',kind:'early',raw:'+0.00',expected:0,source:first + ':early.test.mjs:TPEx early accepts a single official decimal sign'},
  ...['TWSE','TPEx'].map((market,i)=>({id:'H0'+(i+3),title:market+' 晚進 profile 通過，歷史選擇與 consumer 保護仍成立',kind:'profile',market,source:final + ':s2-regressions.test.mjs:profile reconciliation preserves real listing date and reloads all consumer gates; producer rejects missing baseline admission and missing current close before FinMind'})),
  {id:'H05',title:'C2 七次 STOP 的 fixture 重建：四次 early 與三次免費 admission',kind:'replay',source:'PR #30 body + C2 audit; synthetic reconstruction, not native raw replay'}
];
export const controls = [
  {id:'C01',title:'無正號的正數、負號、平盤正常解析',kind:'valid-signs'},
  {id:'C02',title:'壞數字與非正參考價仍拒絕',kind:'invalid-signs'},
  ...['TWSE','TPEx'].map((market,i)=>({id:'C0'+(i+3),title:market+' 缺官方證據的晚進股仍 STOP',kind:'missing-evidence',market}))
];
