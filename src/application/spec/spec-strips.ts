import { createSceneCommands } from '../commands/scene-commands';
import { createStripsFollow, stripGoneText } from '../projects/strips-follow';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import type { SpecProblem } from '../../domain/spec/design-spec';
import { STRIP_SIDES, type StripSide } from '../../domain/wardrobe/wall-strips';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
import type { SceneReport } from './describe-scene';

interface StandingPiece { readonly scene: EditorScene; readonly cabinet: EditorCabinet }

/** A piece's filler strips as a spec gives them (`strips`, the `filler-strip` step): the editor's own command, and its reason. */
export function createSpecStrips({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecStrips');
  const { followWalls } = createStripsFollow({ studioCtx });

  /** Puts a strip on a side of a piece in its room, or takes it off (null), as Size does. Returns why it was refused; none
   * where it was done, or the piece is so already. */
  function putStrip({ scene, cabinet }: StandingPiece, side: StripSide, width: number | null | undefined): string | null {
    const said: string[] = [], active = scene.activeWardrobe;
    scene.activeWardrobe = cabinet.id;
    const done = createSceneCommands(() => scene, { studioCtx, report: message => said.push(message) }).setWallStrip(side, width);
    scene.activeWardrobe = active;
    return done ? null : said.at(-1) ?? null;
  }

  /** The strips a spec's piece is given, side by side: the first the editor refuses, at its path. */
  function runSpecStrips(piece: StandingPiece, strips: Readonly<Partial<Record<StripSide, number | true | undefined>>> | undefined, path: string): SpecProblem[] {
    for (const side of STRIP_SIDES) {
      const given = strips?.[side];
      const refused = given === undefined ? null : putStrip(piece, side, given === true ? undefined : given);
      if (refused) return [{ path: `${path}.strips.${side}`, message: refused }];
    }
    return [];
  }

  /** Once a design is whole, each strip as wide as its gap now is, as after every edit in the editor. Returns what is said
   * of each piece whose strip is gone, by its number in the scene. */
  function followSpecWalls(scene: EditorScene): ReadonlyMap<number, string> {
    return new Map(followWalls(scene).map(gone => [scene.wardrobes.indexOf(gone.piece), stripGoneText([gone])]));
  }
  /** The report with those said among each piece's warnings. */
  const withGone = (report: SceneReport, gone: ReadonlyMap<number, string>): SceneReport => gone.size
    ? { ...report, wardrobes: report.wardrobes.map((w, k) => gone.has(k) ? { ...w, warnings: [...w.warnings, gone.get(k)!] } : w) } : report;

  return { putStrip, runSpecStrips, followSpecWalls, withGone };
}
