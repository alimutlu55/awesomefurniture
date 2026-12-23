import type { Severity } from '../rules/engine-rules';
import { leastBoard } from '../../../layout/domain/kitchen/on-worktop';
import { BESIDE_HOB } from '../../../layout/domain/kitchen/worktop-room';
import { REACH } from './front-room';
import type { PieceFacts } from './piece-facts';
import type { FreeStretch, RoomOutline, WallReading } from './read-room';
import { r1 } from '../../../room/domain/wall-place';
import type { WorkRoom } from './work-room';

/**
 * How a kitchen and a wardrobe wall are planned, as rules: what can be built and still is no good to live with. Each rule
 * is one entry here: how serious it is, its number and where that is from, why it matters (told in the agents' guide and
 * by Design check) and how it is found from the room's outline (read-room.ts). None of them stops a design being built.
 *
 * One fault has one owner: a door hung at its side that meets something is `swing`'s (manufacturing-rules), furniture and
 * fixtures in a front's way the clearance pack's (`toldBy`), a drawer and a drop-down door that a wall or a cabinet stops `access`'s, a
 * sink or hob off its worktop `on-worktop`'s and a hood that is not as it should be over its hob `hood-over-hob`'s
 * (engine/rules), and the way between two rows is measured in one place (ways.ts).
 *
 * TO ADD A RULE: one entry. tests/architecture/practice-rules.test.ts holds the kitchen designed well to all of them.
 */
export interface PracticeFinding {
  readonly rule: string; readonly severity: Exclude<Severity, 'blocking'>;
  /** The pieces it is about, by their numbers; the wall, for a stretch of one. */
  readonly pieces: readonly number[]; readonly wall?: number | string;
  /** What is wrong, as it reads after the piece it is about, or several ("nothing inside"); whole where it is about none. */
  readonly says: string;
  /** Centimetres. */
  readonly measured?: number; readonly limit?: number;
  readonly fix: string;
  /** What helps where Design check finds no place to move it to in one tap; left out where `fix` says that already. */
  readonly else?: string;
  /** In Design check another pack says it, with what mends it: here it is for who reads the review alone (an agent). */
  readonly toldBy?: 'clearance';
}
type Found = Omit<PracticeFinding, 'rule' | 'severity'> & { readonly severity?: PracticeFinding['severity'] };
export interface PracticeRule {
  readonly key: string; readonly severity: PracticeFinding['severity'];
  /** Its number, cm, and where it is from. */
  readonly limit?: number; readonly source?: string;
  readonly why: string;
  /** `PracticeFinding.toldBy`, for all it finds. */
  readonly toldBy?: 'clearance';
  find(room: RoomOutline, limit: number): readonly Found[];
}

/** Under this two edges are one line, cm. */
const LINE = .5;
/** Two edges this near were meant to be one line, cm. */
const NEARLY = 5;
/** A row of fewer floor cabinets than this is not yet a kitchen that has to have everything. */
const KITCHEN = 4;
/** Furniture lower than this stands free in a room: a gap beside it is no fault. Taller, it is built in, cm. */
const BUILT_IN = 180;
/** Under this much height there is no wall cabinet to hang, cm. */
const LEAST_HUNG = 35;

