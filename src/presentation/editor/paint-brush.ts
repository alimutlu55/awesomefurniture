import type { BrushLoad, PaintBrushPorts } from './paint-brush.ports';

const ROLLER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="all" d="M4 3h13v5H4zM17 5.5h3v6h-8.5v2.5M10.5 14h2v7h-2z"/>'
  + '<path class="done" d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

/**
 * The paint brush: once a finish is chosen, it floats over the 3D view with that finish's swatch, its name and "Tap
 * furniture to paint". A tap or click on any wardrobe or cabinet paints it (one undo step each); All paints every piece.
 * A tap on empty space or anywhere outside the view and the settings panel, ×, or Escape puts it away. Dragging still
 * turns the view. It shows only while the scene holds two or more pieces.
 */
export function createPaintBrush(ports: PaintBrushPorts) {
  const { view, lifetime } = ports, doc = view.ownerDocument;
  let load: BrushLoad | null = null, allDone = false;
  const bar = doc.createElement('div');
  bar.className = 'paint-brush'; bar.hidden = true;
  bar.setAttribute('role', 'toolbar');
  bar.innerHTML = '<i class="paint-brush-swatch" aria-hidden="true"></i><span class="paint-brush-text"><b></b><small>Tap furniture to paint</small></span>'
    + `<button type="button" class="paint-brush-all" data-brush-all>${ROLLER}<b>All</b><small></small></button>`
    + '<button type="button" class="paint-brush-close" data-brush-close aria-label="Put the brush away"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
  view.append(bar);
  const swatch = bar.querySelector<HTMLElement>('.paint-brush-swatch')!, all = bar.querySelector<HTMLButtonElement>('[data-brush-all]')!;

  function render() {
    const pieces = ports.pieces(), on = !!load && pieces > 1;
    bar.hidden = !on;
    view.classList.toggle('painting', on);
    if (!on || !load) return;
    bar.setAttribute('aria-label', `Paint brush: ${load.name}. Tap a piece to paint it.`);
    bar.querySelector('.paint-brush-text b')!.textContent = load.name;
    swatch.style.backgroundColor = load.colour;
    swatch.style.backgroundImage = load.image ? `url("${load.image}")` : '';
    all.querySelector('small')!.textContent = String(pieces);
    all.classList.toggle('done', allDone);
    all.setAttribute('aria-label', allDone ? `${load.name} is on all ${pieces} pieces` : `Paint all ${pieces} pieces with ${load.name}`);
  }
  /** Picks up a finish: the brush shows it, ready to paint. */
  function take(next: BrushLoad) { load = next; allDone = false; render(); }
  function drop() { load = null; render(); }
  const active = () => !!load && ports.pieces() > 1;
  /** A tap with the brush: paints the piece under it, or on empty space puts the brush away and does nothing else (no
   * selection, no camera move). True whenever the brush was out: the tap was the brush's. */
  function paint(event: PointerEvent): boolean {
    if (!active() || !load) return false;
    const id = ports.pieceAt(event);
    if (id === undefined) { drop(); return true; }
    if (ports.paintPiece(id, load.change)) {
      allDone = false; ports.refresh(); render();
      swatch.classList.remove('dab'); void swatch.offsetWidth; swatch.classList.add('dab');
    }
    return true;
  }
  /** Paints every piece with the finish the brush carries (picking up `next` first, when given). */
  function everyPiece(next?: BrushLoad) {
    if (next) load = next;
    if (!load) return;
    ports.paintEveryPiece(load.change);
    allDone = true; ports.refresh(); render();
  }
  lifetime.listen(all, 'click', () => everyPiece());
  lifetime.listen(bar.querySelector('[data-brush-close]')!, 'click', drop);
  // A press anywhere but the view (where a tap paints and a drag turns it), the brush and the settings panel puts it away.
  lifetime.listen(ports.keys, 'pointerdown', e => {
    if (!load) return;
    const path = e.composedPath(), panel = ports.panel();
    if (!path.includes(view) && !path.includes(bar) && !(panel && path.includes(panel))) drop();
  }, true);
  // Escape puts the brush away, unless it is closing a panel first.
  lifetime.listen(ports.keys, 'keydown', e => {
    if ((e as KeyboardEvent).key !== 'Escape' || !load || (e.target as Element | null)?.closest?.('.pop, .dd, .mobile-sheet')) return;
    drop();
  });
  return { take, drop, active, paint, render, everyPiece, pieces: () => ports.pieces(), dispose: () => bar.remove() };
}
