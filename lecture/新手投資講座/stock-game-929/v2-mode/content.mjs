import crypto from 'node:crypto';

export const OHLC_2615_SHA256 = 'ccb31d1d7c0d4ddf113f1a8f7f6fc9a8de9dcceb75887a41e24aa311a2943589';
export const SHARES_PER_LOT = 1000;
export const MIN_ROUNDS = 3;
export const MAX_ROUNDS = 10;
export const CHINESE_NUMS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:[+-]\d{2}:\d{2}|Z)$/;
const VALID_FACTORS = ['轉', '缺', '漲', '財'];
const VALID_FACTOR_TAGS = ['轉', '缺', '漲', '財', '轉？', '缺？', '漲？', '財？', '非四因子'];

export const TEXT_SPEC = Object.freeze({
  common: Object.freeze({
    phases: Object.freeze({
      lobby: Object.freeze([]),
      choose: Object.freeze([]),
      order: Object.freeze([]),
      locked: Object.freeze([]),
      settled: Object.freeze([]),
      finished: Object.freeze([]),
    }),
    statusLine: Object.freeze(['階段', '人數']),
    roundWaiting: Object.freeze([]),
    roundProgress: Object.freeze(['輪次', '輪數']),
    newsHeading: Object.freeze([]),
    intradayWarning: Object.freeze([]),
    priceBase: Object.freeze(['交易日', '開盤價', '前收盤']),
    priceGap: Object.freeze(['間隔交易日', '上輪收盤', '前收盤']),
    priceNote: Object.freeze([]),
    settledResult: Object.freeze(['交易日', '開盤價', '收盤價']),
  }),
  player: Object.freeze({
    pageTitle: Object.freeze(['輪數', '輪數中文']),
    heading: Object.freeze(['輪數', '輪數中文']),
    intro: Object.freeze(['輪數', '輪數中文']),
    joinHeading: Object.freeze([]),
    nicknameLabel: Object.freeze([]),
    joinButton: Object.freeze([]),
    roleMain: Object.freeze([]),
    rolePlayer: Object.freeze([]),
    accountLine: Object.freeze(['暱稱', '身分', '現金', '持股', '總資產', '成交次數']),
    choicesHeading: Object.freeze([]),
    choicesIntro: Object.freeze([]),
    choiceGood: Object.freeze(['層級']),
    choiceBad: Object.freeze(['層級']),
    actionLabel: Object.freeze([]),
    actionHold: Object.freeze([]),
    actionBuyQuarter: Object.freeze([]),
    actionSellQuarter: Object.freeze([]),
    actionBuy: Object.freeze([]),
    actionSell: Object.freeze([]),
    lotsLabel: Object.freeze([]),
    orderHint: Object.freeze([]),
    orderHelpSummary: Object.freeze([]),
    orderHelpBody: Object.freeze([]),
    submitButton: Object.freeze([]),
    submittedReceipt: Object.freeze([]),
    rejoinNotice: Object.freeze([]),
  }),
  host: Object.freeze({
    pageTitle: Object.freeze(['輪數', '輪數中文']),
    heading: Object.freeze(['輪數', '輪數中文']),
    helpHeading: Object.freeze([]),
    helpBody: Object.freeze([]),
    noToken: Object.freeze([]),
    lobbyNeedPlayers: Object.freeze(['人數']),
    lobbyMainDrawn: Object.freeze([]),
    orderCount: Object.freeze(['已下單', '人數']),
    btnDraw: Object.freeze([]),
    btnStart: Object.freeze([]),
    btnProxyGood: Object.freeze(['層級']),
    btnProxyBad: Object.freeze(['層級']),
    btnLockAndSettle: Object.freeze([]),
    btnLock: Object.freeze([]),
    btnSettle: Object.freeze([]),
    btnNext: Object.freeze([]),
    btnFinish: Object.freeze([]),
    btnReset: Object.freeze([]),
    lockAndSettleError: Object.freeze(['錯誤']),
  }),
  projection: Object.freeze({
    pageTitle: Object.freeze(['輪數', '輪數中文']),
    heading: Object.freeze(['輪數', '輪數中文']),
    intro: Object.freeze(['輪數', '輪數中文']),
    joinHeading: Object.freeze([]),
    joinLink: Object.freeze([]),
    orderCount: Object.freeze(['已下單', '人數']),
    orderSeconds: Object.freeze(['秒數']),
    orderTimeout: Object.freeze([]),
  }),
  reveal: Object.freeze({
    leaderboardHeading: Object.freeze([]),
    rankRow: Object.freeze(['名次', '暱稱', '期末資產', '報酬率', '起始資產', '持股']),
    rankingNote: Object.freeze(['輪數', '輪數中文', '主力張數', '主力現金', '玩家現金']),
    heading: Object.freeze([]),
    summary: Object.freeze(['公司名', '代號', '主力暱稱', '輪數', '輪數中文', '終值日', '終值收盤']),
    replayRounds: Object.freeze(['輪次清單']),
    noReplayRounds: Object.freeze([]),
    mainPathHeading: Object.freeze([]),
    mainPathRound: Object.freeze(['輪次']),
    mainPathGood: Object.freeze([]),
    mainPathBad: Object.freeze([]),
    mainPathNote: Object.freeze([]),
    roundHeadingGood: Object.freeze(['輪次', '標題']),
    roundHeadingBad: Object.freeze(['輪次', '標題']),
    chosenBadge: Object.freeze([]),
    altBadge: Object.freeze([]),
    chosenTag: Object.freeze([]),
    altTag: Object.freeze([]),
    goodImpression: Object.freeze([]),
    badImpression: Object.freeze([]),
    factorReadPrefix: Object.freeze(['判讀']),
    simulationNote: Object.freeze([]),
    altPublicBefore: Object.freeze([]),
    altNotPublicBefore: Object.freeze([]),
    mediaTimeNote: Object.freeze([]),
    sourceLinkReal: Object.freeze([]),
    sourceLinkSimulation: Object.freeze([]),
    cardDetailLine: Object.freeze(['選取標籤', '印象', '標題', '類別', '四因子', '時點說明', '發布時間', '查核', '開盤價', '收盤價']),
    defaultBridge: Object.freeze(['輪數', '輪數中文']),
    chartPeriod: Object.freeze(['開始日', '結束日', '交易日數']),
    chartCaption: Object.freeze([]),
    selectedDatesHeading: Object.freeze(['輪數', '輪數中文']),
    selectedDateItem: Object.freeze(['輪次', '發布日', '標題', '成交日', '開盤價', '收盤價']),
    priceDetailSummary: Object.freeze(['交易日數']),
    priceDetailRow: Object.freeze(['日期', '開盤價', '最高價', '最低價', '收盤價', '成交股數']),
  }),
});

