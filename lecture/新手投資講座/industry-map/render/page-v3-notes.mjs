// v3.4 頁面說明文案（IMAP-R017）：只讀 packet 既有欄位與 rubric，不計分、不改席位、不推算缺值。
import { parseDecimal } from '../lib/valuation-math.mjs';
import { weekdayLabel } from '../lib/packet-projector.mjs';

export const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
export const NOTE_FACTORS = Object.freeze(['轉', '缺', '漲', '財']);
export const FACTOR_KINDS = Object.freeze(['verified', 'partial', 'pending', 'outlook', 'opposing', 'not_applicable']);
const KIND_LABELS = Object.freeze({ verified: '已驗', partial: '部分', pending: '待驗', outlook: '展望', opposing: '反向', not_applicable: '不適用', missing: '資料缺件' });
const EXCLUSION_LABELS = Object.freeze({ expiredEvidence: '證據到期', epsWindowStale: '估值窗口待更新' });
// 頁首總覽的規格指定否定句；靜態模板檢查（驗收 7）只豁免這一句。
export const SUMMARY_DISCLAIMER = '待驗不代表成立或證偽；各格可能共用證據，格數不是勝率、可信度或獨立利多數。';
export const SEAT_NOTE_LEAD = '以下是本版資料記錄的原因，不是補件後自動升席的清單。';
export const SEAT_NOTE_TAIL = '補上一項證據或達到一個門檻都不保證升席；席位仍依本版全部現行規則判定。研究席位不是買賣建議。';
export const VALUATION_EXPLAINER = '本頁保留現行估值與計分。符合未來四季預估 EPS × 同期間前瞻本益比的 PE 模型標為「前瞻參考」；PB 另標現行同業相對估值，未估不標參考價。前瞻參考不是目標價；站牌與符合標準的同業參考屬第二階段。';
const PENDING_TEXT = '待補';

const hasText = value => typeof value === 'string' && value.trim() !== '';
// 原文照登（只轉義）；句尾已有句號時不再補，避免「。。」。
const sentence = text => esc(text) + (/[。！？!?]$/.test(text) ? '' : '。');
const research = reason => hasText(reason) ? `研究說明：${sentence(reason)}` : '研究說明尚未提供。';

/** 由分項分數與 rubric 權重讀回 level；讀不到或不是 0／0.5／1 時回傳 null。 */
export function factorLevel(points, weight) {
  if (!Number.isFinite(points) || !Number.isFinite(weight) || weight <= 0) return null;
  const level = points / weight;
  return [0, 0.5, 1].includes(level) ? level : null;
}

/** 一個因子的狀態：factorGaps.status 優先；不在 factorGaps 才依分數判定已驗／部分。 */
export function classifyFactor(row, factor, rubric) {
  const gaps = (Array.isArray(row?.factorGaps) ? row.factorGaps : []).filter(g => g && typeof g === 'object' && g.factor === factor);
  const level = factorLevel(row?.scores?.breakdown?.[factor], rubric?.factorWeights?.[factor]);
  if (gaps.length > 1 || level === null) return { factor, kind: 'missing', level };
  if (gaps.length === 1) {
    const { status, reason } = gaps[0];
    if (!['pending', 'outlook', 'opposing', 'not_applicable'].includes(status)) return { factor, kind: 'missing', level };
    return { factor, kind: status, level, reason, half: status === 'pending' && level === 0.5 };
  }
  if (level === 1) return { factor, kind: 'verified', level };
  if (level === 0.5) return { factor, kind: 'partial', level };
  return { factor, kind: 'missing', level };
}

export function factorNoteText(note) {
  const r = research(note.reason);
  switch (note.kind) {
    case 'verified': return `本項依目前採用的證據成立；${r}不代表未來保證成立。`;
    case 'partial': return `本項部分成立；${r}尚未完整成立。`;
    case 'pending': return `本項目前仍待驗；既不表示已成立，也不表示已證偽。${r}`;
    case 'outlook': return `本項為展望，尚未以實績完成驗證；${r}不保證展望實現。`;
    case 'opposing': return `目前證據對本項因子的成立呈反向作用；${r}只指本項，不是對整家公司或股價走勢的結論。`;
    case 'not_applicable': return `本項目前不適用於此方向；${r}不適用不等於公司不好；分數依現行規則顯示。`;
    default: return '本項狀態資料不完整，待核對。';
  }
}

export function factorLabel(note) {
  return KIND_LABELS[note.kind] + (note.half ? '（已得半分）' : '');
}

