import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
import { BACK } from '../../domain/construction/back-methods';
import { DRAWER_BOX } from '../../domain/construction/drawer-box-methods';
import { parameter } from '../../domain/construction/parameters';
import { furnitureModule } from '../../domain/furniture/furniture';
import { offeredRunners, runnerProduct } from '../../domain/hardware/piece-runner';
import { hasDrawers } from '../../domain/make/board-values';
import { drawerBoxMethod } from '../../domain/make/drawer-box-corners';
import { boxesOwnBoard } from '../../domain/make/drawer-stock';
import { boxesCarried, usualBoxes } from '../../domain/make/runner-boxes';
import { moveToRunner } from '../../domain/make/runner-fit';
import { edgeTapeOf } from '../../domain/make/stock-sheet';
import { hasBack, hingedDoors } from '../../domain/quality/piece-making';
import type { QualityLevel } from '../../domain/quality/quality-levels';
import { backFaceOf } from '../../domain/wardrobe/carcass';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { findHinge, HINGE_RULES, type HingeRole } from '../../domain/wardrobe/hinges';
import { shortHangers } from '../../domain/wardrobe/interior-values';
import { createMethodChoices } from '../commands/method-commands';

/** One of the five things a level says, put on a piece: the piece with it (the same piece where it has it, or has nothing it
 * concerns), and what the piece could not take, said for a person. */
export interface PartPut { readonly design: EditorDesign; readonly kept?: string | undefined }
export type LevelPartKey = 'back' | 'runners' | 'boxes' | 'hinges' | 'edges';
export interface LevelPart {
  readonly key: LevelPartKey;
  /** Whether the piece has what the part is about: drawers, doors on hinges. */
  concerns(design: EditorDesign): boolean;
  put(design: EditorDesign, level: QualityLevel): PartPut;
}

const EDGE_TAPE = parameter('edgeTape');

/**
 * The five parts of a quality level, each put on a piece through the rule that already makes that choice alone: a runner with
 * the boxes it carries, a method, a hinge for each kind of door, a parameter within the business's limits. The back comes
 * first: a groove takes a little of the depth the runner then has.
 */
export function createLevelParts({ studioCtx }: { readonly studioCtx: StudioContext }): readonly LevelPart[] {
  requireStudioCtx(studioCtx, 'createLevelParts');
  const { chooseMethod } = createMethodChoices({ studioCtx });
  const method = (design: EditorDesign, family: string, key: string): PartPut => {
    const change = chooseMethod(design, family, key);
    return 'refusal' in change ? { design, kept: change.refusal } : change;
  };
  const softHinge = (role: HingeRole) => studioCtx.offered('hinges').find(({ item }) => item.role === role && item.softClose)?.id;

  return [
    {
      key: 'back', concerns: design => hasBack(studioCtx, design),
      put(design, level) {
        // A groove takes some of the depth: never so much that clothes on hangers no longer fit where they do now.
        const put = method(design, BACK.key, level.back), takes = Math.round((backFaceOf(studioCtx, put.design) - backFaceOf(studioCtx, design)) * 10);
        return takes <= 0 || shortHangers(studioCtx, put.design).length <= shortHangers(studioCtx, design).length ? put
          : { design, kept: `The back stays as it is: a groove would take ${takes} mm of depth that clothes on hangers need.` };
      },
    },
    {
      key: 'runners', concerns: hasDrawers,
      put(design, level) {
        const offered = new Set(offeredRunners(studioCtx).map(runner => runner.key)), now = runnerProduct(studioCtx, design).key;
        let kept: string | undefined;
        for (const id of level.runners.filter(key => offered.has(key))) {
          if (id === now) return { design, kept };
          const move = moveToRunner(studioCtx, design, id);
          if (move.ok === true) return { design: move.design, kept };
          kept ??= move.why;
        }
        return { design, kept };
      },
    },
    {
      key: 'boxes', concerns: hasDrawers,
      put(design, { runners, boxes }) {
        const own = boxesOwnBoard(studioCtx, design) !== undefined, way = drawerBoxMethod(design), made = boxes.board === 'boxes';
        if (own === made) return way === boxes.method ? { design } : method(design, DRAWER_BOX.key, boxes.method);
        if (!made) return method(usualBoxes(studioCtx, design), DRAWER_BOX.key, boxes.method);
        const cut = boxesCarried(studioCtx, design, boxes.method);
        if (cut && boxesOwnBoard(studioCtx, cut) !== undefined) return { design: cut };
        // A piece that stays on another runner keeps the boxes that one carries, and its runner has said why.
        return { design, kept: runners.includes(runnerProduct(studioCtx, design).key) ? 'No board made for drawer boxes fits these runners.' : undefined };
      },
    },
    {
      key: 'hinges', concerns: design => hingedDoors(studioCtx, design).length > 0,
      put(design, level) {
        const kind = furnitureModule(design).key, usual = studioCtx.stamp.collections.get('hinges'), hinges = { ...design.fronts?.hinges };
        const chosen = (role: HingeRole) => findHinge(studioCtx, hinges[role] ?? role)!;
        for (const { role, slot, kinds } of HINGE_RULES) {
          if (!kinds(kind)) continue;
          const own = usual.defaultFor(slot, kind) ?? role, want = level.hinges === 'soft' ? softHinge(role) : own;
          if (want === undefined || chosen(role).softClose === findHinge(studioCtx, want)!.softClose) continue;
          if (want === role) delete hinges[role]; else hinges[role] = want;
        }
        const { hinges: _was, ...fronts } = design.fronts ?? {}, next = Object.keys(hinges).length ? { ...fronts, hinges } : fronts, { fronts: _fronts, ...rest } = design;
        const same = JSON.stringify(hinges) === JSON.stringify(design.fronts?.hinges ?? {});
        const hung = same ? design : (Object.keys(next).length ? { ...rest, fronts: next } : rest) as EditorDesign;
        return { design: hung, kept: level.hinges === 'soft' && hingedDoors(studioCtx, hung).some(door => !door.soft) ? 'Some doors keep their hinges: no soft closing ones are offered for them.' : undefined };
      },
    },
    {
      key: 'edges', concerns: design => EDGE_TAPE.appliesTo(design, studioCtx),
      put(design, { edgeTapeMm: mm }) {
        const usual = EDGE_TAPE.fallback(design, studioCtx);
        if ((edgeTapeOf(design) ?? usual) === mm) return { design };
        if (mm === usual && design.construction) {
          const { edgeTapeMm: _thick, ...construction } = design.construction;
          return { design: { ...design, construction } };
        }
        const refusal = studioCtx.limits.refusal(studioCtx, EDGE_TAPE.key, design, mm);
        return refusal ? { design, kept: refusal.message } : { design: (EDGE_TAPE.assign!(design, mm, studioCtx) as EditorDesign | null) ?? design };
      },
    },
  ];
}
