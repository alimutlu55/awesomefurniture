import type { HandleFinish, HandleKind, HandleSize } from '../../design/domain/wardrobe/material-choices';
import type { LeafHandleOverride } from '../../design/domain/wardrobe/front-settings';
import { PUSH_TO_OPEN, handleFinishDef, handleSizeFits, DEFAULT_HANDLE, resolveLeafHandle, type HandleDef } from '../../catalogue/domain/wardrobe/handles';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { esc, scopeBar } from './leaf-popover-cards';
import { handleArt, pushArt, showHandleFinish } from './handle-art';

/** One front whose handle is chosen: a door leaf's or a fitting's. */
export interface HandledFront {
  /** What the panel calls it ("this door", "this front"). */
  readonly noun: string;
  own(): LeafHandleOverride | undefined;
  set(handle: LeafHandleOverride | null): void;
  /** The style it is made in is its own grip: it takes no handle. */
  grips(): boolean;
  /** Cut from board: a glass or mirror front takes no recessed handle. */
  solid(): boolean;
  /** What to know about the handle on this front, if anything. */
  note?(handle: HandleDef): string;
}

/** One front's own handle (kind, colour, size, push to open), under the studio's items. */
export function createFrontHandlePanel({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createFrontHandlePanel');

  function frontHandlePanel(doc: Pick<Document, 'createElement'>, design: EditorDesign, on: HandledFront): HTMLElement {
    const wrap = doc.createElement('div');
    wrap.className = 'leaf-panel hp handles-picker';
    const offeredHandles: readonly HandleDef[] = studioCtx.offered('handles').map(entry => entry.item);
    const finishes = studioCtx.offered('handle-finishes').map(entry => entry.item);
    const colours = finishes.filter(f => f.key !== PUSH_TO_OPEN);
    const pushOffered = finishes.some(f => f.key === PUSH_TO_OPEN);
    /** A finish by its key, offered or not (a saved front keeps its own, D3). */
    const knownFinish = (key: string) => studioCtx.all('handle-finishes').find(entry => entry.id === key)?.item
      ?? { ...handleFinishDef(studioCtx, key), key, name: key };

    const render = () => {
      const own = on.own(), h = resolveLeafHandle(studioCtx, resolveMaterials(design), own);
      if (on.grips()) {
        wrap.innerHTML = '<p class="door-style-note small-note">Fronts with a built-in grip don’t use a separate handle.</p>';
        return;
      }
      // The handle on this front stays shown and chosen when the business no longer offers it (D3).
      const shown = !h.none && !offeredHandles.some(k => k.key === h.kind.key) ? [h.kind, ...offeredHandles] : offeredHandles;
      const allowedHandles = on.solid() ? shown : shown.filter(k => k.role !== 'recessed');
      const colour = h.none ? colours[0]?.colour : knownFinish(h.finish).colour;
      showHandleFinish(wrap, h.none ? colours[0]?.key : h.finish);
      const cards = allowedHandles.map(k => {
        const chosen = !h.none && h.kind.key === k.key;
        return `<button type="button" class="mp-card mp-handle bar-card${chosen ? ' on' : ''}" data-leaf-handle-kind="${esc(k.key)}" aria-pressed="${chosen}">`
          + `${handleArt(k, colour)}<b>${esc(k.name)}</b></button>`;
      }).join('')
        + (pushOffered || h.none ? `<button type="button" class="mp-card mp-handle bar-card${h.none ? ' on' : ''}" data-leaf-handle-none aria-pressed="${h.none}">`
        + pushArt + '<b>Push to open</b></button>' : '');

      const dotFinishes = !h.none && !colours.some(f => f.key === h.finish) ? [knownFinish(h.finish), ...colours] : colours;
      const dots = h.none ? '' : `<section class="mp-row" data-row="colour"><h4 class="bar-head">Colour</h4><div class="hp-dots bar-cards three">${
        dotFinishes.map(f => {
          const chosen = h.finish === f.key;
          return `<button type="button" class="hp-dot bar-card${chosen ? ' on' : ''}" data-leaf-handle-finish="${esc(f.key)}" aria-pressed="${chosen}">`
            + `<i class="bar-pic" style="background:${f.colour}" aria-hidden="true"></i><span>${esc(f.name)}</span></button>`;
        }).join('')}</div></section>`;

      const sizes = h.none || h.kind.sizes.length <= 1 ? '' : `<section class="mp-row" data-row="size"><h4 class="bar-head">Size</h4><div class="lp-chips bar-options">${
        h.kind.sizes.map(sz => {
          const chosen = h.size === sz;
          return `<button type="button" class="lp-chip${chosen ? ' on' : ''}" data-leaf-handle-size="${sz}" aria-pressed="${chosen}">${sz === 'full' ? 'Full height' : `${sz} mm`}</button>`;
        }).join('')}</div></section>`;
      const said = h.none ? '' : on.note?.(h.kind) ?? '';

      wrap.innerHTML = scopeBar(!!own, on.noun) + `<section class="mp-row" data-row="style"><h4 class="bar-head">Handle</h4><div class="mp-cards bar-cards">${cards}</div></section>`
        + (said ? `<p class="door-style-note small-note">${esc(said)}</p>` : '') + dots + sizes;

      const choose = (handle: LeafHandleOverride | null) => { on.set(handle); render(); };
      wrap.querySelector<HTMLButtonElement>('[data-leaf-reset]')?.addEventListener('click', () => choose(null));
      for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-handle-kind]')) {
        b.onclick = () => {
          const kind = b.dataset.leafHandleKind as HandleKind, def = shown.find(x => x.key === kind)!;
          choose({
            kind,
            ...(h.none && colours[0] ? { finish: colours[0].key } : {}),
            size: handleSizeFits(studioCtx, def, h.size) ? h.size : def.sizes.includes(DEFAULT_HANDLE.size) ? DEFAULT_HANDLE.size : def.sizes[0],
          });
        };
      }
      wrap.querySelector<HTMLButtonElement>('[data-leaf-handle-none]')?.addEventListener('click', () => choose({ finish: PUSH_TO_OPEN }));
      for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-handle-finish]')) {
        b.onclick = () => choose({ finish: b.dataset.leafHandleFinish as HandleFinish });
      }
      for (const b of wrap.querySelectorAll<HTMLButtonElement>('[data-leaf-handle-size]')) {
        b.onclick = () => { const raw = b.dataset.leafHandleSize!; choose({ size: (raw === 'full' ? 'full' : Number(raw)) as HandleSize }); };
      }
    };
    render();
    return wrap;
  }
  return { frontHandlePanel };
}
