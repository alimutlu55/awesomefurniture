import type { DesignSpec, SpecKitchenUnit, SpecSet, SpecStorage, SpecWardrobe } from '../../domain/spec/design-spec';
import { cornerStripWidth } from '../../domain/kitchen/corner-widths';
import { isPieceSlot, setPieceItem, type FurnitureSet, type SetPiece } from '../../domain/sets/furniture-set';
import { setRefusals } from '../../domain/sets/set-requirements';
import { layoutSet, legRange, mirroredLayout, setFootprint, type LaidPiece, type SetRow, type SetSizes } from '../../domain/sets/set-layout';
import { flushAgainst } from '../../domain/studio/studio-placement';
import { wallFace } from '../../domain/studio/studio';
import { stripGap } from '../../domain/studio/strip-gap';
import { startingStrip } from '../../domain/catalog/starting-values';
import { stripProblem } from '../../domain/wardrobe/wall-strips';
import { unitAxes } from '../../domain/kitchen/kitchen-runs';
import { createKitchenDesign } from '../../domain/kitchen/kitchen-design';
import { endPanelWidthOf } from '../../domain/kitchen/panel-values';
import { kitchenUnitStart, stampNewPiece } from '../../domain/catalog/stamp';
import { followsWorktop, suitedWorktop } from '../../domain/catalog/suited-height';
import { furnitureModule } from '../../domain/furniture/furniture';
import type { FurnitureDesign } from '../../domain/furniture/furniture-module';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { applyMaxReach } from '../../domain/wardrobe/max-reach';
import { createCabinetGeometry } from '../../domain/geometry/cabinet-geometry.js';
import { createEditorState } from '../projects/editor-state';
import type { EditorScene } from '../projects/editor-scene';
import type { SpecOffer } from './build-from-spec';

/**
 * A spec's `sets`, each laid out (domain/sets/set-layout.ts) and turned into the spec's own pieces, each with the place
 * the layout gives it. They are then built exactly as the spec's wardrobes, storage pieces and kitchen units are, by the
 * editor's commands, so a set's piece is refused where the editor refuses it, with the reason at the set's path.
 */
