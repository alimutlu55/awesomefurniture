import type { DoorArea } from '../../furniture/domain/wardrobe/door-leaf';
import { topAt, type DoorColumn } from '../domain/door-choices';
import type { ScreenPoint } from './door-mode.ports';
import type { ViewFollowers } from '../../kit/presentation/view-followers';
import { icon } from '../../kit/presentation/editor-format.js';

const NS = 'http://www.w3.org/2000/svg';
/** A column whose doors can be chosen, a space too large for doors, a door that has become too large, and a board being placed. */
export interface ColumnMark extends Pick<DoorColumn, 'key' | 'area' | 'top'> { readonly open: boolean; readonly chosen: boolean }
/** A stretch of the front and its upper edge, as the piece's top runs over it. */
type Outlined = Pick<DoorColumn, 'area' | 'top'>;
export interface MisfitMark extends Outlined { readonly key: string; readonly size: string; readonly problem: 'wide' | 'tall'; readonly board: 'divider' | 'shelf' | null; readonly slide: boolean }
export interface FaultMark extends Outlined { readonly key: string; readonly leaves: number; readonly size: string; readonly problem: 'wide' | 'tall' }
export interface PlacingMark extends Outlined {
  readonly kind: 'divider' | 'shelf'; readonly at: number; readonly stopped: boolean;
  readonly sides: readonly { readonly size: string; readonly leaves: number; readonly problem?: 'wide' | 'tall' | undefined }[];
}
export interface DoorMarksShown { readonly columns: readonly ColumnMark[]; readonly misfits: readonly MisfitMark[]; readonly faults: readonly FaultMark[]; readonly placing: PlacingMark | null }

export interface DoorMarksPorts {
  readonly view: HTMLElement;
  readonly followers: ViewFollowers;
  frontScreen(x: number, y: number, inward?: number): ScreenPoint;
  /** The piece's width and depth. */
  size(): { readonly w: number; readonly h: number; readonly d: number };
  /** The pixels of the view's foot its toolbar covers. */
  foot(): number;
  choose(key: string): void;
  board(key: string, kind: 'divider' | 'shelf'): void;
  slide(): void;
  /** The board's grip dragged to the pointer, or stepped by a key (centimetres). */
  drag(event: PointerEvent): void;
  step(by: number): void;
}

const doors = (n: number) => n === 1 ? '1 door' : n + ' doors';
/** How far in front of the carcass the marks lie: on the doors' faces. */
const FACE = -2;
/** The narrowest a label on a bay gets, and from where a button on it has room for its words beside its picture (px). */
const LEAST_LABEL = 46, WIDE_LABEL = 150;

/**
 * What Fronts draws over the chosen piece: the outline of each column still open, and the column chosen lit; on a space too
 * large for doors its size and what helps; on a door grown too large, red; and a board while it is placed. The
 * marks lie on the piece's front and follow it as the view turns (`place` runs after each drawing and does nothing while
 * nothing moved); seen from behind they are gone.
 */
