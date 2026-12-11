import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openVisit, readVisitRecord, daysAway, VISIT_GAP_MS } from '../../src/application/retention/visits';
import { nextStep, emptyPieceIndex, returnPrompt, keepWorkDue, RETURN_AFTER_MS, KEEP_SAFE_SNOOZE_MS, KEEP_WORK_AFTER_MS, KEEP_WORK_PAUSE_MS } from '../../src/domain/project/next-step';
import { createVisitTally } from '../../src/application/analytics/visit-summary';
import { openVisitHistory } from '../../src/infrastructure/analytics/visit-history';
import { keepWorkFor, returnVisitFor } from '../../src/app/return-visit';
import { sessionStart, withVisitTally } from '../../src/app/analytics-platform';
import { createEditorModel } from '../../src/application/projects/editor-model';
import { createProject } from '../../src/domain/project/project';
import { ANALYTICS_EVENTS } from '../../src/domain/analytics/analytics-events';
import { noopAnalytics } from '../../src/application/analytics/analytics-port';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { siteEntry } from '../../scripts/lib/site-entry';

// The app installs the page's entry at start (B66, B86: furnidraw's): the start-up paths read its studio (appStudio fails closed).
installCatalog((await siteEntry()).source);
const platformPort = catalogPort(platformCatalog());

/** Coming back (docs/retention.md): visits, the next step, the return card's decision, and the visit summary. */

const HOUR = 3_600_000, DAY = 24 * HOUR, T0 = Date.UTC(2026, 10, 1, 9);
function memoryStorage() {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); }, map };
}
const piece = (secs: unknown[][], product?: 'kitchen', h = 220, shape?: object) =>
  ({ state: { secs, product, h, shape } }) as never;

test('a visit is use without a half-hour gap: a reload is the same visit, coming back later a new one', () => {
  const first = openVisit(null, T0);
  assert.deepEqual(first.visit, { number: 1, daysSinceFirst: 0, awayMs: null });
  const reload = openVisit(first.record, T0 + 5 * 60_000);
  assert.equal(reload.visit.number, 1);
  assert.equal(reload.visit.awayMs, null);
  const back = openVisit(reload.record, T0 + 3 * DAY);
  assert.deepEqual(back.visit, { number: 2, daysSinceFirst: 3, awayMs: 3 * DAY - 5 * 60_000 });
  assert.equal(openVisit(back.record, T0 + 3 * DAY + VISIT_GAP_MS).visit.number, 3);
  // A clock set back is no time away and never a negative day.
  assert.equal(openVisit(back.record, T0).visit.awayMs, 0);
  assert.equal(daysAway(null), 0); assert.equal(daysAway(36 * HOUR), 1);
});

test('a damaged visit record starts over instead of failing', () => {
  for (const value of [null, 'x', 3, {}, { first: 'a', last: 1, number: 1 }, { first: 1, last: 2, number: 0 }, { first: 1, last: 2, number: 1.5 }]) {
    assert.equal(readVisitRecord(value), null);
  }
  assert.deepEqual(readVisitRecord({ first: 5, last: 3, number: 2, keepSafeUntil: -1 }), { first: 3, last: 3, number: 2 });
});

test('the history lives in local storage, survives broken storage, and remembers "Not now"', () => {
  const storage = memoryStorage();
  const first = openVisitHistory(storage, T0);
  assert.equal(first.visit.number, 1);
  first.touch(T0 + HOUR);
  const second = openVisitHistory(storage, T0 + HOUR + 7 * HOUR);
  assert.equal(second.visit.number, 2);
  assert.equal(second.visit.awayMs, 7 * HOUR, 'away is measured from the last moment of use, not from opening');
  assert.equal(second.keepSafeSnoozed(T0), false);
  second.snoozeKeepSafe(T0 + 9 * HOUR + KEEP_SAFE_SNOOZE_MS);
  assert.equal(second.keepSafeSnoozed(T0 + 9 * HOUR), true);
  assert.equal(second.keepSafeSnoozed(T0 + 10 * HOUR + KEEP_SAFE_SNOOZE_MS), false);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
  const none = openVisitHistory(broken, T0);
  assert.equal(none.visit.number, 1);
  none.touch(); none.snoozeKeepSafe(T0); assert.equal(none.keepSafeSnoozed(T0 - 1), false);
  assert.equal(openVisitHistory(null, T0).visit.number, 1);
});