const cabinets = (room: RoomOutline) => room.pieces.filter(p => p.bays > 0);
const onWall = (room: RoomOutline, w: WallReading) => room.pieces.filter(p => p.against === w.wall && p.side === w.side && !p.fixture);
const stands = (p: PieceFacts) => p.bottom < 1;
/** The floor a piece covers, as sides along x and z. */
function floorOf(p: PieceFacts) {
  const a = p.turn * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), hw = (p.width * c + p.depth * s) / 2, hd = (p.width * s + p.depth * c) / 2;
  return { x: [p.x - hw, p.x + hw] as const, z: [p.z - hd, p.z + hd] as const };
}
/** Between two pieces on the floor plan, cm; negative where they overlap. */
function between(p: PieceFacts, q: PieceFacts): number {
  const a = floorOf(p), b = floorOf(q), dx = Math.max(a.x[0], b.x[0]) - Math.min(a.x[1], b.x[1]), dz = Math.max(a.z[0], b.z[0]) - Math.min(a.z[1], b.z[1]);
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
}
type Run = readonly [number, number];
const touches = (runs: readonly Run[], end: 0 | 1, s: number) => runs.some(r => Math.abs(r[end] - s) < 1);
/** The rows of cabinets that stand along a wall, the strips that close them part of them; `below`: those lower than that. */
function floorRuns(room: RoomOutline, w: WallReading, below = Infinity, more: readonly Run[] = []): Run[] {
  const all = onWall(room, w).filter(p => stands(p) && p.top < below), own = all.filter(p => p.unit), strips = all.filter(p => !p.bays);
  return joined([...[...own, ...strips].map(p => [p.from, p.to] as const), ...(w.closed ?? []), ...more]).filter(([a, b]) => own.some(p => p.from < b && p.to > a));
}
/** Where the floor row runs low enough to hang something over: on into the corner it turns at, and across a hole left in it. */
function lowRow(room: RoomOutline, w: WallReading): readonly Run[] {
  const corner = w.floorRow.filter(q => q.sideOn && q.top < room.hangs).map(q => [q.from, q.to] as const), ends = [...floorRuns(room, w, room.hangs), ...corner];
  return floorRuns(room, w, room.hangs, [...corner, ...w.freeAtFloor.filter(g => touches(ends, 1, g.from) && touches(ends, 0, g.to)).map(g => [g.from, g.to] as const)]);
}
const list = (words: readonly string[]) => words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** What a corner cabinet's front needs left open for a hand and a pan to go in, cm. */
const WAY_IN = 35;
/** A cabinet that can turn the corner at one end: with a row in front of it there, the bay at that end still has its way in. */
const turnsCorner = (p: PieceFacts | undefined, end: 0 | 1, strip: number) => !!p && strip > 0 && (!p.pullsOut || p.cornerPullout) && p.endBays[end] - p.depth - strip >= WAY_IN;
/** A row that ends in front of a corner cabinet which can turn there: too near for its door to open, and too far to turn, or
 * with a strip or an end panel (`last`): only a cabinet turns a corner, which closes itself with a strip of its own. */
function stopsShort(room: RoomOutline, w: WallReading, gap: FreeStretch, runs: readonly Run[]): { piece: PieceFacts; to: number; strip: number; last?: PieceFacts | undefined } | null {
  for (const f of gap.facedBy ?? []) {
    const piece = room.pieces.find(p => p.piece === f.piece), atLeft = !touches(runs, 1, gap.from), end = atLeft ? 1 : 0, out = piece?.comesOut;
    if (!piece || !out || !turnsCorner(piece, end, f.strip) || !touches(runs, atLeft ? 0 : 1, atLeft ? gap.to : gap.from)) continue;
    const last = onWall(room, w).find(p => !p.bays && p.bottom < piece.top && p.top > piece.bottom && Math.abs(atLeft ? p.from - gap.to : p.to - gap.from) < 1);
    if (!last && gap.width <= f.strip + LINE) continue;
    if (Math.max(Math.min(out.door, piece.endBays[end]), out.falls, out.drawer) > gap.width) return { piece, to: r1(atLeft ? gap.from + f.strip : gap.to - f.strip), strip: f.strip, last };
  }
  return null;
}
/** The rows of a wall, low and hung, that end so. */
function shortRows(room: RoomOutline, w: WallReading): Found[] {
  const hung = joined(w.wallRow.filter(q => !q.sideOn).map(q => [q.from, q.to] as const));
  return ([[w.freeAtFloor, floorRuns(room, w)], [w.freeAtWallCabinets, hung]] as const).flatMap(([free, runs]) => free.flatMap(g => {
    const at = stopsShort(room, w, g, runs);
    if (!at) return [];
    const about = { pieces: [at.piece.piece], wall: w.wall, measured: g.width }, opens = 'it turns there, and what is left of its front opens beside the row';
    return [at.last ? { ...about, says: `the row on wall ${w.wall} ends with ${at.last.kind.endsWith('filler') ? 'a filler strip' : 'an end panel'} ${g.width} cm before it: only a cabinet turns the corner, so its door cannot open`,
      fix: `Take piece ${at.last.piece} out and run the cabinet beside it on to ${at.to}: ${opens}. The corner closes its own ${at.strip} cm.` }
      : { ...about, says: `the row on wall ${w.wall} ends ${g.width} cm before it: too near for its door to open, too far to turn the corner`, fix: `Run that row on to ${at.to}, ${at.strip} cm from it: ${opens}.` }];
  }));
}
/** What of a free stretch a cabinet can take: less what the pieces that open into it need, or the strip beside one that turns there. */
function usable(room: RoomOutline, gap: FreeStretch, w: WallReading): readonly [number, number] {
  let [from, to] = [gap.from, gap.to];
  for (const f of gap.facedBy ?? []) {
    const side = room.pieces.find(p => p.piece === f.piece), out = side?.comesOut, row = [...w.floorRow, ...w.wallRow].find(q => q.piece === f.piece);
    // One at the left end of this wall meets it with its own right end.
    const atLeft = !!row && Math.abs(row.to - gap.from) < LINE;
    const by = turnsCorner(side, atLeft ? 1 : 0, f.strip) ? f.strip : Math.max(f.strip, out?.door ?? 0, out?.falls ?? 0, out?.drawer ?? 0);
    if (atLeft) from += by; else to -= by;
  }
  return [r1(from), r1(to)];
}
/** A corner two hung rows both stop short of: where the cabinet beside the stretch `[a, b]` runs on to, to turn there. One
 * of its own in so narrow a place opens against the other row. */