export function createDoorMarks(ports: DoorMarksPorts) {
  const { view, followers } = ports, doc = view.ownerDocument;
  const layer = doc.createElement('div'), svg = doc.createElementNS(NS, 'svg');
  layer.className = 'door-marks'; layer.hidden = true;
  layer.append(svg); view.append(layer);
  const grip = doc.createElement('button');
  grip.type = 'button'; grip.className = 'fd-grip'; grip.setAttribute('role', 'slider');
  let shown: DoorMarksShown | null = null, drawn = '', last = '', hovered: string | null = null, placers: (() => void)[] = [], held = false;

  const text = (tag: string, cls: string, words: string) => { const el = doc.createElement(tag); el.className = cls; el.textContent = words; return el; };
  const path = (cls: string) => { const el = doc.createElementNS(NS, 'path'); el.setAttribute('class', cls); svg.append(el); return el; };
  const at = (el: HTMLElement, x: number, y: number) => { el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; };
  const line = (points: readonly ScreenPoint[], closed = false) => points.some(p => p.behind) ? '' : 'M' + points.map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('L') + (closed ? 'Z' : '');
  /** The outline of a stretch of the front, `by` inside it: its foot and sides, and its upper edge as the piece's top runs. */
  const around = ({ area: a, top }: Outlined, by: number) => {
    const x0 = a.x0 + by, x1 = a.x1 - by, under = (x: number, y = topAt({ top }, x)) => ({ x, y: Math.min(y, a.y1) - by });
    return [{ x: x1, y: a.y0 + by }, { x: x0, y: a.y0 + by }, under(x0), ...top.filter(p => p.x > x0 && p.x < x1).map(p => under(p.x, p.y)), under(x1)]
      .map(p => ports.frontScreen(p.x, p.y, FACE));
  };
  /** The middle of the part of an area in view, over the toolbar, and how wide it is there. */
  function middle(a: DoorArea) {
    const x = (a.x0 + a.x1) / 2, top = ports.frontScreen(x, a.y1, FACE), low = ports.frontScreen(x, a.y0, FACE), box = view.getBoundingClientRect();
    const keep = (v: number) => Math.min(box.height - ports.foot() - 40, Math.max(64, v)), y = (keep(top.y) + keep(low.y)) / 2;
    const part = low.y === top.y ? .5 : (y - top.y) / (low.y - top.y), h = a.y1 - (a.y1 - a.y0) * part;
    const left = ports.frontScreen(a.x0, h, FACE), right = ports.frontScreen(a.x1, h, FACE);
    return { x: (left.x + right.x) / 2, y, wide: Math.abs(right.x - left.x) };
  }
  /** A label in the middle of its own stretch of the front, no wider than that: two side by side never cover each other. */
  function label(el: HTMLElement, { area, top }: Outlined) {
    const m = middle({ ...area, y1: Math.min(area.y1, topAt({ top }, (area.x0 + area.x1) / 2)) }), wide = Math.max(LEAST_LABEL, Math.floor(m.wide - 6));
    el.style.maxWidth = wide + 'px'; el.classList.toggle('narrow', wide < WIDE_LABEL);
    at(el, m.x, m.y);
  }
  /** The line where the two doors of an area meet. */
  const seamOf = ({ area, top }: Outlined, by: number) => {
    const x = (area.x0 + area.x1) / 2;
    return line([ports.frontScreen(x, area.y0 + by, FACE), ports.frontScreen(x, Math.min(topAt({ top }, x), area.y1) - by, FACE)]);
  };
  /** The outline of an area's doors: dashed, a line where two of them meet. */
  function outline(area: DoorArea, top: Outlined['top'], leaves: number) {
    const edge = path('fd-edge'), seam = leaves > 1 ? path('fd-seam') : null;
    placers.push(() => {
      edge.setAttribute('d', line(around({ area, top }, 1), true));
      seam?.setAttribute('d', seamOf({ area, top }, 1));
    });
  }
  function draw(now: DoorMarksShown) {
    svg.replaceChildren(); placers = [];
    const nodes: HTMLElement[] = [];
    now.columns.forEach((column, i) => {
      const { key, area, open, chosen } = column;
      const face = path('fd-column' + (open ? ' open' : '') + (chosen ? ' chosen' : ''));
      face.dataset.key = key;
      // Read by the canvas, as every tap on the piece is (door-mode.ts tap): the whole column is the button. This one is the keyboard's.
      const button = doc.createElement('button');
      button.type = 'button'; button.className = 'fd-choose'; button.dataset.key = key; button.setAttribute('aria-label', 'Column ' + (i + 1)); button.setAttribute('aria-pressed', String(chosen));
      button.onclick = () => ports.choose(key); button.onfocus = () => { face.classList.add('focus'); }; button.onblur = () => { face.classList.remove('focus'); };
      nodes.push(button);
      placers.push(() => { const m = middle(area); at(button, m.x, m.y); face.setAttribute('d', line(around(column, chosen ? .8 : 2.5), true)); });
    });
    for (const { key, area, top, size, problem, board, slide } of now.misfits) {
      const card = doc.createElement('div');
      card.className = 'fd-misfit'; card.dataset.key = key;
      const tag = doc.createElement('span');
      tag.className = 'fd-tag'; tag.append(text('b', '', size), ' ', text('span', '', problem === 'wide' ? 'too wide for doors' : 'too tall for one door'));
      card.append(tag);
      const pill = (name: string, art: string, words: string, run: () => void) => {
        const button = doc.createElement('button');
        button.type = 'button'; button.className = 'fd-pill'; button.dataset.doorHelp = name; button.innerHTML = icon(art);
        button.append(text('span', '', words)); button.setAttribute('aria-label', words); button.onclick = run;
        card.append(button);
      };
      if (board) pill(board, 'add-' + board, board === 'divider' ? 'Add divider' : 'Add shelf', () => ports.board(key, board));
      if (slide) pill('sliding', 'slide-doors', 'Sliding doors', () => ports.slide());
      nodes.push(card);
      const edge = path('fd-edge faint');
      placers.push(() => { label(card, { area, top }); edge.setAttribute('d', line(around({ area, top }, 1), true)); });
    }
    for (const { area, top, leaves, size, problem } of now.faults) {
      const face = path('fd-fault'), seam = leaves > 1 ? path('fd-fault-seam') : null, tag = doc.createElement('span');
      tag.className = 'fd-tag bad';
      tag.append(text('b', '', size), ' ', ...(leaves > 1 && problem === 'wide' ? [text('span', '', 'each'), ' '] : []), text('span', '', problem === 'wide' ? 'too wide' : 'too tall'));
      nodes.push(tag);
      placers.push(() => {
        face.setAttribute('d', line(around({ area, top }, .4), true));
        seam?.setAttribute('d', seamOf({ area, top }, 0));
        label(tag, { area, top });
      });
    }
    if (now.placing) nodes.push(...drawBoard(now.placing));
    // The grip stays the same element while it is dragged: it holds the pointer.
    for (const child of [...layer.children]) if (child !== svg && child !== grip) child.remove();
    layer.append(...nodes);
    grip.hidden = !now.placing;
    if (now.placing && !grip.isConnected) layer.append(grip);
  }
  /** The board while it is placed: its front edge and side in blue, its grip, and each side's size and doors. */
  function drawBoard({ kind, at: place, area, top, sides, stopped }: PlacingMark): HTMLElement[] {
    const across = kind === 'divider';
    sides.forEach((side, i) => {
      if (side.problem || !side.leaves) return;
      outline(across ? { ...area, ...(i ? { x0: place } : { x1: place }) } : { ...area, ...(i ? { y0: place } : { y1: place }) }, top, side.leaves);
    });
    const plane = path('fd-board-side'), edge = path('fd-board-edge');
    if (stopped) for (const el of [plane, edge]) el.classList.add('bad');
    const spot = (along: number, inward: number) => across ? ports.frontScreen(place, area.y0 + (area.y1 - area.y0) * along, inward) : ports.frontScreen(area.x0 + (area.x1 - area.x0) * along, place, inward);
    const tags = sides.map(side => {
      const tag = doc.createElement('span');
      tag.className = 'fd-side' + (side.problem ? ' bad' : '');
      tag.append(text('b', '', side.size), text('span', '', side.problem ? side.problem === 'wide' ? 'Too wide' : 'Too tall' : doors(side.leaves)));
      return tag;
    });
    grip.classList.toggle('upright', !across); grip.classList.toggle('bad', stopped);
    grip.innerHTML = icon(across ? 'grip-across' : 'grip-upright');
    grip.setAttribute('aria-label', across ? 'Move the divider' : 'Move the shelf');
    grip.setAttribute('aria-valuenow', String(Math.round(place))); grip.setAttribute('aria-valuetext', sides.map(s => s.size).join(', '));
    placers.push(() => {
      const deep = ports.size().d;
      plane.setAttribute('d', line([spot(0, 0), spot(1, 0), spot(1, deep), spot(0, deep)], true));
      edge.setAttribute('d', line([spot(0, 0), spot(1, 0)]));
      const m = middle(area), on = across ? { x: (spot(0, 0).x + spot(1, 0).x) / 2, y: m.y } : { x: m.x, y: spot(.5, 0).y };
      at(grip, on.x, on.y);
      tags.forEach((tag, i) => {
        const part = middle(across ? { ...area, ...(i ? { x0: place } : { x1: place }) } : { ...area, ...(i ? { y0: place } : { y1: place }) });
        // Beside the grip, never under it: a hand's width clear of the board.
        const clear = (v: number, from: number) => Math.abs(v - from) < 66 ? from + (v < from || (v === from && !i) ? -66 : 66) : v;
        at(tag, across ? clear(part.x, on.x) : part.x, across ? m.y : clear(part.y, on.y));
      });
    });
    return tags;
  }
  /** Puts the marks on the piece as the view shows it; answers whether they stand elsewhere than before. */
  function place() {
    if (!shown) return false;
    const { w, h } = ports.size(), quad = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => ports.frontScreen(x!, y!));
    const [a, b, , c] = quad as [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];
    // Turned away: the corners run round the other way on screen.
    const faces = !quad.some(p => p.behind) && (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < -40;
    const now = quad.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join() + faces + ports.foot() + drawn;
    if (now === last) return false;
    last = now;
    layer.classList.toggle('away', !faces);
    if (faces) for (const run of placers) run();
    return true;
  }
  const light = () => { for (const el of layer.querySelectorAll<HTMLElement | SVGElement>('[data-key]')) el.classList.toggle('lit', el.dataset.key === hovered); };
  grip.onpointerdown = e => { if (e.button) return; e.preventDefault(); e.stopPropagation(); held = true; grip.setPointerCapture(e.pointerId); };
  grip.onpointermove = e => { if (held) ports.drag(e); };
  grip.onpointerup = grip.onpointercancel = grip.onlostpointercapture = () => { held = false; };
  grip.onkeydown = e => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (!by) return;
    e.preventDefault(); e.stopPropagation(); ports.step(by * (e.shiftKey ? 10 : 1));
  };
  return {
    /** Shows these marks (none: nothing). The same marks again change nothing. */
    show(next: DoorMarksShown | null) {
      shown = next; layer.hidden = !next;
      const key = next ? JSON.stringify(next) : '';
      if (key === drawn) return;
      drawn = key; last = '';
      if (next) { draw(next); light(); place(); followers.add(place); }
      else { svg.replaceChildren(); for (const child of [...layer.children]) if (child !== svg) child.remove(); placers = []; followers.delete(place); }
    },
    /** The column pointed at: its outline stands out. */
    hover(key: string | null) { if (key !== hovered) { hovered = key; light(); } },
    dispose() { followers.delete(place); layer.remove(); },
  };
}
