import { createSceneCommands } from '../commands/scene-commands';
import { createStripsFollow, stripsGoneText } from '../projects/strips-follow';
import { createSkirtingFollow, cutLostText } from '../projects/skirting-follow';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import type { SpecProblem } from '../../domain/spec/design-spec';
import { STRIP_SIDES, type StripSide } from '../../domain/wardrobe/wall-strips';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
import type { PieceNote } from './build-spec-room';

interface StandingPiece { readonly scene: EditorScene; readonly cabinet: EditorCabinet }

/** What a piece meets at the walls it stands by, as a spec gives it: its filler strips (`strips`, the `filler-strip` step) and
 * the skirting behind it (the `skirting-behind` step), by the editor's own commands, with their reason. */
export function createSpecStrips({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecStrips');
  const { followWalls } = createStripsFollow({ studioCtx }), { followSkirting } = createSkirtingFollow({ studioCtx });

  /** Runs one of the editor's commands on a piece in its room, as Size does. Returns why it was refused; none where it was
   * done, or the piece is so already. */
  function asSizeDoes({ scene, cabinet }: StandingPiece, run: (commands: ReturnType<typeof createSceneCommands>) => boolean): string | null {
    const said: string[] = [], active = scene.activeWardrobe;
    scene.activeWardrobe = cabinet.id;
    const done = run(createSceneCommands(() => scene, { studioCtx, report: message => said.push(message) }));
    scene.activeWardrobe = active;
    return done ? null : said.at(-1) ?? null;
  }
  /** Puts a strip on a side of a piece, or takes it off (null). */
  const putStrip = (piece: StandingPiece, side: StripSide, width: number | null | undefined) => asSizeDoes(piece, commands => commands.setWallStrip(side, width));
  /** Takes the skirting off behind a piece, or cuts its sides round it. */
  const putSkirting = (piece: StandingPiece, way: string) => asSizeDoes(piece, commands => commands.setSkirtingBehind(way));

  /** The strips a spec's piece is given, side by side: the first the editor refuses, at its path. */
  function runSpecStrips(piece: StandingPiece, strips: Readonly<Partial<Record<StripSide, number | true | undefined>>> | undefined, path: string): SpecProblem[] {
    for (const side of STRIP_SIDES) {
      const given = strips?.[side];
      const refused = given === undefined ? null : putStrip(piece, side, given === true ? undefined : given);
      if (refused) return [{ path: `${path}.strips.${side}`, message: refused }];
    }
    return [];
  }

  /** Once a design is whole, each strip as wide as its gap now is and each piece cut round the skirting to the one behind
   * it, as after every edit in the editor. Returns what is said of each strip and each cut that is gone. */
  const followSpecWalls = (scene: EditorScene): PieceNote[] => [
    ...followWalls(scene).flatMap(gone => stripsGoneText([gone]).map(said => ({ piece: gone.piece, said }))),
    ...followSkirting(scene).flatMap(lost => cutLostText([lost]).map(said => ({ piece: lost.piece, said }))),
  ];

  return { putStrip, putSkirting, runSpecStrips, followSpecWalls };
}
