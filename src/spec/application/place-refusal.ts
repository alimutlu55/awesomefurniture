import { unitAxes } from '../../basics/domain/geometry/turned';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { createCabinetGeometry } from '../../layout/domain/geometry/cabinet-geometry';
import { studioObstacles, studioPlacementObstacles } from '../../layout/domain/pieces/room-things';
import { flushAgainst } from '../../room/domain/studio/studio-placement';
import { roomHeight, type Studio, type WallSide } from '../../design/domain/studio/studio';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import { pieceOf } from '../../layout/domain/pieces/pieces';
import { worktopsOf } from '../../layout/domain/kitchen/on-worktop';
import { type FreeStretch, rowBetween, type RowPiece } from '../../checks/domain/practice/read-room';
import { roomSolids } from '../../checks/domain/practice/room-solids';
import { placeOnWall, r1, wallNumber } from '../../room/domain/wall-place';
import { drawingInputOf } from '../../layout/application/scene-input';
import type { SpecStorage } from '../domain/design-spec';
import { nothingChosen, type EditorCabinet } from '../../editing/application/projects/editor-scene';
import type { RoomBuild } from './build-spec-room';
import { wallId } from './spec-walls';

/**
 * Why a piece does not stand, grow or hang where it was asked to, in the words of the design's text (practice/read-room.ts):
 * the piece in the way by its number and where it stands, and what is free on that wall at the piece's own height, so an
 * agent asks once more and not one centimetre at a time.
 *
 * What is said to be free is measured, not worked out: the piece itself is tried at the ends of each stretch with the
 * check that refused it, so the strip a corner keeps, a worktop's overhang or a handle is in the answer without a rule here.
 */
export interface AskedPlace {
  /** The wall by its number, and along it from its left end; `from` left out where any place on it will do. */
  readonly wall: number | string; readonly side?: WallSide | undefined; readonly from?: number | undefined;
  readonly width: number; readonly bottom: number; readonly height: number;
}
type Room = Pick<RoomBuild, 'scene' | 'numberOf'>;
type Span = readonly [number, number];
/** Whether the piece stands with its left side at `from`, `width` wide; `others` in place of what is in the room. */
type Fits = (from: number, width: number, others?: readonly EditorCabinet[]) => boolean;
/** Two pieces that share less than this stand side by side, cm. */
const TOUCH = .05;
/** No worktop is thicker, cm. */
const WORKTOP = 10;
/** Narrower than this is no room for anything, cm. */
const SLIVER = 1;
/** What a corner keeps free of a stretch is never more: a deep cabinet and its strips, cm. */
const CORNER = 90;
/** What a cabinet opening past a corner keeps clear beside it is never more: its strip and its handles, cm. */
const STRIP = 20;
const shares = (a: Span, b: Span) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > TOUCH;
const spanOf = (q: { readonly from: number; readonly to: number }): Span => [q.from, q.to];
const said = ([a, b]: Span) => `from ${a} to ${b}`;
const inTheWay = (what: string, where = '') => `The ${what} ${/[^s]s$/.test(what) ? 'are' : 'is'} in the way${where}.`;
/** The least step up to `most` at which `holds`, in whole millimetres; null where even `most` does not. */
function leastStep(most: number, holds: (step: number) => boolean): number | null {
  if (holds(0)) return 0;
  let lo = 0, hi = Math.floor(most * 10);
  if (hi <= 0 || !holds(hi / 10)) return null;
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (holds(mid / 10)) hi = mid; else lo = mid; }
  return hi / 10;
}
/** A piece is slid until it touches, so it stands a hair short of the place asked: that is there, not in the way, cm. */
const HAIR = .002;