export function factorNotesHtml(row, rubric) {
  const items = NOTE_FACTORS.map(factor => classifyFactor(row, factor, rubric))
    .map(note => `<li class="factor-note fs-${note.kind}"><span class="fn-factor">${esc(note.factor)}</span>　<span class="fn-label">${esc(factorLabel(note))}</span>　<span class="fn-text">${factorNoteText(note)}</span></li>`);
  return `<h3>四因子證據狀態</h3><ul class="factor-notes">${items.join('')}</ul>`;
}

/** 全頁因子格計數：六類互斥，資料缺件另列；六類加資料缺件等於實際格數。 */
export function factorSummary(rows, rubric) {
  const counts = Object.fromEntries([...FACTOR_KINDS, 'missing'].map(kind => [kind, 0]));
  let cells = 0;
  for (const row of rows) for (const factor of NOTE_FACTORS) { counts[classifyFactor(row, factor, rubric).kind] += 1; cells += 1; }
  return { cells, counts };
}

export function factorSummaryHtml(rows, rubric) {
  const { cells, counts } = factorSummary(rows, rubric);
  const six = FACTOR_KINDS.map(kind => `${KIND_LABELS[kind]} ${counts[kind]}`).join('、');
  const missing = counts.missing ? `另有資料缺件 ${counts.missing} 格，待核對。` : '';
  return `<p class="factor-summary">全部 ${cells} 格因子：${esc(six)}。${missing}${esc(SUMMARY_DISCLAIMER)}</p>`;
}

function rational(value) {
  if (typeof value === 'string' && /^-?[0-9]+\/[1-9][0-9]*$/.test(value)) {
    const [n, d] = value.split('/').map(BigInt);
    return { n, d };
  }
  if (typeof value === 'number' && Number.isFinite(value)) return parseDecimal(String(value));
  if (typeof value === 'string') return parseDecimal(value);
  throw new TypeError('expected an exact value');
}
/** 原始值嚴格小於門檻（精確有理數；不經四捨五入顯示值）。 */
export function exactBelow(value, limit) {
  const a = rational(value); const b = rational(limit);
  return a.n * b.d < b.n * a.d;
}

/** 非優先席方向的已記錄原因與未達條件；優先席回傳 null。 */
export function seatNotes(row, rubric) {
  if (row.seat === 'priority') return null;
  const p = rubric?.seatRule?.priority ?? {};
  const v = row.valuation ?? {};
  const items = [];
  for (const key of row.seatExclusions ?? []) {
    if (key === 'expiredEvidence') {
      const expired = (row.expiry?.expired ?? []).filter(hasText);
      items.push({ key, label: EXCLUSION_LABELS[key], text: `本版部分證據已逾設定有效期：${expired.length ? expired.map(esc).join('、') : '項目待補'}；需重新核驗，不代表原判斷已被證偽。` });
    } else if (key === 'epsWindowStale') {
      items.push({ key, label: EXCLUSION_LABELS[key], text: '本版標記 EPS 估值窗口待更新；請先核對獲利期間與資料日期。' });
    } else {
      items.push({ key: 'exclusion', label: String(key), text: '本版記錄此排除原因，說明待核對。' });
    }
  }
  const gaps = (row.majorGaps ?? []).filter(hasText);
  if (Number.isFinite(p.maxMajorGaps) && gaps.length > p.maxMajorGaps) {
    items.push({ key: 'majorGaps', label: '重大缺口', text: `本版研究列有重大缺口：${gaps.map(esc).join('、')}。這是研究證據／判斷的缺口，不直接等於公司重大缺陷。` });
  }
  const total = row.scores?.total;
  if (Number.isFinite(p.minTotal) && Number.isFinite(total) && exactBelow(total, p.minTotal)) {
    items.push({ key: 'total', label: '總分', text: `目前總分 ${esc(total)}，未達現行總分門檻 ${esc(p.minTotal)}；達門檻也不保證列入優先研究席。` });
  }
  const unvalued = v.method === 'none' || v.upsidePct === null || v.upsidePct === undefined;
  if (unvalued) {
    items.push({ key: 'unvalued', label: '估值', text: '本版未提供可用估值，不以 0% 計，也不表示便宜或安全。' });
  } else {
    if (Number.isFinite(p.minUpsidePct) && exactBelow(v.upsidePct.exact, p.minUpsidePct)) {
      items.push({ key: 'upside', label: '估值空間', text: `依本版估值模型計算的空間為 ${esc(v.upsidePct.display)}%，未達現行 ${esc(p.minUpsidePct)}% 門檻；這是模型差距，不是預期報酬或保證漲幅。` });
    }
    if (p.comparable === true && v.comparable !== true) {
      items.push({ key: 'comparable', label: '估值可比性', text: '本版估值標記為不可比，未符合優先席的估值可比性要求。不代表公司不好。' });
    }
  }
  if (!items.length) items.push({ key: 'unexplained', label: '待核對', text: '本版未提供席位排除說明，待核對。' });
  const reminders = [];
  if (typeof row.headline === 'string' && row.headline.includes('待新財報')) {
    reminders.push({ key: 'newFiling', text: `本版資料註記『待新財報』：${sentence(row.headline)}` });
  }
  const excluded = new Set(row.seatExclusions ?? []);
  if ((row.expiry?.expired ?? []).length && !excluded.has('expiredEvidence')) {
    reminders.push({ key: 'expiredFlag', text: `本版資料記錄逾期證據項目：${row.expiry.expired.map(esc).join('、')}；未列入席位排除原因，待核對。` });
  }
  if (row.expiry?.epsWindowStale === true && !excluded.has('epsWindowStale')) {
    reminders.push({ key: 'epsFlag', text: '本版資料標記 EPS 估值窗口待更新；未列入席位排除原因，待核對。' });
  }
  return { items, reminders };
}

