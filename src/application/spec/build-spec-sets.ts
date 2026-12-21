import type { DesignSpec, SpecKitchenUnit, SpecSet, SpecStorage, SpecWardrobe } from '../../domain/spec/design-spec';
import { cornerStripWidth } from '../../domain/kitchen/corner-widths';
import { setPieceItem, type FurnitureSet, type SetPiece } from '../../domain/sets/furniture-set';
import { setRefusals } from '../../domain/sets/set-requirements';
import { layoutSet, mirroredLayout, type LaidPiece, type SetRow, type SetSizes } from '../../domain/sets/set-layout';
import { flushAgainst } from '../../domain/studio/studio-placement';
import { wallFace } from '../../domain/studio/studio';
import { unitAxes } from '../../domain/kitchen/kitchen-runs';
import { createKitchenDesign } from '../../domain/kitchen/kitchen-design';
import { endPanelWidthOf } from '../../domain/kitchen/panel-values';
import { kitchenUnitStart, stampNewPiece } from '../../domain/catalog/stamp';
import { furnitureModule } from '../../domain/furniture/furniture';
import type { FurnitureDesign } from '../../domain/furniture/furniture-module';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { createEditorState } from '../projects/editor-state';
import type { EditorScene } from '../projects/editor-scene';
import type { SpecOffer } from './build-from-spec';
import type { StudioContext } from '../../domain/catalog/studio-context';

/**
 * A spec's `sets`, each laid out (domain/sets/set-layout.ts) and turned into the spec's own pieces, each with the place
 * the layout gives it. They are then built exactly as the spec's wardrobes, storage pieces and kitchen units are, by the
 * editor's commands, so a set's piece is refused where the editor refuses it, with the reason at the set's path.
 */
export interface SetEntries {
  readonly wardrobes: { readonly w: SpecWardrobe; readonly path: string }[];
  readonly storage: { readonly w: SpecStorage; readonly path: string }[];
  readonly kitchen: { readonly u: SpecKitchenUnit; readonly path: string }[];
}

/** The sizes a set's pieces start at under a business (its starting sizes and limits), and its corner strip. */
const sizesOf = new WeakMap<SpecOffer, SetSizes>();

export function setSizes(offer: SpecOffer): SetSizes {
  // An offer is frozen (one per catalog, specOffer): the sizes its pieces start at are read once.
  const known = sizesOf.get(offer);
  if (known) return known;
  const read = readSetSizes(offer), each = new Map<string, ReturnType<SetSizes['size']>>();
  // A piece's starting size, by the item it is (a preset is built to read it), whatever its steps: once each.
  const sizes: SetSizes = { cornerGap: read.cornerGap, size(piece) {
    const item = setPieceItem(piece), key = 'wardrobe' in item ? 'wardrobe' : `${item.collection}:${item.id}`;
    if (!each.has(key)) each.set(key, read.size(piece));
    return each.get(key)!;
  } };
  sizesOf.set(offer, sizes);
  return sizes;
}

function readSetSizes(offer: SpecOffer): SetSizes {
  const port = offer.studioCtx;
  const kitchenStart = (key: string) => {
    const preset = offer.kitchenPresets.find(entry => entry.id === key)?.item;
    if (!preset || !offer.offersKitchenPreset(key)) return undefined;
    return stampNewPiece(createKitchenDesign(port.items, preset.unit, preset.key), port.stamp, offer.studioCtx, kitchenUnitStart(preset, port.stamp, port.items).own).design;
  };
  // The business's corner allowance for kitchens, as a new unit is stamped with it (CORNER_STRIP): every profile states it.
  // Where its fronts and handles need more to pass (cornerStripWidth), a corner is laid out with that.
  const allowance = port.stamp.parameters.get('cornerStrip').defaultFor('kitchen'), unit = offer.kitchenPresets.map(entry => kitchenStart(entry.id)).find(design => design !== undefined);
  const cornerGap = allowance === undefined || !unit ? allowance : cornerStripWidth(port.items, { ...unit, cornerStrip: allowance });
  const sized = (design: FurnitureDesign & { readonly d: number }) => {
    const { w } = furnitureModule(design).sizes(port.items, design);
    return { w: design.w, d: design.d, wRange: [w[0]!, w[1]!] as const };
  };
  return {
    cornerGap,
    size(piece: SetPiece) {
      if ('kitchen' in piece) {
        const design = kitchenStart(piece.kitchen.unit);
        return design ? { ...sized(design), panel: endPanelWidthOf(port.items, design) } : `There is no kitchen unit "${piece.kitchen.unit}" here.`;
      }
      if ('storage' in piece) {
        return offer.offersPreset(piece.storage.piece) ? sized(createEditorState(port, piece.storage.piece)) : `There is no storage piece "${piece.storage.piece}" here.`;
      }
      return offer.offersKind('wardrobe') ? sized(createEditorState(port)) : 'Wardrobes are not offered here.';
    },
  };
}

