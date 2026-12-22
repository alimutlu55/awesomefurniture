import { createSceneCommands } from '../commands/scene-commands';
import { createStripsFollow, stripsGoneText } from '../projects/strips-follow';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import type { SpecProblem } from '../../domain/spec/design-spec';
import { STRIP_SIDES, type StripSide } from '../../domain/wardrobe/wall-strips';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
import type { PieceNote } from './build-spec-room';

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
   * of each strip that is gone. */
  const followSpecWalls = (scene: EditorScene): PieceNote[] => followWalls(scene).flatMap(gone => stripsGoneText([gone]).map(said => ({ piece: gone.piece, said })));

  return { putStrip, runSpecStrips, followSpecWalls };
}
