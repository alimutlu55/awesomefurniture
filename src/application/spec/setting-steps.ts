import type { EditorState } from '../projects/editor-scene';
import { createMethodChoices } from '../commands/method-commands';
import { createLegOffer } from '../commands/leg-offer';
import { createTopChanges, type TopOffer } from '../commands/top-commands';
import { createTopLoadChoices } from '../commands/top-load-commands';
import { furnitureModule, standsInRuns, takesSlidingDoors } from '../../domain/furniture/furniture';
import { pieceCapabilities } from '../../domain/furniture/part-capabilities';
import { STAND_CHOICES, STAND_CHOICE_LABELS, offeredLegs, onFurnitureLegs, standChoices, type StandChoice } from '../../domain/furniture/stand-choice';
import { FURNITURE_LEG_ENTRY } from '../../domain/hardware/furniture-legs-hardware';
import { LEG_FINISHES, type LegFinishKey } from '../../domain/hardware/leg-finishes';
import { pieceVariant } from '../../domain/hardware/piece-variants';
import { legHeights, withLegs } from '../../domain/wardrobe/legs-change';
import { STRIP_SIDES, WALL_STRIP_MM, stripProblem, takesWallStrips, type StripSide } from '../../domain/wardrobe/wall-strips';
import { DRAWER_FRONT_MEANS, drawerFrontChoices, type DrawerFrontForm } from '../../domain/wardrobe/drawer-fronts';
import { shownStacks, type DrawerSizing } from '../../domain/wardrobe/drawer-stacks';
import { equalDoors } from '../../domain/wardrobe/equal-doors';
import { offeredRunners, runnerProduct } from '../../domain/hardware/piece-runner';
import { hasDrawers } from '../../domain/make/board-values';
import { runnerChoices } from '../../domain/make/runner-fit';
import { carriedFronts, showsFronts } from '../../domain/drawings/drawer-fronts';
import { DEFAULT_FRONT, MAX_SLIDING_LEAVES, SLIDING_TRACKS, leafKey, parseLeafKey, madeStyle, styleOverlays, type FrontOverlay, type FrontStyle, type LeafHandleOverride, type SlidingFronts } from '../../domain/wardrobe/front-styles';
import { resolveHandle, type HandleFinish, type HandleKind, type HandleSize } from '../../domain/wardrobe/handles';
import { resolveMaterials, type AccessoryFinish } from '../../domain/materials/configured-materials';
import { PARAMETERS, applies, param } from '../../domain/construction/parameters';
import { fieldChoices } from '../../domain/construction/field-choices';
import { frontRevealChoices } from '../../domain/construction/front-reveal-choices';
import { METHODS } from '../../domain/construction/methods';
import { HOB_KINDS, type HobKind, hasHob } from '../../domain/kitchen/hob-kinds';
import { isCabinetPiece } from '../../domain/make/board-values';
import { hasOwnTop } from '../../domain/wardrobe/top-values';
import { takesTopLoad, TOP_LOAD_HEIGHT, TOP_LOAD_KEYS, type TopLoadKey } from '../../domain/engine/physics/top-loads';
import { isFixture } from '../../domain/kitchen/kitchen-units';
import type { KitchenConstructionKey } from '../../domain/kitchen/kitchen-parameters';
import { cutRoundProblem } from '../../domain/pieces/piece-skirting';
import { SKIRTING } from '../../domain/construction/skirting-methods';
import { createSpecStrips } from './spec-strips';
import { oneOf, type GivenFields, type Means, type SpecStepDef, type StepOffer } from './spec-step-types';

/**
 * The steps that set how a whole piece is dressed and built, as Fronts, Size and Make set it: its handles and
 * their colour, its door style, overlay, reveal and kind of doors, sliding doors, one door's own style, handle and finish,
 * the metal of its fittings, how it stands, how its drawers show their fronts and what runners they are on, how it is built, and each kitchen setting
 * the Size panel shows (one step per length parameter with a field, read from the registry). Each runs the editor's own
 * command, so it is refused where the editor refuses it, with the editor's reason.
 */
