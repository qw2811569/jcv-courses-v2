// JC-124: macOS producer schedule. Mirrors scripts/imap/units/jcv-imap.timer exactly
// (Mon..Fri 15:10 15:40 16:10 16:40 18:30 20:00 22:40, Sat 10:00, Asia/Taipei, Persistent=false).
// launchd fires a missed StartCalendarInterval once after wake; systemd Persistent=false never did.
// The launcher cannot prove a trigger is the natural one rather than a wake catch-up, so it narrows the
// window to the first SLOT_TOLERANCE_SECONDS of a slot (late == refused) and HA must keep the host awake
// over the slots (formal precondition on the card). Host time zone must be Asia/Taipei.
export const WEEKDAY_SLOTS = ['15:10', '15:40', '16:10', '16:40', '18:30', '20:00', '22:40'];
export const SATURDAY_SLOTS = ['10:00'];
export const SLOT_TOLERANCE_SECONDS = 60;
export const LEDGER_CLOSE_SLOT = '00:05';
export const WATCHDOG_MINUTES = [5, 35];

export function taipeiParts(now) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new TypeError('invalid instant');
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute), second: Number(p.second), weekday };
}

/** True only when the host's own zone is Asia/Taipei (a "CST" abbreviation is not enough). */
export function hostTimeZoneOk(env = process.env) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone === 'Asia/Taipei' && (env.TZ === undefined || env.TZ === '' || env.TZ === 'Asia/Taipei');
}
const within = (t, slot) => { const [h, m] = slot.split(':').map(Number); const s = (t.hour * 60 + t.minute) * 60 + t.second - (h * 60 + m) * 60; return s >= 0 && s < SLOT_TOLERANCE_SECONDS; };

/** Returns { ok: true, slot } or { ok: false, reasonCode }. Never widens the old timer. */
export function liveSlot(now) {
  const t = taipeiParts(now);
  if (t.weekday === 0 && t.hour < 7) return { ok: false, reasonCode: 'IMAP_MACOS_SUNDAY_QUIET', taipei: t };
  const slots = t.weekday >= 1 && t.weekday <= 5 ? WEEKDAY_SLOTS : t.weekday === 6 ? SATURDAY_SLOTS : [];
  for (const slot of slots) if (within(t, slot)) return { ok: true, slot, taipei: t };
  return { ok: false, reasonCode: 'IMAP_MACOS_OUTSIDE_SLOT', taipei: t };
}

/** ledger-close: only 00:05:00–00:05:59 Taipei, every civil day; closes exactly the previous civil day.
 * Late (wake) triggers are refused: no back-filling an earlier day's report, no overlap with the Ops 00:15 export. */
export function ledgerCloseSlot(now) {
  const t = taipeiParts(now);
  if (!within(t, LEDGER_CLOSE_SLOT)) return { ok: false, reasonCode: 'IMAP_MACOS_OUTSIDE_SLOT', taipei: t };
  const d = new Date(t.date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1);
  return { ok: true, slot: LEDGER_CLOSE_SLOT, asOfDate: d.toISOString().slice(0, 10), taipei: t };
}

/** launchd StartCalendarInterval entries (Weekday: 1=Mon … 6=Sat). Assumes system time zone Asia/Taipei;
 * if it is not, liveSlot() refuses every trigger (fail closed), it never runs at a shifted time. */
export function liveCalendarIntervals() {
  const rows = [];
  for (let weekday = 1; weekday <= 5; weekday++) for (const slot of WEEKDAY_SLOTS) {
    const [Hour, Minute] = slot.split(':').map(Number); rows.push({ Weekday: weekday, Hour, Minute });
  }
  for (const slot of SATURDAY_SLOTS) { const [Hour, Minute] = slot.split(':').map(Number); rows.push({ Weekday: 6, Hour, Minute }); }
  return rows;
}
export function watchdogCalendarIntervals() { return WATCHDOG_MINUTES.map(Minute => ({ Minute })); }
export function ledgerCloseCalendarIntervals() { const [Hour, Minute] = LEDGER_CLOSE_SLOT.split(':').map(Number); return [{ Hour, Minute }]; }
