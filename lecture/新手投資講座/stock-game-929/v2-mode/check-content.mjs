import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkContent, fillPrices, formatIssues, OHLC_2615_SHA256, parseJsonWithLine } from './content.mjs';
import { applyV2, freshState, publicStateV2, validateStateV2 } from './engine.mjs';
import { BASE, createV2Server } from './server.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const defaultScenarioFile = path.join(here, 'scenario-v2.json');
const defaultOhlcFile = path.join(here, 'ohlc-2615-v2.json');

function failAndExit(text) {
  console.error(text);
  process.exit(1);
}

function parseArgs(argv) {
  let scenarioFile = null;
  let ohlcFile = defaultOhlcFile;
  let fillMode = false;
  let previewMode = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg === '--fill-prices') {
      fillMode = true;
    } else if (arg === '--preview') {
      previewMode = true;
    } else if (arg === '--ohlc') {
      if (i + 1 >= argv.length) failAndExit('參數錯誤：--ohlc 後面缺少檔案路徑。');
      ohlcFile = path.resolve(argv[++i]);
    } else if (arg.startsWith('--')) {
      failAndExit(`不支援的參數：${arg}\n用法：node check-content.mjs [內容檔路徑] [--fill-prices] [--preview] [--ohlc 股價檔路徑]`);
    } else if (!scenarioFile) {
      scenarioFile = path.resolve(arg);
    } else {
      failAndExit(`多餘的參數：${arg}\n一次只能檢查一個內容檔。`);
    }
  }
  return {
    scenarioFile: scenarioFile ?? defaultScenarioFile,
    ohlcFile,
    fillMode,
    previewMode,
  };
}

function readFiles(scenarioFile, ohlcFile) {
  if (!fs.existsSync(scenarioFile)) {
    failAndExit(`找不到內容檔：${scenarioFile}`);
  }
  if (!fs.existsSync(ohlcFile)) {
    failAndExit(`找不到股價檔：${ohlcFile}`);
  }
  let rawScenario;
  let ohlcBytes;
  try {
    rawScenario = fs.readFileSync(scenarioFile, 'utf8');
    ohlcBytes = fs.readFileSync(ohlcFile);
  } catch (err) {
    failAndExit(`讀取檔案失敗：${err.message}`);
  }

  const parsedScenario = parseJsonWithLine(rawScenario, path.basename(scenarioFile));
  const parsedOhlc = parseJsonWithLine(ohlcBytes.toString('utf8'), path.basename(ohlcFile));
  const parseIssues = [parsedScenario, parsedOhlc].filter(x => !x.ok).map(x => x.issue);
  if (parseIssues.length > 0) {
    failAndExit(formatIssues(parseIssues));
  }
  const enforceSha = path.resolve(ohlcFile) === path.resolve(defaultOhlcFile)
    || path.basename(ohlcFile) === 'ohlc-2615-v2.json';
  return {
    rawScenario,
    ohlcBytes,
    scenario: parsedScenario.value,
    ohlc: parsedOhlc.value,
    expectedOhlcSha256: enforceSha ? OHLC_2615_SHA256 : null,
  };
}