const ids = (offer: StepOffer, collection: Parameters<StepOffer['studioCtx']['offered']>[0]) => offer.studioCtx.offered(collection).map(entry => entry.id);
const currentStyle = (design: EditorState) => design.fronts?.style ?? DEFAULT_FRONT.style;
const handleKind = (offer: Pick<StepOffer, 'studioCtx'>, design: EditorState, given: GivenFields, bay = 0) => {
  if (typeof given.kind === 'string' && given.kind !== 'piece') return given.kind;
  const own = typeof given.door === 'string' ? design.fronts?.leaves?.[given.door]?.handle
    : typeof given.fitting === 'number' ? design.secs[bay]?.[given.fitting - 1]?.handle : undefined;
  return own?.kind ?? resolveHandle(offer.studioCtx, resolveMaterials(design)).kind.key;
};
/** A handle's sizes as names: centre-to-centre millimetres, or "full". */
const handleSizes = (design: EditorState, offer: StepOffer, bay: number, given: GivenFields) =>
  ((offer.studioCtx.get('handles', handleKind(offer, design, given, bay))?.item.sizes ?? []) as readonly HandleSize[]).map(String);
const handleSize = { is: 'choice', what: 'Its size: centre-to-centre mm, or "full"', means: { full: 'As long as the front it is on.' }, of: handleSizes, optional: true, acceptNumber: true } as const;
const sizeOf = (value: string | number | undefined): HandleSize | undefined => value === undefined ? undefined : value === 'full' ? 'full' : Number(value);
/** A piece whose doors hang on it: a door style, overlay and reveal mean something only there. */
const hasFronts = (design: EditorState, offer: StepOffer): true | string => pieceCapabilities(offer.studioCtx, design).doors === true ? true : 'It has no doors of its own.';
const doorKinds = (design: EditorState, offer: StepOffer) =>
  ['none', 'hinged', 'glass', ...(takesSlidingDoors(design) && ids(offer, 'sliding-leaf-builds').length ? ['sliding'] : [])];
/** A piece whose fronts are made in its style: one that takes doors, or shows a drawer's front of ours. */
const hasStyledFronts = (design: EditorState, offer: StepOffer): true | string => showsFronts(design) ? true : hasFronts(design, offer);
/** A piece with a fitting that carries its own front: a drawer, a pull-out, a dishwasher. */
const hasCarriedFronts = (design: EditorState): true | string => carriedFronts(design) ? true : 'Nothing in it has a front of its own.';
/** A piece with drawers, where the business offers another runner than the one they run on. */
const hasRunnerChoice = (design: EditorState, offer: StepOffer): true | string => !hasDrawers(design) ? 'This piece has no drawers.'
  : offeredRunners(offer.studioCtx).some(r => r.key !== runnerProduct(offer.studioCtx, design).key) ? true : 'Its drawers are on the only drawer runner offered here.';
