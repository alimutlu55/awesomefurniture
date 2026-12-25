import { fitting } from '../../../design/domain/wardrobe/fittings';
import { purposeDef } from '../../../design/domain/wardrobe/purposes';
import type { BuildModel, BuiltPiece } from '../../../build/domain/build-model';
import { NEAR, SAG_LIMIT } from '../../../furniture/domain/strength/shelf-sag';
import { type LoadCheck, type LoadCheckKind } from '../../../build/domain/physics/structure';
import { thickerTop } from '../../../furniture/domain/strength/thicker-top';
import { type TopLoad, topLoadOf } from '../../../furniture/domain/strength/top-loads';
import { thickerShelves } from '../../../furniture/domain/strength/thicker-shelves';
import { topThicknessMm } from '../../../furniture/domain/wardrobe/top-values';
import { type EngineFinding, type Fix, type RulePack, type Severity, showPiece } from './engine-rules';
import { bayUnder, type SplitFor, splitFix, splitHelps, splitOnce } from './split-fix';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Engineering: whether the piece carries what is planned for it (build/domain/physics/structure.ts). A part over its limit is a
 * warning; one at more than NEAR of its limit is advice. What is kept in a piece is a design estimate (storage-load.ts),
 * so a load that depends on it never blocks manufacture. A part overloaded by what is certain does (`LoadCheck.sure`: a
 * door heavier than its hinges carry, a wall unit that with its appliance is over its hangers' rating before anything is
 * put in it): the piece fails however it is used, so the assembly gate and the drawing release hold it
 * (release-blockers.ts). The blocking rules on spans stay in the manufacturing check.
 */

interface KindWords {
  readonly what: string;
  /** `load`: what stands or sits on the piece's top. */
  readonly why: string | ((l: LoadCheck, load: TopLoad | undefined) => string);
  /** It is about the piece's top: its load is what is on that, and a thicker one is what holds it. */
  readonly top?: true;
}
const KIND: Readonly<Record<LoadCheckKind, KindWords>> = {
  'shelf-sag': { what: 'bends', why: l => (l.onShow ? 'A shelf on show should not sag more than 1/' + Math.round(1 / SAG_LIMIT.onShow) : 'A shelf behind doors should not sag more than 1/' + Math.round(1 / SAG_LIMIT.hidden))
    + ' of its span after years under what is kept on it (beam on two supports, the board\'s stiffness and creep, what the space over it holds).' },
  'top-sag': { what: 'bends', top: true, why: (_l, load) => 'A top should not bend more than 1/' + Math.round(1 / (load?.sagLimit ?? 1))
    + ' of its span under what is on it (beam on two supports, the board\'s stiffness, and its creep under what stays).' },
  'top-strength': { what: 'must hold', top: true, why: (_l, load) => 'Someone sitting down hard comes down with about ' + (load?.lands ?? 1)
    + ' times their weight, 110 kg for the heaviest person seating at home is made for (EN 12520). A seat bent past the strength of its board breaks.' },
  'rail-span': { what: 'spans', why: 'A hanging rail longer than its rated span bows under clothes without a centre support; under coats the span is shorter.' },
  'rail-load': { what: 'carries', why: 'A hanging rail carries at most what its maker rates it for.' },
  'lift-load': { what: 'lifts', why: 'A pull-down rail lifts at most its rated load; heavier clothes make it drop or stick.' },
  'runner-load': { what: 'carries', why: 'Drawer runners are rated for a load per pair, the box and its front included.' },
  'pullout-load': { what: 'carries', why: 'A pull-out frame is rated for what its baskets hold together; over that its slides wear and it drops out of line.' },
  'hinge-load': { what: 'weighs', why: 'Each hinge carries part of a door\'s weight; a door heavier than its hinges are rated for drops out of line.' },
  'flap-load': { what: 'weighs', why: 'A lift-up front is held open by its lift fitting pair; one heavier than it lifts drops or will not stay up.' },
  'support-load': { what: 'puts on each support', why: 'A shelf\'s supports share its weight and what stands on it; each carries at most its rating.' },
  'hanger-load': { what: 'hangs', why: 'A wall unit hangs on its hangers with everything kept in it and on its top; a pair carries at most its rating on the wall rail.' },
  'leg-load': { what: 'puts on each leg', why: 'The legs share the piece\'s weight, what is kept in it and what is on its top; each carries at most its rating.' },
  'tip-over': { what: 'turns over at', why: 'With every drawer and door open, the drawers full and a child\'s weight on an open drawer, the piece would '
    + 'turn over its front edge if it stood free. It stands only as long as it is fixed to the wall.' },
};