export function chineseRoundCount(n) {
  return CHINESE_NUMS[n] ?? String(n);
}

export function stripUnderscoreKeys(value) {
  if (Array.isArray(value)) return value.map(stripUnderscoreKeys);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (!k.startsWith('_')) out[k] = stripUnderscoreKeys(v);
    }
    return out;
  }
  return value;
}

export function formatText(template, vars = {}) {
  return String(template).replace(/\{([^{}]+)\}/g, (match, key) => (
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match
  ));
}

export function computeRules(settings) {
  return Object.freeze({
    mainLots: settings.mainLots,
    sharesPerLot: SHARES_PER_LOT,
    initialCents: Math.round(settings.playerCash * 100),
    mainCashCents: Math.round(settings.mainCash * 100),
    orderSeconds: settings.orderSeconds,
  });
}

export function parseJsonWithLine(raw, label = '內容檔') {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch (err) {
    const msg = String(err?.message ?? err);
    let line = null;
    const lineMatch = /line\s+(\d+)/i.exec(msg);
    if (lineMatch) {
      line = Number(lineMatch[1]);
    } else {
      const posMatch = /position\s+(\d+)/i.exec(msg);
      if (posMatch) {
        const pos = Math.min(Number(posMatch[1]), raw.length);
        line = raw.slice(0, pos).split('\n').length;
      } else {
        line = Math.max(1, raw.split('\n').length);
      }
    }
    return {
      ok: false,
      issue: {
        where: `${label} 第 ${line} 行`,
        reason: `JSON 格式錯誤（${msg}）`,
        fix: `請檢查 ${label} 第 ${line} 行附近是否少了逗號、引號或括號，或刪掉多餘的逗號與註解。`,
      },
    };
  }
}

export function formatIssues(issues) {
  return issues.map((issue, idx) => `${idx + 1}. 【${issue.where}】${issue.reason}\n   怎麼修：${issue.fix}`).join('\n');
}

const isPlainObject = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isValidPrice = n => Number.isFinite(n) && n > 0 && Number.isSafeInteger(Math.round(n * 100));
const isNonNegCents = n => Number.isFinite(n) && n >= 0 && Number.isSafeInteger(Math.round(n * 100));
const isNonEmptyStr = v => typeof v === 'string' && v.trim().length > 0;
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function checkPlaceholders(issues, where, value, allowed, fieldLabel) {
  const found = [];
  String(value).replace(/\{([^{}]+)\}/g, (_, k) => {
    found.push(k);
    return '';
  });
  const bad = [...new Set(found.filter(k => !allowed.includes(k)))];
  if (bad.length) {
    const allowedText = allowed.length ? allowed.map(k => `{${k}}`).join('、') : '（此欄位不可使用佔位）';
    issues.push({
      where,
      reason: `出現了不允許的佔位符號：${bad.map(k => `{${k}}`).join('、')}`,
      fix: `請改用合法的佔位符號：${allowedText}。欄位「${fieldLabel}」只支援這些佔位。`,
    });
  }
}

function validateTextSection(issues, specNode, rawNode, pathPrefix) {
  if (!isPlainObject(rawNode)) {
    issues.push({
      where: `text.${pathPrefix}`,
      reason: `缺少 text.${pathPrefix} 物件`,
      fix: `請補上完整的 text.${pathPrefix} 物件。`,
    });
    return {};
  }
  const out = {};
  for (const key of Object.keys(rawNode)) {
    if (key.startsWith('_')) continue;
    if (!Object.prototype.hasOwnProperty.call(specNode, key)) {
      issues.push({
        where: `text.${pathPrefix}.${key}`,
        reason: `出現了未定義的欄位「${key}」`,
        fix: `請移除 text.${pathPrefix}.${key}，或改回正確的欄位名稱（說明請用「_說明」開頭）。`,
      });
    }
  }
  for (const [key, spec] of Object.entries(specNode)) {
    const fullKey = `${pathPrefix}.${key}`;
    const rawVal = rawNode[key];
    if (Array.isArray(spec)) {
      if (typeof rawVal !== 'string' || rawVal.length === 0) {
        issues.push({
          where: `text.${fullKey}`,
          reason: `缺少文字或內容為空字串`,
          fix: `請在 text.${fullKey} 填入非空的中文句子。`,
        });
      } else {
        checkPlaceholders(issues, `text.${fullKey}`, rawVal, spec, fullKey);
        out[key] = rawVal;
      }
    } else {
      out[key] = validateTextSection(issues, spec, rawVal, fullKey);
    }
  }
  return out;
}