function turnsInto(room: RoomOutline, w: WallReading, [a, b]: Run): number | null {
  const end = a < LINE ? 0 : b > w.length - LINE ? w.length : null, hung = room.pieces.filter(p => p.bays > 0 && !stands(p));
  const beside = end === null ? undefined : hung.find(p => p.against === w.wall && p.side === w.side && Math.abs(end ? p.to - a : p.from - b) < LINE);
  return beside && b - a < beside.depth + WAY_IN && hung.some(q => q.against !== null && q.against !== w.wall && between(beside, q) < b - a) ? end : null;
}
/** Each hob with nothing over it that a hood hanging over none is for, and that hood: the nearest to it. */
function hoodsBeside(room: RoomOutline): ReadonlyMap<number, number> {
  const hobs = room.work?.hobs ?? [], over = new Set(hobs.map(h => h.over?.piece)), out = new Map<number, number>();
  const at = (piece: number) => room.pieces.find(p => p.piece === piece)!;
  for (const hood of room.pieces.filter(p => p.hood && !over.has(p.piece))) {
    const hob = hobs.filter(h => !h.over && !out.has(h.piece)).map(h => [h.piece, between(at(h.piece), hood)] as const).sort((a, b) => a[1] - b[1])[0];
    if (hob) out.set(hob[0], hood.piece);
  }
  return out;
}
/** Joined where they touch. */
function joined(spans: readonly (readonly [number, number])[]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of [...spans].sort((p, q) => p[0] - q[0])) { const last = out.at(-1); if (last && a - last[1] < NEARLY) last[1] = Math.max(last[1], b); else out.push([a, b]); }
  return out;
}

/** Worktop kept between a sink and a hob, and how far a dishwasher may be from the sink. */
const TO_SINK = 60, DISHES = 91;
/** A hob with a side of it nearer than `limit` to the end of its worktop, a wall or something tall. A sink that near on the
 * same wall is the `worktop` rule's, and another hob is one place to cook with it. */
function shortBeside(room: RoomOutline, { piece, left, right }: WorkRoom['hobs'][number], limit: number): Found[] {
  const at = (n: number | undefined) => room.pieces.find(p => p.piece === n), hob = at(piece)!;
  const sides = ([['left', left, right], ['right', right, left]] as const).filter(([, side]) => {
    const by = at(side.by);
    return side.has < limit - LINE && by?.fixture !== 'hob' && !(by?.fixture === 'sink' && hob.fixture && by.against !== null && by.against === hob.against && by.side === hob.side);
  });
  if (!sides.length) return [];
  const [worst] = [...sides].sort((a, b) => Number(!!b[1].tall) - Number(!!a[1].tall) || a[1].has - b[1].has), [name, side, other] = worst!;
  const hot = side.tall, by = Math.ceil(limit - side.has), spare = other.has - (at(other.by)?.fixture === 'sink' ? TO_SINK : limit), way = name === 'left' ? 'right' : 'left';
  const longer = `Make the cabinet beside the hob ${Math.ceil(2 * limit - left.has - right.has)} cm wider, or put a base cabinet ${hot ? 'between it and the tall one' : 'there'}.`;
  const apart = `Put a base cabinet ${hot ? 'between the hob and the tall one' : 'at that side'}, or make room for the hob and its hood further to the ${way}.`;
  // So near the edge the hole itself is too near it, whatever stands there.
  const breaks = side.has < leastBoard() ? ' A cut-out this close to the edge leaves a thin strip of board that breaks.' : '';
  return [{ pieces: [piece], measured: side.has, ...(hot || breaks ? { severity: 'warning' as const } : {}),
    says: `the hob has only ${list(sides.map(([where, { has, tall }]) => `${has} cm of worktop to its ${where}${tall ? ', then a tall cabinet: heat and grease on its side' : ''}`))}`,
    ...(spare >= by - LINE ? { fix: `Move the hob at least ${by} cm to the ${way}, over a single cabinet.${breaks}`, else: apart + breaks } : { fix: longer + breaks }) }];
}

