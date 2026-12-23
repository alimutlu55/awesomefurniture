import type { KeepWorkOfferPorts } from './return-card.ports';
import { keepWorkDue } from '../../../design/domain/project/next-step';
import { cardParts } from './card-parts';

const CHECK_MS = 4_000;

/**
 * A guest's first offer to keep their work, in the visit they make it: once the design has held their work for a few
 * minutes, at a pause, the same card as Welcome back says the design lives only in this browser and offers an account.
 * Shown at most once a visit; "Not now" or × hold it back for two weeks; touching the design only puts it away.
 */
export function watchKeepWorkOffer({ dom, lifetime, offer, working, pieces, busy, keepSafe, track = () => {}, now = Date.now }: KeepWorkOfferPorts) {
  const app = dom.$('#app');
  let install: (Event & {prompt(): Promise<unknown>}) | undefined;
  const view = app.ownerDocument.defaultView;
  if (view) lifetime.listen(view, 'beforeinstallprompt', (event: Event) => {
    if (!shown && 'prompt' in event) {
      event.preventDefault();
      install = event as typeof install;
    }
  });
  let workingSince: number | null = null, lastInput = now(), shown = false, card: HTMLElement | null = null;
  lifetime.listen(app, 'pointerdown', () => { lastInput = now(); }, { capture: true });
  lifetime.listen(app, 'keydown', () => { lastInput = now(); }, { capture: true });
  function check() {
    if (shown) return;
    const at = now();
    if (working()) workingSince ??= at;
    if (keepWorkDue(workingSince, lastInput, at) && !busy() && app.ownerDocument.visibilityState !== 'hidden') show(at);
    else lifetime.timeout(check, CHECK_MS);
  }
  function show(at: number) {
    shown = true;
    const { el, card: made, close, offer: parts } = cardParts(app.ownerDocument, 'Keep your design');
    const { safe, keep, later } = parts('Opens only from this browser, and some browsers forget it after a week away. '
      + 'A free account keeps your designs safe and opens them on any device.');
    made.classList.add('rc-keep-work');
    made.append(close, el('p', 'rc-kicker', 'Your design'), el('p', 'rc-lead rc-keep-lead', 'Keep it for your next visit?'), safe);
    if (install) {
      const add = el('button', 'rc-install', 'Add icon');
      const row = el('div', 'rc-safe rc-safe-actions');
      row.append(el('span', '', 'Or add the app to your home screen'), add);
      made.append(row);
      lifetime.listen(add, 'click', () => { void install?.prompt(); row.remove(); });
    }
    card = made;
    const worked = Math.round((at - (workingSince ?? at)) / 1000);
    track('keep_work_offer_shown', { worked_s: worked, pieces: pieces() });
    const finish = (action: 'keep_safe' | 'not_now' | 'dismissed' | 'replaced') => {
      if (!card) return;
      card.remove(); card = null;
      track('keep_work_offer_action', { action, elapsed_ms: now() - at });
      if (action === 'not_now' || action === 'dismissed') offer.snooze();
    };
    lifetime.listen(keep, 'click', () => { finish('keep_safe'); keepSafe(); });
    lifetime.listen(later, 'click', () => finish('not_now'));
    lifetime.listen(close, 'click', () => finish('dismissed'));
    lifetime.listen(made, 'keydown', (event: Event) => { if ((event as KeyboardEvent).key === 'Escape') finish('dismissed'); });
    lifetime.listen(app, 'pointerdown', (event: Event) => { if (card && !card.contains(event.target as Node)) finish('replaced'); }, { capture: true });
    app.append(made);
  }
  lifetime.cleanup(() => card?.remove());
  lifetime.timeout(check, CHECK_MS);
}
