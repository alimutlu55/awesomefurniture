import type { PickLoad, PiecePickerPorts } from '../../furniture/presentation/piece-picker.ports';
import { createPieceMarks } from '../../kit/presentation/piece-marks';
import { showInToolbarPlace } from './toolbar-place';

const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

/**
 * Picking pieces for a finish (the panels' Select): the panel closes, and a bar takes the toolbar's place at the bottom:
 * ×, the finish, how many are selected, and Apply. A tap on a wardrobe or cabinet picks it (a tick on it) or lets it go; the
 * selected piece is picked from the start. Apply gives every picked piece the finish in one undo step. × or Escape leaves
 * without painting. While picking, a tap elsewhere does nothing and a drag still turns the view.
 */
export function createPiecePicker(ports: PiecePickerPorts) {
  const { view, lifetime } = ports, doc = view.ownerDocument;
  let load: PickLoad | null = null;
  const picked: number[] = [];
  const bar = doc.createElement('div');
  bar.className = 'piece-picker'; bar.hidden = true; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Selection');
  bar.innerHTML = `<button type="button" class="pp-close" data-pick-close aria-label="Cancel">${CROSS}</button><i class="pp-swatch" aria-hidden="true"></i>`
    + '<span class="pp-count" aria-live="polite"></span><button type="button" class="pp-apply" data-pick-apply>Apply</button>';
  const marks = createPieceMarks(view, id => ports.pieceScreen(id), ports.followers);
  view.append(bar);
  const swatch = bar.querySelector<HTMLElement>('.pp-swatch')!, apply = bar.querySelector<HTMLButtonElement>('[data-pick-apply]')!;
  const count = bar.querySelector<HTMLElement>('.pp-count')!;

  function render() {
    showInToolbarPlace(view, bar, !!load);
    marks.show(load ? picked : []);
    if (!load) return;
    swatch.style.backgroundColor = load.colour;
    swatch.style.backgroundImage = load.image ? `url("${load.image}")` : '';
    swatch.title = load.name;
    count.textContent = picked.length ? `${picked.length} selected` : 'Tap to select';
    apply.disabled = !picked.length;
    apply.setAttribute('aria-label', `Give ${picked.length} pieces ${load.name}`);
  }
  /** Starts picking for a finish: the panel closes and the selected piece is picked. */
  function start(next: PickLoad) {
    load = next; picked.length = 0;
    const active = ports.activeId();
    if (active !== undefined && active !== next.source) picked.push(active);
    ports.closePanel(); render();
  }
  function stop() {
    load = null; picked.length = 0;
    render();
  }
  const active = () => !!load;
  /** A tap while picking: picks the piece under it or lets it go. True whenever picking: the tap is the picker's. */
  function tap(event: PointerEvent): boolean {
    if (!load) return false;
    const id = ports.pieceAt(event);
    if (id === undefined || id === load.source) return true;
    const at = picked.indexOf(id);
    if (at >= 0) picked.splice(at, 1); else picked.push(id);
    render();
    return true;
  }
  lifetime.listen(apply, 'click', () => {
    if (!load || !picked.length) return;
    ports.paint(picked, load.change);
    stop();
  });
  lifetime.listen(bar.querySelector('[data-pick-close]')!, 'click', stop);
  lifetime.listen(ports.keys, 'keydown', e => { if ((e as KeyboardEvent).key === 'Escape' && load) stop(); });
  return { start, stop, active, tap, picked: () => [...picked], dispose: () => { stop(); bar.remove(); marks.dispose(); } };
}