const slides = (design: EditorState) => !!design.fronts?.sliding;
/** A handle's settings are each left out where they stay: an example names the handle. */
const handleSample: SpecStepDef['sample'] = (_design, _at, offer) => { const kind = ids(offer, 'handles')[0]; return kind === undefined ? {} : { kind }; };
/** A front's own handle as a step gives it. */
const handleOf = (value: Readonly<Record<string, string | number>>): LeafHandleOverride => {
  if (value.kind === undefined && value.size === undefined && value.finish === undefined) throw new Error('Give the handle\'s "kind", "size" or "finish".');
  return { ...(value.kind !== undefined ? { kind: value.kind as HandleKind } : {}), ...(value.size !== undefined ? { size: sizeOf(value.size)! } : {}),
    ...(value.finish !== undefined ? { finish: value.finish as HandleFinish } : {}) };
};
const leafKeyOf = (at: { door: string; leaf: string; leafGiven: boolean }) => at.leafGiven ? at.leaf : at.door;
const kebab = (key: string) => key.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
/** The door styles the piece's fronts are not made in as they are finished now (madeStyle), each with what they would be made as. */
const stylesNotMade = (design: EditorState, offer: StepOffer, door?: string) => {
  const styled = { ...design, materials: resolveMaterials(design) };
  const at = door ? parseLeafKey(door) : undefined, leaves = design.fronts?.leaves;
  const own = door && at ? leaves?.[door]?.decor ?? leaves?.[leafKey(at.bay, at.row)]?.decor : undefined;
  return Object.fromEntries(ids(offer, 'front-styles').flatMap(style => {
    const made = madeStyle(offer.studioCtx, styled, own, style).key;
    return made === style ? [] : [[style, `Not made in this finish (${own ?? styled.materials.frontDecorId}). The front uses "${made}" until you choose a compatible finish (catalog topic door-styles, finishTypes).`]];
  }));
};
const TRACKS: Readonly<Record<`${typeof SLIDING_TRACKS[number]}`, string>> = { 2: 'Two tracks: the leaves alternate back and front.', 3: 'Three tracks, one leaf on each: two leaves can be pushed behind the third.' };
/** What the names of the choices below mean. The names of LENGTHS are lengths: the field says what of. */
const LENGTHS: Means = {};
const LEG_COLOURS = Object.fromEntries(LEG_FINISHES.map(({ key, label, colour }) => [key, `${label}, ${colour}.`]));
const HOB_MEANS = Object.fromEntries(HOB_KINDS.map(({ key, label, hood }) => [key, `${label}: a hood hangs at least ${hood} cm over the worktop, unless the studio says otherwise.`]));
const STRIP_MEANS: Readonly<Record<StripSide, string>> = { left: 'To the wall on its left.', right: 'To the wall on its right.', top: 'To the ceiling.' };
const TOP_EDGE_MEANS = { square: 'As it is cut.', rounded: 'Rounded over at the top, and underneath too where it stands out.', slanted: 'Cut away underneath, so a thick top looks thin; it has to stand out.' };
const SIZING_MEANS: Readonly<Record<DrawerSizing, string>> = { equal: 'All of one height.', growing: 'Each a little taller than the one over it.' };
/** What a piece's top may be, as Legs & top offers it (commands/top-commands.ts), in the words a step takes. */
const topOptions = (design: EditorState, offer: StepOffer, row: keyof TopOffer) => createTopChanges({ studioCtx: offer.studioCtx }).topOffer(design)[row];
/** What may be put on the piece's top, as Size offers it. */
const onTopOffer = (design: EditorState, offer: StepOffer) => createTopLoadChoices({ studioCtx: offer.studioCtx }).topLoadOffer(design);
/** A thickness this piece can give its top as it stands: another than it has, where one goes. */
const topSample = (design: EditorState, offer: StepOffer) => {
  const { topOffer, topChange } = createTopChanges({ studioCtx: offer.studioCtx }), rows = topOffer(design).thickness;
  const thickness = (rows.find(o => !o.chosen && 'design' in topChange(design, { thicknessMm: o.mm })) ?? rows.find(o => o.chosen))?.key;
  return thickness === undefined ? {} : { thickness };
};
const topValues = (row: keyof TopOffer) => (design: EditorState, offer: StepOffer) => topOptions(design, offer, row).map(o => o.key);
const topRefused = (row: keyof TopOffer) => (design: EditorState, offer: StepOffer) =>
  Object.fromEntries(topOptions(design, offer, row).flatMap(o => o.blocked ? [[o.key, o.blocked]] : []));
/** The piece as legs would first carry it, for what they offer it; one on legs as it is. */
const onSomeLegs = (design: EditorState, offer: StepOffer) => onFurnitureLegs(design) ? { design } : withLegs(offer.studioCtx, design);
const stoodHeights = (design: EditorState, offer: StepOffer, style: unknown) => {
  const leg = offeredLegs(offer.studioCtx).find(l => l.key === style) ?? pieceVariant(offer.studioCtx, design, FURNITURE_LEG_ENTRY);
  return legHeights(offer.studioCtx, design, leg).map(mm => String(mm / 10));
};
/** The heights the piece cannot stand at as it is, each with why. */
const legsRefused = (design: EditorState, offer: StepOffer): Record<string, string> => {
  const stood = onSomeLegs(design, offer);
  if ('refusal' in stood) return Object.fromEntries(stoodHeights(design, offer, undefined).map(cm => [cm, stood.refusal]));
  return Object.fromEntries(createLegOffer({ studioCtx: offer.studioCtx }).legOffer(stood.design).heights.flatMap(h => h.blocked ? [[String(h.mm / 10), h.blocked]] : []));
};
const methodFamilies = METHODS.families.filter(family => family.inMake);

