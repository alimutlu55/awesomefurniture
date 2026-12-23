/**
 * Hinges: which concealed hinge a door leaf hangs on, and where along its edge the hinges go. What the hinges are, the
 * rules that pick a role and how many a leaf takes are in hinge-rules.ts.
 */
import type { HingeKind } from '../../../design/domain/wardrobe/front-settings';
import { HINGE_ENTRY } from '../../../catalogue/domain/hardware/hinges-hardware';
import { wallStopsSquare } from './door-room';
import { HINGE_KINDS, DEFAULT_HINGE, findHinge, hinge, thickDoorFromMm, HINGE_RULES, EDGE_INSET_CM, hingesFor, MIN_HINGE_GAP, MIN_INSET_CM } from './hinge-rules';
import type { SideRoom, HingeDef, HingeLeaf, HingeDesign } from './hinge-rules';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

export const STOP_90 = '90° opening stop';

/** Whether a door whose hinge edge stands at `edgeX` can hang from an upright `thick` centimetres thick with its face at
 * `face`: a concealed hinge's plate is screwed to that face and its arm cranks out to the cup in the door, so the edge
 * stands over the upright (overlay) or beside its face (inset), never farther than the upright's thickness and the 2 cm
 * the arm adjusts by. A door with no upright within reach has nothing to hang from (make/front-mechanism.ts). */
export const hingeReaches = (edgeX: number, face: number, thick: number) => Math.abs(face - edgeX) <= thick + 2;

/**
 * The hinge role a door leaf takes: the kind set for it if it is a platform role; else the first matching rule in
 * `HINGE_RULES`. `leaf.bay` is a wardrobe door's bay.
 */
export function hingeFor(studioCtx: StudioContext, leaf: HingeLeaf, design: HingeDesign, glass: boolean, room?: SideRoom): HingeKind {
  if (leaf.hingeKind && HINGE_KINDS.includes(leaf.hingeKind as HingeKind)) return leaf.hingeKind as HingeKind;
  return HINGE_RULES.find(rule => rule.applies(leaf, design, glass, room, studioCtx))?.role ?? DEFAULT_HINGE;
}

/**
 * The hinge definition a door leaf hangs on: the leaf's own `hingeKind` if set, else the piece's chosen hinge for the
 * role `hingeFor` picks (`design.fronts.hinges[role]`), else that role's platform hinge. Its `angle` is how far the leaf
 * opens where it stands: square where a stop is set (`stop90`) or a wall beside the piece asks for one (`wallStopsSquare`).
 */
export function resolveHinge(
  studioCtx: StudioContext,
  leaf: HingeLeaf,
  design: HingeDesign,
  glass: boolean, room?: SideRoom,
): HingeDef {
  const role = hingeFor(studioCtx, leaf, design, glass, room);
  const base = findHinge(studioCtx, leaf.hingeKind) ?? hinge(studioCtx, design.fronts?.hinges?.[role] ?? role);
  // Keep the original cup, plate, load and cranking. Only the installed travel changes.
  const stopped = typeof leaf.leaf === 'string' && design.fronts?.leaves?.[leaf.leaf]?.stop90;
  if (base.angle <= 90 || !stopped && !(room && wallStopsSquare(studioCtx, design, leaf, base.angle, room))) return base;
  return { ...base, angle: 90, name: base.name + ' + ' + STOP_90, size: base.size + ' + ' + STOP_90 };
}

/**
 * The hinges a leaf may hang on as its thickness changes, for the range a piece's fronts may take: the hinge it takes on
 * a thinner door (`thin`) and, where the thick-door rule may reach it, the piece's thick-door hinge (`thick`). A leaf
 * with its own hinge, beside a blind corner or of glass keeps one hinge whatever its thickness.
 */