export const PRACTICE_RULES: readonly PracticeRule[] = [
  { key: 'corner', severity: 'warning', limit: WAY_IN, source: 'common practice; the maker\'s sheet of a corner pull-out wins', why: 'Where two rows meet, one stands in front of the other: '
      + 'a corner cabinet needs about 35 cm of its front left open, and drawers behind the other row never come out.',
    find: (room, limit) => [...room.walls.flatMap(w => shortRows(room, w)), ...cabinets(room).filter(p => p.hidden > 1 && (Math.min(p.reached, p.cornerBay?.open ?? limit) < limit || p.pullsOut && !p.cornerPullout)).map(p => {
      const strip = p.width - p.hidden - p.reached, own = p.bays > 1 && p.reached >= limit ? p.cornerBay : undefined;
      return p.pullsOut && !p.cornerPullout
        ? { pieces: [p.piece], measured: p.hidden, says: `${p.hidden} of its ${p.width} cm are behind the row that turns at the corner, where its drawers cannot come out`,
          fix: `Put a corner cabinet in the corner and start this one after it, or start it ${r1(p.hidden + strip)} cm from the corner.` }
        : own ? { pieces: [p.piece], measured: own.open, says: `only ${own.open} of the ${own.width} cm of its bay ${own.bay} can be reached, the row that turns at the corner stands in front of the rest`,
          fix: `Make bay ${own.bay} ${Math.ceil(own.width - own.open + limit)} cm wide or more (bay-width), or the cabinet narrower and one bay.` }
        : { pieces: [p.piece], measured: p.reached, says: `only ${p.reached} of its ${p.width} cm can be reached, the row that turns at the corner stands in front of the rest`,
          fix: `Make it ${Math.ceil(p.hidden + strip + limit)} cm wide or more.` };
    })] },
  { key: 'window', severity: 'warning', why: 'A cabinet across a window takes its light and keeps it from opening.',
    find: room => room.walls.flatMap(w => w.openings.filter(o => o.kind === 'window').flatMap(o => [...new Map([...w.floorRow, ...w.wallRow].map(q => [q.piece, q])).values()].flatMap(q => {
      const over = r1(Math.min(q.to, o.to) - Math.max(q.from, o.from));
      return over > 1 && q.top > o.bottom + 1 && q.bottom < o.top - 1
        ? [{ pieces: [q.piece], wall: w.wall, measured: over, says: `${over} cm of it across the window`, fix: `Keep it clear of ${o.from} to ${o.to} on wall ${w.wall}, or make it narrower.` }] : [];
    }))) },
  { key: 'doorway', severity: 'warning', why: 'A door needs the wall it is in and the floor in front of it: a cabinet there keeps it from opening, or someone from coming in.',
    find: room => room.walls.flatMap(w => w.openings.filter(o => o.kind !== 'window').flatMap(o => [...new Map(w.floorRow.map(q => [q.piece, q])).values()].flatMap(q => {
      const over = r1(Math.min(q.to, o.to) - Math.max(q.from, o.from));
      return over > 1 ? [{ pieces: [q.piece], wall: w.wall, measured: over, says: `${over} cm of it in front of the ${o.kind}`, fix: `Keep it clear of ${o.from} to ${o.to} on wall ${w.wall}, or make it narrower.` }] : [];
    }))) },
  { key: 'over-hob', severity: 'warning', limit: 76, source: 'NKBA planning guideline; the hob maker\'s sheet wins', why: 'Heat and steam rise from a hob: over it goes a cooker hood, or nothing for about 76 cm.',
    find: (room, limit) => (room.work?.hobs ?? []).flatMap(h => h.over && !h.over.hood && h.over.gap < limit
      ? [{ pieces: [h.over.piece], measured: h.over.gap, says: `only ${h.over.gap} cm over the hob`, fix: 'Hang a cooker hood there instead.' }] : []) },
  { key: 'stands-on', severity: 'warning', why: 'A sink and a hob are set in the worktop over one cabinet, which takes the bowl or the cables.',
    find: room => [...room.work?.sinks ?? [], ...room.work?.hobs ?? []].filter(q => q.on === null)
      .map(q => ({ pieces: [q.piece], says: 'no cabinet under it', fix: 'Move it over a base cabinet at least as wide.' })) },
  { key: 'one-place', severity: 'warning', why: 'A sink and a hob each need their own stretch of worktop.',
    find: room => { const set = room.pieces.filter(p => p.fixture === 'sink' || p.fixture === 'hob');
      return set.flatMap((p, i) => set.slice(i + 1).filter(q => between(p, q) < -1).map(q => ({ pieces: [p.piece, q.piece], says: 'in the same place on the worktop', fix: 'Move one of them.' }))); } },
  { key: 'empty', severity: 'warning', why: 'A cabinet is what is in it: shelves, drawers, a pull-out or a rail for what it keeps. Only the one under a sink stays empty, for the pipes.',
    find: room => { const under = new Set((room.work?.sinks ?? []).map(s => s.on));
      return cabinets(room).filter(p => p.emptyBays.length && !under.has(p.piece)).map(p => ({ pieces: [p.piece],
        says: p.emptyBays.length === p.bays ? 'nothing inside' : `nothing in bay ${list(p.emptyBays.map(String))}`,
        // An open wardrobe is one still being made, or a niche: a note. A kitchen cabinet is unfinished either way.
        ...(p.emptyShut || p.unit ? {} : { severity: 'advice' as const }), fix: 'Give it shelves, drawers or a pull-out for what it keeps.' })); } },
  { key: 'access', severity: 'warning', limit: 50, source: 'common practice', why: 'Someone has to stand in front of a cabinet to use it: about 50 cm of floor at the least, more where its doors need more.',
    find: (room, limit) => cabinets(room).flatMap((p): Found[] => {
      const has = p.inFront, out = p.comesOut, fix = 'Move it, or what stands in front of it.';
      if (p.blockedBays.length) return [{ pieces: [p.piece], measured: 0, says: `what comes out of bay ${list(p.blockedBays.map(String))} meets the piece that stands against it there`,
        fix: 'Keep rails and shelves in that bay, and what pulls out in the bays beside it.' }];
      // What meets loose furniture is the clearance pack's, which knows it by its name.
      const by = p.stopped?.by ?? p.inFrontBy, opensNothing = !!out && !out.door && !out.falls && !out.drawer;
      const loose = typeof by === 'number' && by < 0 && (p.stopped || opensNothing && has !== null && has < REACH);
      const short = (has: number, needs: number, says: string): Found[] => [{ pieces: [p.piece], measured: has, limit: needs, says, fix, ...(loose ? { toldBy: 'clearance' as const } : {}) }];
      if (p.stopped) { const { what, has } = p.stopped, needs = Math.round(p.stopped.needs);
        return short(has, needs, what === 'drawer' ? `its drawers come out ${needs} cm and have ${has}` : what === 'falls' ? `its door falls open ${needs} cm and has ${has}` : `its door comes out ${needs} cm and has ${has}`); }
      // A cabinet's own door that meets something is the swing check's.
      return has !== null && out && has < limit && out.door <= has + LINE ? short(has, limit, `only ${has} cm in front of it`) : [];
    }) },
  { key: 'passage', severity: 'advice', limit: 107, source: 'NKBA planning guideline', toldBy: 'clearance',
    why: 'Between two rows of kitchen cabinets someone works, bends and opens them: about 107 cm. To walk past anything else takes about 90.',
    find: room => { const said = accessPairs(room);
      return room.ways.narrow.filter(w => !said.has(w.pair)).map(w => ({ pieces: w.pieces, measured: w.between, limit: w.needs,
        says: `${w.between} cm ${w.across ? `to the ${w.across} in front of it` : 'between them'}, ${w.needs} cm lets a person ${w.worked ? 'work there' : 'pass'}`,
        fix: w.worked ? 'Take one of the two rows away, make it shallower, or turn the kitchen into an L.' : 'Move one of them back, or make one shallower.' })); } },
  { key: 'free-wall', severity: 'advice', why: 'Wall beside or over a kitchen row that a cabinet would fit is storage given away, and the row looks unfinished.',
    find: room => room.walls.flatMap(w => {
      const runs = floorRuns(room, w), low = lowRow(room, w);
      const beside = w.freeAtFloor.filter(g => (touches(runs, 1, g.from) || touches(runs, 0, g.to)) && !stopsShort(room, w, g, runs)).map(g => usable(room, g, w)).filter(([a, b]) => b - a >= room.narrowest.floor);
      const over = w.freeAtWallCabinets.filter(g => g.clearTo - room.hangs >= LEAST_HUNG).flatMap(g => { const [a, b] = usable(room, g, w);
        return low.map(([from, to]) => [Math.max(a, from), Math.min(b, to)] as const); }).filter(([a, b]) => b - a >= room.narrowest.wall);
      const told = (spans: readonly (readonly [number, number])[], where: string, fix: string) => spans.length
        ? [{ pieces: [], wall: w.wall, measured: r1(Math.max(...spans.map(([a, b]) => b - a))), says: `Wall ${w.wall} is free ${where} from ${list(spans.map(([a, b]) => `${r1(a)} to ${r1(b)}`))}`, fix }] : [];
      const corners = over.map(span => [span, turnsInto(room, w, span)] as const), plain = corners.filter(([, end]) => end === null).map(([span]) => span);
      return [...told(beside, 'beside the row', 'Put a cabinet there, or make the row as long as the wall.'), ...told(plain, 'over the row', 'Hang wall cabinets there, or open shelves.'),
        ...corners.flatMap(([span, end]) => end === null ? [] : told([span], 'over the row',
          `Run the wall cabinet beside it on to ${end}, so that it turns the corner; the row on the next wall stays where it ends. Only one of the two turns it.`))];
    }) },
  { key: 'left-over', severity: 'advice', why: 'A strip of wall too narrow for a cabinet collects dust: the cabinet beside it takes it, or a filler strip closes it.',
    find: room => room.walls.flatMap(w => {
      const own = new Set(onWall(room, w).filter(p => p.bays && (p.unit || p.top >= BUILT_IN)).map(p => p.piece)), at = (edges: readonly number[], s: number) => edges.some(e => Math.abs(e - s) < LINE);
      const gaps = ([[w.floorRow, w.freeAtFloor, room.narrowest.floor], [w.wallRow, w.freeAtWallCabinets, room.narrowest.wall]] as const).flatMap(([row, free, least]) => free.filter(g => {
        const mine = row.filter(q => own.has(q.piece)).flatMap(q => [q.from, q.to]), ends = [0, w.length, ...row.flatMap(q => [q.from, q.to])];
        return g.width < least && g.width > LINE && !g.facedBy && at(ends, g.from) && at(ends, g.to) && (at(mine, g.from) || at(mine, g.to));
      }));
      return gaps.filter((g, i) => gaps.findIndex(q => q.from === g.from && q.to === g.to) === i)
        .map(g => ({ pieces: [], wall: w.wall, measured: g.width, says: `Wall ${w.wall} has ${g.width} cm left over from ${g.from} to ${g.to}`, fix: 'Make the cabinet beside it that much wider, or close it with a filler strip.' }));
    }) },
  { key: 'level', severity: 'advice', why: 'Wall cabinets read as one piece when their tops are level and their sides stand over the sides of the cabinets below.',
    find: room => room.walls.flatMap(w => {
      const row = onWall(room, w).filter(p => p.unit), hung = row.filter(p => !stands(p) && !p.hood), tops = [...new Set(hung.map(p => p.top))].sort((a, b) => a - b);
      const edges = row.some(stands) ? [0, w.length, ...(w.closed ?? []).flat(), ...w.floorRow.flatMap(q => [q.from, q.to])] : [];
      const off = hung.filter(p => [p.from, p.to].some(e => { const d = Math.min(...edges.map(q => Math.abs(q - e)), Infinity); return d > LINE && d <= NEARLY; }));
      const step = tops.length ? r1(tops.at(-1)! - tops[0]!) : 0;
      return [...(step > LINE ? [{ pieces: hung.map(p => p.piece), wall: w.wall, measured: step,
        says: `tops at ${list(tops.map(String))} cm on wall ${w.wall}`, fix: 'Bring their tops to one height.' }] : []),
        ...off.map(p => ({ pieces: [p.piece], wall: w.wall, says: 'nearly in line with the cabinets below, and not quite', fix: 'Move or size it to stand over their sides.' }))];
    }) },
  { key: 'hood', severity: 'advice', why: 'A cooker hood over the hob takes the steam and the grease before the wall cabinets do.',
    find: room => { const beside = hoodsBeside(room);
      return (room.work?.hobs ?? []).filter(h => !h.over).map(h => { const hood = beside.get(h.piece);
        // The hood that hangs beside it is what the clearance pack names, with the tap that puts it over the hob.
        const fix = hood === undefined ? 'Hang a cooker hood over it, as wide as the hob.' : `Move the hood, piece ${hood}, over the middle of it.`;
        return { pieces: [h.piece], says: 'no cooker hood over it', fix, ...(hood === undefined ? {} : { toldBy: 'clearance' as const }) }; }); } },
  { key: 'dishes', severity: 'advice', limit: DISHES, source: 'NKBA planning guideline', why: 'Plates go from the sink to the dishwasher by hand: it stands within about 91 cm of it.',
    find: (room, limit) => { const sinks = room.pieces.filter(p => p.fixture === 'sink');
      return !sinks.length ? [] : room.pieces.filter(p => p.works.includes('dishes')).flatMap(p => { const far = r1(Math.min(...sinks.map(s => between(p, s))));
        return far > limit ? [{ pieces: [p.piece], measured: far, says: `${far} cm from the sink`, fix: 'Stand it beside the sink cabinet.' }] : []; }); } },
  { key: 'dishwasher-open', severity: 'advice', limit: 53, source: 'NKBA planning guideline', why: 'Someone stands at the sink beside the open dishwasher: about 53 cm.',
    find: (room, limit) => room.working.washing.flatMap(({ piece, sink, has, by }) => {
      const p = room.pieces.find(q => q.piece === piece)!, s = room.pieces.find(q => q.piece === sink)!;
      // One whose door cannot open is `access`'s, and one too far from the sink `dishes`'s.
      if (has >= limit - LINE || p.stopped || p.hidden || between(p, s) > DISHES) return [];
      const [up, end] = by === 'wall' ? ['the wall', 'wall'] : ['the cabinets there', 'corner'];
      return [{ pieces: [piece], measured: has, says: `only ${has} cm to stand beside its open door, up to ${up}`,
        fix: `Put a cabinet of ${Math.ceil(limit - has)} cm or more between it and the ${end}, or stand it on the other side of the sink.` }];
    }) },
  { key: 'beside-hob', severity: 'advice', limit: BESIDE_HOB, source: 'NKBA planning guideline: 30 cm on one side of a hob and 38 on the other; to confirm with a workshop',
    why: 'A hob needs about 30 cm of worktop on each side for its pans. A tall cabinet right beside it gets hot and greasy.',
    find: (room, limit) => room.working.hobs.flatMap(hob => shortBeside(room, hob, limit)) },
  { key: 'landing', severity: 'advice', limit: 40, source: 'NKBA planning guidelines: 38 cm beside, over or under it, or within 122 cm across from it',
    why: 'A hot tray needs about 40 cm of free worktop near the oven or microwave.',
    find: (room, limit) => room.working.hot.filter(q => q.worktop < limit - LINE).map(({ piece, what, worktop }) => ({ pieces: [piece], measured: worktop,
      says: `${worktop ? `only ${worktop} cm of` : 'no'} free worktop near the ${what} to put a hot dish on`,
      fix: `Put a base cabinet of ${limit} cm or more beside it, or keep that much worktop near it free.` })) },
  { key: 'worktop', severity: 'advice', limit: TO_SINK, source: 'Neff kitchen planning', why: 'Food is cut between the sink and the hob: about 60 cm of worktop between them.',
    find: (room, limit) => { const set = room.pieces.filter(p => p.against !== null), sinks = set.filter(p => p.fixture === 'sink');
      return set.filter(p => p.fixture === 'hob').flatMap(h => sinks.filter(s => s.against === h.against && s.side === h.side).flatMap(s => { const gap = r1(Math.max(h.from, s.from) - Math.min(h.to, s.to));
        return gap >= 0 && gap < limit ? [{ pieces: [h.piece], measured: gap, says: `only ${gap} cm of worktop to the sink`, fix: 'Leave a cabinet of worktop between them.' }] : []; })); } },
  { key: 'complete', severity: 'advice', why: 'A kitchen has somewhere to wash, to cook and to keep food cold.',
    find: room => { if (room.pieces.filter(p => p.unit && stands(p)).length < KITCHEN) return [];
      const lacks = [...(room.work?.sinks.length ? [] : ['sink']), ...(room.work?.hobs.length ? [] : ['hob']), ...(room.pieces.some(p => p.works.includes('cold')) ? [] : ['fridge'])];
      // A row with none of them, or one of them alone, is a laundry's, a pantry's or a bar's.
      return lacks.length === 1 || lacks.length && room.work?.hobs.length ? [{ pieces: [], says: `This kitchen has no ${list(lacks)}`, fix: 'Add it, or tell the person why it is left out.' }] : []; } },
];

