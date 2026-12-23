import type { EditorScene } from '../../editing/application/projects/editor-scene';
import { drawingInputOf } from '../../layout/application/scene-input';
import { derivingOnce } from '../../kit/domain/drawings/derive-once';
import { placedOnce } from '../../layout/domain/room-pieces';
import { hardwareList } from '../../build/domain/drawings/hardware-list';
import { overallOf } from '../../build/domain/overall-of';
import { makePlacedPiece } from '../../build/domain/make-parts';
import { verifyPiece } from '../../build/domain/make-verify';
import { assemblyPlan } from '../../build/domain/assembly-plan';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { skirtingTakenOff } from '../../layout/domain/pieces/piece-skirting';
import { roomHeight } from '../../design/domain/studio/studio';
import { type DoorFacts, pieceDoorFacts } from '../../checks/domain/drawings/door-facts';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';

/**
 * Make, for agents and anything else that reads a design without looking at it: each piece taken down to its parts, as
 * Make's Parts list gives them (finished sizes in millimetres, the free set), the hardware to buy for the whole design,
 * whether each piece can be built as set out (`verifyPiece`) and the order it goes together (`assemblyPlan`). What a
 * workshop cuts and drills from (sizes after banding, holes, machining) stays in the cut list and drawings, as in the
 * editor. Read from the domain's Make, never from the screen. Plain, versioned JSON.
 */
export const MAKE_REPORT_VERSION = 1;

export interface MakeReport {
  readonly reportVersion: typeof MAKE_REPORT_VERSION;
  readonly pieces: readonly {
    readonly piece: number;
    readonly name: string;
    /** Outside size, centimetres. */
    readonly width: number; readonly height: number; readonly depth: number;
    /** One line a part: finished length, width and thickness in millimetres, and the material it is cut from. */
    readonly parts: readonly { part: number; name: string; qty: number; length: number; width: number; thickness: number; material: string }[];
    /** Each door as its Details shows it: its leaf ("bay.row.leaf"), cut size and thickness in millimetres, its decor, its
     * hinges (kind, how many, the side, each centre up from the leaf's lower edge), its handle and where its centre is on
     * the leaf, and what the rules say about it. */
    readonly doors: readonly DoorFacts[];
    /** Whether it can be built as set out; when not, each thing wrong and the rule it breaks. */
    readonly buildable: boolean;
    readonly defects: readonly { what: string; why: string }[];
    /** How it goes together: where it is built, how many people, how long, the tools, what to do in the room before the
     * piece goes in (the skirting taken off, with its lengths), and each step in order. */
    readonly assembly: { posture: string; people: number; minutes: number; tools: readonly string[]; before: readonly { title: string; text: string }[]; steps: readonly { step: number; title: string; summary: string; minutes: number }[] };
  }[];
  /** The hardware to buy for the whole design, as the hardware list names it. */
  readonly hardware: readonly Readonly<Record<string, string>>[];
}

const mm = (cm: number) => Number((cm * 10).toPrecision(12));

/** Make for agents, under the studio's items. */
export function createMakeReport({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createMakeReport');

  /** The Make report of a scene (the editor's or one built from a spec); its pieces with no boards (a sink) are left out.
   * One pass: every piece's Make, and what the rules find, are worked out once for the whole report (derive-once.ts). */
  const makeReport = (scene: EditorScene): MakeReport => derivingOnce(() => reportOf(scene));

  function reportOf(scene: EditorScene): MakeReport {
    const input = drawingInputOf(scene), placed = placedOnce(studioCtx, input), ceiling = scene.studio ? roomHeight(scene.studio) : undefined;
    const pieces = placed.flatMap((piece, index) => {
      const made = makePlacedPiece(studioCtx, piece, placed);
      if (!made) return [];
      const defects = verifyPiece(studioCtx, made), plan = assemblyPlan(made, { ceiling, skirting: skirtingTakenOff(studioCtx, input.studio, piece) });
      return [{
        piece: index + 1, name: piece.name, width: overallOf(made).w, height: overallOf(made).h, depth: overallOf(made).d,
        parts: made.parts.map(part => ({ part: part.n, name: part.name, qty: part.boards.length, length: mm(part.cut.length), width: mm(part.cut.width),
          thickness: mm(part.cut.thickness), material: getDecor(studioCtx, part.decorId).name })),
        doors: pieceDoorFacts(studioCtx, input, piece.id),
        buildable: defects.length === 0,
        defects: defects.map(defect => ({ what: defect.what, why: defect.why })),
        assembly: { posture: plan.method.posture, people: plan.people, minutes: plan.minutes, tools: plan.tools, before: plan.before,
          steps: plan.steps.map(step => ({ step: step.n, title: step.title, summary: step.summary, minutes: step.minutes })) },
      }];
    });
    const hardware = hardwareList(studioCtx, placed).flatMap(table => table.rows.map(row => Object.fromEntries(table.columns.map((column, at) => [column, row[at] ?? '']))));
    return { reportVersion: MAKE_REPORT_VERSION, pieces, hardware };
  }
  return { makeReport };
}