const round = (v: number, unit: LoadCheck['unit']) => unit === 'mm' && v < 50 ? Math.round(v * 10) / 10 : Math.round(v);
/** A share of the limit as a whole percentage that never reads 100% when the limit is passed. */
export const percentOf = (utilisation: number) => utilisation > 1 ? Math.max(101, Math.round(utilisation * 100)) : Math.round(utilisation * 100);
/** Kinds whose measure is not the load itself, so the load is said too ("spans 1204 mm with 12 kg"). */
const SAYS_LOAD: ReadonlySet<LoadCheckKind> = new Set(['shelf-sag', 'top-sag', 'rail-span', 'support-load', 'leg-load']);

/** What a check is about, after the piece's mark: a board, a fitting in its bay, or nothing more (the piece itself). */
function subject(p: BuiltPiece, l: LoadCheck): string {
  if (l.board !== undefined) return ' ' + (p.make.boards[l.board]?.name ?? 'Board');
  if (l.bay === undefined) return '';
  const c = p.contents.find(q => q.bay === l.bay && q.item === l.item);
  return ' ' + (c ? (fitting(c.fitting)?.name ?? c.fitting) + ' in bay ' + (c.bay + 1) : 'Fitting');
}

/** What a check's load is: the contents of the fitting it is about, or everything standing on the board it is about. */
const loadOf = (p: BuiltPiece, l: LoadCheck) => l.board === undefined && l.bay === undefined ? [] : p.contents.filter(c => l.board === undefined
  ? c.bay === l.bay && c.item === l.item : c.carried.kind === 'boards' && c.carried.shares.some(s => s.board === l.board));

/** Whether a thicker board holds the shelves of a bay, worked out once for all the shelves found in it. */
type Thicker = (p: BuiltPiece, bay: number) => boolean;
const thickerOnce = (studioCtx: StudioContext): Thicker => {
  const known = new Map<string, boolean>();
  return (p, bay) => {
    const at = p.piece.id + ':' + bay;
    if (!known.has(at)) known.set(at, thickerShelves(studioCtx, p.piece.design, bay) !== null);
    return known.get(at)!;
  };
};

/** The thinnest top that holds what is on a piece's, millimetres; none where no top offered here does. */
const thickerTopMm = (studioCtx: StudioContext, { piece }: BuiltPiece): number | undefined => {
  const next = thickerTop(studioCtx, piece.design, piece.y);
  return next ? topThicknessMm(studioCtx, next) : undefined;
};

function fixesFor(studioCtx: StudioContext, p: BuiltPiece, l: LoadCheck, thicker: Thicker, splitFor: SplitFor, topMm: number | undefined): { readonly fixes: readonly Fix[]; readonly why?: string } {
  const bay = l.bay ?? bayUnder(studioCtx, p, l.board === undefined ? undefined : p.make.boards[l.board]);
  // A bay an appliance stands in is as wide as the appliance: it is not split.
  const split = splitHelps(l.kind) && !loadOf(p, l).some(c => c.fixed) ? splitFix(splitFor, p, bay, l.kind) : { fixes: [] };
  // A thicker board first: what a workshop does before it puts in an upright, and it changes nothing of the layout.
  const boards: Fix[] = l.kind === 'shelf-sag' && bay >= 0 && thicker(p, bay) ? [{ label: 'Thicker shelves', action: { kind: 'thicker-shelves', piece: p.piece.id, bay } }] : [];
  const top: Fix[] = topMm === undefined ? [] : [{ label: 'Thicker top', action: { kind: 'thicker-top', piece: p.piece.id, thicknessMm: topMm } }];
  const fixes = [...top, ...boards, ...split.fixes];
  return { ...(!fixes.length && split.why ? { why: split.why } : {}), fixes: [...fixes, showPiece(p.piece.id)] };
}

