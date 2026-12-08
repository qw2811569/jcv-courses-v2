// U4a direction history. Reuse the unchanged legacy calculator, never its code-keyed applyDiff.
import { evaluateDirections, u4Header } from './baseline.mjs';
import { memoryReceipt, verifyReceipt, same, sameRef, need } from './state.mjs';

const tracked = row => row?.status === 'calculated' ? {
  scores: { total: row.calculation.scores.total, breakdown: row.calculation.scores.breakdown },
  seat: row.calculation.seat, expiry: row.calculation.expiry, valuation: row.calculation.valuation,
} : null;

export function directionDiff({ previous, current, oldJudgment, newJudgment, oldRubric, newRubric,
  oldMarket, oldFilings, market, filings, date }) {
  const b = verifyReceipt(previous), old = oldJudgment.value.directions, next = newJudgment.value.directions;
  need(old.length === next.length && old.every(row => next.some(n => n.id === row.id && n.direction === row.direction)),
    'ROTATION_DIFF_IDENTITY', 'stable direction ids/names required');
  const mechanical = evaluateDirections({ judgment: oldJudgment, rubric: oldRubric, market, filings, date });
  // Recompute the old representative first, isolating each same-day mechanical input.
  const counterfactuals = {
    price: evaluateDirections({ judgment: oldJudgment, rubric: oldRubric, market, filings: oldFilings, date: b.date }),
    expiry: evaluateDirections({ judgment: oldJudgment, rubric: oldRubric, market: oldMarket, filings: oldFilings, date }),
    'new-filing': evaluateDirections({ judgment: oldJudgment, rubric: oldRubric, market: oldMarket, filings, date: b.date }),
  };
  const ruleChanged = !sameRef(oldRubric.ref, newRubric.ref);
  const oldUnderNewRule = ruleChanged ? memoryReceipt({ ...oldJudgment.value,
    rubricVersion: newRubric.value.version }, 'counterfactual-judgment') : oldJudgment;
  const ruleOnly = ruleChanged ? evaluateDirections({ judgment: oldUnderNewRule, rubric: newRubric, market, filings, date }) : mechanical;
  const rows = next.map(row => {
    const id = row.id, before = b.directions.find(d => d.directionId === id), after = current.find(d => d.directionId === id);
    const mech = mechanical.find(d => d.directionId === id), prior = old.find(d => d.id === id);
    const ruleBase = ruleOnly.find(d => d.directionId === id);
    need(before && after && before.code === prior.representative.code && after.code === row.representative.code,
      'ROTATION_DIFF_IDENTITY', 'direction baseline/current identity mismatch');
    const rotation = prior.representative.code !== row.representative.code;
    const effects = Object.fromEntries(Object.entries(counterfactuals).map(([reason, rows]) => {
      const computed = rows.find(d => d.directionId === id);
      return [reason, { status: computed.status, changed: tracked(computed) === null || tracked(before) === null ? null : !same(tracked(computed), tracked(before)), result: computed }];
    }));
    const computable = before.status === 'calculated' && mech.status === 'calculated';
    const reasons = computable ? Object.entries(effects).filter(([, effect]) => effect.changed === true).map(([reason]) => reason) : [];
    if (rotation) reasons.push('representative-rotation');
    else if (!same(prior, row)) reasons.push('judgment');
    if (ruleChanged) reasons.push('rule');
    return { directionId: id, fromCode: prior.representative.code, toCode: row.representative.code, reasons,
      before, oldAtCurrent: mech, counterfactuals: effects, ruleOnly: ruleBase, after,
      attribution: computable ? 'calculated' : 'uncomputable',
      message: computable ? null : '不可計算：舊股反事實缺資料；未歸因價差',
      // Isolate stock identity under one rubric; the mechanical→ruleOnly step
      // already contains the rule effect and must not be charged to rotation.
      rotationEffect: rotation && ruleBase.status === 'calculated' && after.status === 'calculated'
        ? { oldTotal: ruleBase.calculation.scores.total, newTotal: after.calculation.scores.total } : null };
  });
  return memoryReceipt({ ...u4Header('diff'), previousBaselineRef: previous.ref,
    oldRubricRef: oldRubric.ref, newRubricRef: newRubric.ref, date, directions: rows }, 'diff');
}
