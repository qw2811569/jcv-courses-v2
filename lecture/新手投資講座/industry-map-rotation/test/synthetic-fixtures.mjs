// TEST/SYNTHETIC only. No RS-35 names, owner words or actual approval.
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonicalJson, sha256 } from '../rotation/contracts.mjs';

export function syntheticFixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'jc66-TEST-SYNTHETIC-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const save = (path, value) => {
    const bytes = typeof value === 'string' ? value : canonicalJson(value);
    writeFileSync(join(root, path), bytes); return { path, sha256: sha256(bytes) };
  };
  const evidence = save('TEST-evidence.txt', 'TEST/SYNTHETIC evidence; no owner words, no research approval.\n');
  const header = kind => ({ schema: `imap.rotation-${kind}/v1`, version: 1, provenance: 'TEST/SYNTHETIC' });
  const pending = () => ({ status: 'pending', refs: [evidence] });
  const authorization = () => ({ status: 'pending', ref: null });
  const pool = { ...header('pool'), poolVersion: 'TEST-v1', ownerPoolRuling: authorization(),
    directions: Array.from({ length: 20 }, (_, i) => ({ directionId: i + 1, name: `TEST direction ${i + 1}`,
      businessDefinition: 'SYNTHETIC business, not an approved definition', definitionVersion: 'TEST-v1', comparisonLimit: 'TEST comparability; no real research', comparisonStatus:'pending',
      seed: {status: 'pending', code: String(9000 + i * 2), market: i % 2 ? 'TPEx' : 'TWSE', effectiveFrom: null, baselineRef: null, ownerRef: null},
      competition: 'pending', competitionReason: 'TEST only; R1 pending', initialSeed: String(9000 + i * 2), seedRef: evidence,
      candidates: [0, 1].map(j => ({ code: String(9000 + i * 2 + j), name: `SYNTHETIC company ${i * 2 + j}`,
        market: i % 2 ? 'TPEx' : 'TWSE', qualification: 'TEST only; not qualified research', evidenceRefs: [evidence],
        researchSliceRef: evidence, reviewRefs: [evidence], dependencyRefs: [], ownerPoolRuling: authorization(),
        peerDependencies: {status:'pending', reason:'TEST Q1/Q2 dependencies not approved', contractRef:evidence, peers:[]}, duplicateDirectionIds:[], exposureStatus:'none', exposureRefs:[],
        research: {status:'pending',contractRef:evidence,missingFields:['RS-33 full slice'],locator:null,factorsRef:null,valuationInputsRef:null,catalystRef:null,headlineTemplateRef:null,fieldEvidence:[],producedAt:null,reviewAvailableAt:null,availableAt:null,approvedAt:null,effectiveFrom:null,researchVersionSha:null,invalidatedAt:null,revalidationEvents:[]},
        validity: { publishedAt:null,firstObservedAt:'2026-11-16T00:00:00Z',fetchedAt:'2026-11-16T00:00:00Z',invalidatedAt:null, periodEnd: '2026-09-30', announcedAt: null, availableAt: '2026-11-16T00:00:00Z', validFrom: '2026-11-16', validUntil: '2026-12-01' } })) })) };
  const poolRef = save('candidate-library.json', pool);
  const policy = { ...header('policy'), timeZone: 'Asia/Taipei', status: 'pending', validFrom: '2026-11-17', validUntil: '2026-12-01', ownerRuling: null, approvedAt: null,
    poolRef, implementationRef: evidence, baselineRef: evidence, specAmendmentRef: evidence,
    authorizations: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`R${i + 1}`, authorization()])),
    questions: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`Q${i + 1}`, pending()])),
    parameters: { formula: 'weighted-clamped-own-market-excess-return/v1', windows: { short: 20, long: 60 }, weights: { short: '0.4', long: '0.6' },
      momentumOffset: '50', momentumMin: '0', momentumMax: '100', newWinner: { financialFactorMin: '0.5', requireComparable: true, upsidePctMin: '0', requireFreshEpsWindow: true },
      winningSessions: 5, minLeadPoints: '8', decisionCadence: 'last-trading-session-of-week', effectiveSession: 'next-trading-session',
      cooldownSessions: 20, maxDirectionsPerEffectiveDate: 2, replacementMinScore: '60', pinMaxSessions: 20,
      missingDataStrategy: 'isolate-stock-partial-directions', precision: { ...pending(), inputSource:'raw-endpoints',arithmetic:'reduced-rational',returnFormula:'100*(end/start-1)',windowRule:'same-market-D-minus-w-to-D',clampBeforeWeighting:true,weightsExact:{short:'2/5',long:'3/5'},displayRounding:'decimal-half-up',displayDigits:2,normalizeNegativeZero:true,binaryFloatAllowed:false,legacyReturnPurpose:'compatibility-only'},
      activation:{decisionPhase:'last-weekly-trading-session-successful-full',effectivePhase:'next-trading-session-successful-full-commit',firstCanonicalFullOnly:true,freezeChallengerAndRoute:true,freezeTwoSlotsAtDecision:true,revalidateAtEffectiveFull:true,cancelOnEffectiveDayFailure:true,rolloverAllowed:false,thirdRankReplacementAllowed:false,retryMode:'same-day-same-commit-intent',timeZone:'Asia/Taipei',refs:[evidence]},
      streak:{dailyInputInKey:false,normalResearchScope:'incumbent-challenger-and-required-peers',replacementResearchScope:'challenger-and-required-peers',cooldownAccumulates:true,resetEvents:['route','incumbent','challenger','policy','pool','required-research-version','global-full-gap','pin-enter','pin-release','pin-expiry'],replacementIgnoresIncumbentAbsenceReason:true,pinAccumulates:false,effectiveHoldingDay:0,normalMargin:'challenger-minus-incumbent',replacementMargin:'challenger-minus-60',replacementGap:null,order:['priority-asc','streak-desc','margin-desc','directionId-numeric-asc'],refs:[evidence]},
      shadow:{status:'research-recommended',recommendationRef:evidence,pilotDirectionIds:[1,3,11],recommendedPilotCodes:['3231','2382','3017','3324','3037','8046'],candidateCount:6,warmupSessions:60,firstWindowClosePoints:61,plannedSessions:20,candidateDayDenominator:120,minQualifiedCandidateDays:114,minPerCandidateDays:18,directionDayDenominator:60,minActiveDirectionDays:57,maxConsecutivePending:1,maxTransitionsPerDay:2,maxTrialTransitions:3,maxTransitionsPerDirection:1,zeroTolerance:['unapproved','expired','future','earlyEffective','orphan','duplicate'],missingDaysReplaceable:false,warmupCountsAsStreak:false,sameInputRetryCountsOnce:true,pointInTimeRequired:true,isolatedRootRequired:true,noAutomaticActivation:true,manifestRef:null,plannedTradingDates:null,quotaRef:null,requestCap:null,costCap:null} } };
  for (const q of ['Q1','Q3','Q5','Q6','Q10']) policy.questions[q].status = 'research-recommended';
  policy.parameters.precision.status = 'research-recommended';
  let policyRef = save('rotation-policy.json', policy);
  const state = { ...header('state'), canonicalInputRef:evidence, policySha: policyRef.sha256, poolSha: poolRef.sha256, priorStateSha: null, priorStateRef: null,
    seedRef: evidence, calendarRef: evidence, inputRefs: [evidence], selectionRef: null,
    directions: pool.directions.map(d => ({ directionId: d.directionId, incumbent: d.initialSeed, selectedAt: '2026-11-16',
      route:'none',streakKey:null,streakKeySha:null,pendingDecision:null, eligibleHoldingSessions: 0, challenger: null, streak: 0, lastEvaluatedDate: '2026-11-17', pinRef: null, pendingDecisionRef: null })) };
  const stateRef = save('rotation-state.json', state);
  const exact = n => ({ exact: `${n}/1`, display: `${n}.00` });
  const window = (start, market) => ({ endpoints:Object.fromEntries(['stockStart','stockEnd','indexStart','indexEnd'].map(k=>[k,{value:k==='stockEnd'?'110':'100',date:k.endsWith('Start')?start:'2026-11-17',market,basis:k.startsWith('stock')?'provider-adjusted':'official-total-return-index',rawRef:evidence}])),compatibilityTotalReturnPct8:10, stockReturn: exact(10), benchmarkReturn: exact(0), excessReturn: exact(10), momentum: exact(60), start, end: '2026-11-17', stockBasis: 'provider-adjusted', benchmarkBasis: 'official-total-return-index' });
  const selection = { ...header('selection'), cutoffAt:'2026-11-17T12:00:00Z',runMode:'full',priorSessionDate:'2026-11-16',canonicalInputRef:evidence,correctionOfRef:null, evaluationDate: '2026-11-17', availableAt: '2026-11-17T12:00:00Z', policyRef, poolRef,
    priorStateRef: stateRef, calendarRef: evidence, inputRefs: [evidence], judgmentRef: evidence,
    directions: pool.directions.map(d => ({ directionId: d.directionId, availability: 'active', selectedCode: d.initialSeed, researchSliceRef: evidence,
      route:'none',incumbentComparable:true,challengerCode:null,gap:null,selectionMargin:null,priority:null,streakDays:0,streakKey:null,streakKeySha:null,streakQualified:false, reasonCodes: [], pendingOrder: null, pin: { status: 'none', ref: null }, dataDate: '2026-11-17', availableAt: '2026-11-17T12:00:00Z', lastCompleteDate: '2026-11-17',
      candidates: d.candidates.map(c => ({ dataAvailability:'available',newWinnerEligible:true,eligibilityReasons:['TEST-only'],researchEvidenceRef:evidence,qualificationRef:evidence, code: c.code, market: c.market, researchSliceRef: c.researchSliceRef, status: 'qualified', reasonCodes: [],
        qualifiedReasons: ['TEST-SYNTHETIC-ASSUMPTION'], window20: window('2026-10-20',c.market), window60: window('2026-08-20',c.market), score: exact(60),
        dataDate: '2026-11-17', availableAt: '2026-11-17T12:00:00Z', inputRefs: [evidence] })) })) };
  const selectionRef = save('selection.json', selection);
  const nextState = { ...state, priorStateSha: stateRef.sha256, priorStateRef: stateRef, seedRef: null, selectionRef };
  const nextStateRef = save('next-state.json', nextState);
  const transition = { ...header('transition'), runMode:'full',fullStatus:'succeeded',decisionStatus:'decided',pendingDecisionRef:null,commitIntentRef:null,commitReceiptRef:null,commitId:null,decidedAt:'2026-11-17T12:00:00Z',effectiveAt:null,cancelledOn:null,cancelledAt:null, eventType: 'decision', action: 'hold', directionId: 1, fromCode: '9000', toCode: '9000',
    decidedOn: '2026-11-17', effectiveOn: null, reasonCodes: ['TEST-HOLD'], streak: 0, leadPoints: null,
    policyRef, poolRef, selectionRef, priorStateRef: stateRef, nextStateRef, inputRefs: [evidence] };
  const transitionRef = save('TEST-transition.json', transition);
  // Used only by readPolicy negatives/positive in an explicitly synthetic test context.
  const assumeSigned = () => {
    policy.status = 'approved'; policy.ownerRuling = evidence; policy.approvedAt = '2026-11-17T00:00:00Z';
    for (const a of Object.values(policy.authorizations)) { a.status = 'approved'; a.ref = evidence; }
    for (const q of Object.values(policy.questions)) q.status = 'resolved';
    policy.parameters.precision.status = 'resolved';
    Object.assign(policy.parameters.shadow, {status:'resolved',manifestRef:evidence,quotaRef:evidence,requestCap:0,costCap:'0',plannedTradingDates:Array.from({length:20},(_,i)=>'2026-11-'+String(i+1).padStart(2,'0'))}); // TEST calendar dates, never a real shadow receipt.
    policyRef = save('rotation-policy.json', policy); return policyRef;
  };
  return { root, save, evidence, policy, pool, state, selection, nextState, transition, policyRef, poolRef, stateRef, selectionRef, nextStateRef, transitionRef, assumeSigned };
}
