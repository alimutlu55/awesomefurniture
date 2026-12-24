import type { Fitting } from '../../furniture/domain/boards/joinery';
import type { Hole } from '../../catalogue/domain/hardware/placed-hardware';
import { drawerBoxMakingOf, isBoxStage, type BoxStepWords, type DrawerBoxMaking } from '../../catalogue/domain/construction/drawer-box-methods';
import { assemblyStageSpec, fittingTools, type PlacedKind } from '../../catalogue/domain/hardware/hardware-registry';
import { runnerGeometry } from '../../catalogue/domain/hardware/piece-runner';
import { isRunnerStage, mountingOf, type RunnerInstructions } from '../../catalogue/domain/hardware/runner-geometry';
import { TOOL_ORDER, type ToolKey } from '../../catalogue/domain/hardware/tools';
import { BOTTOM_SEATS, type BottomScrews } from '../../catalogue/domain/make/drawer-bottom';
import { drawerBoxMethod } from '../../furniture/domain/boards/drawer-box-corners';
import type { MakePart, MakePiece } from './make-parts';
import type { Stage } from './make-sequence';

/**
 * What a flat-pack manual puts beside each step besides the picture: the tools, the hardware a drawer takes (once, with
 * how many drawers), which parts are handed, where the runners go and what not to do. Plain data from the piece; the
 * Studio and the PDF write it out.
 */

/** A count of one kind of hardware. */
export interface Count { readonly kind: PlacedKind; readonly size?: string; readonly item?: string; readonly qty: number }
/** The hardware one drawer takes in a step, and how many drawers take the same. */
export interface DrawerKit { readonly drawers: number; readonly each: readonly Count[] }
/** Where a runner goes on an upright: its part, the face it is on, how high and how far back its holes are (its peg's, where
 * it has one). Mm. */
export interface RunnerPlace { readonly part: number; readonly face: 'left' | 'right'; readonly up: number; readonly screws: readonly number[]; readonly peg?: number }
export interface StepNotes {
  readonly tools: readonly ToolKey[];
  /** Drawer chapters: the kit per drawer (several when the drawers are not all alike). */
  readonly kits: readonly DrawerKit[];
  readonly runners: readonly RunnerPlace[];
  readonly avoid: readonly string[];
}

/** How its drawers' runners are put on, with the numbers of the runner it has. */
export function runnerInstructions(piece: MakePiece): RunnerInstructions {
  const runner = runnerGeometry(piece.runner);
  return mountingOf(runner).instructions(runner);
}

/** How its drawers' boxes are built, and what each of their steps says. */
export const boxMaking = (piece: Pick<MakePiece, 'piece'>): DrawerBoxMaking => drawerBoxMakingOf(drawerBoxMethod(piece.piece.design));

/** The back's step, with the bottom screwed to it where its runner has it so (drawer-bottom.ts). */
const withBottomScrews = (step: BoxStepWords, screws: BottomScrews | undefined): BoxStepWords => screws
  ? { summary: `${step.summary} ${screws.words.summary}`, bench: `${step.bench} ${screws.words.bench}`, caption: `${step.caption.replace(/\.$/, '')} · ${screws.words.caption}`, avoid: step.avoid } : step;

/** What a drawer's step says where how its box is built or what it runs on decides it; undefined for any other step, and
 * where the piece has no drawers (a pull-out frame's runners are its own). */
export function drawerStepWords(piece: MakePiece, stage: Stage): BoxStepWords | undefined {
  if (!piece.drawers.length) return undefined;
  if (stage === 'drawer-back') return withBottomScrews(boxMaking(piece).steps[stage], BOTTOM_SEATS[mountingOf(runnerGeometry(piece.runner)).bottomSeat].screws);
  return isBoxStage(stage) ? boxMaking(piece).steps[stage] : isRunnerStage(stage) ? runnerInstructions(piece).steps[stage] : undefined;
}

/** The holes of a runner pair in one of its uprights: at the runner's height, bored in from the drawer's side of it. */
function holesOnPost(piece: MakePiece, pair: Fitting, post: number): Hole[] {
  const side = piece.boards[pair.runner!.moving[0]!]!, b = piece.boards[post]!, sign = b.x1 <= side.x0 + .01 ? -1 : 1;
  return piece.holes.filter(h => h.kind === 'runner' && h.axis === 0 && h.board === post && h.sign === sign && Math.abs(h.at[1] - pair.at[1]) < .01);
}
/** The runner a runner screw holds. */
function runnerOfScrew(piece: MakePiece, item: number): number {
  return piece.fittings.findIndex(r => r.runner?.fixed.some(post => holesOnPost(piece, r, post).some(h => h.of === item)));
}
/** The drawer (its place in `piece.drawers`) a fitting belongs to, or -1. */
function drawerOfFitting(piece: MakePiece, item: number): number {
  const f = piece.fittings[item]!, drawers = piece.drawers ?? [];
  const own = (k: number) => { const d = drawers[k]!; return [d.front, d.back, d.bottom, ...d.sides]; };
  const runner = f.purpose === 'runner-mount' ? piece.fittings[runnerOfScrew(piece, item)] : f;
  return runner ? drawers.findIndex((_, k) => (runner.runner?.moving ?? runner.boards).some(b => own(k).includes(b))) : -1;
}