/** The ways `access` speaks for already: a front that has no room there, or nobody can stand. Said once, as what it stops. */
export function accessPairs(room: RoomOutline): ReadonlySet<string> {
  const rule = PRACTICE_RULES.find(r => r.key === 'access')!, faults = new Set(rule.find(room, rule.limit!).flatMap(f => f.pieces));
  return new Set(room.pieces.flatMap(p => {
    const way = faults.has(p.piece) ? room.ways.ahead.get(p.id) : undefined, by = p.stopped?.by ?? p.inFrontBy;
    return way && by !== undefined && way.across === (by === 'wall' ? 'wall' : by > 0 ? 'piece' : 'thing') ? [way.pair] : [];
  }));
}

/** The hobs, by their scene ids, `beside-hob` speaks for already: a cut-out near the side of the worktop is said once, with it. */
export function hobsBeside(room: RoomOutline): ReadonlySet<number> {
  const rule = PRACTICE_RULES.find(r => r.key === 'beside-hob')!, told = new Set(rule.find(room, rule.limit!).flatMap(f => f.pieces));
  return new Set(room.pieces.filter(p => told.has(p.piece)).map(p => p.id));
}

/** Everything the rules find in a room, warnings first. */
export function practiceFindings(room: RoomOutline): PracticeFinding[] {
  const found = PRACTICE_RULES.flatMap(({ key, severity, limit, toldBy, find }) => {
    const all = { rule: key, severity, ...(limit === undefined ? {} : { limit }), ...(toldBy ? { toldBy } : {}) };
    return find(room, limit ?? 0).map((f): PracticeFinding => ({ ...all, ...f, severity: f.severity ?? severity }));
  });
  return [...found.filter(f => f.severity === 'warning'), ...found.filter(f => f.severity !== 'warning')];
}