test('the next step follows the design: furniture, then the inside, then what blocks building, then drawings', () => {
  let checked = 0;
  const blocking = (n: number) => () => { checked++; return n; };
  assert.equal(nextStep({ wardrobes: [] }, blocking(0)), 'add-furniture');
  assert.equal(nextStep({ wardrobes: [piece([[{ k: 'shelf' }]]), piece([[], []])] }, blocking(0)), 'plan-inside');
  assert.equal(emptyPieceIndex({ wardrobes: [piece([[{ k: 'shelf' }]]), piece([[], []])] }), 1);
  assert.equal(checked, 0, 'the engine runs only when the inside is planned');
  // Kitchen units are not planned by Auto design: an empty one does not ask for its inside.
  assert.equal(nextStep({ wardrobes: [piece([[]], 'kitchen')] }, blocking(2)), 'fix-findings');
  assert.equal(nextStep({ wardrobes: [piece([[{ k: 'rail' }]])] }, blocking(0)), 'drawings');
  // The editor's own starting wardrobe reads the same way.
  assert.ok(['plan-inside', 'fix-findings', 'drawings'].includes(nextStep(createEditorModel(platformPort).scene, blocking(0))));
});

test('the return card is for someone coming back to their own work, and offers an account only to a guest', () => {
  const base = { awayMs: RETURN_AFTER_MS, resumable: true, guest: true, keepSafeSnoozed: false };
  assert.deepEqual(returnPrompt(base), { keepSafe: true });
  assert.deepEqual(returnPrompt({ ...base, guest: false }), { keepSafe: false });
  assert.deepEqual(returnPrompt({ ...base, keepSafeSnoozed: true }), { keepSafe: false });
  assert.equal(returnPrompt({ ...base, awayMs: RETURN_AFTER_MS - 1 }), null);
  assert.equal(returnPrompt({ ...base, awayMs: null }), null);
  assert.equal(returnPrompt({ ...base, resumable: false }), null);
});

test('start-up asks for the card only for the person\'s own design with work in it', () => {
  const storage = memoryStorage();
  openVisitHistory(storage, Date.now() - 2 * DAY);
  const visits = openVisitHistory(storage);
  const work = { ...createProject('d1', 'Hall wardrobe'), wardrobes: [{} as never] };
  const session = { draft: { document: work, expectedRevision: 3 }, user: { is_anonymous: true } as never,
    handover: { status: 'none' } as never, sharedSession: null };
  const url = (path: string) => new URL('https://furnidraw.test/editor.html' + path);
  const own = returnVisitFor(url(''), session, visits, false, false);
  assert.equal(own?.daysAway, 2); assert.equal(own?.visitNumber, 2); assert.equal(own?.keepSafe, true);
  assert.equal(returnVisitFor(url(''), { ...session, user: { is_anonymous: false } as never }, visits, false, false)?.keepSafe, false);
  assert.equal(returnVisitFor(url('#design=abc'), session, visits, false, false), null);
  assert.equal(returnVisitFor(url('?view=designs'), session, visits, false, false), null);
  assert.equal(returnVisitFor(url(''), { ...session, sharedSession: 'opened' }, visits, false, false), null);
  assert.equal(returnVisitFor(url(''), session, visits, true, false), null, 'a starter is new work, not a return');
  assert.equal(returnVisitFor(url(''), { ...session, handover: { status: 'offer' } as never }, visits, false, false), null);
  assert.equal(returnVisitFor(url(''), { ...session, draft: { document: createProject('d2', 'Empty'), expectedRevision: null } }, visits, false, false), null);
  assert.equal(returnVisitFor(url('?return=0'), session, visits, false, false), null);
  // Automated browsers drive the editor without it unless they ask for it.
  assert.equal(returnVisitFor(url(''), session, visits, false, true), null);
  assert.ok(returnVisitFor(url('?return=1'), session, openVisitHistory(memoryStorage()), false, true));
  own?.snoozeKeepSafe();
  assert.equal(returnVisitFor(url(''), session, visits, false, false)?.keepSafe, false, '"Not now" holds the offer back');
});