export function createPlaceRefusal({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createPlaceRefusal');

  /** The wall at the asked heights with `itself` out of it, and what each piece on it is called. */
  function rowFor({ scene, numberOf }: Room, asked: Pick<AskedPlace, 'wall' | 'side' | 'bottom' | 'height'>, itself?: EditorCabinet) {
    const others = scene.wardrobes.filter(c => c !== itself);
    const at = rowBetween(studioCtx, drawingInputOf({ ...scene, wardrobes: others }), asked.wall, asked.side ?? 'front', [asked.bottom, asked.bottom + asked.height]);
    const called = (c: EditorCabinet | undefined) => {
      const number = c && numberOf(c.id);
      // Only the numbers of the design's text are an agent's: a piece of the same change has none yet.
      return number === undefined ? `the ${c?.name.replace(/\s+\d+$/, '').toLowerCase() ?? 'piece'} of this change` : `piece ${number}`;
    };
    return at && { ...at, wall: asked.wall, others, called, name: (n: number) => upper(called(others[n - 1])) };
  }
  type Row = NonNullable<ReturnType<typeof rowFor>>;

  /** The check that refuses a piece, asked for it anywhere on a wall. */
  function fitsOn({ scene }: Room, asked: Pick<AskedPlace, 'wall' | 'side' | 'bottom'>, cabinet: EditorCabinet, there: readonly EditorCabinet[]): Fits {
    const studio = scene.studio!, { d } = cabinet.state;
    // A piece that is not in the room yet keeps clear of what a new one keeps clear of (a door's own room beside it).
    const solids = scene.wardrobes.includes(cabinet) ? studioObstacles(studioCtx, studio) : studioPlacementObstacles(studioCtx, studio);
    return (from, w, others = there) => {
      const pose = flushAgainst(studio, wallId(asked.wall), from, { w, d }, asked.side), { u } = unitAxes(pose?.angle ?? 0);
      const { cabinetCollides } = createCabinetGeometry(studioCtx, () => others, () => solids);
      return !!pose && [0, HAIR, -HAIR].some(h => !cabinetCollides({ ...cabinet, ...pose, x: pose.x + u.x * h, z: pose.z + u.z * h, y: asked.bottom, state: { ...cabinet.state, w } }));
    };
  }
  /** A free stretch as far as a piece up to `width` wide is taken at both its ends. */
  function measured(gap: FreeStretch, width: number, fits: Fits): Span | null {
    let { from, to } = gap;
    const wide = () => Math.min(width, to - from), room = () => Math.min(CORNER, to - from - SLIVER);
    const left = () => { const step = leastStep(room(), s => fits(from + s, Math.min(width, to - from - s))); if (step) from = r1(from + step); return step !== null; };
    const right = () => { const step = leastStep(room(), s => { const w = Math.min(width, to - s - from); return fits(to - s - w, w); }); if (step) to = r1(to - step); return step !== null; };
    // In a narrow stretch what stops the one end is told only once the other is clear.
    const first = left(), second = right();
    return (first || (second && left())) && second && wide() > SLIVER ? [from, to] : null;
  }

  /** Where a piece on another wall, moved away along it, no longer stops this one: the end it has now, and what it has to do. */
  function backTo(scene: Room['scene'], c: EditorCabinet, span: Span, from: { readonly x: number; readonly z: number }, clear: (moved: EditorCabinet) => boolean): readonly [number, string] | null {
    const { u } = unitAxes(c.angle), away = (from.x - c.x) * u.x + (from.z - c.z) * u.z > 0 ? -1 : 1;
    const moved = (s: number) => ({ ...c, x: c.x + u.x * away * s, z: c.z + u.z * away * s });
    const step = leastStep(CORNER, s => clear(moved(s))), then = step && standing(scene, moved(step));
    return !then ? null : then.span[0] < span[0] ? [span[1], `end at ${then.span[1]}`] : [span[0], `start at ${then.span[0]}`];
  }

  /** Two rows that meet in a corner: how far the other one may go beside a cabinet that turns it. */
  function whereItTurns({ scene }: Room, asked: AskedPlace, at: Row, [from, to]: Span, fits: Fits): string | null {
    const pose = from <= SLIVER || to >= at.length - SLIVER ? flushAgainst(scene.studio!, wallId(asked.wall), from, { w: asked.width, d: 0 }, asked.side) : null;
    for (const c of pose ? at.others : []) {
      const own = standing(scene, c), rest = at.others.filter(o => o !== c);
      if (!own || own.wall === asked.wall || !fits(from, asked.width, rest)) continue;
      const back = backTo(scene, c, own.span, pose!, moved => fits(from, asked.width, [...rest, moved]));
      if (!back) continue;
      const [was, is] = back;
      return `${upper(at.called(c))} is in the way: this one turns the corner, so ${at.called(c)} has to ${is} on wall ${own.wall}, not at ${was}.`;
    }
    return null;
  }
  /** Beside the cabinet that turns the corner: how wide that one has to be for anything to stand there. */
  function besideTheTurn({ scene }: Room, asked: AskedPlace, at: Row, [from, to]: Span, fits: Fits): string | null {
    for (const q of at.row.filter(r => !r.sideOn)) {
      const onLeft = q.from <= SLIVER && Math.abs(q.to - from) <= SLIVER, onRight = q.to >= at.length - SLIVER && Math.abs(q.from - to) <= SLIVER;
      if (!onLeft && !onRight) continue;
      const c = at.others[q.piece - 1]!, wider = (s: number) => {
        const w = c.state.w + s, pose = flushAgainst(scene.studio!, wallId(asked.wall), onLeft ? q.from : q.from - s, { w, d: c.state.d }, asked.side);
        return { ...c, ...pose, state: { ...c.state, w } };
      };
      const step = leastStep(CORNER, s => fits(onLeft ? q.to + s : q.from - s - asked.width, asked.width, at.others.map(o => o === c ? wider(s) : o)));
      if (step) return `${upper(at.called(c))} turns the corner and has to be ${r1(c.state.w + step)} cm wide for a cabinet beside it.`;
    }
    return null;
  }
  /** Two rows that meet in a corner, neither turning it: an end inside the strip their doors need. It ends before that, or
   * runs on to the corner and turns it; both are tried. */
  function tooNearTheCorner({ scene }: Room, asked: AskedPlace, at: Row, [from, to]: Span, fits: Fits): string | null {
    const met = (right: boolean) => at.others.some(c => {
      const own = standing(scene, c);
      return own && own.wall !== asked.wall && !at.row.some(q => at.others[q.piece - 1] === c && shares(spanOf(q), [from, to])) && fits(from, asked.width, at.others.filter(o => o !== c))
        && (right ? at.length - to : from) < CORNER;
    });
    const right = at.length - to < from;
    if (!met(right)) return null;
    const step = leastStep(Math.min(STRIP, asked.width - SLIVER), s => fits(right ? from : from + s, asked.width - s)), turns = right ? fits(from, at.length - from) : fits(0, to);
    if (!step || !turns) return null;
    return right ? `It ends at ${to} on wall ${asked.wall}, too near the corner for its door beside the row on the next wall. End it at ${r1(to - step)} or before, or run it on to ${at.length} to turn the corner.`
      : `It starts at ${from} on wall ${asked.wall}, too near the corner for its door beside the row on the next wall. Start it at ${r1(from + step)} or after, or at 0 to turn the corner.`;
  }
  /** The one piece it would stand without, wherever that is; else each that stops it on its own. */
  function whatStopsIt({ scene }: Room, asked: AskedPlace, at: Row, [from]: Span, fits: Fits): string | null {
    const c = at.others.find(o => fits(from, asked.width, at.others.filter(q => q !== o))), own = c && standing(scene, c);
    if (!c) {
      const each = at.others.flatMap(o => { const its = standing(scene, o); return its && !fits(from, asked.width, [o]) ? [`${upper(at.called(o))} is in the way, ${said(its.span)} on wall ${its.wall}.`] : []; });
      return each.length > 1 ? each.join(' ') : null;
    }
    if (!own) return `${upper(at.called(c))} is in the way.`;
    // Side on at this wall, it opens past where this one would stand: how much of the wall that takes.
    const q = own.wall === asked.wall ? undefined : at.row.find(r => at.others[r.piece - 1] === c), right = !!q && q.to <= from + TOUCH;
    const step = q && leastStep(STRIP, s => fits(right ? from + s : from - s, asked.width));
    if (q && step) return `${upper(at.called(c))} opens past there and needs ${r1(right ? from + step - q.to : q.from - (from + asked.width - step))} cm clear beside it.`;
    const pose = own.wall === asked.wall ? null : flushAgainst(scene.studio!, wallId(asked.wall), from, { w: asked.width, d: 0 }, asked.side);
    const back = pose && backTo(scene, c, own.span, pose, moved => fits(from, asked.width, at.others.map(o => o === c ? moved : o)));
    return `${upper(at.called(c))} is in the way, ${said(own.span)} on wall ${own.wall}${back ? `: to open beside this one it has to ${back[1]} there` : ''}.`;
  }

  /** What of the room itself stops it: a fixture, loose furniture, or the door or window of another wall whose room it would
   * stand in (near a corner a deep piece is in front of it), and how deep a piece may be there. */
  function whatOfTheRoom({ scene, numberOf }: Room, asked: AskedPlace, at: Row, [from]: Span, itself: EditorCabinet): string | null {
    const studio = scene.studio!, own = wallId(asked.wall);
    const without = (less: Partial<Studio>, piece = itself) => fitsOn({ scene: { ...scene, studio: { ...studio, ...less } }, numberOf }, asked, piece, at.others)(from, asked.width);
    // One that stands clear of this wall, or on the next: what is on this one is named by its stretch.
    for (const things of ['fixtures', 'furnishings'] as const) {
      const n = studio[things]?.findIndex((_, i) => without({ [things]: studio[things]!.filter((_, k) => k !== i) })) ?? -1;
      if (n >= 0) return inTheWay(roomSolids(studioCtx, { ...studio, fixtures: [], furnishings: [], [things]: [studio[things]![n]!] })[0]?.what ?? 'furniture');
    }
    const o = studio.openings.find(q => q.wall !== own && without({ openings: studio.openings.filter(x => x !== q) }));
    if (!o) return null;
    const { d } = itself.state, least = pieceOf(studioCtx, itself).limits().depth?.[0] ?? SLIVER;
    const less = leastStep(d - least, s => without({}, { ...itself, state: { ...itself.state, d: d - s } }));
    return `The ${o.kind} on wall ${wallNumber(o.wall)} is in the way: ${less ? `beside it a piece here is at most ${r1(Math.floor((d - less) * 10) / 10)} cm deep` : 'this would stand in front of it'}.`;
  }

  /** What is in the way of a piece on a wall, and where it would be free. */
  function whyNotThere(room: Room, asked: AskedPlace, refused: string, itself?: EditorCabinet): string {
    const at = rowFor(room, asked, itself);
    if (!at) return refused;
    const top = r1(asked.bottom + asked.height), under = r1(roomHeight(room.scene.studio!));
    if (top > under + TOUCH) return `It ${asked.bottom ? `would reach ${top} cm up` : `is ${top} cm high`} and the room is ${under}.`;
    const fits = itself && fitsOn(room, asked, itself, at.others);
    const least = itself ? pieceOf(studioCtx, itself).limits().width?.[0] ?? SLIVER : SLIVER;
    const spans = at.free.map(gap => fits ? measured(gap, asked.width, fits) : spanOf(gap)).filter(s => s !== null).filter(([a, b]) => b - a > least - TOUCH);
    const span: Span | undefined = asked.from === undefined ? undefined : [asked.from, asked.from + asked.width];
    const inWay = span ? [...at.row.filter(q => shares(spanOf(q), span)).map(q => `${at.name(q.piece)} is in the way, ${said(spanOf(q))} on wall ${at.wall}.`),
      ...at.standing.filter(q => shares(spanOf(q), span)).map(q => inTheWay(q.what, `, ${said(spanOf(q))} on wall ${at.wall}`))] : [];
    const by = span && fits && !inWay.length ? [room, asked, at, span, fits] as const : null;
    const corner = by && (whereItTurns(...by) ?? besideTheTurn(...by) ?? tooNearTheCorner(...by) ?? whatStopsIt(...by) ?? whatOfTheRoom(room, asked, at, span!, itself!));
    const openings = span && !inWay.length && !corner ? at.openings.filter(o => shares(spanOf(o), span)).map(o => `The ${o.kind} is there, ${said(spanOf(o))}.`) : [];
    const widest = r1(Math.max(0, ...spans.map(([a, b]) => b - a)));
    return [
      ...(inWay.length ? inWay : corner ? [corner] : openings.length ? openings : [refused]),
      spans.length ? `Free on wall ${at.wall} at its height: ${spans.map(said).join(', ')}${widest < asked.width - TOUCH ? `, so ${widest} cm wide at the most` : ''}.`
        : `Nothing is free for it on wall ${at.wall} at its height.`,
    ].join(' ');
  }
  /** Why a piece a spec adds does not stand on its wall. Tried as it would have stood, in `state` at the size asked; one
   * with no width of its own takes what is free, so it is asked for at the narrowest it is made (`width`). */
  function whyNotAdded(room: Room, asked: Pick<SpecStorage, 'side' | 'from' | 'height' | 'depth' | 'bottom'> & { readonly against: number; readonly width: number }, refused: string,
    { cabinet, state }: { readonly cabinet: EditorCabinet | null; readonly state: EditorDesign }): string {
    const size = { w: asked.width, h: asked.height ?? state.h, d: asked.depth ?? state.d };
    const tried = cabinet ?? { id: room.scene.nextWardrobeId, name: '', x: 0, y: asked.bottom ?? 0, z: 0, angle: 0, state: { ...state, ...size }, chosen: nothingChosen() };
    return whyNotThere(room, { wall: asked.against, side: asked.side, from: asked.from, width: size.w, bottom: tried.y || 0, height: size.h }, refused, tried);
  }
  /** Where a piece stands on its wall. */
  function standing(scene: Room['scene'], cabinet: EditorCabinet) {
    const { w, d, h } = cabinet.state, { against: wall, from, side } = placeOnWall(scene.studio, { x: cabinet.x, z: cabinet.z, angle: cabinet.angle, w, d });
    return wall === null || from === null ? null : { wall, side, span: [from, r1(from + w)] as Span, bottom: cabinet.y || 0, height: h };
  }

  /** Why a piece does not grow to `width` where it stands: what is beside it, and how wide it can be there. */
  function whyNotWider(room: Room, cabinet: EditorCabinet, width: number, refused: string): string {
    const own = standing(room.scene, cabinet), at = own && rowFor(room, own, cabinet);
    const gap = at?.free.find(q => q.from <= own!.span[0] + SLIVER && q.to >= own!.span[1] - SLIVER);
    const span = gap && measured(gap, width, fitsOn(room, own!, cabinet, at!.others)), most = span ? r1(span[1] - span[0]) : 0;
    if (!at || !gap || !span || most >= width - TOUCH) return refused;
    const beside = at.row.filter(q => Math.abs(q.to - gap.from) <= TOUCH || Math.abs(q.from - gap.to) <= TOUCH);
    return [...(beside.length ? beside.map(q => `${at.name(q.piece)} is in the way, ${said(spanOf(q))} on wall ${at.wall}.`) : [refused]), `It has ${said(span)} there, so ${most} cm wide at the most.`].join(' ');
  }

  /** Why a piece does not hang with its underside at `bottom`: what is under or over it there. */
  function whyNotHung(room: Room, cabinet: EditorCabinet, bottom: number, refused: string): string {
    const own = standing(room.scene, cabinet);
    const at = own && rowFor(room, { ...own, bottom: Math.max(0, bottom - WORKTOP), height: own.height + Math.min(bottom, WORKTOP) }, cabinet);
    /** A base cabinet ends where the worktop on it does. */
    const tops = worktopsOf(studioCtx, at?.others ?? []);
    const topOf = (q: RowPiece) => { const c = at!.others[q.piece - 1]!; const over = tops.find(t => t.units.includes(c.id)); return over ? r1(over.y + over.height) : q.top; };
    const inWay = at?.row.filter(q => shares(spanOf(q), own!.span) && topOf(q) > bottom + TOUCH) ?? [];
    return inWay.length ? inWay.map(q => `${at!.name(q.piece)} is in the way, ${q.bottom > bottom ? `from ${q.bottom} cm up` : `up to ${topOf(q)} cm`}.`).join(' ') : refused;
  }
  return { whyNotThere, whyNotAdded, whyNotWider, whyNotHung };
}
const upper = (text: string) => text[0]!.toUpperCase() + text.slice(1);
