import type { SpecProblem, SpecStorage, SpecWardrobe } from '../../domain/spec/design-spec';
import type { FurnitureModule } from '../../domain/furniture/furniture-module';
import type { PiecePreset } from '../../domain/furniture/piece-presets';
import { furnitureModule } from '../../domain/furniture/furniture';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import type { Studio } from '../../domain/studio/studio';
import { studioObstacles } from '../../domain/studio/studio-obstacles';
import { hasTrait } from '../../domain/wardrobe/fittings';
import { SHAPE_TEMPLATES } from '../../domain/wardrobe/shape/shape-templates';
import type { ShapeTemplateId } from '../../domain/wardrobe/shape/wardrobe-shape';
import type { EditorCabinet, EditorState } from '../projects/editor-scene';
import { createEditorState } from '../projects/editor-state';
import type { SpecOffer } from './build-from-spec';
import type { RoomBuild } from './build-spec-room';
import { createPiecePlacing, placePose, standAt } from './place-piece';
import { createPlaceRefusal } from './place-refusal';
import { wallId } from './spec-room-piece-checks';

/**
 * What a spec's wardrobe or storage piece is made from, and whether it can be: what the business offers, the sizes it may
 * have, the wall or place it is given, then whether the editor's own command finds room for it and it stands as asked.
 * What goes in it (spec-piece-layout.ts) and on it (spec-piece-fronts.ts) comes after.
 */

/** One of the spec's wardrobes, or a storage piece (`storage`), which goes the same way from its preset: built as the
 * preset builds it, at its own sizes. */
export type PieceEntry = SpecWardrobe & Partial<Pick<SpecStorage, 'piece' | 'empty' | 'keeps' | 'bottom'>>;
type PieceSizes = Readonly<Record<'width' | 'height' | 'depth', readonly number[]>>;
/** What a new wardrobe is under the business: its kind, and the sizes one may take. */
export interface NewWardrobe { readonly module: Pick<FurnitureModule, 'key' | 'noun'>; readonly dimensions: PieceSizes }
/** A piece as the spec asks for it, once the business is known to make it. */
export interface AskedPiece {
  /** Its entry, and where that is in the spec. */
  readonly w: PieceEntry; readonly path: string;
  /** The storage preset it is built from, and the piece that preset starts as: a wardrobe has neither. */
  readonly preset: PiecePreset | undefined; readonly fresh: EditorState | undefined;
  /** What a refusal calls it, and the sizes it may have. */
  readonly noun: string; readonly dimensions: PieceSizes;
  /** Made as wide as there is room for: a wardrobe with neither a width nor a place. */
  readonly fill: boolean;
}
/** Whether it fills the free stretch of a wall, so it is fitted between its filler strips. */
export const fillsStretch = ({ w, fill }: AskedPiece): boolean => fill && w.against !== undefined;

/** The piece a spec's entry asks for, or why the business does not make it. */
export function askedPiece(offer: SpecOffer, wardrobe: NewWardrobe, { w, path }: { readonly w: PieceEntry; readonly path: string }): AskedPiece | { readonly refused: SpecProblem } {
  const preset = w.piece === undefined ? undefined : offer.storagePresets.find(p => p.id === w.piece), refused = notMade(offer, wardrobe, { w, path }, preset);
  if (refused) return { refused };
  // A storage piece keeps to its own size kind's limits (B53), read from the piece its preset starts as.
  const fresh = preset ? createEditorState(offer.studioCtx, preset.id) : undefined, own = fresh && furnitureModule(fresh).sizes(offer.studioCtx, fresh);
  return { w, path, preset, fresh, noun: preset?.name.toLowerCase() ?? wardrobe.module.noun,
    dimensions: own ? { width: own.w, height: own.h, depth: own.d } : wardrobe.dimensions, fill: !preset && !w.place && (w.fill ?? w.width === undefined) };
}

/** What the business does not offer of it (B23): the storage piece, wardrobes at all, or the shape. The first of these. */
function notMade(offer: SpecOffer, { module }: NewWardrobe, { w, path }: Pick<AskedPiece, 'w' | 'path'>, preset: PiecePreset | undefined): SpecProblem | null {
  if (w.piece !== undefined && (!preset || !offer.offersPreset(w.piece))) {
    return { path: path + '.piece', message: `There is no storage piece "${w.piece}": use ${offer.storagePresets.map(p => `"${p.id}" (${p.name})`).join(', ')}.` };
  }
  if (!preset && !offer.offersKind(module.key)) return { path, message: `${module.noun[0]!.toUpperCase() + module.noun.slice(1)}s are not offered here.` };
  if (w.shape !== undefined && !offer.offersShape(w.shape)) {
    return { path: path + '.shape', message: `The ${SHAPE_TEMPLATES.find(t => t.id === w.shape)?.name ?? w.shape} shape is not offered here.` };
  }
  return null;
}