function runAllPaths(result) {
  const market = {
    scenario: result.scenario,
    bars: result.bars,
    rules: result.rules,
    text: result.text,
  };
  const roundCount = market.scenario.rounds.length;
  const totalPaths = 1 << roundCount;
  const revealOnlyStrings = [
    market.text.reveal.leaderboardHeading,
    market.text.reveal.rankingNote,
    market.text.reveal.heading,
    market.text.reveal.mainPathHeading,
    market.text.reveal.mainPathNote,
    market.text.reveal.chartCaption,
    market.text.reveal.defaultBridge,
  ].filter(s => typeof s === 'string' && s.length >= 4);

  const act = (s, actor, op, extra = {}) => applyV2(
    s,
    market,
    actor,
    op,
    { expectedRevision: s.revision, round: s.round, phase: s.phase, ...extra },
    () => 0,
  );

  for (let mask = 0; mask < totalPaths; mask++) {
    let s = freshState();
    s = applyV2(s, market, null, 'join', { nickname: '甲', id: 'p1', tokenHash: 'h1' });
    s = applyV2(s, market, null, 'join', { nickname: '乙', id: 'p2', tokenHash: 'h2' });
    s = act(s, 'host', 'draw');
    s = act(s, 'host', 'start');

    for (let i = 0; i < roundCount; i++) {
      const dir = (mask & (1 << i)) ? 'bad' : 'good';
      const otherDir = dir === 'good' ? 'bad' : 'good';
      const card = market.scenario.rounds[i].cards[dir];
      const alt = market.scenario.rounds[i].cards[otherDir];

      const beforeChoose = publicStateV2(s, market);
      const beforeJson = JSON.stringify(beforeChoose);
      if ('reveal' in beforeChoose || 'leaderboard' in beforeChoose || 'mainId' in beforeChoose) {
        return `第 ${mask} 條路徑第 ${i + 1} 輪選卡前公開狀態洩漏揭曉資料`;
      }
      if ('mainLots' in beforeChoose.rules || 'mainCashCents' in beforeChoose.rules) {
        return `第 ${mask} 條路徑第 ${i + 1} 輪選卡前公開狀態洩漏主力資源`;
      }
      for (const secret of revealOnlyStrings) {
        if (beforeJson.includes(secret)) {
          return `第 ${mask} 條路徑第 ${i + 1} 輪選卡前公開狀態出現揭曉文字「${secret}」`;
        }
      }

      s = act(s, s.mainId, 'choice', { cardId: card.id });
      const duringOrder = publicStateV2(s, market);
      const orderJson = JSON.stringify(duringOrder);
      if ('reveal' in duringOrder || 'leaderboard' in duringOrder) {
        return `第 ${mask} 條路徑第 ${i + 1} 輪下單期公開狀態出現揭曉或榜單`;
      }
      if (orderJson.includes(alt.playHeadline) || orderJson.includes(card.factorRead) || orderJson.includes(market.scenario.name)) {
        return `第 ${mask} 條路徑第 ${i + 1} 輪下單期公開狀態洩漏未選卡、四因子或公司名稱`;
      }

      s = act(s, 'p1', 'order', { action: i % 2 === 0 ? 'sellQuarter' : 'buyQuarter', lots: 0 });
      s = act(s, 'p2', 'order', { action: i % 2 === 0 ? 'buyQuarter' : 'sellQuarter', lots: 0 });
      s = act(s, 'host', 'lock');
      s = act(s, 'host', 'settle');
      validateStateV2(s);

      for (const p of s.players) {
        if (p.cashCents < 0 || p.lots < 0) {
          return `第 ${mask} 條路徑第 ${i + 1} 輪結算後出現負現金或負持股（玩家 ${p.nickname}）`;
        }
      }
      s = act(s, 'host', i === roundCount - 1 ? 'finish' : 'next');
    }

    const done = publicStateV2(s, market);
    if (!done.reveal || !Array.isArray(done.leaderboard) || done.reveal.rounds.length !== roundCount) {
      return `第 ${mask} 條路徑終局揭曉資料不完整`;
    }
  }
  return null;
}

function validateAndReport(scenarioFile, ohlcFile) {
  const { ohlcBytes, scenario, ohlc, expectedOhlcSha256 } = readFiles(scenarioFile, ohlcFile);
  const result = checkContent(scenario, ohlc, {
    editorial: true,
    ohlcBytes,
    expectedOhlcSha256,
  });
  if (!result.ok) {
    failAndExit(`發現 ${result.issues.length} 個問題：\n${formatIssues(result.issues)}`);
  }
  try {
    const pathError = runAllPaths(result);
    if (pathError) failAndExit(`路徑模擬失敗：${pathError}`);
  } catch (err) {
    failAndExit(`路徑模擬發生錯誤：${err.message}`);
  }
  return result;
}

