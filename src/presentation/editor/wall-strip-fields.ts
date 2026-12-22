import { STRIP_WALLS } from '../../application/projects/strips-follow';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { fieldChoices } from '../../domain/construction/field-choices';
import { stripWidthKeyOf } from '../../domain/make/strip-parameters';
import { STRIP_SIDES, WALL_STRIP_MM, type StripSide } from '../../domain/wardrobe/wall-strips';
import { furnitureKind } from '../../domain/furniture/furniture';
import { lengthWithUnit } from './length-unit-state';
import { bindSizeNumber } from './size-control';
import { syncValueButtons } from './value-buttons';
import { createWallWidthsFields, type WallWidthsFields } from './wall-widths-fields';
import type { BindWallStripPorts } from './wall-strip-fields.ports';

const mounted = new WeakMap<BindWallStripPorts['dom'], Pick<BindWallStripPorts, 'model' | 'sceneCommands'> & { readonly root: HTMLElement; readonly widths: WallWidthsFields }>();
const cm = (mm: number) => mm / 10;

/** One side: its wall, the strip's width while it is on, and the switch. */
const row = (side: StripSide) => `<div class="strip-row" data-strip="${side}" hidden><span>${STRIP_WALLS[side]}</span>`
  + `<label class="strip-width"><input type="number" inputmode="decimal" step="0.1" min="${cm(WALL_STRIP_MM.min)}" max="${cm(WALL_STRIP_MM.max)}" aria-label="Filler strip width: ${STRIP_WALLS[side]}"><small>cm</small></label>`
  + '<div class="door-hang-seg" hidden></div>'
  + `<button type="button" class="strip-switch" role="switch" aria-checked="false" aria-label="Filler strip: ${STRIP_WALLS[side]}"><i></i></button></div>`;

/**
 * The Size panel's filler strips (wall-strips.ts), and the two taps that fit the piece with them (wall-fit.ts): between its
 * walls, and up to the ceiling. Under them a switch for each wall beside the chosen piece and for the ceiling, where one is
 * within reach or has a strip, and the strip's width while it is on. Each press or typed width is one command, one undo
 * step; what refuses it says why. Last, the wall behind the piece measured at three heights (wall-widths-fields.ts), which
 * the strips beside it are cut wider for. The suggestion over the toolbar (next-steps.ts) presses the same button.
 */
export function bindWallStripFields({ dom, model, inspector, sceneCommands, lifetime, shell, track }: BindWallStripPorts) {
  const root = dom.document.createElement('div');
  root.className = 'wall-strips'; root.id = 'wall-strips'; root.hidden = true;
  root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Filler strips');
  root.innerHTML = '<b>Filler strips</b><p>Closes the gap to the wall. Cut on site to follow it.</p>'
    + '<button type="button" class="fill-gap" id="fit-walls" hidden></button><button type="button" class="fill-gap" id="fit-ceiling" hidden></button>' + STRIP_SIDES.map(row).join('');
  const widths = createWallWidthsFields({ document: dom.document, getStudio: () => model.scene.studio, measureWall: sceneCommands.measureWall, refresh: () => { inspector.update(true); },
    listen: (target, type, handler) => { lifetime.listen(target, type, handler); }, ask: 'Walls not straight? Measure at three heights', of: 'The wall behind this piece' });
  root.append(widths.root);
  dom.$('#sliders').after(root);
  mounted.set(dom, { root, widths, model, sceneCommands });
  const set = (side: StripSide, width?: number | null) => { sceneCommands.setWallStrip(side, width); inspector.update(true); };
  /** One tap: the piece fitted, said and counted. */
  const fit = (button: HTMLElement, to: 'walls' | 'ceiling', run: () => boolean, said: string | undefined) => {
    const from = button.dataset.from === 'suggestion' ? 'suggestion' : 'size', { state } = model.activeCabinet(), before = Object.keys(state.wallStrips ?? {}).length;
    delete button.dataset.from;
    if (!run()) return;
    if (said) shell.toast(said, undefined, 4000);
    track?.('piece_fitted_to_room', { to, from, product: furnitureKind(state), strips_added: Object.keys(state.wallStrips ?? {}).length - before });
    inspector.update(true);
  };
  const walls = dom.$('#fit-walls'), ceiling = dom.$('#fit-ceiling');
  lifetime.listen(walls, 'click', () => {
    const between = sceneCommands.fillOffer()?.between;
    fit(walls, 'walls', () => sceneCommands.fillSpace(), between === 'walls' ? 'Fitted between the walls.' : between === 'wall' ? 'Fitted to the wall.' : undefined);
  });
  lifetime.listen(ceiling, 'click', () => { fit(ceiling, 'ceiling', () => sceneCommands.fillHeight(), 'Fitted up to the ceiling.'); });
  for (const side of STRIP_SIDES) {
    const line = root.querySelector<HTMLElement>(`[data-strip="${side}"]`)!, input = line.querySelector('input')!, toggle = line.querySelector<HTMLButtonElement>('.strip-switch')!;
    lifetime.listen(toggle, 'click', () => { set(side, toggle.getAttribute('aria-checked') === 'true' ? null : undefined); });
    bindSizeNumber({ input, lifetime, commit: width => { if (Number.isFinite(width)) set(side, width); }, finished: () => { inspector.update(true); } });
    lifetime.listen(line, 'click', (event: Event) => {
      const width = (event.target as HTMLElement).closest<HTMLElement>('[data-strip-width]')?.dataset.stripWidth;
      if (width) set(side, Number(width));
    });
  }
}