const PIECE_SETTING_STEPS: readonly SpecStepDef[] = [
  STYLE_STEP,
  { key: 'handle', sets: true, does: 'Sets the handles of every door and drawer front of the piece: the handle, its size (centre-to-centre mm, or "full") and its colour, as Fronts does.',
    fields: {
      kind: { is: 'choice', what: 'The handle', of: (_d, offer) => ids(offer, 'handles'), optional: true, topic: 'handles' },
      size: handleSize,
      finish: { is: 'choice', what: 'Its colour', of: (_d, offer) => ids(offer, 'handle-finishes'), optional: true, topic: 'handle-colours' },
    }, tools: ['piece:handles'], sample: handleSample,
    run: ({ design, commands, value, offer }) => {
      if (value.kind === undefined && value.size === undefined && value.finish === undefined) throw new Error('Give the handle\'s "kind", "size" or "finish".');
      if (value.kind !== undefined || value.size !== undefined) commands.setHandle(handleKind(offer, design, value), sizeOf(value.size), value.finish as HandleFinish | undefined);
      else if (value.finish !== undefined) commands.setHandleFinish(value.finish as HandleFinish);
    } },
  { key: 'fittings-metal', sets: true, does: 'Sets the colour of the metal fittings inside the piece (rails, hinges, runners), as Fronts does.',
    fields: { finish: { is: 'choice', what: 'The colour', of: (_d, offer) => ids(offer, 'accessory-finishes'), topic: 'metal-colours' } }, tools: ['piece:handles'],
    run: ({ commands, value }) => { commands.setAccessoryFinish(value.finish as AccessoryFinish); } },
  { key: 'door-kind', sets: true, does: 'Sets the piece\'s doors: none (open), hinged, glass (hinged glass doors), or sliding (leaves on a track across the front), as Fronts offers.',
    fields: { kind: { is: 'choice', what: 'Its doors', of: doorKinds, topic: 'door-styles' } }, tools: ['piece:handles'], applies: hasFronts,
    run: ({ design, commands, value }) => {
      if (value.kind === 'sliding') { commands.setSlidingDoors({}); return; }
      if (slides(design)) commands.setSlidingDoors(null);
      commands.setDoors(value.kind as EditorState['doors']);
    } },
  { key: 'door-style', sets: true, does: 'Sets how the piece\'s doors and drawer fronts are made (Slab, Shaker…), as Fronts does.',
    fields: { style: { is: 'choice', what: 'The door style', of: (_d, offer) => ids(offer, 'front-styles'), topic: 'door-styles', notes: stylesNotMade } }, tools: ['piece:handles'], applies: hasStyledFronts,
    run: ({ commands, value }) => { commands.setFrontStyle(value.style as FrontStyle); } },
  { key: 'door-overlay', sets: true, does: 'Sets how the doors sit on the carcass: over its edges (full or half overlay) or set in between them (inset), where the door style hangs so.',
    fields: { overlay: { is: 'choice', what: 'How they sit', topic: 'door-styles',
      of: (design, offer) => {
        const style = offer.studioCtx.get('front-styles', currentStyle(design))?.item, offered = offer.studioCtx.offered('front-overlays');
        return style ? styleOverlays(style, offered.map(o => o.item)).map(o => o.key) : offered.map(o => o.id);
      } } }, tools: ['piece:handles'], applies: hasFronts,
    run: ({ commands, value }) => { commands.setFrontOverlay(value.overlay as FrontOverlay); } },
  { key: 'door-reveal', sets: true, does: 'Sets the gap round each door and drawer front, in millimetres.',
    fields: { reveal: { is: 'number', what: 'The gap in mm', min: 0, max: 10,
      range: (design, offer) => ({ kind: 'list', values: frontRevealChoices(offer.studioCtx, design, offer.limits), title: '', disabled: false }) } }, tools: ['piece:handles'], applies: hasFronts,
    run: ({ commands, value }) => { commands.setFrontReveal(Number(value.reveal)); } },
  { key: 'sliding', does: 'Changes the sliding doors (turning them on first): how many leaves, the tracks, what carries them, how a leaf is made, soft close.',
    fields: {
      leaves: { is: 'number', what: 'How many leaves', min: 2, max: MAX_SLIDING_LEAVES, whole: true, optional: true },
      tracks: { ...oneOf('The tracks', TRACKS), optional: true },
      carriage: { ...oneOf('What carries them', { bottom: 'They run on rollers on a track in the base.', top: 'They hang from a track under the top.' }), optional: true },
      build: { is: 'choice', what: 'How a leaf is made: a frameless board, or an aluminium frame round its infill', of: (_d, offer) => ids(offer, 'sliding-leaf-builds'), optional: true, topic: 'sliding-doors' },
      softClose: { ...oneOf('Soft-close dampers on every leaf', { yes: 'Each leaf is slowed and drawn shut at the end of its travel.', no: 'No dampers.' }), optional: true },
    }, tools: ['piece:handles'],
    applies: design => takesSlidingDoors(design) ? true : `A ${furnitureModule(design).noun} takes no sliding doors.`,
    run: ({ commands, value }) => {
      const change: SlidingFronts = {
        ...(value.leaves !== undefined ? { leaves: Number(value.leaves) } : {}), ...(value.tracks !== undefined ? { tracks: Number(value.tracks) as 2 | 3 } : {}),
        ...(value.carriage !== undefined ? { carriage: value.carriage as 'bottom' | 'top' } : {}), ...(value.build !== undefined ? { build: value.build as 'board' | 'aluminium' } : {}),
        ...(value.softClose !== undefined ? { softClose: value.softClose === 'yes' } : {}),
      };
      commands.setSlidingDoors(change);
    } },
  { key: 'leaf-style', sets: true, does: 'Gives one door (an opening, "bay.row", or one leaf, "bay.row.leaf") its own door style, or "piece" to follow the piece\'s.',
    fields: { door: { is: 'door' }, style: { is: 'choice', what: 'Its style', of: (_d, offer) => ['piece', ...ids(offer, 'front-styles')], topic: 'door-styles', notes: stylesNotMade } },
    tools: ['front:leaf-front'], applies: hasFronts,
    run: ({ commands, at, value }) => { commands.setLeafStyle(leafKeyOf(at), value.style === 'piece' ? null : value.style as FrontStyle); } },
  { key: 'leaf-handle', sets: true, does: 'Gives one door its own handle: the handle, its size or its colour; or "piece" as kind to follow the piece\'s.',
    fields: {
      door: { is: 'door' },
      kind: { is: 'choice', what: 'Its handle', of: (_d, offer) => ['piece', ...ids(offer, 'handles')], optional: true, topic: 'handles' },
      size: handleSize,
      finish: { is: 'choice', what: 'Its colour', of: (_d, offer) => ids(offer, 'handle-finishes'), optional: true, topic: 'handle-colours' },
    }, tools: ['front:leaf-front'], applies: hasFronts, sample: handleSample,
    run: ({ commands, at, value }) => {
      if (value.kind === 'piece') { commands.setLeafHandle(leafKeyOf(at), null); return; }
      commands.setLeafHandle(leafKeyOf(at), handleOf(value));
    } },
  { key: 'fitting-style', sets: true, does: 'Gives the front of one fitting (a drawer, a pull-out, a dishwasher) its own style, or "piece" to follow the piece\'s. A drawer behind a door is a plain board whatever its style.',
    fields: { bay: { is: 'bay' }, fitting: { is: 'fitting' }, style: { is: 'choice', what: 'Its style', of: (_d, offer) => ['piece', ...ids(offer, 'front-styles')], topic: 'door-styles', notes: stylesNotMade } },
    tools: ['fitting:drawer-front'], applies: hasCarriedFronts,
    run: ({ commands, at, value }) => { commands.editItem(at.bay, at.fitting, { style: value.style === 'piece' ? null : value.style as FrontStyle }); } },
  { key: 'fitting-handle', sets: true, does: 'Gives the front of one fitting (a drawer, a pull-out, a dishwasher) its own handle: the handle, its size or its colour; or "piece" as kind to follow the piece\'s.',
    fields: {
      bay: { is: 'bay' }, fitting: { is: 'fitting' },
      kind: { is: 'choice', what: 'Its handle', of: (_d, offer) => ['piece', ...ids(offer, 'handles')], optional: true, topic: 'handles' },
      size: handleSize,
      finish: { is: 'choice', what: 'Its colour', of: (_d, offer) => ids(offer, 'handle-finishes'), optional: true, topic: 'handle-colours' },
    }, tools: ['fitting:drawer-front'], applies: hasCarriedFronts, sample: handleSample,
    run: ({ commands, at, value }) => { commands.editItem(at.bay, at.fitting, { handle: value.kind === 'piece' ? null : handleOf(value) }); } },
  { key: 'leaf-finish', sets: true, does: 'Gives one door its own finish (a glass or mirror door among wood ones), or "piece" to follow the piece\'s fronts.',
    fields: { door: { is: 'door' }, decor: { is: 'choice', what: 'Its finish, a decor id', topic: 'finishes',
      of: (_d, offer) => ['piece', ...offer.studioCtx.offered('materials').filter(m => (m.item.allowedZones as readonly string[]).includes('fronts')).map(m => m.id)] } },
    tools: ['front:leaf-material'], applies: hasFronts,
    run: ({ commands, at, value }) => { commands.setLeafDecor(leafKeyOf(at), value.decor === 'piece' ? null : String(value.decor)); } },
  { key: 'stand', sets: true, does: 'Sets how the piece stands: on a plinth, on legs in sight, on the floor, or hung on the wall, as Size offers for its kind. On legs, `legs` is which ones, `height` how tall '
      + '(the piece keeps its height: the inside gives up the difference) and `colour` a wooden leg\'s; metal legs take the handles\' colour. Give only what changes: a piece already on legs keeps the rest.',
    fields: {
      stand: { is: 'choice', what: 'How it stands', means: STAND_CHOICE_LABELS, of: (design, offer) => standChoices(offer.studioCtx, design), names: STAND_CHOICES },
      legs: { is: 'choice', what: 'Which legs, with "legs"', of: (_d, offer) => offeredLegs(offer.studioCtx).map(leg => leg.key), optional: true, topic: 'hardware' },
      height: { is: 'choice', what: 'How tall the legs are, in cm', means: LENGTHS, of: (design, offer, _bay, given) => stoodHeights(design, offer, given.legs), refused: legsRefused, acceptNumber: true, optional: true },
      colour: { ...oneOf('A wooden leg\'s colour', LEG_COLOURS), optional: true },
    }, tools: ['piece:legs-top'], room: true,
    applies: (design, offer) => standChoices(offer.studioCtx, design).length > 1 ? true : `A ${furnitureModule(design).noun} stands one way only.`,
    run: ({ piece, value }) => {
      const { legs: style, height, colour } = value, chosen = style !== undefined || height !== undefined || colour !== undefined;
      if (value.stand !== 'legs') {
        if (chosen) throw new Error('"legs", "height" and "colour" are for a piece on legs: give "stand": "legs" with them.');
        piece!.commands.setPieceStand(value.stand as StandChoice);
        return;
      }
      if (chosen) piece!.commands.setLegs({ style: style === undefined ? undefined : String(style), heightMm: height === undefined ? undefined : Math.round(Number(height) * 10), finish: colour as LegFinishKey | undefined });
      else piece!.commands.setPieceStand('legs');
    } },
  { key: 'hob-kind', sets: true, does: 'Sets the kind of hob, on a hob or a cabinet with one built in. A hood over it may then hang too low: check names it with the height it needs.',
    fields: { kind: { is: 'choice', what: 'The kind of hob', means: HOB_MEANS, of: (_d, offer) => ids(offer, 'hob-kinds'), names: HOB_KINDS.map(kind => kind.key) } }, tools: ['piece:resize'], room: true,
    offeredOn: design => hasHob(design), applies: design => hasHob(design) ? true : 'It has no hob.',
    run: ({ piece, value }) => { piece!.commands.setHobKind(value.kind as HobKind, piece!.cabinet); } },
  { key: 'filler-strip', sets: true, does: 'Puts a filler strip on one side of the piece, sets how wide it is, or takes it off, as Size does: a narrow board in the fronts\' colour that closes the gap to '
    + 'the wall beside it or to the ceiling. Where the gap is another one, the carcass gives way on that side and its other side stays.',
    fields: {
      side: { is: 'choice', what: 'Which side', means: STRIP_MEANS, of: design => STRIP_SIDES.filter(side => !stripProblem(design, side)), names: STRIP_SIDES,
        refused: design => Object.fromEntries(STRIP_SIDES.flatMap(side => { const why = stripProblem(design, side); return why ? [[side, why]] : []; })) },
      width: { is: 'number', what: 'Its width in cm; left out, the gap there is, else the usual width', min: WALL_STRIP_MM.min / 10, max: WALL_STRIP_MM.max / 10, optional: true },
      strip: { ...oneOf('Put it on (left out) or take it off', { on: 'It is put on, or keeps its place at the width given.', off: 'It is taken off.' }), optional: true },
    }, tools: ['piece:legs-top'], room: true, offeredOn: takesWallStrips,
    applies: design => STRIP_SIDES.map(side => stripProblem(design, side)).every(why => why !== null) ? stripProblem(design, 'left')! : true,
    run: ({ piece, offer, value }) => {
      const refused = createSpecStrips({ studioCtx: offer.studioCtx }).putStrip(piece!, value.side as StripSide, value.strip === 'off' ? null : value.width as number | undefined);
      if (refused) throw new Error(refused);
    } },
  { key: 'up-to-ceiling', sets: true, does: 'Makes the piece as high as it can still be stood up under the ceiling, and closes the rest with a filler strip in the fronts\' colour, as Size does. Refused '
    + 'where the ceiling is not level over it, or is out of its reach.',
    fields: {}, tools: ['piece:resize'], room: true, offeredOn: takesWallStrips, applies: design => stripProblem(design, 'top') ?? true,
    run: ({ piece, offer }) => {
      const refused = createSpecStrips({ studioCtx: offer.studioCtx }).fitCeiling(piece!);
      if (refused) throw new Error(refused);
    } },
  { key: 'drawer-fronts', sets: true, does: 'Sets how the drawers show their fronts where no door covers them, as Fronts › Drawers does: inside the frame (inner) or over its edges (overlay).',
    fields: { form: { is: 'choice', what: 'How they show', means: DRAWER_FRONT_MEANS, of: design => drawerFrontChoices(design), names: ['inner', 'overlay'] } }, tools: ['piece:handles'],
    applies: design => drawerFrontChoices(design).length ? true : 'Its drawer fronts are set one way only.',
    run: ({ piece, value }) => { piece!.commands.setDrawerFronts(value.form as DrawerFrontForm); } },
  { key: 'top', sets: true, does: 'Sets the piece\'s top board, as Size does: cut thicker than the sides (the piece keeps its height, the inside gives up the difference), standing out past the '
      + 'fronts, which then end under it (`flush` is behind them, 0 level with them), and past both sides, and its edge where it is seen (`slanted` is cut away underneath, so a thick top looks thin). '
      + 'Give any of them; the piece\'s width and depth stay its carcass\'s, and the report\'s `topBoard` gives the size over all.',
    fields: {
      thickness: { is: 'choice', what: 'How thick, in mm (the thickness of the piece\'s boards gives it back to them)', means: LENGTHS, of: topValues('thickness'), acceptNumber: true, optional: true },
      front: { is: 'choice', what: 'How far past the fronts, in mm, or "flush"', means: { flush: 'Behind the fronts, as every other board of the carcass.' }, of: topValues('front'), refused: topRefused('front'), acceptNumber: true, optional: true },
      sides: { is: 'choice', what: 'How far past each side, in mm', means: LENGTHS, of: topValues('side'), refused: topRefused('side'), acceptNumber: true, optional: true },
      edge: { is: 'choice', what: 'Its edge', means: TOP_EDGE_MEANS, of: (_d, offer) => offer.studioCtx.offeredMethods('top-edge').map(m => m.key), names: METHODS.methodsOf('top-edge').map(m => m.key), optional: true },
    }, tools: ['piece:legs-top'], room: true, offeredOn: isCabinetPiece,
    applies: design => hasOwnTop(design) ? true : 'Only a wardrobe or a storage piece with one level top has a top of its own.',
    sample: (design, _at, offer) => topSample(design, offer),
    run: ({ piece, value }) => {
      const mm = (field: string) => value[field] === undefined ? undefined : value[field] === 'flush' ? null : Number(value[field]);
      if (Object.keys(value).length === 0) throw new Error('Give the top\'s "thickness", "front", "sides" or "edge".');
      piece!.commands.setTop({ thicknessMm: mm('thickness'), frontMm: mm('front'), sideMm: mm('sides') ?? undefined, edge: value.edge === undefined ? undefined : String(value.edge) });
    } },
  { key: 'on-top', sets: true, does: 'Says what stands or sits on the piece\'s top, as Size does: Design check counts whether the top, and the legs or the wall hangers under it, hold that. '
      + 'A bench starts with people on it, a TV unit with a television, the rest with everyday things; the report gives it as `onTop`. A top that is too weak is a finding, with the thicker top that holds it.',
    fields: { what: { is: 'choice', what: 'What is on it', of: (design, offer) => onTopOffer(design, offer).filter(o => !o.blocked).map(o => o.key), names: TOP_LOAD_KEYS,
      refused: (design, offer) => Object.fromEntries(onTopOffer(design, offer).flatMap(o => o.blocked ? [[o.key, o.blocked]] : [])) } },
    tools: ['piece:resize'], room: true, offeredOn: isCabinetPiece,
    applies: design => takesTopLoad(design) ? true : `Only a wardrobe or a storage piece with one level top, ${TOP_LOAD_HEIGHT} cm high at most, has things put on it.`,
    run: ({ piece, value }) => { piece!.commands.setOnTop(value.what as TopLoadKey); } },
  { key: 'drawer-sizing', sets: true, does: 'Sets out the fronts of drawers standing one over another, where they show over the carcass: all equal, or growing towards '
    + 'the floor (each a little taller than the one over it). The drawers follow their fronts. For the whole piece, or one bay.',
    fields: {
      way: oneOf('How the fronts share their height', SIZING_MEANS),
      bay: { is: 'number', what: 'One bay only, by number, 1 the left one; left out, the whole piece', min: 1, max: 6, optional: true,
        range: design => ({ kind: 'list', values: Array.from({ length: design.n }, (_, i) => i + 1), title: '', disabled: false }) },
    }, tools: ['piece:handles'],
    applies: (design, offer) => frontStacks(offer.studioCtx, design).length ? true : 'No drawers stand one over another in it with their fronts over the carcass.',
    run: ({ commands, value }) => { commands.setDrawerSizing(value.way as DrawerSizing, value.bay === undefined ? {} : { bay: Number(value.bay) - 1 }); } },
  { key: 'equal-doors', sets: true, does: 'Makes the hinged doors across the piece equally wide, to the millimetre: its partitions move to where the doors meet, and the boards and '
    + 'fittings behind follow. Where some are pairs and others single only because one is a little too wide for a single door, all come out alike. They stay equal when '
    + 'the piece is then made wider or narrower.',
    fields: {}, tools: ['piece:handles'],
    applies: (design, offer) => {
      const made = equalDoors(offer.studioCtx, design);
      return !made ? 'No two hinged doors stand side by side across it.' : 'refused' in made ? made.refused : true;
    },
    run: ({ commands }) => { commands.makeDoorsEqual(); } },
  { key: 'drawer-runner', sets: true, does: 'Puts every drawer of the piece on one runner, of those the studio offers: the boxes are cut and the sides drilled for it. '
      + 'Where it does not carry the drawer walls the piece has, the boxes change with it (its note says to what).',
    fields: { runner: { is: 'choice', what: 'Which runner', topic: 'hardware',
      of: (design, offer) => { const { refused } = runnerChoices(offer.studioCtx, design); return offeredRunners(offer.studioCtx).map(r => r.key).filter(id => !(id in refused)); },
      notes: (design, offer) => runnerChoices(offer.studioCtx, design).said,
      refused: (design, offer) => runnerChoices(offer.studioCtx, design).refused } }, tools: ['piece:handles'], applies: hasRunnerChoice,
    run: ({ commands, value }) => { commands.setDrawerRunner(String(value.runner)); } },
  { key: 'build-method', sets: true, does: 'Sets how the piece is built, for one family of methods (its carcass, joints, back or drawer boxes), as Make\'s switches do.',
    fields: {
      family: { is: 'choice', what: 'Which', of: () => methodFamilies.map(f => f.key), names: methodFamilies.map(f => f.key), topic: 'building-methods' },
      method: { is: 'choice', what: 'The method', topic: 'building-methods',
        of: (_d, offer, _b, given) => !methodFamilies.some(f => f.key === given.family) ? []
          : (offer.studioCtx?.offeredMethods(String(given.family)) ?? METHODS.methodsOf(String(given.family))).map(m => m.key) },
    }, tools: ['piece:make'],
    run: ({ design, offer, value }) => {
      if (!offer.studioCtx) throw new Error('How a piece is built cannot be set here.');
      const change = createMethodChoices({ studioCtx: offer.studioCtx }).chooseMethod(design, String(value.family), String(value.method));
      if ('refusal' in change) throw new Error(change.refusal);
      if (change.design.construction) design.construction = change.design.construction;
    } },
];

