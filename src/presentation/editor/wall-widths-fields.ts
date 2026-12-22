import { STUDIO_LIMITS, wallFace } from '../../domain/studio/studio';
import { WIDTH_HEIGHTS, narrowest, wallWidthsOf, widthsApart, type WallWidths } from '../../domain/studio/wall-widths';
import { currentLengthUnit, lengthWithUnit } from './length-unit-state';
import { bindSizeNumber } from './size-control';
import type { WallWidthsFieldsPorts } from './wall-widths-fields.ports';

const NAMES = { top: 'Top', middle: 'Middle', bottom: 'Bottom' } as const satisfies Record<keyof WallWidths, string>;
const row = (at: keyof WallWidths) => `<label class="strip-row"><span>${NAMES[at]}</span><span class="strip-width"><input type="number" inputmode="decimal" step="0.1" `
  + `min="${STUDIO_LIMITS.minWallLength}" max="${STUDIO_LIMITS.maxWallLength}" data-wall-width="${at}"><small>cm</small></span></label>`;
/** What is cut away on site is said in millimetres, as the lists and the plan have it, but to a person who works in inches. */
const cutText = (cm: number) => currentLengthUnit() === 'in' ? lengthWithUnit(cm) : Math.round(cm * 10) + ' mm';

/**
 * A wall measured at three heights (domain/studio/wall-widths.ts): one quiet button, and once it is pressed, or the wall has
 * them, the three widths, what they come to, and the way back to one length. The same fields under the wall's own Length and
 * under the filler strips of a piece with its back to it. Each width typed is one command, one undo step; what refuses it
 * says why.
 */
export function createWallWidthsFields({ document, getStudio, measureWall, refresh, listen, ask = 'Measure at three heights', of }: WallWidthsFieldsPorts) {
  const root = document.createElement('div');
  root.className = 'wall-widths'; root.hidden = true;
  root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Measured at three heights');
  root.innerHTML = `<button type="button" class="wall-widths-ask">${ask}</button><div class="wall-widths-rows">${of ? `<b>${of}</b>` : ''}${WIDTH_HEIGHTS.map(row).join('')}`
    + '<p></p><button type="button" class="wall-widths-one">Use one length</button></div>';
  const button = root.querySelector<HTMLButtonElement>('.wall-widths-ask')!, rows = root.querySelector<HTMLElement>('.wall-widths-rows')!, said = root.querySelector<HTMLElement>('.wall-widths-rows>p')!;
  const inputs = WIDTH_HEIGHTS.map(at => ({ at, input: root.querySelector<HTMLInputElement>(`[data-wall-width="${at}"]`)! }));
  let shown: string | null = null, opened: string | null = null;

  function current() {
    const studio = getStudio(), wall = studio?.walls.find(w => w.id === shown), face = studio && wall && wallFace(studio, wall);
    if (!face) return null;
    const saved = wallWidthsOf(studio, wall), length = Math.round(face.length * 10) / 10;
    return { id: wall.id, saved, widths: saved ?? { top: length, middle: length, bottom: length } };
  }
  function render() {
    const wall = current();
    root.hidden = !wall;
    if (!wall) return;
    if (wall.saved) opened = null;
    button.hidden = !!wall.saved || opened === wall.id; rows.hidden = !button.hidden;
    const active = (root.getRootNode() as Document | ShadowRoot).activeElement, apart = widthsApart(wall.widths);
    for (const { at, input } of inputs) if (input !== active) input.value = String(wall.widths[at]);
    said.textContent = !wall.saved ? 'Type what you measure. The wall is drawn at the smallest, and filler strips are cut to fit the widest.'
      : apart ? `Drawn ${lengthWithUnit(narrowest(wall.widths))}, the smallest. Filler strips are cut ${cutText(apart)} wider here.`
        : 'All three are the same, so filler strips are cut as usual here.';
  }
  const commit = (widths: WallWidths | null) => { if (shown && measureWall(shown, widths)) refresh(); render(); };

  listen(button, 'click', () => { opened = shown; render(); inputs[0]!.input.focus({ preventScroll: true }); inputs[0]!.input.select(); });
  listen(root.querySelector('.wall-widths-one')!, 'click', () => { const wall = current(); opened = null; if (wall?.saved) commit(null); else render(); });
  for (const { at, input } of inputs) bindSizeNumber({ input, lifetime: { listen }, finished: render,
    commit: value => { const wall = current(); if (wall && Number.isFinite(value) && value !== wall.widths[at]) commit({ ...wall.widths, [at]: value }); } });

  return {
    root,
    /** Shows them for this wall; none: hidden. */
    show(wall: string | null) { shown = wall; if (opened !== wall) opened = null; render(); },
  };
}
export type WallWidthsFields = ReturnType<typeof createWallWidthsFields>;