/** Where a set's frame stands in the scene: its back left corner and its turn. */
interface Frame { readonly x: number; readonly z: number; readonly turn: number }

/** A set's frame: against a wall, at a place, or, with neither, on the open floor beside what the scene has. */
function frameOf(studioCtx: StudioContext, scene: EditorScene, placement: SpecSet, path: string): Frame | { problem: { path: string; message: string } } {
  if (placement.place) return { x: placement.place.x, z: placement.place.z, turn: placement.place.turn ?? 0 };
  if (placement.against !== undefined) {
    const wall = scene.studio?.walls.find(w => w.id === 'w' + placement.against);
    if (!wall) return { problem: { path: path + '.against', message: scene.studio ? `The room has no wall ${placement.against}.` : 'A set against a wall needs a room: add one under "room".' } };
    // A 2 cm square stood flush at `from` gives the wall's face and turn; its back left corner is the frame's origin.
    const pose = flushAgainst(scene.studio!, wall.id, placement.from ?? 0, { w: 2, d: 2 });
    if (!pose) return { problem: { path: path + '.against', message: `Wall ${placement.against} has no face to stand against.` } };
    const { u, v } = unitAxes(pose.angle);
    return { x: pose.x - u.x - v.x, z: pose.z - u.z - v.z, turn: pose.angle };
  }
  // The open floor: to the right of everything there, facing as wall 1 does.
  if (!scene.wardrobes.length) return { x: 0, z: 0, turn: 0 };
  const bounds = createCabinetGeometry(studioCtx, () => scene.wardrobes).sceneBounds();
  return { x: bounds.x + bounds.w / 2 + 40, z: bounds.z - bounds.d / 2, turn: 0 };
}

/** How long a `fill` set's first leg is: the wall's free stretch from `from` to its right end. */
function fillLength(scene: EditorScene, placement: SpecSet): number | undefined {
  const wall = scene.studio?.walls.find(w => w.id === 'w' + placement.against), face = wall && wallFace(scene.studio!, wall);
  return face ? Math.floor((face.length - (placement.from ?? 0)) * 10) / 10 : undefined;
}

/** The set's pieces as the placement builds them: the other way round where it says `mirrored`. */
const handed = (layout: { readonly pieces: readonly LaidPiece[]; readonly lengths: readonly number[] }, placement: SpecSet) =>
  placement.mirrored ? mirroredLayout(layout.pieces, layout.lengths[0]) : layout.pieces;

/** Where a laid piece stands in the scene: its centre and turn, the frame's turn added to its own. */
function placeOf(laid: LaidPiece, frame: Frame) {
  const { u, v } = unitAxes(frame.turn);
  return { x: Math.round((frame.x + u.x * laid.x + v.x * laid.z) * 100) / 100, z: Math.round((frame.z + u.z * laid.x + v.z * laid.z) * 100) / 100,
    turn: (((frame.turn + laid.turn) % 360) + 360) % 360 };
}

/** One piece of a set seen from above where it would stand: its centre, turn, width and depth, and its row. */
export interface SetFootprint {
  readonly x: number; readonly z: number; readonly turn: number; readonly w: number; readonly d: number; readonly row: SetRow
  /** Its end panels on its own left and right, outside `w`. */
  readonly ends?: readonly [number, number] | undefined;
}