export function hingesByThickness(studioCtx: StudioContext, leaf: HingeLeaf, design: HingeDesign, glass: boolean, room?: SideRoom): { thin: HingeDef; thick?: HingeDef } {
  const explicit = leaf.hingeKind ? findHinge(studioCtx, leaf.hingeKind) : undefined;
  if (explicit) return { thin: explicit };
  const thickAt = HINGE_RULES.findIndex(rule => rule.role === 'thick');
  const at = HINGE_RULES.findIndex((rule, index) => index !== thickAt && rule.applies(leaf, design, glass, room, studioCtx));
  const rule = HINGE_RULES[at] ?? HINGE_RULES.at(-1)!, thin = hinge(studioCtx, design.fronts?.hinges?.[rule.role] ?? rule.role);
  if (at < thickAt || thickDoorFromMm(studioCtx, design) === undefined) return { thin };
  return { thin, thick: hinge(studioCtx, design.fronts?.hinges?.thick ?? 'thick') };
}

/** Hinge centres along a door `length` cm tall: 10 cm from each end and evenly between. `count` hinges where the door's
 * weight asks for more than its height does (`hingesCarrying`), else as many as its height takes. On an edge too short
 * for that the end hinges move out, as far as the hinge's least inset, so they stay MIN_HINGE_GAP apart. */
export function hingeStations(length: number, count?: number): number[] {
  const n = Math.max(2, count ?? hingesFor(Math.round(length * 10)));
  const inset = Math.min(EDGE_INSET_CM, Math.max(MIN_INSET_CM, (length - (n - 1) * MIN_HINGE_GAP) / 2));
  return Array.from({ length: n }, (_, k) => inset + (length - 2 * inset) * k / (n - 1));
}

/** How far a hinge's plate and arm stay from anything that pulls out past them, centimetres. */
export const HINGE_PULLOUT_CLEAR = (HINGE_ENTRY.rules.clearanceMm.pullout ?? 30) / 10;
/** Moved hinges still span at least this share of the usual distance between the outer two. */
const MIN_SPREAD = .5;

/**
 * Hinge centres along a door `length` cm tall, each clear of the spans in `blocked` (centimetres up from the door's lower
 * end) that something slides past on the hinge side: a drawer behind the door, its box and runners. The hinge plate and
 * arm stand in the cabinet's front corner, so a drawer there would hit them; a flat-pack wardrobe moves its drawers up
 * a hole for hinged doors, and a made wardrobe moves the hinge instead. A hinge in a span goes to the nearest place
 * outside it (HINGE_PULLOUT_CLEAR above or below): the outer two as near their usual places as they can be, the rest evenly
 * between, none nearer an end than the hinge's least inset or nearer another hinge than MIN_HINGE_GAP. Where there is no
 * such place, or the free stretches are too short to spread the hinges (MIN_SPREAD), they stay where hingeStations has
 * them and the clash is reported (`hingeClashes`, the hinge-drawer rule) so the drawers move instead.
 */
export function hingeStationsClear(length: number, blocked: readonly (readonly [number, number])[], count?: number): number[] {
  const even = hingeStations(length, count), spans = blocked.map(([a, b]) => [a - HINGE_PULLOUT_CLEAR, b + HINGE_PULLOUT_CLEAR] as const);
  if (!hingeClashes(even, blocked).length) return even;
  const lo = Math.min(MIN_INSET_CM, length / 2), hi = Math.max(length - MIN_INSET_CM, length / 2);
  const free = (y: number) => y >= lo - 1e-9 && y <= hi + 1e-9 && !spans.some(([a, b]) => y > a + 1e-9 && y < b - 1e-9);
  const edges = [lo, hi, ...spans.flatMap(([a, b]) => [a, b])].filter(free);
  const nearest = (y: number, ok: (y: number) => boolean = () => true) =>
    [y, ...edges].filter(v => free(v) && ok(v)).sort((p, q) => Math.abs(p - y) - Math.abs(q - y))[0];
  // The outer hinges as near their usual places as they can be, the others evenly between them, each then moved out of
  // what it would block.
  const first = nearest(even[0]!) ?? even[0]!, last = nearest(even.at(-1)!) ?? even.at(-1)!, n = even.length;
  const placed: number[] = [];
  for (let k = 0; k < n; k++) {
    const want = n === 1 ? first : first + (last - first) * k / (n - 1);
    placed.push(nearest(want, y => placed.every(p => Math.abs(p - y) >= MIN_HINGE_GAP - 1e-9)) ?? want);
  }
  // Hinges crowded into a short free stretch no longer hold the door square: they stay where they were and the clash is
  // reported, so the drawers move instead.
  if (Math.max(...placed) - Math.min(...placed) < (even.at(-1)! - even[0]!) * MIN_SPREAD) return even;
  // Drilled to the whole millimetre.
  return placed.map(y => Math.round(y * 10) / 10).sort((p, q) => p - q);
}