/** One finding for a piece's top: whether it breaks, where it does; else what it is nearest to its limit in. */
function oneOfTop(loads: readonly LoadCheck[]): readonly LoadCheck[] {
  const tops = loads.filter(l => KIND[l.kind].top), said = tops.find(l => l.kind === 'top-strength' && l.utilisation > 1)
    ?? tops.reduce<LoadCheck | undefined>((most, l) => l.utilisation > (most?.utilisation ?? 0) ? l : most, undefined);
  return loads.filter(l => !KIND[l.kind].top || l === said);
}

function finding(studioCtx: StudioContext, p: BuiltPiece, l: LoadCheck, thicker: Thicker, splitFor: SplitFor): EngineFinding | null {
  // A piece fixed to the wall that would tip standing free is told so (its fixing is what holds it), never warned of.
  // Over its limit by what is certain alone, it blocks. A door's hinges are counted to carry it (hinge-rules.ts
  // hingesCarrying), so a door near their rating is as designed, not advice.
  const severity: Severity | null = l.kind === 'tip-over' && l.wallFixed ? (l.utilisation > 1 ? 'advice' : null)
    : (l.sure ?? 0) > 1 ? 'blocking' : l.utilisation > 1 ? 'warning' : l.utilisation > NEAR && l.kind !== 'hinge-load' ? 'advice' : null;
  if (!severity) return null;
  const k = KIND[l.kind], load = topLoadOf(studioCtx, p.piece.design, p.piece.y), topMm = k.top && thickerTopMm(studioCtx, p), what = subject(p, l), unit = l.unit, held = SAYS_LOAD.has(l.kind) ? ' with ' + Math.round(l.kg) + ' kg' : '';
  const of = k.top ? load?.says : [...new Set(loadOf(p, l).map(c => c.fixed ? fitting(c.fitting)?.name : purposeDef(c.purpose)?.label).filter(Boolean))].join(', ');
  const { fixes, why } = fixesFor(studioCtx, p, l, thicker, splitFor, topMm || undefined);
  return {
    id: 'engineering:' + l.kind + ':' + p.piece.mark + ':' + (l.board ?? (l.bay === undefined ? 'piece' : l.bay + '.' + l.item)), pack: 'engineering', severity,
    title: l.kind === 'tip-over' ? p.piece.mark + ' must be fixed to the wall: standing free it tips with its drawers open'
        + (l.wallFixed ? '' : ', and nothing fixes it') + ' (' + percentOf(l.utilisation) + '% of what holds it down)'
      : p.piece.mark + what + ' ' + k.what + ' ' + round(l.measured, unit) + ' ' + unit + held + (of ? ' (' + of + ')' : '')
        + ', ' + percentOf(l.utilisation) + '% of its limit',
    why: (typeof k.why === 'string' ? k.why : k.why(l, load)) + (k.top && !topMm ? ' No thicker top holds it here without an upright under it.' : '') + (why ? ` ${why}.` : ''), piece: p.piece.id, mark: p.piece.mark, board: l.board,
    measured: { value: round(l.measured, unit), unit }, limit: { value: round(l.limit, unit), unit }, fixes,
  };
}

export const engineeringPack: RulePack = {
  key: 'engineering',
  label: 'Engineering',
  evaluate: (model: BuildModel, studioCtx: StudioContext) => {
    const thicker = thickerOnce(studioCtx), splitFor = splitOnce(studioCtx, model);
    return model.pieces.flatMap(p => oneOfTop(p.loads).flatMap(l => finding(studioCtx, p, l, thicker, splitFor) ?? []));
  },
};