/** The step's hardware a drawer at a time: drawers taking the same kit are counted together. */
export function drawerKits(piece: MakePiece, step: number): DrawerKit[] {
  const items = piece.steps[step]?.items ?? [], per = new Map<number, Map<string, Count>>();
  for (const i of items) {
    const k = drawerOfFitting(piece, i);
    if (k < 0) continue;
    const f = piece.fittings[i]!, key = [f.kind, f.size ?? '', f.item ?? ''].join('|'), kit = per.get(k) ?? new Map<string, Count>(), had = kit.get(key);
    kit.set(key, { kind: f.kind, ...(f.size ? { size: f.size } : {}), ...(f.item ? { item: f.item } : {}), qty: (had?.qty ?? 0) + 1 });
    per.set(k, kit);
  }
  const kits: { key: string; each: Count[]; drawers: number }[] = [];
  for (const kit of per.values()) {
    const each = [...kit.values()], key = JSON.stringify(each);
    const same = kits.find(x => x.key === key);
    if (same) same.drawers++; else kits.push({ key, each, drawers: 1 });
  }
  return kits.map(({ each, drawers }) => ({ drawers, each }));
}

/** Where each runner of the step goes on its upright: part number, face, height of its holes from the upright's lower
 * end, the screw holes and the peg's, if it has one, back from its front edge. Millimetres, rounded. */
export function runnerPlaces(piece: MakePiece, step: number): RunnerPlace[] {
  const items = new Set(piece.steps[step]?.items ?? []), out: RunnerPlace[] = [];
  piece.fittings.forEach((r, index) => {
    if (!r.runner || !items.has(index)) return;
    for (const post of r.runner.fixed) {
      const b = piece.boards[post]!, holes = holesOnPost(piece, r, post), first = holes[0];
      if (!first) continue;
      const back = (h: Hole) => Math.round((b.z1 - h.at[2]) * 10), peg = holes.find(h => h.of === index);
      const screws = holes.filter(h => h.of !== undefined && piece.fittings[h.of]?.purpose === 'runner-mount').map(back).sort((p, q) => p - q);
      const part = piece.parts.find(p => p.ids.includes(post))?.n ?? 0;
      out.push({ part, face: first.sign > 0 ? 'left' : 'right', up: Math.round((first.at[1] - b.y0) * 10), screws, ...peg ? { peg: back(peg) } : {} });
    }
  });
  return out.filter((p, i) => out.findIndex(q => q.part === p.part && q.face === p.face && q.up === p.up) === i).sort((p, q) => p.part - q.part || p.up - q.up);
}

/** A part as one side of a drawer: 'left' or 'right' when every board of it is that side of its box, 'both' when it is
 * cut for either, null for any other part. */
export function drawerHand(piece: MakePiece, part: MakePart): 'left' | 'right' | 'both' | null {
  const hands = part.ids.map(id => (piece.drawers ?? []).find(d => d.sides.includes(id))).map((d, k) => d ? (d.sides[0] === part.ids[k] ? 'left' : 'right') : null);
  if (hands.some(h => h === null)) return null;
  return hands.every(h => h === hands[0]) ? hands[0]! : 'both';
}

/** The notes of step `k`: tools (the drill when it drills its own holes), drawer kits, runner places, what not to do. */
export function stepNotes(piece: MakePiece, k: number): StepNotes {
  const step = piece.steps[k]!, items = new Set(step.items), tools = new Set<ToolKey>();
  const drills = piece.holes.some(h => h.of !== undefined ? items.has(h.of) : step.boards.includes(h.board));
  if (drills) tools.add('drill');
  for (const i of step.items) for (const t of fittingTools(piece.fittings[i]!.kind, piece.fittings[i]!.size).tools) tools.add(t);
  return {
    tools: TOOL_ORDER.filter(t => tools.has(t)),
    kits: drawerKits(piece, k),
    runners: step.stage === 'drawer-runners' ? runnerPlaces(piece, k) : [],
    avoid: drawerStepWords(piece, step.stage)?.avoid ?? assemblyStageSpec(step.stage)?.avoid ?? [],
  };
}