/** A set's pieces seen from above as `placement` would stand them in `scene`, without building any (a card's picture);
 * null where the set is not offered or does not lay out there. */
export function setFootprints(scene: EditorScene, placement: SpecSet, offer: SpecOffer): readonly SetFootprint[] | null {
  const set = offer.furnitureSets.find(entry => entry.id === placement.set)?.item;
  const frame = set && frameOf(offer.studioCtx.items, scene, placement, '');
  if (!set || !frame || 'problem' in frame) return null;
  const lengths = (placement.lengths ?? []).map(n => n ?? undefined);
  if (placement.fill) lengths[0] = fillLength(scene, placement);
  const layout = layoutSet(set, setSizes(offer), lengths);
  if ('problems' in layout) return null;
  return handed(layout, placement).map(laid => ({ ...placeOf(laid, frame), w: laid.w, d: laid.d, row: laid.row, ...(laid.ends ? { ends: laid.ends } : {}) }));
}

/** A laid piece as the spec's own entry, standing where the frame puts it. */
function entryOf(laid: LaidPiece, frame: Frame) {
  const place = placeOf(laid, frame);
  const piece = laid.piece;
  if ('kitchen' in piece) return { kitchen: { ...piece.kitchen, place } as SpecKitchenUnit };
  if ('storage' in piece) return { storage: { ...piece.storage, place } as SpecStorage };
  return { wardrobe: { ...piece.wardrobe, place } as SpecWardrobe };
}

/**
 * Every set of the spec as the spec's own pieces with places, in build order (each leg's floor pieces, then what stands
 * on their worktop, then the wall pieces), or the problems at each set's path. `scene`: the design as it stands when the
 * sets are placed (its room built), which a set's wall and an open-floor place are read from.
 */
export function setEntries(scene: EditorScene, spec: Pick<DesignSpec, 'sets'>, offer: SpecOffer): SetEntries | { problems: { path: string; message: string }[] } {
  const out: SetEntries = { wardrobes: [], storage: [], kitchen: [] };
  const problems: { path: string; message: string }[] = [];
  const sizes = setSizes(offer);
  spec.sets?.forEach((placement, i) => {
    const path = `sets[${i}]`;
    // Among the sets the business offers, so a set it offers but cannot build here is refused with what it lacks.
    const set = offer.studioCtx.offered('furniture-sets').find(entry => entry.id === placement.set)?.item as FurnitureSet | undefined;
    if (!set) return problems.push({ path: path + '.set', message: `There is no furniture set "${placement.set}": use ${offer.furnitureSets.map(entry => `"${entry.id}" (${entry.label})`).join(', ')}.` });
    if (placement.place && (placement.against !== undefined || placement.from !== undefined || placement.fill)) {
      return problems.push({ path: path + '.place', message: 'A set stands either against a wall or at a place: give one.' });
    }
    if (placement.fill && placement.against === undefined) return problems.push({ path: path + '.fill', message: '"fill" runs along a wall: give "against" with it.' });
    // What each piece needs offered, as the offer reads it (set-requirements.ts): an own set may need what is not.
    const refused = setRefusals(set, offer);
    if (refused.length) return problems.push(...refused.map(p => ({ path: `${path}.${p.path}`, message: p.message })));
    const frame = frameOf(offer.studioCtx.items, scene, placement, path);
    if ('problem' in frame) return problems.push(frame.problem);
    const lengths = (placement.lengths ?? []).map(n => n ?? undefined);
    if (placement.fill) lengths[0] = fillLength(scene, placement);
    const layout = layoutSet(set, sizes, lengths);
    if ('problems' in layout) return problems.push(...layout.problems.map(p => ({ path: `${path}.${p.path}`, message: p.message })));
    for (const laid of handed(layout, placement)) {
      const entry = entryOf(laid, frame), at = `${path}.${laid.path}`;
      if ('kitchen' in entry) out.kitchen.push({ u: entry.kitchen, path: at });
      else if ('storage' in entry) out.storage.push({ w: entry.storage, path: at });
      else out.wardrobes.push({ w: entry.wardrobe, path: at });
    }
  });
  return problems.length ? { problems } : out;
}
