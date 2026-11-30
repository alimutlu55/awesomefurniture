import type { BrushLoad, PaintBrushPorts } from './paint-brush.ports';

/** The roller's frame and handle (its head is the finish itself, drawn under it), in a 30 × 30 box. */
const FRAME = 'M22 7.5h4v7.5H15v4.5M13 19h4v9h-4z';
const HEAD = 'M3 3h19v9H3z';
/** The pointer over the view while painting: the roller, its head in the finish's colour, painting from its top. */
const cursor = (hex: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='30' height='30' viewBox='0 0 30 30'>`
  + `<path d='${HEAD}' fill='${hex}' stroke='#383c30' stroke-width='1.5' stroke-linejoin='round'/><path d='${FRAME}' fill='#fff' stroke='#383c30' stroke-width='1.5' stroke-linejoin='round'/></svg>`)}") 12 3, copy`;

/**
 * The paint brush: once a finish is chosen, a roller loaded with it floats over the 3D view. A tap or click on any
 * wardrobe or cabinet paints it, one undo step each, with a splash of the finish where it landed. A tap on the roller, on
 * empty space or anywhere outside the view and the settings panel, or Escape, puts it away. Dragging still turns the view.
 * It shows only while the scene holds two or more pieces. Painting every piece is the Finish panel's All.
 */
export function createPaintBrush(ports: PaintBrushPorts) {
  const { view, lifetime } = ports, doc = view.ownerDocument;
  let load: BrushLoad | null = null;
  const bar = doc.createElement('div');
  bar.className = 'paint-brush'; bar.hidden = true;
  bar.innerHTML = '<button type="button" class="paint-roller" data-brush-close><i class="paint-roller-head" aria-hidden="true"></i>'
    + `<svg viewBox="0 0 30 30" aria-hidden="true"><path d="${HEAD}" class="paint-roller-rim"/><path d="${FRAME}"/></svg></button>`
    + '<span class="paint-hint" aria-hidden="true">Tap furniture</span>';
  view.append(bar);
  const roller = bar.querySelector<HTMLButtonElement>('.paint-roller')!, head = bar.querySelector<HTMLElement>('.paint-roller-head')!;
  const hint = bar.querySelector<HTMLElement>('.paint-hint')!;

  function render() {
    const on = !!load && ports.pieces() > 1;
    bar.hidden = !on;
    view.classList.toggle('painting', on);
    if (!on || !load) { view.style.removeProperty('--paint-cursor'); return; }
    roller.setAttribute('aria-label', `Painting with ${load.name}: tap furniture to paint it. Tap here to stop.`);
    head.style.backgroundColor = load.colour;
    head.style.backgroundImage = load.image ? `url("${load.image}")` : '';
    view.style.setProperty('--paint-cursor', cursor(load.colour));
  }
  /** Picks up a finish: the roller shows it, ready to paint, with "Tap furniture" under it until the first tap. */
  function take(next: BrushLoad) { load = next; hint.classList.add('show'); render(); }
  function drop() { load = null; hint.classList.remove('show'); render(); }
  const active = () => !!load && ports.pieces() > 1;
  /** A splash of the finish where the roller landed. */
  function splash(event: PointerEvent) {
    if (!load || doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const box = view.getBoundingClientRect(), blot = doc.createElement('i');
    blot.className = 'paint-splash';
    blot.style.left = `${event.clientX - box.left}px`; blot.style.top = `${event.clientY - box.top}px`;
    blot.style.backgroundColor = load.colour;
    if (load.image) blot.style.backgroundImage = `url("${load.image}")`;
    view.append(blot);
    const gone = () => blot.remove();
    blot.addEventListener('animationend', gone, { once: true });
    setTimeout(gone, 900);
  }
  /** A tap with the brush: paints the piece under it, or on empty space puts the brush away and does nothing else (no
   * selection, no camera move). True whenever the brush was out: the tap was the brush's. */
  function paint(event: PointerEvent): boolean {
    if (!active() || !load) return false;
    const id = ports.pieceAt(event);
    if (id === undefined) { drop(); return true; }
    hint.classList.remove('show');
    // The roller lands with a splash on every piece it touches, painted now or already in this finish.
    splash(event);
    roller.classList.remove('dab'); void roller.offsetWidth; roller.classList.add('dab');
    if (ports.paintPiece(id, load.change)) { ports.refresh(); render(); }
    return true;
  }
  /** Paints every piece with the finish the brush carries (picking up `next` first, when given). */
  function everyPiece(next?: BrushLoad) {
    if (next) load = next;
    if (!load) return;
    ports.paintEveryPiece(load.change);
    ports.refresh(); render();
  }
  lifetime.listen(roller, 'click', drop);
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
