import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import type { CreditCurrency } from '../../domain/credits/credit-catalog';
import { offeredLevels } from '../../domain/quality/offered-levels';
import type { EditorScene } from '../../application/projects/editor-scene';
import { createQualityOffer, type LevelCard, type QualityOffer } from '../../application/quality/quality-offer';
import { escape as esc, money } from '../insight/insight-markup';

export interface QualityPanelPorts {
  readonly studioCtx: StudioContext;
  /** The settings panel's body: the cards are one more section of it, shown as `quality` (furniture.css). */
  readonly body: HTMLElement;
  readonly lifetime: { cleanup(dispose: () => void): void };
  /** The editor's window: a look each frame, and the work between frames; none where there is no view (tests). */
  readonly window: Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame' | 'setTimeout' | 'clearTimeout'> | null;
  scene(): EditorScene;
  /** The pieces a level goes to now: the selected one, those picked, or every piece (editor-tools.ts). */
  pieces(): readonly number[];
  /** What the prices are in; undefined where no prices are shown. */
  currency(): CreditCurrency | undefined;
  /** Puts the level on the pieces (quality-commands.ts) and shows it; false where nothing about them changed. */
  take(ids: readonly number[], level: string): boolean;
}

/** How long the work takes at a time, ms: the view keeps moving while a whole kitchen is worked out. Where the view itself
 * is slow, on an old phone, it takes as long as the view did, up to the most, so it still comes to an end. */
const SLICE_MS = 12, MOST_MS = 60;
/** How long the pieces have to be left alone before their levels are worked out again, ms: not at every step of a drag. */
const SETTLED_MS = 120;
/** What the difference is an estimate of; the back it leaves out is said where a level changes one (quality-prices.ts). */
const ESTIMATE = 'Estimate before VAT, built and fitted by a workshop.', BACK_NOTE = 'The back costs the same at every level: a workshop always grooves it.';

/** In the corner of the level the pieces have, beside its tick. */
const NOW = 'Now';

/** What a level costs against the pieces as they are now, in a card's corner. */
function difference(card: LevelCard, now: boolean, currency: CreditCurrency | undefined): string {
  if (now) return NOW;
  if (card.more === undefined || !currency) return '';
  const whole = Math.round(card.more);
  return whole ? `${whole > 0 ? '+' : '−'} ${money(Math.abs(whole), currency)}` : 'Same price';
}

/** A level's card: its name, what it costs against now, what someone gets, then the trade's words, small. */
function card(level: LevelCard, now: boolean, currency: CreditCurrency | undefined): string {
  const spans = (texts: readonly string[]) => texts.map(text => `<span>${esc(text)}</span>`).join('');
  return `<button type="button" class="ql-card${now ? ' on' : ''}" data-quality="${esc(level.id)}" aria-pressed="${now}">`
    + `<span class="ql-head"><b>${esc(level.label)}</b><span class="ql-price">${esc(difference(level, now, currency))}</span></span>`
    + (level.sameAs ? `<span class="ql-lines">${spans([`The same as ${level.sameAs} here`])}</span>`
      : `<span class="ql-lines">${spans(level.lines)}</span><small class="ql-trade">${spans(level.trade)}</small>`)
    + (level.kept ? `<small class="ql-kept">${esc(level.kept)}</small>` : '') + '</button>';
}

/** The panel's contents. Pure. */
export function qualityMarkup({ cards, at, near, backs }: QualityOffer, currency: CreditCurrency | undefined): string {
  return (at === undefined && near !== undefined ? `<p class="ql-mix">Your own mix, closest to ${esc(near)}</p>` : '')
    + `<div class="ql-cards" role="group" aria-label="Quality">${cards.map(level => card(level, level.id === at, currency)).join('')}</div>`
    + (currency ? `<p class="ql-note"><span>${ESTIMATE}</span>${backs ? ` <span>${BACK_NOTE}</span>` : ''}</p>` : '');
}

/**
 * Quality: a card for each level the business offers, for the pieces a choice goes to now. What a level makes of them and
 * what it costs is worked out from the pieces themselves (application/quality) whenever they change while the panel is
 * open, a little between frames: a whole kitchen takes about a second. Until then the cards say what they last said.
 */
export function createQualityPanel({ studioCtx, body, lifetime, window: win, scene, pieces, currency, take }: QualityPanelPorts) {
  requireStudioCtx(studioCtx, 'createQualityPanel');
  const { working } = createQualityOffer({ studioCtx }), names = offeredLevels(studioCtx).map(({ id, label }) => ({ id, label, lines: [], trade: [] }));
  const section = body.ownerDocument.createElement('section');
  section.className = 'ql'; section.dataset.wardrobeControls = 'quality';
  body.append(section);
  section.onclick = e => {
    const level = (e.target as HTMLElement).closest<HTMLElement>('[data-quality]')?.dataset.quality;
    if (level === undefined || !take(pieces(), level)) return;
    // The tick is where the finger was at once; what the others cost against it is not known yet (work).
    for (const b of section.querySelectorAll<HTMLElement>('[data-quality]')) {
      const on = b.dataset.quality === level;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
      b.querySelector('.ql-price')!.textContent = on ? NOW : '';
    }
  };

  if (!win) return;
  let frame = 0, timer = 0, seen = '', rested = 0;
  /** Works the offer out in slices, and shows it when it is done; a newer one stops it. */
  function work(steps: ReturnType<typeof working>, shown: CreditCurrency | undefined) {
    const now = Date.now(), until = now + Math.min(MOST_MS, Math.max(SLICE_MS, now - rested));
    for (;;) {
      const step = steps.next();
      if (step.done) {
        // The card a finger or the keys are on keeps them: only the words are new.
        const held = section.querySelector<HTMLElement>('[data-quality]:focus')?.dataset.quality;
        section.innerHTML = qualityMarkup(step.value, shown);
        section.removeAttribute('aria-busy');
        for (const b of section.querySelectorAll<HTMLElement>('[data-quality]')) if (b.dataset.quality === held) b.focus({ preventScroll: true });
        return;
      }
      if (Date.now() >= until) break;
    }
    rested = Date.now();
    timer = win!.setTimeout(() => work(steps, shown), 0);
  }
  function watch() {
    if (section.offsetParent) {
      const ids = pieces(), now = scene(), shown = currency(), key = JSON.stringify([shown, ids, now.wardrobes.map(c => [c.id, c.state])]);
      if (key !== seen) {
        // Shown for the first time: the levels' names at once, what they are as soon as it is known.
        if (!seen) section.innerHTML = qualityMarkup({ cards: names, backs: false }, undefined);
        const wait = seen ? SETTLED_MS : 0;
        seen = key;
        section.setAttribute('aria-busy', 'true');
        win!.clearTimeout(timer);
        timer = win!.setTimeout(() => { rested = Date.now(); work(working(now, ids, shown), shown); }, wait);
      }
    }
    frame = win!.requestAnimationFrame(watch);
  }
  frame = win.requestAnimationFrame(watch);
  lifetime.cleanup(() => { win.cancelAnimationFrame(frame); win.clearTimeout(timer); });
}
