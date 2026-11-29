import type { ReturnCardPorts } from './return-card.ports';
import { nextStep, type NextStep } from '../../domain/project/next-step';

/** What the card says about each step, and its button. Copy is English; the editor's dictionaries translate it. */
const STEP_COPY: Readonly<Record<NextStep, (blocking: number) => readonly [string, string]>> = {
  'add-furniture': () => ['Your room is ready for its furniture.', 'Add furniture'],
  'plan-inside': () => ['The inside is still empty. Plan it from what you own.', 'Plan the inside'],
  'fix-findings': n => [n === 1 ? 'One thing stops it from being built.' : `${n} things stop it from being built.`, 'Show what to fix'],
  drawings: () => ['It can be built. Get the drawings to have it made.', 'Get the drawings'],
};
const AWAY = (days: number) => days <= 0 ? 'Last here earlier today' : days === 1 ? 'Last here yesterday' : `Last here ${days} days ago`;

/**
 * "Welcome back": the first thing a returning visitor sees over the design they left, with the one step that moves it
 * on (src/domain/project/next-step.ts) and, for a guest, the offer to keep the work in an account before a cleared
 * browser loses it. It sits over the view without covering the tools, goes at the first touch on the design, and never
 * comes back in the same visit.
 */
export function mountReturnCard({ dom, lifetime, visit, scene, blocking, start, keepSafe, track = () => {}, now = Date.now }: ReturnCardPorts) {
  const app = dom.$('#app'), page = app.ownerDocument;
  let findings = 0;
  const step = nextStep(scene(), () => (findings = blocking()));
  const [lead, action] = STEP_COPY[step](findings);
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = '') => {
    const node = page.createElement(tag); node.className = className; if (text) node.textContent = text; return node;
  };
  const card = el('section', 'rc-card');
  card.setAttribute('role', 'region'); card.setAttribute('aria-label', 'Welcome back');
  const close = el('button', 'rc-close', '×'); close.type = 'button'; close.setAttribute('aria-label', 'Close');
  const name = el('h2', 'rc-name', visit.designName); name.setAttribute('translate', 'no'); name.title = visit.designName;
  const go = el('button', 'rc-go', action); go.type = 'button'; go.dataset.step = step;
  card.append(close, el('p', 'rc-kicker', 'Welcome back'), name, el('p', 'rc-away', AWAY(visit.daysAway)), el('p', 'rc-lead', lead), go);
  let safe: HTMLElement | null = null;
  if (visit.keepSafe) {
    safe = el('div', 'rc-safe');
    const keep = el('button', 'rc-keep', 'Keep it safe'), later = el('button', 'rc-later', 'Not now');
    keep.type = later.type = 'button';
    const actions = el('div', 'rc-safe-actions'); actions.append(keep, later);
    safe.append(el('p', 'rc-safe-copy', 'Saved only in this browser. A free account keeps your designs safe and opens them on any device.'), actions);
    card.append(safe);
    lifetime.listen(keep, 'click', () => { finish('keep_safe'); keepSafe(); });
    lifetime.listen(later, 'click', () => {
      visit.snoozeKeepSafe(); note('not_now'); safe?.remove(); safe = null; go.focus({ preventScroll: true });
    });
  }
  const shownAt = now();
  track('return_card_shown', { next_step: step, keep_safe: visit.keepSafe, days_away: visit.daysAway, visit_number: visit.visitNumber });
  const note = (what: 'next_step' | 'keep_safe' | 'not_now' | 'dismissed' | 'replaced') =>
    track('return_card_action', { action: what, next_step: step, keep_safe: visit.keepSafe, elapsed_ms: now() - shownAt });
  let open = true;
  function finish(how: Parameters<typeof note>[0]) {
    if (!open) return;
    open = false; note(how); card.remove();
  }
  lifetime.listen(go, 'click', () => { finish('next_step'); start(step); });
  lifetime.listen(close, 'click', () => finish('dismissed'));
  lifetime.listen(card, 'keydown', (event: Event) => { if ((event as KeyboardEvent).key === 'Escape') finish('dismissed'); });
  // Working on the design is an answer too: the card steps aside at the first touch on the view or a tool.
  lifetime.listen(app, 'pointerdown', (event: Event) => { if (open && !card.contains(event.target as Node)) finish('replaced'); }, { capture: true });
  lifetime.cleanup(() => card.remove());
  app.append(card);
  return { get open() { return open; }, step };
}