export function seatNotesHtml(row, rubric) {
  const notes = seatNotes(row, rubric);
  if (!notes) return '';
  const list = notes.items.map(item => `<li data-seat-note="${esc(item.key)}"><b>${esc(item.label)}</b>：${item.text}</li>`).join('');
  const reminders = notes.reminders.length ? `<h4>研究資料提醒</h4><ul class="data-reminders">${notes.reminders.map(item => `<li data-reminder="${esc(item.key)}">${item.text}</li>`).join('')}</ul>` : '';
  return `<section class="seat-notes"><h3>目前未列優先研究席：已記錄的排除原因</h3><p class="source-note">${esc(SEAT_NOTE_LEAD)}</p><ul>${list}</ul>${reminders}<p class="source-note">${esc(SEAT_NOTE_TAIL)}</p></section>`;
}

const FORWARD_WINDOW = /^(\d{4})H2-(\d{4})H1(-scenario)?$/;
function periodLabel(window) {
  if (!hasText(window)) return null;
  const forward = FORWARD_WINDOW.exec(window);
  if (forward) return `${forward[1]} 下半年至 ${forward[2]} 上半年${forward[3] ? '情境' : ''}`;
  const named = { 'four-quarter': '近四季', normalized: '正常化獲利', 'core-same-window': '本業同期間' }[window];
  if (named) return named;
  if (/^\d{4}-\d{2}-\d{2}$/.test(window)) { try { return weekdayLabel(window); } catch { return window; } }
  return window;
}
/** 前瞻參考：PE、外部定價（rubric：具名同窗口倍數）、窗口為報表期後的未來四季。packet 沒有的欄位不推算。 */
export function isForwardPe(v) {
  const forward = FORWARD_WINDOW.exec(v?.window ?? '');
  return v?.method === 'pe' && v.quality === 'anchored' && !!forward && !forward[3] && Number(forward[2]) === Number(forward[1]) + 1;
}
export function valuationKind(v) {
  if (v?.method === 'none') return 'unvalued';
  if (isForwardPe(v)) return 'pe-forward';
  if (v?.method === 'pe' || v?.method === 'conditional') return 'pe-research';
  if (v?.method === 'pb') return 'pb';
  return 'missing';
}

export function valuationNoteHtml(row) {
  const v = row.valuation ?? {};
  const period = periodLabel(v.window);
  const basis = { anchored: '外部定價', research: '研究假設' }[v.quality] ?? PENDING_TEXT;
  const kind = valuationKind(v);
  let text;
  if (kind === 'pe-forward') text = `<b>本益比｜前瞻參考</b>：未來四季預估 EPS ${PENDING_TEXT}（期間：${esc(period)}；來源／日期${PENDING_TEXT}）× 前瞻本益比 ${PENDING_TEXT}（倍數依據：${esc(basis)}；日期${PENDING_TEXT}）。這是估值假設，不是目標價、價格預測或保證報酬。`;
  else if (kind === 'pe-research') text = `<b>本益比｜研究估值（非標準前瞻參考）</b>：期間：${esc(period ?? PENDING_TEXT)}；倍數依據：${esc(basis)}。`;
  else if (kind === 'pb') text = `<b>股價淨值比｜現行同業相對估值</b>：每股淨值 ${PENDING_TEXT}（期間：${esc(period ?? PENDING_TEXT)}；來源${PENDING_TEXT}；是否反推${PENDING_TEXT}）× 同業 PB ${PENDING_TEXT}（同業與日期${PENDING_TEXT}）。不是前瞻 EPS 參考，也不是目標價。`;
  else if (kind === 'unvalued') text = '本版未提供可用估值；原因：研究說明尚未提供。估值分照現行顯示；未估不表示便宜或安全。';
  else text = '本版估值方法資料不完整，待核對。';
  return `<p class="valuation-note" data-valuation-kind="${kind}">${text}</p>`;
}