/** Each setting the Size panel shows a kitchen unit, as a step of its own: its key from the parameter's (plinthHeight is
 * "plinth-height"), its range what the business allows on this unit (B76), its command the field's. */
const KITCHEN_SETTING_STEPS: readonly SpecStepDef[] = PARAMETERS.filter(p => p.field && p.measure === 'length').map(parameter => {
  const key = parameter.key as KitchenConstructionKey;
  return {
    key: kebab(key), sets: true, does: `Sets this unit's ${parameter.label.toLowerCase()} (${parameter.unit}), as a kitchen unit's Size panel does: this unit only, not the run it stands in.`,
    sample: (design, _at, offer) => ({ value: param(offer.studioCtx, design, key) }),
    fields: { value: { is: 'number', what: `${parameter.label} in ${parameter.unit}`, min: parameter.platform.min, max: parameter.platform.max,
      range: (design, offer) => fieldChoices(offer.limits.limitFor(offer.studioCtx, key, design), param(offer.studioCtx, design, key)) } },
    tools: ['piece:resize'], room: true, offeredOn: design => standsInRuns(design) && !isFixture(design),
    applies: (design, offer) => standsInRuns(design) && !isFixture(design) && applies(offer.studioCtx, design, key) ? true : `It has no ${parameter.label.toLowerCase()} to set.`,
    run: ({ piece, value }) => { piece!.commands.setKitchenConstruction(key, Number(value.value)); },
  } satisfies SpecStepDef;
});

export const SETTING_STEPS: readonly SpecStepDef[] = [...PIECE_SETTING_STEPS, ...KITCHEN_SETTING_STEPS];
