import { createSceneCommands } from '../commands/scene-commands';
import { createWallFit, type FitAsked } from '../commands/wall-fit';
import { createStripsFollow, stripsGoneText } from '../projects/strips-follow';
import { createSkirtingFollow, cutLostText } from '../projects/skirting-follow';
import { WIDTHS_GONE, createWidthsFollow } from '../projects/widths-follow';
import type { EditorCabinet, EditorScene } from '../projects/editor-scene';
import type { SpecProblem, SpecWardrobe } from '../../domain/spec/design-spec';
import { STRIP_SIDES, setWallStrips, type StripSide } from '../../domain/wardrobe/wall-strips';
import type { StudioContext } from '../../domain/catalog/studio-context';
import { requireStudioCtx } from '../../domain/catalog/studio-context';
import type { PieceNote } from './build-spec-room';

const SIDES = ['left', 'right'] as const;
interface StandingPiece { readonly scene: EditorScene; readonly cabinet: EditorCabinet }

/** What a piece meets at the walls it stands by, as a spec gives it: its filler strips (`strips`, the `filler-strip` step) and
 * the skirting behind it (the `skirting-behind` step), by the editor's own commands, with their reason. */
export function createSpecStrips({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSpecStrips');
  const { followWalls } = createStripsFollow({ studioCtx }), { followWidths } = createWidthsFollow({ studioCtx }), { followSkirting } = createSkirtingFollow({ studioCtx }), { across, under } = createWallFit({ studioCtx });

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

  /** Once a design is whole, each strip as wide as its gap now is and each piece cut round the skirting to the one behind
   * it, as after every edit in the editor. Returns what is said of each strip and each cut that is gone, and of the strips
   * that were cut wider for a wall whose three widths are. */
  function followSpecWalls(scene: EditorScene): PieceNote[] {
    const strips = followWalls(scene).flatMap(gone => stripsGoneText([gone]).map(said => ({ piece: gone.piece, said })));
    const wider = scene.wardrobes.filter(c => c.state.stripsWider), unmeasured = followWidths(scene);
    return [...strips, ...(unmeasured ? wider.filter(c => !c.state.stripsWider).map(piece => ({ piece, said: WIDTHS_GONE })) : []),
      ...followSkirting(scene).flatMap(lost => cutLostText([lost]).map(said => ({ piece: lost.piece, said })))];
  }

  return { putStrip, putSkirting, runSpecStrips, fitStretch, fitEmptyStretch, fitCeiling, followSpecWalls };
}