/** What is wrong with its sizes, its wall, its place and its side: all of it, said together. */
export function askedPieceProblems({ w, path, noun, dimensions }: AskedPiece, studio: Studio | undefined): readonly SpecProblem[] {
  const problems: SpecProblem[] = [];
  for (const [key, [lo, hi]] of Object.entries(dimensions)) {
    const v = w[key as keyof PieceSizes];
    if (v !== undefined && (v < lo! || v > hi!)) problems.push({ path: `${path}.${key}`, message: `A ${noun}'s ${key} must be ${lo}–${hi} cm.` });
  }
  if (w.against !== undefined && !studio?.walls.some(x => x.id === wallId(w.against!))) {
    const walls = studio?.walls.map(x => x.id.slice(1)).join(', ');
    problems.push({ path: path + '.against', message: studio ? `The room has no wall ${w.against}; its walls are ${walls}.` : 'A wardrobe against a wall needs a room: add one under "room".' });
  }
  if (w.place && (w.against !== undefined || w.from !== undefined || w.fill)) problems.push({ path: path + '.place', message: 'A piece stands either against a wall or at a place: give one.' });
  if (w.side !== undefined && w.against === undefined) problems.push({ path: path + '.side', message: '"side" is a face of the wall it stands against: give "against" with it.' });
  return problems;
}

/** The piece added to the scene by the editor's own command, or why there is no room for it. `said`: everything the
 * commands said since `build.listen()`, of which the first refusal is the reason. */
export function addAskedPiece(build: RoomBuild, offer: Pick<SpecOffer, 'studioCtx'>, asked: AskedPiece, said: () => readonly string[]): { readonly cabinet: EditorCabinet } | { readonly refused: SpecProblem } {
  const { w, path, noun, fresh, dimensions } = asked;
  build.listen();
  const cabinet = build.commands.addCabinet(false, w.shape as ShapeTemplateId | undefined, w.against !== undefined ? wallId(w.against) : undefined, startsAs(asked));
  const refused = said().find(m => /does not fit|no free stretch|too low/.test(m));
  if (cabinet && !refused) {
    build.askedAt.set(cabinet.id, path);
    return { cabinet };
  }
  const why = (refused ?? said().at(-1) ?? 'It does not fit in this studio.').replace(' It went where there is room.', '');
  if (w.against === undefined) return { refused: { path, message: why } };
  const { whyNotAdded } = createPlaceRefusal({ studioCtx: offer.studioCtx });
  const there = whyNotAdded(build, { ...w, against: w.against, width: w.width ?? fresh?.w ?? dimensions.width[0]! }, why, { cabinet, state: fresh ?? createEditorState(offer.studioCtx) });
  return { refused: { path: path + (w.from === undefined ? '.against' : '.from'), message: `The ${noun} does not fit there on wall ${w.against}: ${there}` } };
}

/** What the command that adds it is told of it: the sizes and place the spec gives, and its preset. */
const startsAs = ({ w, preset, fill }: AskedPiece) => ({
  ...(w.bottom !== undefined ? { bottom: w.bottom } : {}), ...(w.width !== undefined && !fill ? { w: w.width } : {}), ...(w.height !== undefined ? { h: w.height } : {}), ...(w.depth !== undefined ? { d: w.depth } : {}),
  ...(w.from !== undefined ? { from: w.from } : {}), ...(w.side ? { side: w.side } : {}),
  ...(preset ? { preset: preset.id, ...(w.empty ? { empty: true } : {}), ...(w.keeps ? { keeps: w.keeps } : {}) } : {}),
});

/** Hangs and stands the added piece where it was asked to. The first thing that is not as asked: no shelves for what it is
 * to keep, its height on the wall, its place, or something it runs into. */
export function putWhereAsked(build: RoomBuild, cabinet: EditorCabinet, { w, path, noun }: AskedPiece): readonly SpecProblem[] {
  const { studioCtx, scene } = build;
  if (w.keeps && !cabinet.state.secs.flat().some(it => hasTrait(it.k, 'openShelf'))) return [{ path: path + '.keeps', message: `This ${noun} opens with no shelves: leave out "keeps".` }];
  const unhung = w.bottom === undefined ? null : createPiecePlacing({ studioCtx }).placePiece(build, cabinet, { bottom: w.bottom }, path, { its: 'Its', it: `The ${noun}` });
  if (unhung) return [unhung];
  const misplaced = w.place ? standAt(build, cabinet, placePose(w.place)) : null;
  if (misplaced) return [{ path: path + '.place', message: `The ${noun} does not fit there: ${misplaced}` }];
  const collides = createCabinetGeometry(studioCtx, () => scene.wardrobes, () => studioObstacles(scene.studio)).cabinetCollides(cabinet);
  return collides ? [{ path, message: 'It would run into a wall or another wardrobe. Give it a place on a wall with room for it.' }] : [];
}