/** The filler strips of the chosen piece, as Size offers them under the studio's limits. */
export function createWallStripFields({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createWallStripFields');

  /** The two taps, each only where it changes the piece. One the room does not allow says why when it is pressed. */
  function syncFits(dom: BindWallStripPorts['dom'], sceneCommands: BindWallStripPorts['sceneCommands']) {
    const walls = dom.$('#fit-walls'), ceiling = dom.$('#fit-ceiling'), fill = sceneCommands.fillOffer(), up = sceneCommands.ceilingOffer();
    walls.hidden = !fill; ceiling.hidden = !up;
    if (fill) walls.textContent = fill.between === 'pieces' ? 'Fill the ' + lengthWithUnit(fill.space) + ' gap beside it' : (fill.between === 'walls' ? 'Fit between walls · ' : 'Fit to wall · ') + lengthWithUnit(fill.space);
    if (up) ceiling.textContent = 'refused' in up ? 'Up to the ceiling' : 'Up to the ceiling · ' + lengthWithUnit(up.height);
    ceiling.setAttribute('aria-disabled', String(!!up && 'refused' in up));
    return !!fill || !!up;
  }
  /** Shows the rows for the chosen piece (resize-fields.js calls it with the Size panel's other fields). */
  function syncWallStripFields(dom: BindWallStripPorts['dom']) {
    const held = mounted.get(dom);
    if (!held) return;
    const { root, widths, model, sceneCommands } = held, offers = sceneCommands.wallStripOffers(), design = model.activeCabinet().state;
    root.hidden = !syncFits(dom, sceneCommands) && !offers.length;
    widths.show(root.hidden ? null : sceneCommands.wallToMeasure());
    for (const words of root.querySelectorAll<HTMLElement>(':scope>b,:scope>p')) words.hidden = !offers.length;
    for (const side of STRIP_SIDES) {
      const line = root.querySelector<HTMLElement>(`[data-strip="${side}"]`)!, offer = offers.find(o => o.side === side), width = offer?.width;
      line.hidden = !offer;
      line.querySelector('.strip-switch')!.setAttribute('aria-checked', String(width !== undefined));
      const field = line.querySelector<HTMLElement>('.strip-width')!, buttons = line.querySelector<HTMLElement>('.door-hang-seg')!;
      field.hidden = buttons.hidden = true;
      if (width === undefined) continue;
      const choices = fieldChoices(studioCtx.limits.limitFor(studioCtx, stripWidthKeyOf(side), design), Math.round(width * 10));
      field.hidden = choices.kind === 'list'; buttons.hidden = !field.hidden;
      if (choices.kind === 'list') {
        const values = choices.values.map(cm);
        syncValueButtons(line, { ...choices, values, labels: values.map(lengthWithUnit) }, width, 'strip-width');
        continue;
      }
      const input = field.querySelector('input')!;
      input.min = String(cm(choices.min)); input.max = String(cm(choices.max)); input.disabled = choices.disabled; input.title = choices.title;
      if ((root.getRootNode() as Document | ShadowRoot).activeElement !== input) input.value = String(width);
    }
  }
  return { syncWallStripFields };
}
