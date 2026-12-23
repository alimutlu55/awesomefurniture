import type { Vec3 } from '../../basics/domain/geometry/vec3';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import type { AssemblyStage } from '../../catalogue/domain/hardware/hardware-types';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { SLIDING_LIMITS, slides, slidingHeights, slidingLeaves, slidingSetup, slidingSpan, trackGrooves } from '../../furniture/domain/wardrobe/sliding-doors';
import type { SlidingLeaf, SlidingSetup, TrackGrooveCut } from '../../furniture/domain/wardrobe/sliding-doors';
import type { DrawerPose } from './drawer-film';
import { leafBoards, slidingTravelLimits } from './make-sliding';

import type { StudioContext } from '../../catalogue/domain/studio-context';
const STAGE_TIME = {
  'sliding-tracks': 7, 'sliding-leaves': 5, 'sliding-hang': 6, 'sliding-adjust': 3, 'sliding-test': 6,
} as const;
export type SlidingStage = keyof typeof STAGE_TIME;
export const isSlidingStage = (stage: AssemblyStage): stage is SlidingStage => Object.hasOwn(STAGE_TIME, stage);

interface AssemblyLeaf extends SlidingLeaf {
  readonly boards: readonly number[];
  /** Allowed travel while other leaves on its lane are closed. */
  readonly limits: readonly [number, number];
}

export interface SlidingAssembly {
  readonly setup: SlidingSetup;
  readonly leaves: readonly AssemblyLeaf[];
  readonly cuts: readonly TrackGrooveCut[];
  readonly opening: ReturnType<typeof slidingHeights>;
  readonly width: number;
  readonly depth: number;
}

export function slidingAssembly(studioCtx: StudioContext, design: EditorDesign, boards: readonly Board[]): SlidingAssembly | undefined {
  if (!slides(design)) return;
  const setup = slidingSetup(studioCtx, design), leaves = slidingLeaves(studioCtx, design), span = slidingSpan(studioCtx, design);
  return { setup, cuts: trackGrooves(studioCtx, design), opening: slidingHeights(studioCtx, design, setup), width: design.w, depth: design.d,
    leaves: leaves.map((leaf, i) => ({ ...leaf, boards: leafBoards(boards, leaf), limits: slidingTravelLimits(leaves, i, span.x0, span.x1) })),
  };
}

export function slidingDuration(assembly: SlidingAssembly | undefined, stage: AssemblyStage): number | undefined {
  if (!assembly || !isSlidingStage(stage)) return;
  return STAGE_TIME[stage] * (stage === 'sliding-tracks' ? 1 : assembly.leaves.length);
}

const unit = (p: number) => Math.min(1, Math.max(0, p));
const ease = (p: number) => { const t = unit(p); return t * t * (3 - 2 * t); };
const segment = (p: number, a: number, b: number) => ease((p - a) / (b - a));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

export interface SlidingLeafPose {
  readonly pose: DrawerPose;
  readonly infill: readonly number[];
  readonly profiles: number;
  readonly gear: number;
  /** 0 retracted, 1 engaged in the guide. */
  readonly engagement: number;
  readonly adjustment: number;
  readonly shift: number;
}
export interface SlidingFilm {
  readonly rails: readonly number[];
  readonly leaves: readonly SlidingLeafPose[];
}

/** Time is evaluated independently in each leaf's turn, rearmost lane first. All parts share a rigid pose once built. */
export function slidingFilm(assembly: SlidingAssembly, stage: AssemblyStage, progress: number, floor = 0): SlidingFilm {
  const chapters = Object.keys(STAGE_TIME);
  const current = chapters.indexOf(stage);
  const phase = (key: SlidingStage) => {
    const n = chapters.indexOf(key);
    return current === n ? unit(progress) : current > n ? 1 : 0;
  };
  const n = assembly.leaves.length;
  const inOrder = [...assembly.leaves].sort((a, b) => b.track - a.track || a.index - b.index);
  const plumb = phase('sliding-adjust'), travel = phase('sliding-test');
  return {
    rails: assembly.cuts.map(cut => cut.at === 'head' ? segment(phase('sliding-tracks'), 0, .45) : segment(phase('sliding-tracks'), .48, .96)),
    leaves: assembly.leaves.map((leaf, i) => {
      const prep = unit(phase('sliding-leaves') * n - i);
      const mount = unit(phase('sliding-hang') * n - inOrder.indexOf(leaf));
      const test = unit(travel * n - i);
      const [left, right] = leaf.limits;
      const shift = left * (segment(test, 0, .27) - segment(test, .34, .68)) + right * (segment(test, .34, .68) - segment(test, .75, .99));
      const cx = (leaf.x0 + leaf.x1) / 2, h = leaf.y1 - leaf.y0;
      const ref: Vec3 = [cx, leaf.y1, leaf.z];
      const benchX = cx + (i - (n - 1) / 2) * (SLIDING_LIMITS.overlap + 10);
      const benchTop = assembly.depth + h + 38;
      const turn = segment(mount, 0, .34), lift = segment(mount, 0, .46);
      const reach = segment(mount, .27, .61), square = segment(mount, .61, .87), lower = segment(mount, .88, 1);
      const tilt = lerp(Math.PI / 2, -.12, turn) * (1 - square);
      const raised = assembly.setup.system.leafTop * .75;
      const at: Vec3 = [
        lerp(benchX, cx, reach) + shift,
        Math.max(lerp(floor + leaf.depth / 2 + .4, leaf.y1 + raised, lift), floor + h * Math.cos(tilt) + leaf.depth / 2) - raised * lower,
        lerp(benchTop, leaf.z, reach),
      ];
      return {
        pose: { angle: tilt, ref, at },
        infill: leaf.boards.map((_, j) => segment(prep, .16 + j / leaf.boards.length * .48, .16 + (j + 1) / leaf.boards.length * .48)),
        profiles: prep, gear: segment(prep, .72, 1), engagement: segment(mount, .61, 1),
        adjustment: unit(plumb * n - i), shift,
      };
    }),
  };
}
