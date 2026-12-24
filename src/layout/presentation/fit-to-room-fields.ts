import { furnitureKind } from '../../design/domain/furniture/furniture-traits';
import { lengthWithUnit } from '../../kit/presentation/length-unit-state';
import { catalogPhoto } from '../../furniture/presentation/catalog-art';
import { keepFocus } from '../../kit/presentation/keep-focus';
import { heroCard, row } from '../../kit/presentation/section-parts';
import type { FillOffer } from '../application/commands/fill-commands';
import type { HeightFit } from '../application/commands/wall-fit';
import type { BindFitToRoomPorts } from './fit-to-room-fields.ports';

const mounted = new WeakMap<BindFitToRoomPorts['dom'], { readonly root: HTMLElement; readonly sceneCommands: BindFitToRoomPorts['sceneCommands']; /** The cards as they were drawn. */ cards: string }>();

type CeilingOffer = HeightFit | { readonly refused: string };

/** Beside the room: the big card that fits the piece across, and the line that takes it up. What is said is what the tap
 * comes to. */
function fitCards(fill: FillOffer | null, up: CeilingOffer | null): string {
  const across = fill && (fill.between === 'pieces' ? { title: 'Fill the gap beside it', text: 'It can grow by ' + lengthWithUnit(fill.space) + '.' }
    : { title: fill.between === 'walls' ? 'Fit between the walls' : 'Fit to the wall', text: 'The free wall is ' + lengthWithUnit(fill.space) + '.' + (['', ' One end gets a strip.', ' Both ends get a strip.'][fill.strips] ?? '') });
  return (across ? heroCard({ art: catalogPhoto('shape-alcove'), ...across, tag: lengthWithUnit(fill.space), action: { attributes: 'data-fit="walls"', icon: 'dims', label: 'Fit' } }) : '')
    + (up ? row({ attributes: 'data-fit="ceiling"', icon: 'grip-upright', title: 'Up to the ceiling', note: 'refused' in up ? up.refused : lengthWithUnit(up.height) + ', with a strip on top' }) : '');
}

/**
 * Size's two taps that fit the chosen piece into its room (wall-fit.ts): between its walls, and up to the ceiling. Each
 * is there only where it changes the piece, is one undo step, and puts on the filler strips the fit needs, which are then
 * set in Legs & top (wall-strip-rows.ts).
 */
export function bindFitToRoomFields({ dom, model, sceneCommands, lifetime, shell, track }: BindFitToRoomPorts) {
  const root = dom.document.createElement('div');
  root.className = 'fit-to-room'; root.hidden = true;
  root.innerHTML = '<button type="button" class="fill-gap sheet-only" id="fit-walls" data-fit="walls" hidden></button><button type="button" class="fill-gap sheet-only" id="fit-ceiling" data-fit="ceiling" hidden></button><div class="fit-cards bar-only"></div>';
  dom.$('#sliders').after(root);
  mounted.set(dom, { root, sceneCommands, cards: '' });
  /** One tap: the piece fitted, said and counted. */
  const fit = (to: 'walls' | 'ceiling', run: () => boolean, said: string | undefined) => {
    const { state } = model.activeCabinet(), before = Object.keys(state.wallStrips ?? {}).length;
    if (!run()) return;
    if (said) shell.toast(said, undefined, 4000);
    track?.('piece_fitted_to_room', { to, from: 'size', product: furnitureKind(state), strips_added: Object.keys(state.wallStrips ?? {}).length - before });
  };
  lifetime.listen(root, 'click', (event: Event) => {
    const to = (event.target as HTMLElement).closest<HTMLElement>('[data-fit]')?.dataset.fit, between = sceneCommands.fillOffer()?.between;
    if (to === 'walls') fit('walls', () => sceneCommands.fillSpace(), between === 'walls' ? 'Fitted between the walls.' : between === 'wall' ? 'Fitted to the wall.' : undefined);
    else if (to === 'ceiling') fit('ceiling', () => sceneCommands.fillHeight(), 'Fitted up to the ceiling.');
  });
}

/** Shows the taps for the chosen piece (resize-fields.js calls it with Size's other fields). One the room does not allow
 * says why when it is pressed. */
export function syncFitToRoomFields(dom: BindFitToRoomPorts['dom']) {
  const held = mounted.get(dom);
  if (!held) return;
  const { root, sceneCommands } = held, walls = dom.$('#fit-walls'), ceiling = dom.$('#fit-ceiling'), fill = sceneCommands.fillOffer(), up = sceneCommands.ceilingOffer();
  walls.hidden = !fill; ceiling.hidden = !up; root.hidden = !fill && !up;
  if (fill) walls.textContent = fill.between === 'pieces' ? 'Fill the ' + lengthWithUnit(fill.space) + ' gap beside it' : (fill.between === 'walls' ? 'Fit between walls · ' : 'Fit to wall · ') + lengthWithUnit(fill.space);
  if (up) ceiling.textContent = 'refused' in up ? 'Up to the ceiling' : 'Up to the ceiling · ' + lengthWithUnit(up.height);
  ceiling.setAttribute('aria-disabled', String(!!up && 'refused' in up));
  const cards = root.querySelector<HTMLElement>('.fit-cards')!, now = fitCards(fill, up);
  if (held.cards !== now) { held.cards = now; keepFocus(root, () => { cards.innerHTML = now; }); }
}
