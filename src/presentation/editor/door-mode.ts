import type { DoorModePorts, PlacingBoard } from './door-mode.ports';
import type { OpeningBoard } from '../../application/commands/opening-boards';
import { type DoorArea } from '../../domain/wardrobe/door-layout';
import { doorOffers } from '../../domain/wardrobe/door-offers';
import { ownedFrontProblem } from '../../domain/wardrobe/door-shaping';
import { parseLeafKey } from '../../domain/wardrobe/front-styles';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { createDoorBar } from './door-bar';
import { createDoorMarks } from './door-marks';
import { doorsState } from './door-panel';
import { createSlidingDoorsChoices } from './sliding-doors-choices';
import { lengthWithUnit, unitSuffix } from './length-unit-state';

/** How far beside a space (on a board between two) a pointer still counts as in it. Centimetres. */
const NEAR = 4;

/**
 * Doors put on the piece itself while its Fronts panel is open: every open space shows the doors it takes, faintly, with a
 * plus. A tap on it hangs them, a tap on a door chooses it, and nothing is ever hung, parted or taken off that was not
 * tapped. A space too large for doors says how large it is and offers a board, which the person slides to its place and
 * puts in themselves (the toolbar's `placing`); then the panel is back.
 */
export function createDoorMode(studioCtx: StudioContext, ports: DoorModePorts) {
  requireStudioCtx(studioCtx, 'createDoorMode');
  const { view, lifetime, selectionState, commands } = ports, win = view.ownerDocument.defaultView;
  const { canStartSliding } = createSlidingDoorsChoices({ studioCtx });
  let board: PlacingBoard | null = null, from: DoorModePorts['selectionState']['leaf'] = null, frame = 0, seen: unknown[] = [];

  const active = () => selectionState.placingDoors;
  const size = (cm: number) => lengthWithUnit(unitSuffix().trim() === 'cm' ? Math.round(cm) : cm);
  const offers = () => { const piece = ports.piece(); return piece ? doorOffers(studioCtx, piece, ports.widths()) : { offers: [], misfits: [], faults: [] }; };
  const marks = createDoorMarks({
    view, frontScreen: ports.frontScreen, size: () => ports.piece() ?? { w: 1, h: 1, d: 1 },
    foot: () => {
      const box = view.getBoundingClientRect(), panel = ports.panelOpen() ? ports.panelBox() : undefined;
      if (panel) return panel.width > box.width * .8 ? Math.max(0, box.bottom - panel.top) : 0;
      const top = ports.toolbar.querySelector('.contextual-head')?.getBoundingClientRect();
      return top?.height ? Math.max(0, box.bottom - top.top) : 0;
    },
    put: key => put(key), board: (key, kind) => { place(key, kind); }, slide: () => { if (commands.setSlidingDoors({})) { whole(); ports.redraw(); } },
    drag: event => { const p = ports.frontPoint(event), piece = ports.piece(); if (p && piece && board) moveTo(board.kind === 'divider' ? p.x + piece.w / 2 : p.y); },
    step: by => { if (board) moveTo(board.at + by); },
  });
  const bar = createDoorBar({ toolbar: ports.toolbar, cancel: () => { back(); },
    middle: () => { if (board) moveTo(board.kind === 'divider' ? (board.area.x0 + board.area.x1) / 2 : (board.area.y0 + board.area.y1) / 2); }, place: () => putBoard() });

  function render() {
    const piece = ports.piece();
    if (!active() || !piece) { marks.show(null); bar.show(null); delete view.dataset.doorSpaces; return; }
    const { offers: open, misfits, faults } = offers();
    view.dataset.doorSpaces = String(open.length);
    if (board) {
      marks.show({ offers: [], misfits: [], faults: [], placing: { kind: board.kind, at: board.at, area: board.area, stopped: !!board.reason, sides: board.sides.map(s => ({ size: size(s.size), leaves: s.leaves, problem: s.problem })) } });
      bar.show(board);
      return;
    }
    const slide = misfits.some(m => m.sliding) && canStartSliding(piece);
    const takes = (key: string, kind: OpeningBoard, area: DoorArea) => commands.boardPreview(key, kind, kind === 'divider' ? (area.x0 + area.x1) / 2 : (area.y0 + area.y1) / 2) ? kind : null;
    marks.show({
      offers: open.map(({ key, area, leaves }) => ({ key, area, leaves })),
      misfits: misfits.map(m => ({ key: m.key, area: m.area, size: size(m.size), problem: m.problem, board: takes(m.key, m.problem === 'wide' ? 'divider' : 'shelf', m.area), slide: slide && m.sliding })),
      faults: faults.map(f => ({ key: f.key, area: f.area, leaves: f.leaves, size: size(f.size), problem: f.problem })), placing: null,
    });
    bar.show(null);
  }
  /** On for as long as the panel is open on a chosen piece, or a board is being placed; and keeps what is drawn true to the
   * piece after any change (an undo too). */
  function watch() {
    const piece = ports.piece(), wanted = !!piece && selectionState.focusOn && (!!board || ports.panelOpen());
    if (wanted !== active()) { if (wanted) start(); else stop(); }
    else if (wanted) {
      const now = [...doorsState(piece), board, unitSuffix()];
      if (now.some((v, i) => v !== seen[i])) { seen = now; render(); }
    }
    frame = win?.requestAnimationFrame(watch) ?? 0;
  }
  /** What is chosen inside the piece lets go: its front as a whole is what is worked on. */
  function whole() {
    const piece = ports.piece();
    if (piece) Object.assign(piece, { item: -1, divider: -1, space: null });
    Object.assign(selectionState, { leaf: null, board: null, deep: false });
  }
  function start() {
    ports.closeFronts();
    whole(); selectionState.placingDoors = true; seen = [];
    ports.redraw();
  }
  function stop() {
    board = null; from = null; marks.hover(null); ports.glow(null); view.classList.remove('door-offered');
    if (!active()) return;
    selectionState.placingDoors = false; seen = [];
    render(); ports.redraw();
  }
  /** A board being placed is dropped, and what it was for is back: the door chosen, or the panel. False when none is. */
  function back(): boolean {
    if (!board) return false;
    leaveBoard(from);
    return true;
  }
  function leaveBoard(leaf: DoorModePorts['selectionState']['leaf']) {
    board = null; from = null;
    if (leaf) { selectionState.placingDoors = false; render(); choose(leaf); } else { whole(); ports.openPanel(); ports.redraw(); }
  }
  function choose(leaf: NonNullable<DoorModePorts['selectionState']['leaf']>) {
    const piece = ports.piece();
    if (!piece) return;
    whole();
    Object.assign(piece, { sel: leaf.bay });
    Object.assign(selectionState, { leaf, deep: true });
    ports.redraw();
  }
  const put = (key: string) => { if (commands.putOpeningDoors(key)) { whole(); ports.redraw(); } };
  /** Starts placing a board in the opening `key`, in its middle, shown and not yet there. */
  function place(key: string, kind: OpeningBoard): boolean {
    const { misfits, faults } = offers(), found = [...misfits, ...faults].find(o => o.key === key);
    const shown = found && commands.boardPreview(key, kind, kind === 'divider' ? (found.area.x0 + found.area.x1) / 2 : (found.area.y0 + found.area.y1) / 2);
    if (!shown) return false;
    const leaf = selectionState.leaf;
    if (!active()) ports.closeFronts();
    whole(); from = leaf; board = { ...shown, key, kind }; selectionState.placingDoors = true; seen = [];
    ports.closePanel();
    ports.redraw();
    return true;
  }
  function moveTo(at: number) {
    if (!board) return;
    // Whole centimetres: what the sizes beside it say.
    const next = commands.boardPreview(board.key, board.kind, Math.round(at));
    if (!next || next.at === board.at) return;
    board = { ...next, key: board.key, kind: board.kind };
    ports.refresh();
  }
  function putBoard() {
    if (!board) return;
    if (board.reason) { ports.report(board.reason); return; }
    if (!commands.placeBoard(board.key, board.kind, board.at)) return;
    leaveBoard(null);
  }
  /** The boards a chosen door too large asks for; false when `key` is neither. */
  function act(key: string): boolean {
    const at = (key === 'leaf-divide' || key === 'leaf-shelf') && selectionState.leaf && parseLeafKey(selectionState.leaf.key);
    return !!at && place(at.bay + '.' + at.row, key === 'leaf-divide' ? 'divider' : 'shelf');
  }
  /** The open space under a pointer on the chosen piece's front. */
  function offerAt(event: PointerEvent): string | null {
    const piece = ports.piece(), p = piece && ports.frontPoint(event);
    if (!piece || !p) return null;
    const x = p.x + piece.w / 2, off = (a: DoorArea) => Math.hypot(Math.max(a.x0 - x, 0, x - a.x1), Math.max(a.y0 - p.y, 0, p.y - a.y1));
    const best = offers().offers.map(o => ({ key: o.key, off: off(o.area) })).sort((a, b) => a.off - b.off)[0];
    return best && best.off <= NEAR ? best.key : null;
  }
  const inPiece = (event: PointerEvent) => {
    const piece = ports.piece(), p = piece && ports.frontPoint(event);
    return !!piece && !!p && Math.abs(p.x) <= piece.w / 2 + NEAR && p.y >= -NEAR && p.y <= piece.h + NEAR ? { piece, x: p.x + piece.w / 2, y: p.y } : null;
  };
  /** Whether the piece's front is turned to the eye: seen from behind, a tap on it means nothing. */
  function facing() {
    const { w, h } = ports.piece() ?? { w: 1, h: 1 }, a = ports.frontScreen(0, 0), b = ports.frontScreen(w, 0), c = ports.frontScreen(0, h);
    return !a.behind && !b.behind && !c.behind && (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
  }
  /** A tap while the plus marks are shown: true when it was theirs. Anything else is the editor's own tap. */
  function tap(event: PointerEvent): boolean {
    if (!active()) return false;
    const at = facing() ? inPiece(event) : null;
    if (board) { if (at) moveTo(board.kind === 'divider' ? at.x : at.y); return true; }
    const leaf = ports.leafAt(event);
    // A door is worked on with its own tools: the panel makes way for them.
    if (leaf && leaf.wardrobe === ports.pieceId()) { ports.closePanel(); stop(); choose(leaf); return true; }
    const key = at ? offerAt(event) : null;
    if (key) { put(key); return true; }
    if (!at) return false;
    // A drawer's or an appliance's own front closes its space: why it takes no door.
    const why = ownedFrontProblem(studioCtx, at.piece, at.x, at.y);
    if (why) ports.report(why);
    return true;
  }
  /** Pointing at an open space shows its doors more strongly. */
  function hover(event: PointerEvent) {
    const key = active() && !board && event.pointerType !== 'touch' && facing() && !ports.leafAt(event) ? offerAt(event) : null;
    marks.hover(key); ports.glow(key);
    view.classList.toggle('door-offered', !!key);
  }
  frame = win?.requestAnimationFrame(watch) ?? 0;
  const dispose = () => { stop(); if (frame) win?.cancelAnimationFrame(frame); frame = 0; marks.dispose(); bar.dispose(); };
  lifetime.cleanup(dispose);
  return { stop, back, active, act, tap, hover, placing: () => board, dispose };
}