function buildMainResourceMatchers(settings) {
  const matchers = [];
  if (settings && Number.isSafeInteger(settings.mainLots) && settings.mainLots >= 1) {
    const lots = settings.mainLots;
    matchers.push({
      label: `主力張數（${lots} 張）`,
      re: new RegExp(`(?<!\\d)${lots}\\s*張`),
    });
    if (lots === 1) {
      matchers.push({
        label: '主力張數（一張）',
        re: /(?<![選挑這那另一二三四五六七八九十百千萬])一\s*張(?!剪報|卡|消息)/,
      });
    } else if (lots === 2) {
      matchers.push({
        label: '主力張數（二張／兩張）',
        re: /(?<![一二三四五六七八九十百千萬])(?:二|兩)\s*張/,
      });
    } else if (lots <= 10 && CHINESE_NUMS[lots]) {
      matchers.push({
        label: `主力張數（${CHINESE_NUMS[lots]}張）`,
        re: new RegExp(`(?<![一二三四五六七八九十百千萬])${CHINESE_NUMS[lots]}\\s*張`),
      });
    }
    const sharesPlain = String(lots * SHARES_PER_LOT);
    const sharesComma = (lots * SHARES_PER_LOT).toLocaleString('en-US');
    matchers.push({
      label: `主力股數（${sharesComma} 股）`,
      re: new RegExp(`(?<![\\d,])(?:${escapeRegex(sharesComma)}|${escapeRegex(sharesPlain)})\\s*股`),
    });
  }
  if (settings && Number.isFinite(settings.mainCash) && settings.mainCash > 0) {
    const cash = Math.round(settings.mainCash);
    const cashComma = cash.toLocaleString('en-US');
    matchers.push({
      label: `主力現金（${cashComma} 元）`,
      re: new RegExp(`(?<![\\d,])(?:${escapeRegex(cashComma)}|${cash})(?!\\d)`),
    });
    if (cash >= 10000 && cash % 10000 === 0) {
      const wan = cash / 10000;
      matchers.push({
        label: `主力現金（${wan} 萬）`,
        re: new RegExp(`(?<!\\d)${wan}\\s*萬`),
      });
      if (wan <= 10 && CHINESE_NUMS[wan]) {
        matchers.push({
          label: `主力現金（${CHINESE_NUMS[wan]}萬）`,
          re: new RegExp(`(?<![一二三四五六七八九十百千萬])${CHINESE_NUMS[wan]}\\s*萬`),
        });
      }
    }
  }
  return matchers;
}

function checkPreRevealLeaks(issues, where, str, context) {
  if (typeof str !== 'string' || str.length === 0) return;
  const { name, ticker, mainMatchers } = context;
  if (isNonEmptyStr(name) && str.includes(name)) {
    issues.push({
      where,
      reason: `揭曉前可見文字不可洩漏股票名稱「${name}」`,
      fix: `請把「${name}」改成中性說法（例如「這家公司」、「這檔股票」）。`,
    });
  }
  if (isNonEmptyStr(ticker) && str.includes(ticker)) {
    issues.push({
      where,
      reason: `揭曉前可見文字不可洩漏股票代號「${ticker}」`,
      fix: `請移除股票代號「${ticker}」。`,
    });
  }
  if (/(?<!\d)(?:19|20)\d{2}(?!\d)|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(str)) {
    issues.push({
      where,
      reason: '揭曉前可見文字不可出現年份或西元日期',
      fix: '請移除 4 位數年份或 YYYY-MM-DD 格式的日期。',
    });
  }
  if (/https?:\/\//i.test(str)) {
    issues.push({
      where,
      reason: '揭曉前可見文字不可包含網址',
      fix: '請移除 http:// 或 https:// 網址（來源網址應填在 sourceUrl）。',
    });
  }
  if (str.includes('四因子')) {
    issues.push({
      where,
      reason: '揭曉前可見文字不可提到「四因子」（四因子只能在揭曉後出現）',
      fix: '請刪除或改寫「四因子」三個字，四因子內容只放 factorTag／factorRead／text.reveal。',
    });
  }
  for (const m of mainMatchers) {
    if (m.re.test(str)) {
      issues.push({
        where,
        reason: `揭曉前可見文字不可洩漏${m.label}`,
        fix: `請移除${m.label}，主力起始資源只能在揭曉後顯示。`,
      });
    }
  }
}