/** The hinge centres among `stations` that still sit in a blocked span (see hingeStationsClear). */
export const hingeClashes = (stations: readonly number[], blocked: readonly (readonly [number, number])[]) =>
  stations.filter(y => blocked.some(([a, b]) => y > a - HINGE_PULLOUT_CLEAR + 1e-9 && y < b + HINGE_PULLOUT_CLEAR - 1e-9));

/**
 * Deterministic System 32 hinge-station staggering shared by Editor 3D and Make:
 * takes `hingeStationsClear(edgeTop - base, blocked)` and steps each station by whole `pitch`
 * increments when `isClear(worldY)` fails, never stepping back into a drawer or shelf span and
 * keeping this door's own hinges at least `2 * pitch` apart. Each station takes its first clear step;
 * when that leaves a later one nowhere clear (a short door whose plates meet another door's on the
 * same upright), the earlier stations try their other steps too. A station with no whole step clear takes a quarter one.
 * Returns world-Y stations (cm).
 */
export function staggerHingeStations(
  base: number,
  edgeTop: number,
  blocked: readonly (readonly [number, number])[],
  pitch: number,
  isClear: (worldY: number) => boolean,
  count?: number,
): number[] {
  const steps = [0, pitch, -pitch, 2 * pitch, -2 * pitch, 3 * pitch, -3 * pitch];
  // Between whole steps, for a hinge that has no whole one clear: a gap between two drawers is often shorter than a step.
  const parts = [1, -1, 2, -2, 3, -3].map(k => k * pitch / 4);
  const stations = hingeStationsClear(edgeTop - base, blocked, count), seen = new Map<number, boolean>();
  const clear = (y: number) => { const k = Math.round(y * 1000); if (!seen.has(k)) seen.set(k, isClear(base + y)); return seen.get(k)!; };
  // Each station's steps that are clear, those off every drawer and shelf span first.
  const options = stations.map(s => {
    const off = (d: number) => clear(s + d) && !hingeClashes([s + d], blocked).length;
    const open = steps.some(off) ? steps.filter(d => clear(s + d)) : [...parts.filter(off), ...steps.filter(d => clear(s + d))];
    return [...open.filter(d => !hingeClashes([s + d], blocked).length), ...open.filter(d => hingeClashes([s + d], blocked).length)].map(d => s + d);
  });
  const hung: number[] = [];
  let tries = 0;
  const place = (i: number): boolean => {
    if (i === stations.length) return true;
    for (const y of options[i]!) {
      if (++tries > 5000) return false;
      if (!hung.every(q => Math.abs(q - y) >= 2 * pitch)) continue;
      hung.push(y);
      if (place(i + 1)) return true;
      hung.pop();
    }
    return false;
  };
  if (place(0)) return hung.map(y => base + y);
  // Nowhere clear for every hinge: each takes its first clear step, or stays, and the clash is reported.
  const kept: number[] = [];
  return stations.map(s => {
    const ok = (dy: number) => clear(s + dy) && kept.every(q => Math.abs(q - (s + dy)) >= 2 * pitch);
    const dy = [...steps, ...parts].find(d => ok(d) && !hingeClashes([s + d], blocked).length) ?? steps.find(ok) ?? 0;
    kept.push(s + dy);
    return base + s + dy;
  });
}
