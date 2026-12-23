import type { FittingKind } from '../../../design/domain/wardrobe/fittings';
import type { OffersFitting } from '../../../furniture/domain/wardrobe/fitting-offer';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { kitFittings } from '../../../furniture/domain/sketch/sketch-fittings';
import { FILL_KIND } from '../../../furniture/domain/sketch/sketch-rules';
import { pickerPreview } from '../../../room/presentation/picker-preview';
import { productArt } from '../../../furniture/presentation/product-art.js';
import { esc } from '../../../kit/presentation/editor-format.js';
import type { SketchSheetPorts } from './sketch-sheet.ports';
import { requireStudioCtx, type StudioContext } from '../../../catalogue/domain/studio-context';

/**
 * What goes inside, beside the drawing: a shelf, an upright and every fitting the piece takes, each dragged in one at a
 * time with the editor's own Add item pictures. Pressed and let go, a card is taken in hand instead, and the next tap on
 * the drawing puts it there. On a phone the cards are a row of the bar (sketch-bar.ts),
 * which goes as soon as one is taken.
 */
export type KitThing = { readonly board: 'h' | 'v' } | { readonly fitting: FittingKind };
export interface SketchKitPorts {
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  readonly root: HTMLElement;
  readonly lifetime: SketchSheetPorts['lifetime'];
  /** A thing held over the sheet at a screen point, let go there, or given up. */
  hold(thing: KitThing, clientX: number, clientY: number, touch: boolean): boolean;
  drop(thing: KitThing, clientX: number, clientY: number, touch: boolean): void;
  cancel(): void;
  /** A card pressed: the thing in hand changed. */
  armed(thing: KitThing | null): void;
  /** A card taken or put back: a phone's row of them is done with. */
  taken(): void;
}

const art = (key: string) => pickerPreview(key, () => productArt(key));
const thingOf = (key: string): KitThing => key === 'h' || key === 'v' ? { board: key } : { fitting: key as FittingKind };
/** How far a press moves before the card comes with it, px. */
const PULL = 6;

export function createSketchKit({ root, lifetime, hold, drop, cancel, armed, taken, studioCtx }: SketchKitPorts) {
  requireStudioCtx(studioCtx, 'createSketchKit');
  const things = (design: EditorDesign, offers: OffersFitting): { key: string; name: string; art: string }[] => {
    const { shelf, kinds } = kitFittings(studioCtx, design, offers);
    return [...(shelf ? [{ key: 'h', name: 'Shelf', art: art(FILL_KIND.shelves) }] : []), { key: 'v', name: 'Upright', art: art('divider') }, ...kinds.map(k => ({ key: k.kind, name: k.name, art: art(k.kind) }))];
  };
  const list = root.querySelector<HTMLElement>('.sk-kit')!, chip = root.querySelector<HTMLElement>('.sk-held')!;
  const add = root.querySelector<HTMLButtonElement>('.sk-add')!;
  let markup = '', inHand: string | null = null, cards = new Map<string, { readonly name: string }>();
  let press: { key: string; id: number; x: number; y: number; out: boolean; touch: boolean } | null = null, pulled = -Infinity;

  function mark() {
    for (const card of list.querySelectorAll<HTMLElement>('[data-kit]')) card.setAttribute('aria-pressed', String(card.dataset.kit === inHand));
  }
  function arm(key: string | null) { inHand = key; mark(); armed(key === null ? null : thingOf(key)); }
  function letGo() { press = null; chip.hidden = true; root.classList.remove('is-holding'); }

  lifetime.listen(list, 'pointerdown', (e: Event) => {
    const ev = e as PointerEvent, card = (ev.target as HTMLElement).closest<HTMLElement>('[data-kit]');
    if (!card || ev.button > 0 || press) return;
    press = { key: card.dataset.kit!, id: ev.pointerId, x: ev.clientX, y: ev.clientY, out: false, touch: ev.pointerType === 'touch' };
  });
  lifetime.listen(root, 'pointermove', (e: Event) => {
    const ev = e as PointerEvent;
    if (!press || ev.pointerId !== press.id) return;
    if (!press.out) {
      if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) < PULL) return;
      const card = list.querySelector<HTMLElement>(`[data-kit="${CSS.escape(press.key)}"]`);
      press.out = true; taken();
      if (inHand !== null) arm(null);
      chip.innerHTML = card?.innerHTML ?? '';
      root.classList.add('is-holding');
      list.setPointerCapture?.(ev.pointerId);
    }
    ev.preventDefault();
    // Over the drawing it is drawn where it will stand; on the way there its picture goes with the pointer.
    chip.hidden = hold(thingOf(press.key), ev.clientX, ev.clientY, press.touch);
    chip.style.left = ev.clientX + 'px'; chip.style.top = ev.clientY + 'px';
  });
  lifetime.listen(root, 'pointerup', (e: Event) => {
    const ev = e as PointerEvent, p = press;
    if (!p || ev.pointerId !== p.id) return;
    letGo();
    if (!p.out) return;
    pulled = performance.now();
    drop(thingOf(p.key), ev.clientX, ev.clientY, p.touch);
  });
  lifetime.listen(root, 'pointercancel', (e: Event) => { if (press && (e as PointerEvent).pointerId === press.id) { const out = press.out; letGo(); if (out) cancel(); } });

  return {
    /** The cards for the piece drawn; before there is one, those of an empty piece, waiting. What is in hand is put back
     * when the piece now drawn does not take it. */
    render(design: EditorDesign, waiting: boolean, offers: OffersFitting) {
      root.classList.toggle('has-piece', !waiting);
      add.disabled = waiting;
      const all = things(design, offers);
      cards = new Map(all.map(t => [t.key, t]));
      if (inHand !== null && (waiting || !cards.has(inHand))) arm(null);
      const next = all.map(t => `<button type="button" class="sk-card" data-kit="${esc(t.key)}" aria-pressed="false">${t.art}<span>${esc(t.name)}</span></button>`).join('');
      if (next !== markup) { list.querySelector('.sk-cards')!.innerHTML = markup = next; mark(); }
    },
    /** A press on a card that went nowhere takes the thing in hand; again, puts it back. */
    click(target: HTMLElement): boolean {
      const key = target.closest<HTMLElement>('[data-kit]')?.dataset.kit;
      if (key === undefined) return false;
      taken();
      if (performance.now() - pulled > 250) arm(inHand === key ? null : key);
      return true;
    },
    get inHand(): KitThing | null { return inHand === null ? null : thingOf(inHand); },
    /** The card of the thing in hand. */
    get cardInHand() { return inHand === null ? null : cards.get(inHand) ?? null; },
    /** Held right now, dragged off its card. */
    get pulling() { return !!press?.out; },
    putBack() { taken(); const out = !!press?.out; letGo(); if (inHand !== null) arm(null); if (out) cancel(); },
  };
}
