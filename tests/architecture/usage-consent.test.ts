import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readUsageConsent, usageChoice, USAGE_CHOICE_MS, USAGE_CONSENT_TEXT, USAGE_SESSION_GAP_MS } from '../../src/application/analytics/usage-consent';
import { openUsageConsentStore } from '../../src/infrastructure/analytics/usage-consent-store';
import { createAnalyticsClient } from '../../src/infrastructure/analytics/analytics-client';
import { supabaseAnalyticsSink } from '../../src/infrastructure/analytics/analytics-store';
import { parseEnvelope } from '../../src/domain/analytics/analytics-validation';
import { realizingEvents, type StoredAnalyticsEvent } from '../../src/domain/analytics/analytics-events';
import { usageConsentFor } from '../../src/app/usage-consent';

/** The session id exists only after a yes: never before it, after a no, or without an answer. */

const T0 = Date.UTC(2026, 11, 19, 9);
function memoryStorage() {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); }, removeItem: (k: string) => { map.delete(k); } };
}
function setup() {
  let at = T0, n = 0;
  const local = memoryStorage(), session = memoryStorage();
  const open = () => openUsageConsentStore({ local, session, now: () => at, randomId: () => `session-${++n}` });
  return { local, session, open, pass: (ms: number) => { at += ms; } };
}

test('no session id is made, and nothing is kept, before a yes', () => {
  const { local, session, open } = setup(), store = open();
  assert.equal(store.sessionId(), null);
  assert.equal(local.map.size + session.map.size, 0);
  assert.equal(store.choice(), null, 'a banner left unanswered is not a yes');
  store.choose('no');
  assert.equal(store.sessionId(), null);
  assert.equal(session.map.size, 0);
});

test('after a yes one visit shares an id, across a reload; half an hour without use starts another', () => {
  const { open, pass } = setup(), store = open();
  store.choose('yes');
  const id = store.sessionId();
  assert.equal(id, 'session-1');
  pass(USAGE_SESSION_GAP_MS - 1);
  assert.equal(open().sessionId(), id, 'a reload of the same tab');
  pass(USAGE_SESSION_GAP_MS);
  assert.equal(open().sessionId(), 'session-2');
});

test('turning it off forgets the id at once, in other tabs too', () => {
  const { session, open } = setup(), store = open(), other = open();
  store.choose('yes'); assert.ok(store.sessionId()); assert.ok(other.sessionId());
  store.choose('no');
  assert.equal(session.map.size, 0);
  assert.equal(other.sessionId(), null);
  store.choose('yes');
  assert.notEqual(store.sessionId(), 'session-1', 'on again is a new session');
});

test('an answer holds six months and for its own wording', () => {
  const yes = { choice: 'yes', at: T0, text: USAGE_CONSENT_TEXT } as const;
  assert.equal(usageChoice(yes, T0 + USAGE_CHOICE_MS - 1), 'yes');
  assert.equal(usageChoice(yes, T0 + USAGE_CHOICE_MS), null);
  assert.equal(usageChoice({ ...yes, text: USAGE_CONSENT_TEXT - 1 }, T0), null);
  assert.equal(usageChoice({ ...yes, choice: 'no' }, T0 + USAGE_CHOICE_MS - 1), 'no', 'a no is not asked again either');
  for (const damaged of [null, 'yes', {}, { choice: 'maybe', at: 1, text: 1 }, { choice: 'yes', at: 'x', text: 1 }]) assert.equal(readUsageConsent(damaged), null);
});

test('blocked storage keeps the answer for the page and never throws', () => {
  const denied = () => { throw new Error('denied'); };
  const blocked = { getItem: denied, setItem: denied, removeItem: denied };
  const store = openUsageConsentStore({ local: blocked, session: blocked });
  store.choose('yes'); assert.equal(store.sessionId(), store.sessionId());
  store.choose('no'); assert.equal(store.sessionId(), null);
});