function printSummary(result) {
  const sc = result.scenario;
  const s = sc.settings;
  console.log(`公司：${sc.name}（${sc.ticker}）｜輪數：${sc.rounds.length} 輪｜玩家 ${s.playerCash} 元・主力 ${s.mainLots} 張 + ${s.mainCash} 元・倒數 ${s.orderSeconds} 秒`);
  for (const [i, round] of sc.rounds.entries()) {
    const g = round.cards.good;
    const b = round.cards.bad;
    console.log(`第 ${i + 1} 輪：`);
    console.log(`  好卡｜${g.playHeadline}｜${g.truthStatus}｜模擬成交日 ${g.execution.date}｜開 ${g.execution.open}／收 ${g.execution.close}`);
    console.log(`  壞卡｜${b.playHeadline}｜${b.truthStatus}｜模擬成交日 ${b.execution.date}｜開 ${b.execution.open}／收 ${b.execution.close}`);
  }
  console.log(`全路徑模擬通過（共 ${1 << sc.rounds.length} 條路徑，無負資產、揭曉前無洩漏）`);
  console.log('內容檢查通過');
}

async function runPreview(scenarioFile, ohlcFile) {
  const result = validateAndReport(scenarioFile, ohlcFile);
  printSummary(result);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-preview-'));
  const hostToken = crypto.randomBytes(24).toString('base64url');
  const forbiddenPorts = new Set([8793, 8794, 8795, 8796, 8797, 8798]);

  let server;
  let port;
  for (let attempt = 0; attempt < 10; attempt++) {
    const candidate = createV2Server({
      scenarioFile,
      ohlcFile,
      stateFile: path.join(tempDir, 'state.json'),
      hostToken,
    });
    await new Promise((resolve, reject) => {
      candidate.once('error', reject);
      candidate.listen(0, '127.0.0.1', resolve);
    });
    const addrPort = candidate.address().port;
    if (!forbiddenPorts.has(addrPort)) {
      server = candidate;
      port = addrPort;
      break;
    }
    await new Promise(resolve => candidate.close(resolve));
  }
  if (!server) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    failAndExit('無法取得非正式埠號啟動預覽伺服器。');
  }

  const root = `http://127.0.0.1:${port}${BASE}`;
  console.log('');
  console.log(`預覽伺服器已啟動（暫存狀態：${tempDir}）：`);
  console.log(`玩家頁：${root}/player.html`);
  console.log(`主持頁：${root}/host.html#token=${hostToken}`);
  console.log(`投影頁：${root}/projection.html`);
  console.log('按 Ctrl+C 結束預覽並刪除暫存資料。');

  const cleanup = () => {
    server.close(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
      process.exit(0);
    });
    setTimeout(() => {
      fs.rmSync(tempDir, { recursive: true, force: true });
      process.exit(0);
    }, 1000).unref();
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

const args = parseArgs(process.argv.slice(2));

if (args.fillMode) {
  const { rawScenario, ohlcBytes, scenario, ohlc, expectedOhlcSha256 } = readFiles(args.scenarioFile, args.ohlcFile);
  if (expectedOhlcSha256) {
    const actualSha = crypto.createHash('sha256').update(ohlcBytes).digest('hex');
    if (actualSha !== expectedOhlcSha256) {
      failAndExit('發現 1 個問題：\n1. 【股價檔（ohlc-2615-v2.json）】股價檔不能手改（檔案指紋與封存版不符）\n   怎麼修：請還原原本的 ohlc-2615-v2.json，不要手動修改歷史股價檔。');
    }
  }
  const filled = fillPrices(scenario, ohlc);
  if (!filled.ok) {
    failAndExit(`無法重算價格（${filled.issues.length} 個問題）：\n${formatIssues(filled.issues)}`);
  }
  if (filled.outputJson !== rawScenario) {
    fs.writeFileSync(args.scenarioFile, filled.outputJson, 'utf8');
    console.log(`已依股價檔重算並更新 ${filled.updatedCount} 處資料，寫回 ${args.scenarioFile}`);
  } else {
    console.log('所有參考價與成交價皆已與股價檔一致，未修改檔案。');
  }
} else if (args.previewMode) {
  await runPreview(args.scenarioFile, args.ohlcFile);
} else {
  const result = validateAndReport(args.scenarioFile, args.ohlcFile);
  printSummary(result);
}