export interface SetEntries {
  readonly wardrobes: { readonly w: SpecWardrobe; readonly path: string }[];
  readonly storage: { readonly w: SpecStorage; readonly path: string }[];
  /** `worktop`: the top of the worktop of the set it is part of, where the project says how tall the person is. */
  readonly kitchen: { readonly u: SpecKitchenUnit; readonly path: string; readonly worktop?: number | undefined }[];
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

/** A kitchen unit of a set as a new one starts, stamped; none where the business does not offer it. */
function kitchenStart(offer: SpecOffer, key: string) {
  const { studioCtx } = offer, preset = offer.kitchenPresets.find(entry => entry.id === key)?.item;
  if (!preset || !offer.offersKitchenPreset(key)) return undefined;
  return stampNewPiece(studioCtx, createKitchenDesign(studioCtx, preset.unit, preset.key), kitchenUnitStart(studioCtx, preset).own).design;
}

/** Makes pieces as they are with nobody's height set in the project, then gives every piece the project's reach again. */
export function atUsualHeights<T>(scene: EditorScene, make: () => T): T {
  const { personHeight, maxReach } = scene;
  delete scene.personHeight; delete scene.maxReach;
  const made = make();
  Object.assign(scene, { personHeight, maxReach });
  scene.wardrobes.forEach(cabinet => applyMaxReach(cabinet.state, maxReach));
  return made;
}

/** The top of the worktop of a set's kitchen for the person the project is for: one height for all its floor units, as near
 * the person's as every one of them can stand. None where the project does not say how tall they are. */
function setWorktop(scene: EditorScene, pieces: readonly LaidPiece[], offer: SpecOffer): number | undefined {
  if (scene.personHeight === undefined) return undefined;
  const { studioCtx } = offer, floor = pieces.flatMap(({ piece }) => {
    const preset = 'kitchen' in piece && piece.kitchen.height === undefined ? offer.kitchenPresets.find(entry => entry.id === piece.kitchen.unit)?.item : undefined;
    const design = preset && kitchenStart(offer, preset.key);
    return design && followsWorktop(studioCtx, kitchenUnitStart(studioCtx, preset).own, design) ? [design] : [];
  });
  return suitedWorktop(studioCtx, scene.personHeight, floor);
}

function readSetSizes(offer: SpecOffer): SetSizes {
  const { studioCtx } = offer;
  // The business's corner allowance for kitchens, as a new unit is stamped with it (CORNER_STRIP): every profile states it.
  // Where its fronts and handles need more to pass (cornerStripWidth), a corner is laid out with that.
  const allowance = studioCtx.stamp.parameters.get('cornerStrip').defaultFor('kitchen'), unit = offer.kitchenPresets.map(entry => kitchenStart(offer, entry.id)).find(design => design !== undefined);
  const cornerGap = allowance === undefined || !unit ? allowance : cornerStripWidth(studioCtx, { ...unit, cornerStrip: allowance });
  const sized = (design: FurnitureDesign & { readonly d: number }) => {
    const { w } = furnitureModule(design).sizes(studioCtx, design);
    return { w: design.w, d: design.d, wRange: [w[0]!, w[1]!] as const };
  };
  /** The same of a new wardrobe or storage piece, with the filler strip it closes to a wall by. */
  const withStrip = (design: EditorDesign) =>
    ({ ...sized(design), ...(stripProblem(design, 'left') ? {} : { strip: startingStrip(design, 'left', studioCtx.stamp.parameters) }) });
  return {
    cornerGap,
    size(piece: SetPiece) {
      if ('kitchen' in piece) {
        const design = kitchenStart(offer, piece.kitchen.unit);
        return design ? { ...sized(design), panel: endPanelWidthOf(studioCtx, design) } : `There is no kitchen unit "${piece.kitchen.unit}" here.`;
      }
      if ('storage' in piece) {
        return offer.offersPreset(piece.storage.piece) ? withStrip(createEditorState(studioCtx, piece.storage.piece)) : `There is no storage piece "${piece.storage.piece}" here.`;
      }
      return offer.offersKind('wardrobe') ? withStrip(createEditorState(studioCtx)) : 'Wardrobes are not offered here.';
    },
  };
}

/** Where a set's frame stands in the scene: its back left corner and its turn. */
interface Frame { readonly x: number; readonly z: number; readonly turn: number }

/** A set's frame: against a wall, at a place, or, with neither, on the open floor beside what the scene has. */
function frameOf(offer: Pick<SpecOffer, 'studioCtx'>, scene: EditorScene, placement: SpecSet, path: string): Frame | { problem: { path: string; message: string } } {
  const { studioCtx } = offer;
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

/** The ends of a `fill` set's first row that come to a wall, a filler strip's width off it, as Fit between walls leaves
 * them (commands/fill-commands.ts), and the row between them. None at an end whose piece takes no strip (a kitchen, open
 * floor), where another row turns the corner, where no wall stands beside it, or where the row cannot be made that much
 * shorter. */
interface Stretch { readonly length: number | undefined; readonly frame: Frame; readonly strips: { readonly left: boolean; readonly right: boolean } }
function stretchOf(scene: EditorScene, placement: SpecSet, set: FurnitureSet, sizes: SetSizes, frame: Frame): Stretch {
  const length = fillLength(scene, placement), [leg, ...others] = set.legs, bare = { length, frame, strips: { left: false, right: false } };
  if (length === undefined || !leg) return bare;
  const { u, v } = unitAxes(frame.turn), turned = (at: 'left' | 'right') => others.some(other => other.turn === at);
  const strip = (at: 'left' | 'right'): number => {
    const own = (at === 'left') === !placement.mirrored, slot = own ? leg.floor[0] : leg.floor.at(-1), size = slot && isPieceSlot(slot) ? sizes.size(slot.piece) : undefined;
    if (!size || typeof size === 'string' || !size.strip || leg.clear?.[own ? 0 : 1] || turned(own ? 'left' : 'right')) return 0;
    // A small piece stood a strip's width off that end: whether there is a wall for a strip to close it to.
    const w = 10, x = at === 'left' ? size.strip + w / 2 : length - size.strip - w / 2;
    const probe = { id: 0, x: frame.x + u.x * x + v.x * size.d / 2, z: frame.z + u.z * x + v.z * size.d / 2, angle: frame.turn, w, d: size.d, h: 200 };
    return Math.abs((stripGap(probe, [], scene.studio, at) ?? 0) - size.strip) < .15 ? size.strip : 0;
  };
  const left = strip('left'), right = strip('right'), between = Math.round((length - left - right) * 10) / 10, range = legRange(leg, sizes);
  if (typeof range === 'string' || between < range[0]) return bare;
  return { length: between, frame: { ...frame, x: frame.x + u.x * left, z: frame.z + u.z * left }, strips: { left: !!left, right: !!right } };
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
  const frame = set && frameOf(offer, scene, placement, '');
  if (!set || !frame || 'problem' in frame) return null;
  const lengths = (placement.lengths ?? []).map(n => n ?? undefined), stretch = placement.fill ? stretchOf(scene, placement, set, setSizes(offer), frame) : undefined;
  if (stretch) lengths[0] = stretch.length;
  const layout = layoutSet(set, setSizes(offer), lengths);
  if ('problems' in layout) return null;
  return handed(layout, placement).map(laid => ({ ...placeOf(laid, stretch?.frame ?? frame), w: laid.w, d: laid.d, row: laid.row, ...(laid.ends ? { ends: laid.ends } : {}) }));
}

/** What a set takes before it stands anywhere, for the catalog: the floor at the lengths its rows start at (`width` along
 * the wall its first row stands against, `depth` out from it) and how long each row is and may be (`lengths`); null where
 * it does not lay out under the business. */
export function setExtent(set: FurnitureSet, offer: SpecOffer): { readonly floor: { readonly width: number; readonly depth: number };
  readonly rows: readonly { readonly usual: number; readonly least: number; readonly most: number }[] } | null {
  const sizes = setSizes(offer), layout = layoutSet(set, sizes);
  if ('problems' in layout) return null;
  const floor = setFootprint(layout.pieces), round = (v: number) => Math.round(v * 10) / 10;
  return { floor: { width: round(Math.max(floor.width, layout.lengths[0] ?? 0)), depth: round(floor.depth) },
    rows: set.legs.map((leg, l) => {
      const range = legRange(leg, sizes) as [number, number];
      return { usual: layout.lengths[l]!, least: range[0], most: range[1] };
    }) };
}

/** Why a set's first row does not go on the wall it is stood against: longer than the wall's free stretch from `from`,
 * said with the length that fits where the row can be made that long. */
function tooLongFor(scene: EditorScene, placement: SpecSet, set: FurnitureSet, sizes: SetSizes, length: number): string | null {
  const free = placement.against === undefined || placement.fill ? undefined : fillLength(scene, placement);
  if (free === undefined || length <= free + .05) return null;
  const range = legRange(set.legs[0]!, sizes) as [number, number], from = placement.from ?? 0;
  const fits = free >= range[0] - .05 ? `"lengths": [${free}] or "fill": true makes it fit (it can be ${range[0]}–${range[1]} cm)`
    : `it is at least ${range[0]} cm: stand it on a longer wall${from > 0 ? ' or nearer the wall\'s left end' : ''}`;
  return `Its first row is ${length} cm long and wall ${placement.against} has ${free} cm from ${from}: ${fits}.`;
}

/** A laid piece as the spec's own entry, standing where the frame puts it, with the filler strips of the row's ends. */
function entryOf(laid: LaidPiece, frame: Frame, ends: NonNullable<SpecWardrobe['strips']>) {
  const place = placeOf(laid, frame);
  const piece = laid.piece;
  if ('kitchen' in piece) return { kitchen: { ...piece.kitchen, place } as SpecKitchenUnit };
  const strips = Object.keys(ends).length ? { strips: ends } : {};
  if ('storage' in piece) return { storage: { ...strips, ...piece.storage, place } as SpecStorage };
  return { wardrobe: { ...strips, ...piece.wardrobe, place } as SpecWardrobe };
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
    const frame = frameOf(offer, scene, placement, path);
    if ('problem' in frame) return problems.push(frame.problem);
    const lengths = (placement.lengths ?? []).map(n => n ?? undefined);
    const stretch = placement.fill ? stretchOf(scene, placement, set, sizes, frame) : undefined;
    if (stretch) lengths[0] = stretch.length;
    const layout = layoutSet(set, sizes, lengths);
    if ('problems' in layout) return problems.push(...layout.problems.map(p => ({ path: `${path}.${p.path}`, message: p.message })));
    const long = tooLongFor(scene, placement, set, sizes, layout.lengths[0]!);
    if (long) return problems.push({ path: path + '.against', message: long });
    const worktop = setWorktop(scene, layout.pieces, offer);
    const pieces = handed(layout, placement), row = pieces.filter(laid => laid.leg === 0 && laid.row === 'floor').sort((a, b) => a.x - b.x);
    for (const laid of pieces) {
      const strips = { ...(stretch?.strips.left && laid === row[0] ? { left: true as const } : {}), ...(stretch?.strips.right && laid === row.at(-1) ? { right: true as const } : {}) };
      const entry = entryOf(laid, stretch?.frame ?? frame, strips), at = `${path}.${laid.path}`;
      if ('kitchen' in entry) out.kitchen.push({ u: entry.kitchen, path: at, worktop });
      else if ('storage' in entry) out.storage.push({ w: entry.storage, path: at });
      else out.wardrobes.push({ w: entry.wardrobe, path: at });
    }
  });
  return problems.length ? { problems } : out;
}
