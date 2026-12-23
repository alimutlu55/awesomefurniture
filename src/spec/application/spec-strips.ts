import { STRIP_SIDES, type StripSide } from '../../design/domain/wardrobe/wall-strips';
import { createSceneCommands } from '../../layout/application/commands/scene-commands';
import { createWallFit, type FitAsked } from '../../layout/application/commands/wall-fit';
import { createStripsFollow, stripsGoneText } from '../../layout/application/projects/strips-follow';
import type { EditorCabinet, EditorScene } from '../../editing/application/projects/editor-scene';
import type { SpecProblem, SpecWardrobe } from '../domain/design-spec';
import { setWallStrips } from '../../furniture/domain/wardrobe/wall-strips';
import type { StudioContext } from '../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../catalogue/domain/studio-context';
import type { PieceNote } from './build-spec-room';

const SIDES = ['left', 'right'] as const;
interface StandingPiece { readonly scene: EditorScene; readonly cabinet: EditorCabinet }

/** A piece's filler strips as a spec gives them (`strips`, the `filler-strip` step): the editor's own command, and its reason. */
export function createSpecStrips({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecStrips');
  const { followWalls } = createStripsFollow({ studioCtx }), { across, under } = createWallFit({ studioCtx });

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

  /** The strips a spec's piece is given, side by side: the first the editor refuses, at its path. A side at 0 has none. */
  function runSpecStrips(piece: StandingPiece, strips: SpecWardrobe['strips'], path: string): SpecProblem[] {
    for (const side of STRIP_SIDES) {
      const given = strips?.[side];
      const refused = given === undefined || given === 0 ? null : putStrip(piece, side, given === true ? undefined : given);
      if (refused) return [{ path: `${path}.strips.${side}`, message: refused }];
    }
    return [];
  }

  /** Fits a wardrobe that fills its stretch of wall as Fit between walls does (fill-commands.ts), but for what the spec
   * says itself: a strip's width or none, the bays of a drawn layout. Returns why it was not. */
  function fitStretch(piece: StandingPiece, w: SpecWardrobe): string | null {
    const { topLeft, bottomLeft, topRight, bottomRight } = w.corners ?? {}, round = { left: topLeft || bottomLeft, right: topRight || bottomRight };
    const asked: FitAsked = { bare: SIDES.filter(side => w.strips?.[side] === 0 || round[side]), keepBays: !!w.layout };
    const fit = across(piece.scene, piece.cabinet, asked);
    if (!fit || 'refused' in fit || fit.stands) return fit && 'refused' in fit ? fit.refused : null;
    return asSizeDoes(piece, commands => commands.fillSpace(asked));
  }
  /** Fits a piece up to the ceiling over it, as Size does (the `up-to-ceiling` step). Returns why it was not; none where it
   * is so already. */
  function fitCeiling(piece: StandingPiece): string | null {
    const fit = under(piece.scene, piece.cabinet);
    return fit && !('refused' in fit) && fit.stands ? null : asSizeDoes(piece, commands => commands.fillHeight());
  }
  /** The carcass of such a wardrobe, while it is still empty: what is drawn or planned in it is then set out for the width
   * it will have. Its strips go on when it is whole. */
  function fitEmptyStretch(piece: StandingPiece, w: SpecWardrobe): void {
    const { state } = piece.cabinet;
    setWallStrips(state, Object.fromEntries(SIDES.flatMap(side => { const width = w.strips?.[side]; return typeof width === 'number' && width ? [[side, width]] : []; })));
    fitStretch(piece, w);
    setWallStrips(state, undefined);
  }

  /** Once a design is whole, each strip as wide as its gap now is, as after every edit in the editor. Returns what is said
   * of each strip that is gone. */
  const followSpecWalls = (scene: EditorScene): PieceNote[] => followWalls(scene).flatMap(gone => stripsGoneText([gone]).map(said => ({ piece: gone.piece, said })));

  return { putStrip, runSpecStrips, fitStretch, fitEmptyStretch, fitCeiling, followSpecWalls };
}
