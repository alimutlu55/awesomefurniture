import type { PickLoad, PiecePickerPorts } from './piece-picker.ports';

const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';

/**
 * Picking pieces for a finish (the panels' Select): the panel closes, and a bar over the view shows the finish, "Tap
 * pieces", Apply with how many are picked, and ×. A tap on a wardrobe or cabinet picks it (a tick on it) or lets it go; the
 * selected piece is picked from the start. Apply gives every picked piece the finish in one undo step. × or Escape leaves
 * without painting. While picking, a tap elsewhere does nothing and a drag still turns the view.
 */
export function createPiecePicker(ports: PiecePickerPorts) {
  const { view, lifetime } = ports, doc = view.ownerDocument, win = doc.defaultView;
  let load: PickLoad | null = null, frame = 0;
  const picked: number[] = [];
  const bar = doc.createElement('div');
  bar.className = 'piece-picker'; bar.hidden = true; bar.setAttribute('role', 'toolbar');
  bar.innerHTML = '<i class="pp-swatch" aria-hidden="true"></i><span class="pp-hint">Tap pieces</span>'
    + `<button type="button" class="pp-apply" data-pick-apply>Apply <small>0</small></button><button type="button" class="pp-close" data-pick-close aria-label="Cancel">${CROSS}</button>`;
  const marks = doc.createElement('div');
  marks.className = 'pp-marks'; marks.hidden = true;
  view.append(marks, bar);
  const swatch = bar.querySelector<HTMLElement>('.pp-swatch')!, apply = bar.querySelector<HTMLButtonElement>('[data-pick-apply]')!;

  /** Keeps each tick on its piece as the view turns. */
  function place() {
    const canvas = view.querySelector('canvas'), offset = canvas ? canvas.getBoundingClientRect() : null, box = view.getBoundingClientRect();
    // A piece partly out of view keeps its tick at the edge, so every picked piece shows.
    const keep = (v: number, size: number) => Math.min(size - 24, Math.max(24, v));
    for (const mark of marks.children as HTMLCollectionOf<HTMLElement>) {
      const p = ports.pieceScreen(Number(mark.dataset.piece));
      mark.hidden = !p;
      if (p) mark.style.transform = `translate(${keep(p.x + (offset ? offset.left - box.left : 0), box.width)}px, ${keep(p.y + (offset ? offset.top - box.top : 0), box.height)}px)`;
    }
    frame = win?.requestAnimationFrame(place) ?? 0;
  }
  function render() {
    bar.hidden = marks.hidden = !load;
    view.classList.toggle('picking', !!load);
    if (!load) return;
    swatch.style.backgroundColor = load.colour;
    swatch.style.backgroundImage = load.image ? `url("${load.image}")` : '';
    swatch.title = load.name;
    apply.querySelector('small')!.textContent = String(picked.length);
    apply.disabled = !picked.length;
    apply.setAttribute('aria-label', `Give ${picked.length} pieces ${load.name}`);
    marks.replaceChildren(...picked.map(id => {
      const mark = doc.createElement('span'); mark.className = 'pp-mark'; mark.dataset.piece = String(id); mark.innerHTML = TICK;
      return mark;
    }));
  }
  /** Starts picking for a finish: the panel closes and the selected piece is picked. */
  function start(next: PickLoad) {
    load = next; picked.length = 0;
    const active = ports.activeId();
    if (active !== undefined) picked.push(active);
    ports.closePanel(); render();
    if (win && !frame) frame = win.requestAnimationFrame(place);
  }
  function stop() {
    load = null; picked.length = 0;
    if (frame) win?.cancelAnimationFrame(frame);
    frame = 0; render();
  }
  const active = () => !!load;
  /** A tap while picking: picks the piece under it or lets it go. True whenever picking: the tap is the picker's. */
  function tap(event: PointerEvent): boolean {
    if (!load) return false;
    const id = ports.pieceAt(event);
    if (id === undefined) return true;
    const at = picked.indexOf(id);
    if (at >= 0) picked.splice(at, 1); else picked.push(id);
    render();
    return true;
  }
  lifetime.listen(apply, 'click', () => {
    if (!load || !picked.length) return;
    ports.paint(picked, load.change);
    stop(); ports.refresh();
  });
  lifetime.listen(bar.querySelector('[data-pick-close]')!, 'click', stop);
  lifetime.listen(ports.keys, 'keydown', e => { if ((e as KeyboardEvent).key === 'Escape' && load) stop(); });
  return { start, stop, active, tap, picked: () => [...picked], dispose: () => { stop(); bar.remove(); marks.remove(); } };
}
