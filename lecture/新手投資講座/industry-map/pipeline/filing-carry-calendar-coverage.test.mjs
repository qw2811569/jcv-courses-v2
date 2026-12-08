import test from 'node:test';
import assert from 'node:assert/strict';
import { carryDeadline } from './filing-carry-policy.mjs';

test('JC-62: calendar starts at first statutory deadline, covers postponement and grace', () => {
  const decision = { targetPeriodEnd: '2026-09-30', graceDays: 3,
    calendar: { from: '2026-11-14', through: '2026-12-03', holidays: [] } };
  assert.deepEqual(carryDeadline(decision, 'general'), { legalDeadline: '2026-11-16', carryUntil: '2026-11-19' });
  assert.deepEqual(carryDeadline(decision, 'financial-holding'), { legalDeadline: '2026-11-30', carryUntil: '2026-12-03' });
  assert.throws(() => carryDeadline({ ...decision, calendar: { ...decision.calendar, from: '2026-11-15' } }, 'general'), /calendar/);
  assert.throws(() => carryDeadline({ ...decision, calendar: { ...decision.calendar, through: '2026-12-02' } }, 'financial-holding'), /coverage/);
});