test('an event joins a session only while the answer is yes, also one still queued when it is turned off', async () => {
  const { open } = setup(), store = open(), sent: { event: string; sessionId?: string }[][] = [];
  const client = createAnalyticsClient({ enabled: () => true, intervalMs: 60_000, sessionId: store.sessionId,
    fetch: async (_url, init) => { sent.push(JSON.parse(String(init!.body)).events); return new Response(null, { status: 202 }); },
    context: () => ({ locale: 'en', viewport: 'desktop' }), entry: { source: 'direct', referrerPath: null } });
  client.track('usage_consent_shown', {});
  store.choose('yes'); client.track('usage_consent_changed', { choice: 'yes', from: 'banner', worked: false, text_version: 1 }); client.flush();
  client.track('sketch_opened', { mode: 'new' }); store.choose('no'); client.flush(); client.dispose();
  assert.deepEqual(sent.map(batch => batch.map(e => [e.event, e.sessionId])), [
    [['usage_consent_shown', undefined], ['usage_consent_changed', 'session-1']], [['sketch_opened', undefined]]]);
});

test('the Worker keeps the agreed session and still leaves an older page\'s tab id behind', async () => {
  const raw = { eventId: '6f1e0c1e-3c9b-4d7b-9a43-0a6f1f1b0001', event: 'sketch_opened', occurredAt: new Date().toISOString(), context: {}, properties: { mode: 'new' } };
  assert.equal(parseEnvelope({ ...raw, sessionId: 'session-1' })!.sessionId, 'session-1');
  for (const other of [{ clientSessionId: 'tab-00000001' }, { sessionId: 'x' }, { sessionId: { id: 1 } }]) assert.equal('sessionId' in parseEnvelope({ ...raw, ...other })!, false);
  const rows: Record<string, unknown>[] = [];
  const client = { from: () => ({ upsert: async (list: Record<string, unknown>[]) => { rows.push(...list); return { error: null }; } }) };
  const stored = { ...parseEnvelope({ ...raw, sessionId: 'session-1' })!, country: null, currency: null, source: 'browser' } as StoredAnalyticsEvent;
  await supabaseAnalyticsSink(client as unknown as Parameters<typeof supabaseAnalyticsSink>[0]).insert([stored]);
  assert.equal(rows[0]!.client_session_id, 'session-1');
  assert.equal(rows[0]!.anonymous_id, 'not-recorded');
  for (const column of ['user_id', 'design_id']) assert.equal(column in rows[0]!, false, column);
});

test('the question is asked only where it may be: agreed, with a policy to read, and no request not to be tracked', () => {
  const { open } = setup(), store = open(), events: unknown[] = [];
  const url = (query = '') => new URL('https://furnidraw.test/editor/' + query), person = { webdriver: false };
  const track = (event: string, properties: object) => { events.push([event, properties, store.sessionId()]); };
  const ask = (query = '', nav: Parameters<typeof usageConsentFor>[4] = person, agreed = true) => usageConsentFor(url(query), store, track, agreed, nav);
  assert.equal(ask('', person, false), null);
  assert.equal(ask('?consent=0'), null); assert.equal(ask('?analytics=0'), null);
  assert.equal(ask('', { webdriver: false, doNotTrack: '1' }), null);
  assert.equal(ask('', { webdriver: false, globalPrivacyControl: true }), null);
  assert.equal(ask('', { webdriver: true }), null); assert.ok(ask('?consent=1', { webdriver: true }));
  assert.equal(ask('?consent=1', { webdriver: true, doNotTrack: '1' }), null);
  const port = ask()!;
  port.shown(); assert.equal(port.choice(), null);
  port.choose('yes', 'banner', false); assert.equal(port.choice(), 'yes');
  port.choose('no', 'menu', true); assert.equal(port.choice(), 'no');
  assert.deepEqual(events, [['usage_consent_shown', {}, null],
    ['usage_consent_changed', { choice: 'yes', from: 'banner', worked: false, text_version: USAGE_CONSENT_TEXT }, 'session-1'],
    ['usage_consent_changed', { choice: 'no', from: 'menu', worked: true, text_version: USAGE_CONSENT_TEXT }, null]]);
});

test('the visit views stay out of a browser\'s reach and count the same results as the North Star', () => {
  const sql = readFileSync('supabase/migrations/20261219130000_analytics_visit_steps.sql', 'utf8');
  assert.equal(sql.match(/create view/g)!.length, sql.match(/security_invoker = true/g)!.length);
  assert.doesNotMatch(sql, /grant [^;]* to (?:anon|authenticated)/);
  const reached = sql.slice(sql.indexOf('as opened_make'), sql.indexOf('as reached_result'));
  assert.deepEqual([...reached.matchAll(/'([a-z_]+)'/g)].map(m => m[1]!).filter(name => name.includes('_') && name !== 'ready_for_manufacture').sort(), realizingEvents().sort());
});