/** One fault of several pieces, told once with all of them. */
export function toldOnce(findings: readonly PracticeFinding[]): PracticeFinding[] {
  const groups = new Map<string, PracticeFinding>();
  for (const f of findings) {
    const same = [f.rule, f.says, f.fix, f.pieces.length ? '' : f.wall].join('|'), group = groups.get(same);
    groups.set(same, group ? { ...group, pieces: [...group.pieces, ...f.pieces] } : f);
  }
  return [...groups.values()];
}
/** What is told of a room at once, the worst first: at most this many. */
const TOLD = 5;
export interface PracticeReview { readonly found: readonly PracticeFinding[]; readonly more?: number }
/** What the rules say of a room, short; with `before`, only what is new since then. Undefined when there is nothing to say. */
export function practiceReview(room: RoomOutline, before?: RoomOutline): PracticeReview | undefined {
  /** One fault in both states, whatever its pieces are numbered now and however it measures. */
  const key = (at: RoomOutline) => { const ids = new Map(at.pieces.map(p => [p.piece, p.id])); return (f: PracticeFinding) => [f.rule, f.wall ?? '', ...f.pieces.map(n => ids.get(n))].join('|'); };
  const known = new Set(before ? practiceFindings(before).map(key(before)) : []), keyed = key(room), all = toldOnce(practiceFindings(room).filter(f => !known.has(keyed(f))));
  return all.length ? { found: all.slice(0, TOLD), ...(all.length > TOLD ? { more: all.length - TOLD } : {}) } : undefined;
}