export function checkContent(scenario, ohlc, options = {}) {
  const { editorial = false, ohlcBytes = null, expectedOhlcSha256 = null } = options;
  const issues = [];

  if (expectedOhlcSha256 && ohlcBytes) {
    const actualSha = crypto.createHash('sha256').update(ohlcBytes).digest('hex');
    if (actualSha !== expectedOhlcSha256) {
      issues.push({
        where: '股價檔（ohlc-2615-v2.json）',
        reason: '股價檔不能手改（檔案指紋與封存版不符）',
        fix: '請還原原本的 ohlc-2615-v2.json，不要手動修改歷史股價檔。',
      });
    }
  }

  if (!isPlainObject(scenario)) {
    issues.push({
      where: '內容檔（scenario）',
      reason: '內容檔最外層必須是一個 JSON 物件',
      fix: '請確認內容檔開頭為 {、結尾為 }，不是陣列或其他型別。',
    });
    return { ok: false, issues, rules: null, text: null, bars: [], scenario: null };
  }
  if (!isPlainObject(ohlc)) {
    issues.push({
      where: '股價檔（ohlc）',
      reason: '股價檔最外層必須是一個 JSON 物件',
      fix: '請確認股價檔為合法的物件格式，包含 ticker 與 bars。',
    });
    return { ok: false, issues, rules: null, text: null, bars: [], scenario: null };
  }

  const cleanScenario = stripUnderscoreKeys(scenario);

  if (cleanScenario.schema !== 'stock-game-branches/2') {
    issues.push({
      where: 'schema',
      reason: `schema 必須是 "stock-game-branches/2"，目前為 ${JSON.stringify(cleanScenario.schema)}`,
      fix: '請將最外層 "schema" 設為 "stock-game-branches/2"。',
    });
  }

  for (const [field, label] of [
    ['name', '公司名稱（name）'],
    ['ticker', '股票代號（ticker）'],
    ['pricePolicy', '價格規則（pricePolicy）'],
    ['corporateActionPolicy', '除權息說明（corporateActionPolicy）'],
    ['costPolicy', '交易成本說明（costPolicy）'],
  ]) {
    if (!isNonEmptyStr(cleanScenario[field])) {
      issues.push({
        where: field,
        reason: `缺少必要欄位 ${label}`,
        fix: `請在最外層填入非空的 "${field}" 字串。`,
      });
    }
  }

  if (cleanScenario.revealBridge !== undefined) {
    if (!isNonEmptyStr(cleanScenario.revealBridge)) {
      issues.push({
        where: 'revealBridge',
        reason: 'revealBridge 若有填寫，必須是非空字串',
        fix: '請填入揭曉收尾橋接句，或刪除 revealBridge 改用 text.reveal.defaultBridge。',
      });
    } else {
      checkPlaceholders(issues, 'revealBridge', cleanScenario.revealBridge, ['輪數', '輪數中文'], 'revealBridge');
    }
  }

  // Validate settings
  let validSettings = null;
  if (!isPlainObject(cleanScenario.settings)) {
    issues.push({
      where: 'settings',
      reason: '缺少 settings 設定區塊',
      fix: '請補上 settings 物件，包含 playerCash、mainLots、mainCash、orderSeconds。',
    });
  } else {
    const s = cleanScenario.settings;
    const allowedSettings = new Set(['playerCash', 'mainLots', 'mainCash', 'orderSeconds']);
    for (const k of Object.keys(s)) {
      if (!allowedSettings.has(k)) {
        issues.push({
          where: `settings.${k}`,
          reason: `settings 裡有不支援的欄位「${k}」`,
          fix: 'settings 只允許 playerCash、mainLots、mainCash、orderSeconds（說明請用「_說明」）。',
        });
      }
    }
    const okPlayerCash = isValidPrice(s.playerCash);
    if (!okPlayerCash) {
      issues.push({
        where: 'settings.playerCash',
        reason: '玩家起始現金（playerCash）必須是大於 0 的數字（元）',
        fix: '請把 settings.playerCash 設為正數，例如 1000000。',
      });
    }
    const okMainLots = Number.isSafeInteger(s.mainLots) && s.mainLots >= 1;
    if (!okMainLots) {
      issues.push({
        where: 'settings.mainLots',
        reason: '主力起始張數（mainLots）必須是至少 1 的整數',
        fix: '請把 settings.mainLots 設為正整數，例如 10。',
      });
    }
    const okMainCash = isNonNegCents(s.mainCash);
    if (!okMainCash) {
      issues.push({
        where: 'settings.mainCash',
        reason: '主力起始現金（mainCash）必須是 0 以上的數字（元）',
        fix: '請把 settings.mainCash 設為 0 以上的數字，例如 100000。',
      });
    }
    const okOrderSeconds = Number.isSafeInteger(s.orderSeconds) && s.orderSeconds >= 1;
    if (!okOrderSeconds) {
      issues.push({
        where: 'settings.orderSeconds',
        reason: '每輪下單秒數（orderSeconds）必須是至少 1 的整數',
        fix: '請把 settings.orderSeconds 設為正整數，例如 30。',
      });
    }
    if (okPlayerCash && okMainLots && okMainCash && okOrderSeconds) {
      validSettings = s;
    }
  }

  // Validate text
  let cleanText = null;
  if (!isPlainObject(cleanScenario.text)) {
    issues.push({
      where: 'text',
      reason: '缺少 text 介面文字區塊',
      fix: '請補上 text 物件，包含 common、player、host、projection、reveal 五段文字。',
    });
  } else {
    for (const k of Object.keys(cleanScenario.text)) {
      if (!Object.prototype.hasOwnProperty.call(TEXT_SPEC, k)) {
        issues.push({
          where: `text.${k}`,
          reason: `text 裡有不支援的分段「${k}」`,
          fix: 'text 只支援 common、player、host、projection、reveal 五段（說明請用「_說明」）。',
        });
      }
    }
    cleanText = {};
    for (const [section, spec] of Object.entries(TEXT_SPEC)) {
      cleanText[section] = validateTextSection(issues, spec, cleanScenario.text[section], section);
    }
  }

  // Validate rounds array length
  const rounds = cleanScenario.rounds;
  if (!Array.isArray(rounds)) {
    issues.push({
      where: 'rounds',
      reason: '缺少 rounds 陣列',
      fix: `請在最外層提供 ${MIN_ROUNDS} 到 ${MAX_ROUNDS} 輪的 rounds 陣列。`,
    });
  } else if (rounds.length < MIN_ROUNDS || rounds.length > MAX_ROUNDS) {
    issues.push({
      where: 'rounds',
      reason: `遊戲輪數必須在 ${MIN_ROUNDS} 到 ${MAX_ROUNDS} 輪之間，目前有 ${rounds.length} 輪`,
      fix: `請調整 rounds 陣列長度到 ${MIN_ROUNDS}–${MAX_ROUNDS} 輪。`,
    });
  }

  // Validate OHLC
  const bars = new Map();
  let barsOk = true;
  if (ohlc.ticker !== cleanScenario.ticker) {
    issues.push({
      where: '股價檔（ohlc.ticker）',
      reason: `股價檔代號（${ohlc.ticker}）與內容檔代號（${cleanScenario.ticker}）不一致`,
      fix: '請確認股價檔與內容檔屬於同一檔股票。',
    });
    barsOk = false;
  }
  if (!Array.isArray(ohlc.bars) || ohlc.bars.length === 0) {
    issues.push({
      where: '股價檔（ohlc.bars）',
      reason: '股價檔缺少有效的 bars 日線資料',
      fix: '請提供包含每日開高低收與成交股數的 bars 陣列。',
    });
    barsOk = false;
  } else {
    let priorDate = '';
    let priorClose = null;
    for (const [idx, b] of ohlc.bars.entries()) {
      const barWhere = `股價檔第 ${idx + 1} 筆（${b?.date ?? '未知日期'}）`;
      const validBar = isPlainObject(b)
        && DATE_RE.test(b.date)
        && b.date > priorDate
        && ['open', 'high', 'low', 'close'].every(k => isValidPrice(b[k]))
        && Number.isSafeInteger(b.volumeShares)
        && b.volumeShares >= 0
        && b.high >= Math.max(b.open, b.close)
        && b.low <= Math.min(b.open, b.close);
      if (!validBar) {
        issues.push({
          where: barWhere,
          reason: '日線欄位不完整、日期未嚴格遞增、價格不合規或缺少成交股數（volumeShares）',
          fix: '請確認每筆日線都有遞增的 YYYY-MM-DD 日期、正確的開高低收與非負整數 volumeShares。',
        });
        barsOk = false;
      } else {
        if (priorClose !== null && (b.high > priorClose * 1.1 + 1e-8 || b.low < priorClose * 0.9 - 1e-8)) {
          issues.push({
            where: barWhere,
            reason: `${b.date} 高低價超出前收盤漲跌幅 ±10% 限制（TWSE 漲跌幅不符）`,
            fix: '請核對證交所除權息／參考價資料，勿手動修改日線價格。',
          });
        }
        bars.set(b.date, b);
        priorDate = b.date;
        priorClose = b.close;
      }
    }
  }
  const dates = [...bars.keys()];

  const checkMark = (where, point, field) => {
    if (!isPlainObject(point) || !DATE_RE.test(point.date) || !isValidPrice(point[field])) {
      issues.push({
        where,
        reason: `缺少有效日期或 ${field} 價格`,
        fix: `請填入 YYYY-MM-DD 日期與對應股價檔的 ${field} 價格。`,
      });
      return false;
    }
    if (dates.length > 0) {
      const bar = bars.get(point.date);
      if (!bar) {
        issues.push({
          where,
          reason: `日期 ${point.date} 不是股價檔裡的交易日`,
          fix: `請改為股價檔（${dates[0]} 至 ${dates.at(-1)}）內的交易日，或執行 --fill-prices 重算。`,
        });
        return false;
      }
      if (bar[field] !== point[field]) {
        issues.push({
          where,
          reason: `${point.date} 的 ${field} 價格（${point[field]}）與股價檔（${bar[field]}）不符`,
          fix: `請改為 ${bar[field]}，或執行 npm run check:game -- --fill-prices 自動補齊。`,
        });
        return false;
      }
    }
    return true;
  };

  const initialOk = checkMark('initialMark', cleanScenario.initialMark, 'close');
  const finalOk = checkMark('finalMark', cleanScenario.finalMark, 'close');

  const mainMatchers = buildMainResourceMatchers(validSettings ?? cleanScenario.settings);
  const leakContext = {
    name: cleanScenario.name,
    ticker: cleanScenario.ticker,
    mainMatchers,
  };

  if (editorial && cleanText) {
    const checkTextObj = (obj, prefix) => {
      if (!isPlainObject(obj)) return;
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'string') {
          checkPreRevealLeaks(issues, `text.${prefix}.${k}`, v, leakContext);
        } else if (isPlainObject(v)) {
          checkTextObj(v, `${prefix}.${k}`);
        }
      }
    };
    for (const sec of ['common', 'player', 'host', 'projection']) {
      checkTextObj(cleanText[sec], sec);
    }
  }

  // Validate rounds & cards
  const ids = new Set();
  if (Array.isArray(rounds)) {
    for (const [i, round] of rounds.entries()) {
      const roundWhere = `第 ${i + 1} 輪`;
      if (!isPlainObject(round) || !isPlainObject(round.cards) || !isPlainObject(round.cards.good) || !isPlainObject(round.cards.bad)) {
        issues.push({
          where: roundWhere,
          reason: '缺少 good（好卡）或 bad（壞卡）',
          fix: `請確保${roundWhere}的 cards 同時包含 good 與 bad 兩張卡。`,
        });
        continue;
      }

      const goodExecDate = round.cards.good?.execution?.date;
      const badExecDate = round.cards.bad?.execution?.date;
      if (DATE_RE.test(goodExecDate) && DATE_RE.test(badExecDate) && goodExecDate === badExecDate) {
        issues.push({
          where: roundWhere,
          reason: `好卡與壞卡的模擬成交日都是 ${goodExecDate}（兩張卡必須跳到不同交易日）`,
          fix: '請更換其中一張卡的新聞時間，讓好卡與壞卡對應到不同的真實交易日。',
        });
      }

      for (const direction of ['good', 'bad']) {
        const dirZh = direction === 'good' ? '好卡' : '壞卡';
        const c = round.cards[direction];
        const cardWhere = `${roundWhere} ${dirZh}${isNonEmptyStr(c.id) ? `（${c.id}）` : ''}`;

        if (c.direction !== direction) {
          issues.push({
            where: `${cardWhere}.direction`,
            reason: `direction 必須是 "${direction}"，目前是 ${JSON.stringify(c.direction)}`,
            fix: `請將 direction 設為 "${direction}"。`,
          });
        }

        if (!isNonEmptyStr(c.id)) {
          issues.push({
            where: `${cardWhere}.id`,
            reason: '缺少卡片 id',
            fix: '請填入全場唯一的卡片 id（例如 "r1-good"）。',
          });
        } else if (ids.has(c.id)) {
          issues.push({
            where: `${cardWhere}.id`,
            reason: `卡片 id「${c.id}」重複使用`,
            fix: '每張卡的 id 必須全場唯一，請改成尚未用過的 id。',
          });
        } else {
          ids.add(c.id);
        }

        for (const [field, label] of [
          ['levelLabel', '層級標籤（levelLabel）'],
          ['playHeadline', '卡面標題（playHeadline）'],
          ['playBody', '卡面內文（playBody）'],
          ['sourceUrl', '來源網址（sourceUrl）'],
          ['sourceType', '來源類型（sourceType）'],
          ['category', '分類（category）'],
          ['verificationResult', '查核結果（verificationResult）'],
        ]) {
          if (!isNonEmptyStr(c[field])) {
            issues.push({
              where: `${cardWhere}.${field}`,
              reason: `缺少必填欄位 ${label}`,
              fix: `請在該卡片補上非空的 "${field}"。`,
            });
          }
        }

        if (c.factors !== undefined) {
          const okFactors = Array.isArray(c.factors)
            && c.factors.every(f => VALID_FACTORS.includes(f))
            && new Set(c.factors).size === c.factors.length;
          if (!okFactors) {
            issues.push({
              where: `${cardWhere}.factors`,
              reason: 'factors 格式不合法（有未知字元或重複項目）',
              fix: `factors 只能是不重複的陣列，元素限用 ${VALID_FACTORS.join('、')}。`,
            });
          }
        }

        if (c.factorTag !== undefined) {
          if (!VALID_FACTOR_TAGS.includes(c.factorTag)) {
            issues.push({
              where: `${cardWhere}.factorTag`,
              reason: `factorTag「${c.factorTag}」不是合法的四因子標籤`,
              fix: `factorTag 只能填：${VALID_FACTOR_TAGS.join('、')}。`,
            });
          }
          if (!isNonEmptyStr(c.factorRead)) {
            issues.push({
              where: `${cardWhere}.factorRead`,
              reason: '有填 factorTag 時必須填寫 factorRead 判讀說明',
              fix: '請補上非空的 factorRead 說明這張消息與四因子的關係。',
            });
          }
        }

        if (editorial) {
          if (!isNonEmptyStr(c.truthStatus)) {
            issues.push({
              where: `${cardWhere}.truthStatus`,
              reason: '寫作檢查要求必填 truthStatus（例如「真」、「片面」、「假」）',
              fix: '請補上該張卡的 truthStatus。',
            });
          }
          if (c.factorTag === undefined) {
            issues.push({
              where: `${cardWhere}.factorTag`,
              reason: '寫作檢查要求必填 factorTag',
              fix: `請補上 factorTag（可選：${VALID_FACTOR_TAGS.join('、')}）。`,
            });
          }
          if (!isNonEmptyStr(c.factorRead)) {
            issues.push({
              where: `${cardWhere}.factorRead`,
              reason: '寫作檢查要求必填 factorRead',
              fix: '請補上 factorRead 說明四因子判讀。',
            });
          }
          if (isNonEmptyStr(c.sourceUrl)) {
            let validHttps = false;
            try {
              const u = new URL(c.sourceUrl);
              validHttps = u.protocol === 'https:' && Boolean(u.hostname);
            } catch {
              validHttps = false;
            }
            if (!validHttps) {
              issues.push({
                where: `${cardWhere}.sourceUrl`,
                reason: `來源網址必須是合法的 https:// 網址，目前為「${c.sourceUrl}」`,
                fix: '請填入真實新聞或公告的 https:// 網址。',
              });
            }
          }
          if (c.truthStatus === '假') {
            const playText = `${c.playHeadline ?? ''}${c.playBody ?? ''}`;
            if (!playText.includes('未經查證')) {
              issues.push({
                where: cardWhere,
                reason: 'truthStatus 為「假」的卡，標題或內文必須標明「未經查證」',
                fix: '請在 playHeadline 或 playBody 加上「未經查證」（例如【未經查證的市場傳聞】）。',
              });
            }
            if (!String(c.sourceType ?? '').includes('課堂模擬')) {
              issues.push({
                where: `${cardWhere}.sourceType`,
                reason: 'truthStatus 為「假」的卡，sourceType 必須包含「課堂模擬」',
                fix: '請在 sourceType 註明「課堂模擬」（例如「課堂模擬假消息；借用……報導時點」）。',
              });
            }
            if (!String(c.verificationResult ?? '').includes('課堂加工')) {
              issues.push({
                where: `${cardWhere}.verificationResult`,
                reason: 'truthStatus 為「假」的卡，verificationResult 必須寫明「課堂加工」',
                fix: '請在 verificationResult 明確說明哪一部分是課堂加工的假消息。',
              });
            }
          }
        }

        // Pre-reveal leak checks on card play fields
        if (editorial) {
          for (const f of ['playHeadline', 'playBody', 'levelLabel']) {
            if (isNonEmptyStr(c[f])) checkPreRevealLeaks(issues, `${cardWhere}.${f}`, c[f], leakContext);
          }
        } else {
          for (const f of ['playHeadline', 'playBody']) {
            if (isNonEmptyStr(c[f])) {
              if ((isNonEmptyStr(cleanScenario.name) && c[f].includes(cleanScenario.name))
                || (isNonEmptyStr(cleanScenario.ticker) && c[f].includes(cleanScenario.ticker))
                || /\d{4}-\d{2}-\d{2}|https?:\/\//.test(c[f])) {
                issues.push({
                  where: `${cardWhere}.${f}`,
                  reason: '揭曉前卡面文字洩漏股票名稱、代號、日期或網址',
                  fix: '請移除股票名稱、代號、YYYY-MM-DD 日期與網址。',
                });
              }
            }
          }
        }

        // Published time and price dates
        const pubValid = isNonEmptyStr(c.publishedAt)
          && ISO_TIME_RE.test(c.publishedAt)
          && !Number.isNaN(Date.parse(c.publishedAt));
        if (!pubValid) {
          issues.push({
            where: `${cardWhere}.publishedAt`,
            reason: `publishedAt 時間格式不合法（目前為 ${JSON.stringify(c.publishedAt)}）`,
            fix: '請使用台北時間 ISO 格式，例如 "2021-05-11T19:32:00+08:00"。',
          });
        } else if (!c.publishedAt.endsWith('+08:00')) {
          issues.push({
            where: `${cardWhere}.publishedAt`,
            reason: '卡片發布時間必須是台灣時間（+08:00 結尾）',
            fix: '請把 publishedAt 改為 +08:00 時區。',
          });
        }

        const refCloseOk = checkMark(`${cardWhere}.reference`, c.reference, 'close');
        const execOpenOk = checkMark(`${cardWhere}.execution`, c.execution, 'open');
        const execCloseOk = checkMark(`${cardWhere}.execution`, c.execution, 'close');

        if (editorial && execOpenOk && execCloseOk && isNonEmptyStr(c.verificationResult)) {
          const priceMatches = [...c.verificationResult.matchAll(/開\s*(\d+(?:\.\d+)?)\s*[、，,・]\s*收\s*(\d+(?:\.\d+)?)/g)];
          for (const pm of priceMatches) {
            const mentionedOpen = Math.round(Number(pm[1]) * 100);
            const mentionedClose = Math.round(Number(pm[2]) * 100);
            const actualOpen = Math.round(c.execution.open * 100);
            const actualClose = Math.round(c.execution.close * 100);
            if (mentionedOpen !== actualOpen || mentionedClose !== actualClose) {
              issues.push({
                where: `${cardWhere}.verificationResult`,
                reason: `查核文字寫「開 ${pm[1]}、收 ${pm[2]}」，但該卡模擬成交日（${c.execution.date}）實際為開 ${c.execution.open}、收 ${c.execution.close}`,
                fix: `請將 verificationResult 裡的開收盤數字改為「開 ${c.execution.open.toFixed(2)}、收 ${c.execution.close.toFixed(2)}」（或與 ${c.execution.open}／${c.execution.close} 相符）。`,
              });
            }
          }
        }

        if (pubValid && c.publishedAt.endsWith('+08:00') && dates.length > 0 && barsOk) {
          const publishedDay = c.publishedAt.slice(0, 10);
          const localTime = c.publishedAt.slice(11, 16);
          const postClose = localTime >= '13:30';
          const expectedReference = dates.filter(d => d < publishedDay || (postClose && d === publishedDay)).at(-1);
          const expectedExecution = postClose ? dates.find(d => d > publishedDay) : publishedDay;

          if (!bars.has(publishedDay)) {
            issues.push({
              where: `${cardWhere}.publishedAt`,
              reason: `發布日期 ${publishedDay} 不是股價檔裡的交易日（可用交易日範圍：${dates[0]} 至 ${dates.at(-1)}）`,
              fix: `請將 publishedAt 日期改為 ${dates[0]} 至 ${dates.at(-1)} 內的真實交易日。`,
            });
          } else if (!expectedExecution || !bars.has(expectedExecution)) {
            issues.push({
              where: `${cardWhere}.publishedAt`,
              reason: `依發布時間 ${c.publishedAt} 推算的模擬成交日不在股價檔交易日內（可用交易日範圍：${dates[0]} 至 ${dates.at(-1)}）`,
              fix: `請把 publishedAt 落在 ${dates[0]} 至 ${dates.at(-1)} 的交易日範圍內（若為 13:30 後盤後消息，需至少留一個後續交易日）。`,
            });
          } else if (refCloseOk && execOpenOk && execCloseOk) {
            const refDateMatches = c.reference.date === expectedReference;
            const execDateMatches = c.execution.date === expectedExecution;
            const afterInitial = !initialOk || c.reference.date >= cleanScenario.initialMark.date;
            const refBeforeExec = c.reference.date < c.execution.date;
            if (!refDateMatches || !execDateMatches || !afterInitial || !refBeforeExec) {
              issues.push({
                where: cardWhere,
                reason: `參照日／成交日與發布時間不符（依 ${c.publishedAt}，前收盤應為 ${expectedReference ?? '無'}、模擬成交應為 ${expectedExecution}，目前為 reference ${c.reference.date}、execution ${c.execution.date}）`,
                fix: '請執行 npm run check:game -- --fill-prices 重算價格與日期，或確認 publishedAt 是否正確。',
              });
            }
          }

          if (initialOk && cleanScenario.initialMark.date >= publishedDay) {
            issues.push({
              where: `${cardWhere}.publishedAt`,
              reason: `消息發布日（${publishedDay}）不能早於或等於初始基準日 initialMark（${cleanScenario.initialMark.date}）`,
              fix: `請將 initialMark 設在第一輪消息之前，或將此卡 publishedAt 調晚到 ${cleanScenario.initialMark.date} 之後。`,
            });
          }

          if (i > 0 && isPlainObject(rounds[i - 1]?.cards?.good) && isPlainObject(rounds[i - 1]?.cards?.bad)) {
            const prev = rounds[i - 1].cards;
            for (const pk of ['good', 'bad']) {
              const prevExec = prev[pk]?.execution?.date;
              if (DATE_RE.test(prevExec) && DATE_RE.test(c.execution?.date)) {
                const chronological = (prevExec < publishedDay || (prevExec === publishedDay && postClose))
                  && prevExec < c.execution.date;
                if (!chronological) {
                  issues.push({
                    where: cardWhere,
                    reason: `時間順序倒退：本卡（${c.publishedAt}／成交 ${c.execution.date}）必須晚於第 ${i} 輪${pk === 'good' ? '好卡' : '壞卡'}的成交日（${prevExec}）`,
                    fix: `請調整本輪卡片時間到 ${prevExec} 之後（若同日須為 13:30 以後的盤後消息，且成交日更晚）。`,
                  });
                }
              }
            }
          }

          if (finalOk && DATE_RE.test(c.execution?.date)) {
            if (i === rounds.length - 1) {
              const nextTradingDay = dates.find(d => d > c.execution.date);
              if (!nextTradingDay || cleanScenario.finalMark.date < nextTradingDay) {
                issues.push({
                  where: 'finalMark',
                  reason: `最後一輪${dirZh}成交日（${c.execution.date}）之後缺少下一個交易日作為終局評價日，或 finalMark（${cleanScenario.finalMark.date}）太早`,
                  fix: nextTradingDay
                    ? `請將 finalMark 改為 ${nextTradingDay} 或更晚的交易日（建議執行 --fill-prices 或設為最後一輪兩卡較晚成交日的下一交易日）。`
                    : `請將最後一輪消息往前調，確保股價檔（${dates[0]} 至 ${dates.at(-1)}）內還有下一個交易日。`,
                });
              }
            } else if (cleanScenario.finalMark.date < c.execution.date) {
              issues.push({
                where: 'finalMark',
                reason: `finalMark（${cleanScenario.finalMark.date}）早於${cardWhere}成交日（${c.execution.date}）`,
                fix: '請將 finalMark 設在最後一輪兩張卡成交日之後的交易日。',
              });
            }
          }
        }
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    rules: validSettings ? computeRules(validSettings) : null,
    text: cleanText,
    bars: Array.isArray(ohlc.bars) ? ohlc.bars : [],
    scenario: cleanScenario,
  };
}

export function fillPrices(scenario, ohlc) {
  const issues = [];
  if (!isPlainObject(scenario) || !isPlainObject(ohlc) || !Array.isArray(ohlc.bars) || ohlc.bars.length === 0) {
    issues.push({
      where: '輸入檔案',
      reason: '內容檔或股價檔結構不正確，無法重算價格',
      fix: '請確認兩個檔案都是合法 JSON，且股價檔含有 bars 陣列。',
    });
    return { ok: false, issues, updatedCount: 0, outputJson: null };
  }

  const bars = new Map();
  let priorDate = '';
  for (const b of ohlc.bars) {
    if (!isPlainObject(b) || !DATE_RE.test(b.date) || b.date <= priorDate) {
      issues.push({
        where: '股價檔（ohlc.bars）',
        reason: `股價檔日期無效或未遞增（${b?.date ?? '未知'}）`,
        fix: '請勿手動修改股價檔，先還原成封存原檔。',
      });
      return { ok: false, issues, updatedCount: 0, outputJson: null };
    }
    bars.set(b.date, b);
    priorDate = b.date;
  }

  const dates = [...bars.keys()];
  const rangeText = `${dates[0]} 至 ${dates.at(-1)}`;
  const cloned = structuredClone(scenario);
  let updatedCount = 0;

  if (!isPlainObject(cloned.initialMark) || !DATE_RE.test(cloned.initialMark.date) || !bars.has(cloned.initialMark.date)) {
    issues.push({
      where: 'initialMark',
      reason: `initialMark.date（${cloned.initialMark?.date ?? '未填'}）不是股價檔內的交易日（可用交易日範圍：${rangeText}）`,
      fix: `請把 initialMark.date 改為 ${rangeText} 內的交易日。`,
    });
  } else {
    const b = bars.get(cloned.initialMark.date);
    if (cloned.initialMark.close !== b.close) {
      cloned.initialMark.close = b.close;
      updatedCount++;
    }
  }

  if (!isPlainObject(cloned.finalMark) || !DATE_RE.test(cloned.finalMark.date) || !bars.has(cloned.finalMark.date)) {
    issues.push({
      where: 'finalMark',
      reason: `finalMark.date（${cloned.finalMark?.date ?? '未填'}）不是股價檔內的交易日（可用交易日範圍：${rangeText}）`,
      fix: `請把 finalMark.date 改為 ${rangeText} 內的交易日。`,
    });
  } else {
    const b = bars.get(cloned.finalMark.date);
    if (cloned.finalMark.close !== b.close) {
      cloned.finalMark.close = b.close;
      updatedCount++;
    }
  }

  if (!Array.isArray(cloned.rounds)) {
    issues.push({
      where: 'rounds',
      reason: '缺少 rounds 陣列',
      fix: '請補上 rounds 陣列。',
    });
  } else {
    for (const [i, round] of cloned.rounds.entries()) {
      for (const direction of ['good', 'bad']) {
        const dirZh = direction === 'good' ? '好卡' : '壞卡';
        const c = round?.cards?.[direction];
        const cardWhere = `第 ${i + 1} 輪 ${dirZh}${c?.id ? `（${c.id}）` : ''}`;
        if (!isPlainObject(c)) {
          issues.push({
            where: cardWhere,
            reason: '缺少卡片物件',
            fix: '請補齊該輪的好卡與壞卡。',
          });
          continue;
        }
        if (!isNonEmptyStr(c.publishedAt) || !ISO_TIME_RE.test(c.publishedAt) || !c.publishedAt.endsWith('+08:00')) {
          issues.push({
            where: `${cardWhere}.publishedAt`,
            reason: `publishedAt（${c.publishedAt ?? '未填'}）必須是 +08:00 台北時間 ISO 格式`,
            fix: '請填入如 "2021-05-11T19:32:00+08:00" 的格式。',
          });
          continue;
        }
        const publishedDay = c.publishedAt.slice(0, 10);
        const localTime = c.publishedAt.slice(11, 16);
        const postClose = localTime >= '13:30';

        if (!bars.has(publishedDay)) {
          issues.push({
            where: `${cardWhere}.publishedAt`,
            reason: `發布日期 ${publishedDay} 不是交易日或超出股價檔範圍（可用交易日範圍：${rangeText}）`,
            fix: `請將 publishedAt 日期改為 ${rangeText} 內的真實交易日。`,
          });
          continue;
        }

        const expectedRefDate = dates.filter(d => d < publishedDay || (postClose && d === publishedDay)).at(-1);
        const expectedExecDate = postClose ? dates.find(d => d > publishedDay) : publishedDay;

        if (!expectedRefDate) {
          issues.push({
            where: `${cardWhere}.publishedAt`,
            reason: `${publishedDay} 之前沒有更早的交易日可作為參照前收盤（可用交易日範圍：${rangeText}）`,
            fix: `請把 publishedAt 調晚至少一個交易日（晚於 ${dates[0]}）。`,
          });
          continue;
        }
        if (!expectedExecDate) {
          issues.push({
            where: `${cardWhere}.publishedAt`,
            reason: `${c.publishedAt} 為盤後消息，但之後沒有下一個交易日可成交（可用交易日範圍：${rangeText}）`,
            fix: `請將 publishedAt 調早到最後一個交易日（${dates.at(-1)}）之前。`,
          });
          continue;
        }

        const refBar = bars.get(expectedRefDate);
        const execBar = bars.get(expectedExecDate);

        if (!isPlainObject(c.reference)) c.reference = {};
        if (c.reference.date !== expectedRefDate || c.reference.close !== refBar.close) {
          c.reference.date = expectedRefDate;
          c.reference.close = refBar.close;
          updatedCount++;
        }

        if (!isPlainObject(c.execution)) c.execution = {};
        if (c.execution.date !== expectedExecDate || c.execution.open !== execBar.open || c.execution.close !== execBar.close) {
          c.execution.date = expectedExecDate;
          c.execution.open = execBar.open;
          c.execution.close = execBar.close;
          updatedCount++;
        }
      }
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues, updatedCount: 0, outputJson: null };
  }
  return {
    ok: true,
    issues: [],
    updatedCount,
    outputJson: JSON.stringify(cloned, null, 2) + '\n',
  };
}