test('a visit is summed up from the events the editor sends, with the furniture mix of the open design', () => {
  const tally = createVisitTally(2, T0);
  const events: string[] = [];
  const analytics = withVisitTally({ ...noopAnalytics, track: (event: string) => { events.push(event); } } as typeof noopAnalytics, tally);
  assert.equal(tally.summary(null, T0).stage, 'opened');
  analytics.track('furniture_piece_added', { product: 'wardrobe' } as never);
  assert.equal(tally.summary(null, T0).stage, 'edited');
  analytics.track('make_opened', {} as never);
  assert.equal(tally.summary(null, T0).stage, 'explored');
  analytics.track('design_shared', { product_mix: 'wardrobe', piece_count: 1 });
  const scene = { wardrobes: [piece([[]], undefined, 80), piece([[]], undefined, 150), piece([[]], undefined, 240, {}), piece([[]], 'kitchen', 72)] };
  const summary = tally.summary(scene, T0 + 95_400);
  assert.deepEqual(events, ['furniture_piece_added', 'make_opened', 'design_shared'], 'events still go out unchanged');
  assert.equal(summary.stage, 'realized');
  assert.equal(summary.duration_s, 95);
  assert.equal(summary.visit_number, 2);
  assert.equal(summary.pieces_added, 1);
  assert.equal(summary.used_make, true); assert.equal(summary.used_share, true); assert.equal(summary.used_drawings, false);
  assert.deepEqual([summary.low_pieces, summary.mid_pieces, summary.tall_pieces, summary.kitchen_units, summary.shaped_pieces], [1, 1, 1, 1, 1]);
});

test('editor_session_started carries the visit the retention views read', () => {
  const start = sessionStart(new URL('https://furnidraw.test/editor/'), { client: null as never, draft: null as never, saved: false, deferCreation: true },
    null, { number: 3, daysSinceFirst: 9, awayMs: 2 * DAY + HOUR });
  assert.equal(start.visit_number, 3); assert.equal(start.days_since_first_visit, 9); assert.equal(start.days_since_last_visit, 2);
});

test('the summary has every column analytics.visits reads, and the new events are retention events', () => {
  const sql = readFileSync('supabase/migrations/20261129115149_retention_analytics.sql', 'utf8');
  const view = sql.slice(sql.indexOf('create view analytics.visits'), sql.indexOf('create view analytics.browser_return'));
  const read = new Set([...view.matchAll(/properties->>?'([a-z_]+)'/g)].map(m => m[1]!));
  const sent = new Set(Object.keys(createVisitTally(1, T0).summary(null, T0)));
  for (const key of read) assert.ok(sent.has(key), `editor_session_summary is missing ${key}`);
  for (const event of ['editor_session_summary', 'return_card_shown', 'return_card_action', 'keep_work_offer_shown', 'keep_work_offer_action'] as const) {
    assert.equal(ANALYTICS_EVENTS[event].pillar, 'retention');
  }
  const card = readFileSync('supabase/migrations/20261129115216_return_card_analytics.sql', 'utf8');
  assert.doesNotMatch(card, /grant [^;]* to (?:anon|authenticated)/);
  assert.match(card, /security_invoker = true/);
});

test('a guest is offered an account in the visit they work, after a while and only at a pause', () => {
  assert.equal(keepWorkDue(null, T0, T0 + DAY), false, 'no work, no offer');
  assert.equal(keepWorkDue(T0, T0, T0 + KEEP_WORK_AFTER_MS - 1), false);
  assert.equal(keepWorkDue(T0, T0 + KEEP_WORK_AFTER_MS, T0 + KEEP_WORK_AFTER_MS + 1000), false, 'never under a finger');
  assert.equal(keepWorkDue(T0, T0 + 10_000, T0 + KEEP_WORK_AFTER_MS + KEEP_WORK_PAUSE_MS), true);
  const visits = openVisitHistory(memoryStorage());
  const guest = { user: { is_anonymous: true } as never, handover: { status: 'none' } as never };
  const url = (path = '') => new URL('https://furnidraw.test/editor.html' + path);
  const offer = keepWorkFor(url(), guest, visits, null, false);
  assert.ok(offer);
  assert.equal(keepWorkFor(url(), { ...guest, user: { is_anonymous: false } as never }, visits, null, false), null, 'accounts are not asked');
  assert.equal(keepWorkFor(url(), { ...guest, user: null }, visits, null, false), null, 'without cloud saving no account can be made');
  assert.equal(keepWorkFor(url(), guest, visits, { keepSafe: true } as never, false), null, 'the return card already asked');
  assert.ok(keepWorkFor(url(), guest, visits, { keepSafe: false } as never, false));
  assert.equal(keepWorkFor(url(), guest, visits, null, true), null);
  assert.ok(keepWorkFor(url('?keepwork=1'), guest, visits, null, true));
  offer!.snooze();
  assert.equal(keepWorkFor(url(), guest, visits, null, false), null, '"Not now" holds it back');
});
