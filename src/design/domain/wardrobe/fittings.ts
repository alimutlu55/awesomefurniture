/**
 * Fittings: every kind of thing that goes inside a bay of a wardrobe or a kitchen cabinet (drawer, shelf,
 * rail, cupboard door, sink...). An entry with `kitchen` belongs to kitchen cabinets; the others to wardrobes.
 *
 * THIS IS THE ONLY PLACE THAT DEFINES A FITTING KIND. The catalogue (`MODS`), the planner's size
 * limits, the saved-project format, the purposes each kind offers, the Add item menu (order, group,
 * label), the zone colour and label in layout diagrams, and the icon all come from this list.
 *
 * TO ADD A FITTING KIND: append one entry, say what it is (`nature`: part-natures.ts) and run `npm test`. tests/architecture/fittings.test.ts
 * walks every entry through every place above and names what is missing. What else it is stands once each. It does not
 * compile without:
 *   - the hardware it is built with, if any: its key here (`hardware`) and its entry in the catalogue's hardware-registry.ts,
 *     which Make's names and icons, the hardware list, the prices and the load checks read. Make sets out by itself what is
 *     sold as a set; anything else is placed by code in build/domain/ (every-fitting-built.test.ts says when it is not);
 *   - its body, in furniture/domain/fit/fitting-bodies.ts;
 *   - how it is drawn in 3D, for one that suits a wardrobe: view-3d/presentation/fitting-renderer.ts (`CONTENTS`).
 * It compiles without these:
 *   - how one only for kitchen units is drawn in 3D: a plain front until kitchen-fitting-renderer.ts draws it;
 *   - its picture in the Add item menu, in room/presentation/picker-preview.ts (fitting-preview.test.ts asks for it);
 *   - its names in the six languages, in kit/presentation/i18n/locales/ (untranslated-words.test.ts asks for them);
 *   - how many possessions it holds, in planner/wardrobe-planner.js (`capacitiesOf`), if it holds any.
 * Something that simply stands on a shelf (bags, hats...) is not a fitting: add it to possessions.ts.
 *
 * Sizes are centimetres. Where a maker's hardware sets them (a pull-out frame, waste bins), fit-proof.test.ts holds them to
 * the maker's own sizes. Prices are the catalogue's relative price units.
 */
import { ZONE_PRIORITY as Z } from './zone-style';
import type { ZoneStyle } from './zone-style';
import type { Purpose } from './purposes';
import type { Nature } from './part-natures';
import { SHELF_POSSESSIONS } from './possessions';

import type { KitchenUnitKey } from '../kitchen/kitchen-units';

/** The groups of the Add item menu, in the order they stand, each with its icon by name. A new one shows by itself where
 * something of it is offered. */
export const FITTING_GROUPS = [
  { key: 'hanging', label: 'Hanging', icon: 'short' },
  { key: 'shelves', label: 'Shelves', icon: 'shelf' },
  { key: 'drawers', label: 'Drawers', icon: 'drawer' },
  { key: 'storage', label: 'Storage', icon: 'seasonal' },
  { key: 'doors', label: 'Doors', icon: 'cabinet' },
  { key: 'appliances', label: 'Appliances', icon: 'oven' },
] as const;
export type MenuGroup = typeof FITTING_GROUPS[number]['key'];

/** What a fitting kind is like. Rules ask for a trait, never for a list of kinds, so a new kind only
 * declares its traits here. Add a trait only when rules in more than one place need it. */
export const FITTING_TRAITS = Object.freeze({
  hanging: 'Hangs garments on a rail (including a pull-down rail).',
  fixedRail: 'A rail at a fixed height; it can face front in a shallow wardrobe.',
  drawerBox: 'A box that pulls out (drawer, basket); its top must be within drawer reach.',
  pullout: 'Pulls out towards you and is reached at its top edge.',
  openShelf: 'An open shelf; folded clothes at the back of a deep wardrobe are harder to reach.',
  foldedStacks: 'Holds stacks of folded clothes when its purpose is folded clothes or trousers.',
  front: 'Shows its own front (a drawer front, a door, an appliance) instead of standing behind the cabinet doors.',
  sideHandle: 'Has a side-hung door or upright side handle whose left or right side can be chosen.',
  filler: 'A fixed filler or corner cover panel with no interior storage.',
  appliance: 'A fixture or appliance (sink, hob, oven, fridge): a duplicated cabinet gets plain storage in its place.',
  worktop: 'Sits in the worktop above its cabinet (sink, hob).',
  cargoPullout: 'A pull-out wire or solid basket cargo unit on runners with front fixing brackets.',
  splitDoor: 'Its door splits into a lower and an upper door in a tall housing (a fridge over a freezer: kitchen-fronts.ts fridgeSplit).',
  blindCorner: 'A blind-corner pull-out: its front is a hinged door and a fixed blind panel tucked into the corner (cornerFrontSplit).',
  seated: 'In a kitchen unit it stands on a board (a cupboard, an open shelf, an oven): the unit\'s base, or a fixed shelf of its own when it is over another fitting.',
  opening: 'Open room between boards put to a use (folded clothes, boxes, shoes, or left free), not a product with a body: the boards around it are shelf boards in their own right.',
});
export type FittingTrait = keyof typeof FITTING_TRAITS;

/** How a front opens. 'slide': a sliding door leaf running on a track across the front (sliding-doors.ts); no fitting
 * opens this way, only a wardrobe's sliding doors. */
export type FrontOpening = 'side' | 'up' | 'down' | 'pull' | 'fixed' | 'slide';

/** What a fitting needs to go in a piece (fitting-fit.ts), whatever the piece is called. */
export interface FittingFits {
  /** Narrowest opening it fits in. */
  readonly minWidth: number;
  /** Widest opening it fits in, for an appliance or mechanism made in set widths (an oven fits a 60 cm housing, a corner
   * pull-out a 90–120 cm blind corner unit). Leave out when it is made to any width. */
  readonly maxWidth?: number;
  /** Shallowest piece it fits in. */
  readonly minDepth: number;
  /** How the piece must stand: `worktop`, under a worktop it sits in (a sink, a hob); `hung`, hung on a wall with nothing
   * under it (a cooker hood). Leave out when any piece will do. */
  readonly stands?: 'worktop' | 'hung';
  /** A built-in appliance (an oven, a fridge, a dishwasher) or a fitting that hangs its own front on the carcass (a flap, a
   * corner's door, a cover): it needs its own front in the piece's face, never a door over it, so a piece whose doors
   * stand in front of its fittings (a wardrobe's) cannot take it. */
  readonly ownFront?: true;
}
export interface FittingDef {
  readonly key: string;
  /** What it is, physically (part-natures.ts): whether it can be the thing chosen and whether Make sets something out for
   * it follow from this, never from the kind. */
  readonly nature: Nature;
  /** The keys this kind answered to before it was renamed (D10). Its generated height parameters keep them too. */
  readonly formerKeys?: readonly string[];
  /** The kinds merged into this one, that were the same thing under another name (C4, D4: a kitchen's cutlery and pan
   * drawers are drawers): a design saved with one opens with this kind (serialization/merged-fittings.ts). Unlike a rename,
   * their height settings do not move onto this kind's: its own cover every kind of piece. */
  readonly mergedKeys?: readonly string[];
  /** Catalogue name. */
  readonly name: string;
  /** One-letter code used in compact layout summaries. */
  readonly code: string;
  /** Default height when added. */
  readonly height: number;
  readonly min: number;
  readonly max: number;
  /** What it needs of the opening and the piece it goes in (D4: fit rules, not product): furniture/fitting-fit.ts reads it
   * for every kind of piece. Its least height is its `min`. */
  readonly fits: FittingFits;
  readonly price: number;
  /** Purpose a new fitting of this kind starts with. */
  readonly purpose: Purpose;
  /** Purposes the inspector offers for it, in menu order. The first is usually `purpose`. */
  readonly purposes: readonly Purpose[];
  /** Shelves also offer every possession that stands on a shelf (handbags...). */
  readonly holdsShelfPossessions?: boolean;
  /** Where the planner's own limits differ from the editor's. Leave out when they are the same. */
  readonly planner?: { readonly min?: number; readonly max?: number; readonly minWidth?: number; readonly minDepth?: number; readonly height?: number };
  /** Name of one placed item when it differs from `name`, and when it hangs front-facing. */
  readonly itemName?: string;
  readonly frontName?: string;
  /** Add item menu. Leave out for kinds the user does not add directly (free space). */
  readonly menu?: { readonly order: number; readonly group: MenuGroup; /** What it is for, in a few words on its card. */ readonly note: string; readonly label?: string; /** Breaks ties on phones, after what suits the selected space (add-menu-presenter.js). Lower first. */ readonly mobileRank?: number };
  readonly zone: ZoneStyle;
  /** 24 px line icon path. */
  readonly icon: string;
  /** Its traits (see FITTING_TRAITS). Empty when none apply. */
  readonly traits: readonly FittingTrait[];
  /** How its own front opens (fittings with the `front` trait), as drawings show it: hinged at a side, lifting up, falling
   * down from a bottom hinge, pulling out, or fixed (an appliance fascia). */
  readonly opens?: FrontOpening;
  /** The appliance shows its own front (steel and glass), not a panel in the cabinet's finish: nothing is cut for it and
   * it takes no handle. */
  readonly ownFront?: boolean;
  /** An appliance's own weight, empty, kilograms: a usual model of its kind, which the load checks take until the
   * appliance's own figure is known (`applianceKg`). With `weightByHeight` it is the weight at the kind's `height` and
   * follows the fitting's height (a fridge). */
  readonly weightKg?: number;
  readonly weightByHeight?: boolean;
  /** The part of a kitchen's work it does, which a kitchen is planned round (practice/practice-rules.ts): it keeps food
   * cold, washes the dishes, or is what one lifts something hot out of (an oven, a microwave): that wants worktop near, and
   * hangs under the shoulder (engine/rules/comfort-reach.ts). */
  readonly works?: 'cold' | 'dishes' | 'hot';
  /** Inside a wardrobe, it has a front of its own cut from board (a drawer behind the doors). */
  readonly innerFront?: boolean;
  /** What it is built with, by the hardware's key in the catalogue's registry (hardware-registry.ts), which says what each is
   * called, looks like and costs; empty for one with no hardware of its own. One the registry does not have does not
   * compile (fitting-hardware.ts). */
  readonly hardware: readonly string[];
  /** What suits a kitchen unit, and how the kitchen Add item menu ranks and explains it (it orders the menu only: whether it
   * goes in is its `fits`). `whole` names the units whose whole front it is (a dishwasher or a corner pull-out in a base
   * unit): it fills the unit's inside height and nothing stacks with it (furniture/domain/kitchen/kitchen-fit.ts). */
  readonly kitchen?: { readonly score: number; readonly why: string; readonly whole?: readonly KitchenUnitKey[];
    /** A kitchen fitting that suits wardrobes too, its home (B80): the pull-out laundry basket. */
    readonly inWardrobes?: true;
    /** What a kitchen unit calls it, where it differs: its Add item card (`name`) and its zone and front (`label`). */
    readonly name?: string;
    readonly label?: string;
    /** The purpose a new one starts with in a kitchen unit, where it differs from `purpose` (a drawer keeps utensils). */
    readonly purpose?: Purpose;
    /** Its lowest and highest height in a kitchen unit, where they differ from `min` and `max` (a kitchen drawer from a
     * 10 cm cutlery drawer to a 40 cm pan drawer, a new one a pan drawer's 28 cm): fitting-size-values.ts reads them for a
     * kitchen unit. */
    readonly heights?: { readonly min: number; readonly max: number; readonly height?: number };
    /** Its place in the kitchen Add item menu where it differs from `menu.order`: a kind at home in wardrobes (B80). */
    readonly order?: number };
}

const HANG = { color: '#477fac', priority: Z.hanging } as const;
const PLAIN = { color: '#4b9277', label: 'Folded', priority: Z.fitting } as const;
const SHELF_PURPOSES = ['folded', 'pants', 'accessories', 'seasonal', 'linen'] as const;
const KITCHEN = { color: '#7f9a86', priority: Z.fitting } as const;
const APPLIANCE = { color: '#8a8f96', priority: Z.fitting } as const;
const KITCHEN_PURPOSES = ['dishes', 'utensils', 'cookware', 'food', 'cleaning'] as const;

export const FITTINGS = [
  // One drawer on every piece (D4): the wardrobe's and the kitchen's cutlery and pan drawers were one thing under three
  // names (mergedKeys). Behind a wardrobe's doors it has its own inner front; in a kitchen unit it shows its front over the
  // carcass (FurnitureModule.fittingFronts). Auto design keeps the wardrobe drawer's heights (`planner`).
  { key: 'drawer', nature: 'assembly', mergedKeys: ['cutlery', 'pan'], name: 'Drawer', code: 'D', height: 22, min: 15, max: 30, fits: { minWidth: 25, minDepth: 35 }, price: 45, purpose: 'folded',
    purposes: ['folded', 'small', 'pants', 'accessories', 'seasonal', 'linen', ...KITCHEN_PURPOSES],
    menu: { order: 2, group: 'drawers', note: 'Slides out on runners', mobileRank: 0 }, zone: { ...PLAIN, label: 'Drawer' }, icon: 'M4 6h16v12H4zM9.5 12h5', innerFront: true, hardware: ['runner'], traits: ['drawerBox', 'pullout', 'foldedStacks'],
    kitchen: { score: 60, why: 'Cutlery, utensils, pots and pans at hand', purpose: 'utensils', heights: { min: 10, max: 40, height: 28 }, inWardrobes: true, order: 11 } },
  { key: 'void', nature: 'space', name: 'Free space', code: 'V', height: 20, min: 5, max: 200, fits: { minWidth: 25, minDepth: 35 }, price: 0, purpose: 'free',
    purposes: ['free'], planner: { min: 0, max: 400, minWidth: 0, minDepth: 0, height: 1 },
    zone: { color: '#8b9bb0', label: 'Free', priority: Z.free }, icon: 'M5 5h3M11 5h2M16 5h3M5 19h3M11 19h2M16 19h3M5 8v3M5 13v3M19 8v3M19 13v3M19 8v3', hardware: [], traits: ['opening'] },
  { key: 'sdrawer', nature: 'assembly', name: 'Small-item drawer', code: 'M', height: 14, min: 8, max: 18, fits: { minWidth: 25, minDepth: 35 }, price: 30, purpose: 'small',
    purposes: ['small'], planner: { height: 12 },
    menu: { order: 8, group: 'drawers', note: 'Underwear, socks' }, zone: PLAIN, icon: 'M4 8h16v9H4zM4 5h16M10.5 12.5h3', innerFront: true, hardware: ['runner'], traits: ['drawerBox', 'pullout'] },
  // One open shelf on every piece (D4): the kitchen's open shelf (mergedKeys) is this one. In a kitchen unit its opening is
  // its front and it stands on a board of its own over another fitting (`seated`). Auto design keeps its depth (`planner`).
  { key: 'shelf', nature: 'room', mergedKeys: ['niche'], name: 'Shelf', code: 'S', height: 30, min: 15, max: 65, fits: { minWidth: 25, minDepth: 20 }, price: 15, purpose: 'accessories',
    purposes: [...SHELF_PURPOSES, 'reserve', ...KITCHEN_PURPOSES, 'drinks'], holdsShelfPossessions: true, itemName: 'Open shelf bay', planner: { minDepth: 35 },
    menu: { order: 3, group: 'shelves', note: 'Pins or fixed', mobileRank: 1 }, zone: PLAIN, icon: 'M3 18h18M7 18v-5h4v5M13 18V9h4v9', hardware: [], traits: ['openShelf', 'foldedStacks', 'opening', 'seated'],
    kitchen: { score: 30, why: 'Things on show, within reach', name: 'Open shelf', label: 'Open', purpose: 'dishes', heights: { min: 15, max: 60 }, inWardrobes: true, order: 15 } },
  { key: 'short', nature: 'assembly', name: 'Short hang', code: 'H', height: 106, min: 90, max: 120, fits: { minWidth: 45, minDepth: 55 }, price: 30, purpose: 'short',
    // By hand a rail goes in from 90 cm (shirts, as the trade takes it); Auto design plans 100 cm or more.
    planner: { min: 100 }, purposes: ['short', 'seasonal'], frontName: 'Front-facing short hang',
    menu: { order: 0, group: 'hanging', note: 'Shirts and jackets', label: 'Hanging rail', mobileRank: 2 }, zone: { ...HANG, label: 'Shirts', frontLabel: 'Front hang' },
    icon: 'M12 6.5a2 2 0 1 1 2 2l-2 1.2V12M12 12 3.5 17.2c-.9.6-.5 1.8.6 1.8h15.8c1.1 0 1.5-1.2.6-1.8z', hardware: ['rail'], traits: ['hanging', 'fixedRail'] },
  { key: 'long', nature: 'assembly', name: 'Long hang', code: 'L', height: 160, min: 100, max: 195, fits: { minWidth: 45, minDepth: 55 }, price: 40, purpose: 'long',
    purposes: ['long', 'seasonal'], frontName: 'Front-facing long hang',
    menu: { order: 1, group: 'hanging', note: 'Dresses and coats' }, zone: { ...HANG, label: 'Long hang', frontLabel: 'Front hang' }, icon: 'M4 5h16M12 5v2M8 7h8l1.5 13h-11z', hardware: ['rail'], traits: ['hanging', 'fixedRail'] },
  { key: 'shoe', nature: 'room', name: 'Shoe rack', code: 'R', height: 24, min: 18, max: 35, fits: { minWidth: 25, minDepth: 35 }, price: 25, purpose: 'shoes',
    purposes: ['shoes'],
    menu: { order: 4, group: 'shelves', note: 'Pairs side by side' }, zone: { color: '#73869c', label: 'Shoes', priority: Z.fitting }, icon: 'M3 17v-3c2 0 3-1 4-3l2 1.5c1 .8 2 1 4 1.5 3 .7 7 1 7 3.5V17zM3 20h18', hardware: [], traits: ['opening'] },
  // An open tray on runners with a low board upstand at its front and no drawer front: it pulls out from behind the
  // piece's doors, flat or angled towards the front (shoe-tray.ts).
  { key: 'shoepull', nature: 'assembly', name: 'Shoe pull-out', code: 'K', height: 22, min: 16, max: 35, fits: { minWidth: 30, minDepth: 35 }, price: 38, purpose: 'shoes',
    purposes: ['shoes'],
    menu: { order: 4.5, group: 'shelves', note: 'Slides out to you' }, zone: { color: '#73869c', label: 'Shoes', priority: Z.fitting },
    icon: 'M3 18h18v-3M3 18v-3M6 14v-1.5c1.5 0 2.3-.8 3-2l1.5 1c.7.6 1.5.8 3 1.1 2.2.5 4.5.7 4.5 2.4', hardware: ['runner'], traits: ['drawerBox', 'pullout'] },
  { key: 'pants', nature: 'assembly', name: 'Trouser pull-out', code: 'J', height: 75, min: 65, max: 85, fits: { minWidth: 45, minDepth: 50 }, price: 65, purpose: 'pants',
    purposes: ['pants'],
    menu: { order: 7, group: 'hanging', note: 'Folded once' }, zone: { color: '#9876ac', label: 'Trousers', priority: Z.hanging }, icon: 'M7 3h10l-1 18h-3.5L12 10l-.5 11H8z', hardware: ['trouserRack'], traits: ['pullout'] },
  { key: 'folded', nature: 'room', name: 'Folded shelf', code: 'F', height: 28, min: 22, max: 38, fits: { minWidth: 25, minDepth: 35 }, price: 18, purpose: 'folded',
    purposes: SHELF_PURPOSES,
    menu: { order: 6, group: 'shelves', note: 'Knitwear, T-shirts' }, zone: PLAIN, icon: 'M4 20h16M6 20v-3h5v3M6 17v-3h5v3M6 14v-3h5v3M13 20v-3h5v3M13 17v-3h5v3', hardware: [], traits: ['openShelf', 'foldedStacks', 'opening'] },
  { key: 'seasonal', nature: 'room', name: 'Upper boxes', code: 'U', height: 40, min: 25, max: 65, fits: { minWidth: 25, minDepth: 35 }, price: 20, purpose: 'seasonal',
    purposes: ['seasonal', 'luggage', 'linen'],
    menu: { order: 5, group: 'storage', note: 'Seasonal things', mobileRank: 3 }, zone: { color: '#b78a4d', label: 'Boxes', priority: Z.fitting }, icon: 'M3.5 8 12 4l8.5 4v8L12 20l-8.5-4zM3.5 8 12 12m0 0 8.5-4M12 12v8', hardware: [], traits: ['opening'] },
  { key: 'basket', nature: 'assembly', name: 'Pull-out basket', code: 'B', height: 32, min: 25, max: 45, fits: { minWidth: 30, minDepth: 35 }, price: 40, purpose: 'laundry',
    purposes: ['laundry', 'accessories', 'folded', 'pants'],
    menu: { order: 9, group: 'storage', note: 'For laundry' }, zone: { color: '#86928c', label: 'Basket', priority: Z.fitting }, icon: 'M4 10h16l-1.5 9h-13zM8 10l3-5M16 10l-3-5', hardware: ['basket'], traits: ['drawerBox', 'pullout', 'foldedStacks'],
    kitchen: { score: 33, why: 'A pull-out laundry basket', inWardrobes: true, order: 23.3 } },
  { key: 'lift', nature: 'assembly', name: 'Pull-down rail', code: 'P', height: 106, min: 100, max: 120, fits: { minWidth: 55, minDepth: 55 }, price: 130, purpose: 'short',
    purposes: ['short', 'seasonal'], frontName: 'Front-facing short hang',
    menu: { order: 10, group: 'hanging', note: 'For high spaces' }, zone: { ...HANG, label: 'Pull-down' }, icon: 'M12 4v12M7 11l5 5 5-5M5 20h14', hardware: ['pullDownRail'], traits: ['hanging'] },
  { key: 'flap', nature: 'assembly', name: 'Lift-up flap', code: 'Y', height: 36, min: 25, max: 60, fits: { minWidth: 30, minDepth: 25, ownFront: true }, price: 75, purpose: 'dishes',
    purposes: KITCHEN_PURPOSES, menu: { order: 14, group: 'doors', note: 'Opens upwards' }, zone: { ...KITCHEN, label: 'Flap' },
    icon: 'M4 9h16v10H4zM4 9l3-5h10l3 5M10.5 15h3', opens: 'up', hardware: ['liftFitting'], traits: ['front', 'seated'], kitchen: { score: 45, why: 'Opens upwards, out of the way' } },
  // Appliance weights (`weightKg`) are a usual model's, empty. Ovens (31–46 kg), dishwashers (30–47), washing machines
  // (66–70), heat-pump dryers (47–49) and 177 cm fridge-freezers (50–65) follow one maker's published net weights, read
  // in December 2026; the sink, hob, microwave and hood are figures as recalled. The appliance's own datasheet rules.
  { key: 'sink', nature: 'assembly', name: 'Sink and tap', code: 'I', height: 72, min: 50, max: 90, weightKg: 10, fits: { minWidth: 41, maxWidth: 117, minDepth: 50, stands: 'worktop' }, price: 180, purpose: 'cleaning',
    purposes: ['cleaning'], menu: { order: 16, group: 'appliances', note: 'In the worktop' }, zone: { color: '#6b8ea8', label: 'Sink', priority: Z.fitting },
    icon: 'M3 12h18M5 12l1.5 7h11L19 12M12 12V6a2 2 0 0 1 4 0', hardware: [], traits: ['appliance', 'worktop'],
    kitchen: { score: 40, why: 'Sink in the worktop, doors below', whole: ['base'] } },
  { key: 'hob', nature: 'assembly', name: 'Hob', code: 'O', height: 14, min: 10, max: 20, weightKg: 11, fits: { minWidth: 55, maxWidth: 87, minDepth: 50, stands: 'worktop' }, price: 220, purpose: 'appliance',
    purposes: ['appliance'], menu: { order: 17, group: 'appliances', note: 'In the worktop' }, zone: { ...APPLIANCE, label: 'Hob' },
    icon: 'M3 6h18v12H3zM8.5 10a1.5 1.5 0 1 0 0 .01M15.5 10a1.5 1.5 0 1 0 0 .01M8.5 15h.01M15.5 15h.01', opens: 'pull', hardware: ['runner'], traits: ['front', 'appliance', 'worktop'],
    kitchen: { score: 35, why: 'Cooktop in the worktop over a shallow drawer' } },
  { key: 'oven', nature: 'assembly', name: 'Built-in oven', code: 'E', height: 60, min: 58, max: 60, weightKg: 35, fits: { minWidth: 55, maxWidth: 57, minDepth: 55, ownFront: true }, price: 320, purpose: 'appliance',
    works: 'hot', purposes: ['appliance'], menu: { order: 18, group: 'appliances', note: 'At a comfortable height' }, zone: { ...APPLIANCE, label: 'Oven' },
    icon: 'M4 4h16v16H4zM4 8h16M7 12h10v5H7z', opens: 'down', ownFront: true, hardware: [], traits: ['front', 'appliance', 'seated'], kitchen: { score: 35, why: 'Oven at a comfortable height' } },
  { key: 'fridge', nature: 'assembly', name: 'Integrated fridge', code: 'G', height: 178, min: 70, max: 220, weightKg: 55, weightByHeight: true, fits: { minWidth: 55, maxWidth: 57, minDepth: 55, ownFront: true }, price: 450,
    works: 'cold', purpose: 'food', purposes: ['food'], menu: { order: 19, group: 'appliances', note: 'Behind a matching door' }, zone: { ...APPLIANCE, label: 'Fridge' },
    icon: 'M6 3h12v18H6zM6 10h12M9 6v2M9 13v3', opens: 'side', hardware: [], traits: ['front', 'sideHandle', 'appliance', 'seated', 'splitDoor'], kitchen: { score: 40, why: 'Fridge behind a matching door', whole: ['base'] } },
  // An integrated wine cooler under the worktop: the appliance behind a door that matches the fronts, as the fridge is;
  // 30 or 60 cm wide, about 82 cm tall, net weight as a usual 46-bottle model's.
  { key: 'wine', nature: 'assembly', name: 'Wine cooler', code: 'Q', height: 82, min: 70, max: 89, weightKg: 38, fits: { minWidth: 26, maxWidth: 57, minDepth: 55, ownFront: true }, price: 520,
    purpose: 'food', purposes: ['food'], menu: { order: 19.5, group: 'appliances', note: 'Under the worktop' }, zone: { ...APPLIANCE, label: 'Wine' },
    icon: 'M6 3h12v18H6zM9 7h6M9 11h6M9 15h6', opens: 'side', hardware: [], traits: ['front', 'sideHandle', 'appliance', 'seated'], kitchen: { score: 30, why: 'Wine cooler under the worktop, behind a matching door', whole: ['base'] } },
  { key: 'microwave', nature: 'assembly', name: 'Built-in microwave', code: 'W', height: 38, min: 36, max: 46, weightKg: 18, fits: { minWidth: 55, maxWidth: 57, minDepth: 30, ownFront: true }, price: 240, purpose: 'appliance',
    works: 'hot', purposes: ['appliance'], menu: { order: 21, group: 'appliances', note: 'At eye level' }, zone: { ...APPLIANCE, label: 'Microwave' },
    icon: 'M3 6h18v12H3zM15 6v12M6 9.5h6v5H6zM17.5 9h.01M17.5 12h.01', opens: 'fixed', ownFront: true, hardware: [], traits: ['front', 'appliance', 'seated'],
    kitchen: { score: 36, why: 'Microwave at eye level, out of the worktop' } },
  { key: 'dishwasher', nature: 'assembly', name: 'Built-in dishwasher', code: 'X', height: 74, min: 70, max: 89, weightKg: 38, fits: { minWidth: 41, maxWidth: 57, minDepth: 55, ownFront: true }, price: 420, purpose: 'cleaning',
    works: 'dishes', purposes: ['cleaning'], menu: { order: 23, group: 'appliances', note: 'Behind a matching door' }, zone: { ...APPLIANCE, label: 'Dishwasher' },
    icon: 'M4 3h16v18H4zM4 8h16M7 5.5h.01M10 5.5h.01M8 14h8v4H8z', opens: 'down', hardware: [], traits: ['front', 'appliance', 'seated'],
    kitchen: { score: 38, why: 'Dishwasher next to the sink, behind a matching door', whole: ['base'] } },
  // A washer and a dryer show their own porthole door. Under the worktop each is the base unit's whole front, in its
  // carcass like the dishwasher (about 74 cm inside where a real machine is 82–85 cm: a known limit until B57); in a tall
  // unit they stack at about 85 cm each with a pull-out between (203.4 cm inside a 215 cm unit).
  { key: 'washer', nature: 'assembly', name: 'Washing machine', code: '1', height: 85, min: 70, max: 89, weightKg: 70, fits: { minWidth: 41, maxWidth: 57, minDepth: 55, ownFront: true }, price: 420, purpose: 'laundry',
    purposes: ['laundry'], menu: { order: 23.1, group: 'appliances', note: 'Under a worktop' }, zone: { ...APPLIANCE, label: 'Washer' },
    icon: 'M4 3h16v18H4zM4 7h16M7 5h.01M12 9.5a4 4 0 1 0 0 8a4 4 0 1 0 0-8', opens: 'side', ownFront: true, hardware: [], traits: ['front', 'appliance', 'seated'],
    kitchen: { score: 37, why: 'Washing machine under the worktop or in a tower', whole: ['base'] } },
  { key: 'dryer', nature: 'assembly', name: 'Tumble dryer', code: '2', height: 85, min: 70, max: 89, weightKg: 48, fits: { minWidth: 41, maxWidth: 57, minDepth: 55, ownFront: true }, price: 420, purpose: 'laundry',
    purposes: ['laundry'], menu: { order: 23.2, group: 'appliances', note: 'On top of the washer' }, zone: { ...APPLIANCE, label: 'Dryer' },
    icon: 'M4 3h16v18H4zM4 7h16M15 5h2M12 9.5a4 4 0 1 0 0 8a4 4 0 1 0 0-8M10 13.5h4', opens: 'side', ownFront: true, hardware: [], traits: ['front', 'appliance', 'seated'],
    kitchen: { score: 36, why: 'Dryer stacked on the washer', whole: ['base'] } },
  { key: 'hood', nature: 'assembly', name: 'Cooker hood', code: 'A', height: 24, min: 15, max: 60, weightKg: 10, fits: { minWidth: 45, maxWidth: 87, minDepth: 25, stands: 'hung' }, price: 210, purpose: 'appliance',
    purposes: ['appliance'], menu: { order: 24, group: 'appliances', note: 'Over the hob' }, zone: { ...APPLIANCE, label: 'Hood' },
    icon: 'M3 13h18l-3-6H6zM8 13v3M16 13v3M12 16v4', opens: 'fixed', ownFront: true, hardware: [], traits: ['front', 'appliance'],
    kitchen: { score: 34, why: 'Extractor over the hob' } },
  { key: 'cargo', nature: 'assembly', name: 'Cargo pull-out', code: 'Z', height: 74, min: 50, max: 200, fits: { minWidth: 11.3, maxWidth: 47, minDepth: 40 }, price: 210, purpose: 'food',
    purposes: KITCHEN_PURPOSES, menu: { order: 22, group: 'storage', note: 'Bottles, jars and tins' }, zone: { ...KITCHEN, label: 'Cargo' },
    icon: 'M8 3h8v18H8zM8 8h8M8 13h8M8 18h8M12 3v18', opens: 'pull', hardware: ['runner', 'cargoMechanism'], traits: ['pullout', 'front', 'cargoPullout'],
    kitchen: { score: 42, why: 'Slim pull-out for bottles, jars and tins', whole: ['base'] } },
  // A waste pull-out: bins on a frame bought whole, in fixed sizes (fitting-sets.ts), the cabinet's front fixed to it.
  { key: 'bins', nature: 'assembly', name: 'Waste bins', code: 'N', height: 72, min: 37, max: 110, fits: { minWidth: 36.2, maxWidth: 56.8, minDepth: 45, ownFront: true }, price: 190, purpose: 'waste',
    purposes: ['waste'], menu: { order: 22.5, group: 'storage', note: 'For sorting waste' }, zone: { ...KITCHEN, label: 'Bins' }, icon: 'M4 8h7v12H4zM13 8h7v12h-7zM3 8h9M12 8h9M9 4h6', opens: 'pull', hardware: ['wasteBins'],
    traits: ['pullout', 'front'], kitchen: { score: 46, why: 'Waste pull-out: bins that come out with the front, for sorting', whole: ['base'] } },
  { key: 'pantry', nature: 'assembly', name: 'Pantry pull-out', code: 'T', height: 160, min: 90, max: 200, fits: { minWidth: 26, maxWidth: 57, minDepth: 45 }, price: 260, purpose: 'food',
    purposes: KITCHEN_PURPOSES, menu: { order: 20, group: 'storage', note: 'Tall, for food' }, zone: { ...KITCHEN, label: 'Pantry' },
    icon: 'M7 3h10v18H7zM7 8h10M7 13h10M12 17v1', opens: 'pull', hardware: ['runner', 'cargoMechanism'], traits: ['pullout', 'front', 'sideHandle'], kitchen: { score: 45, why: 'Tall pull-out larder for food' } },
  { key: 'corner', nature: 'assembly', name: 'Corner pull-out', code: '8', height: 72, min: 50, max: 90, fits: { minWidth: 86, maxWidth: 117, minDepth: 45, ownFront: true }, price: 290, purpose: 'cookware',
    purposes: KITCHEN_PURPOSES, menu: { order: 25, group: 'storage', note: 'Swings out of the corner' }, zone: { ...KITCHEN, label: 'Corner' },
    icon: 'M3 5h18v14H3zM12 5v14M7 9.5a2.5 2.5 0 1 0 0 5h2.5v-5zM15 11v2', opens: 'side', hardware: ['cornerMechanism'], traits: ['pullout', 'front', 'sideHandle', 'blindCorner'],
    kitchen: { score: 44, why: 'Swing-out trays reach into a blind corner', whole: ['base'] } },
  { key: 'cover', nature: 'part', name: 'Filler cover', code: '0', height: 72, min: 20, max: 260, fits: { minWidth: 2, minDepth: 20, ownFront: true }, price: 25, purpose: 'dishes',
    purposes: KITCHEN_PURPOSES, itemName: 'Corner / filler cover', menu: { order: 26, group: 'doors', note: 'Closes a narrow gap' }, zone: { ...KITCHEN, label: 'Cover' },
    icon: 'M6 3h12v18H6zM9 3v18', opens: 'fixed', hardware: [], traits: ['front', 'filler'],
    kitchen: { score: 25, why: 'Blank cover for a narrow gap or blind corner', whole: ['base', 'upper', 'tall'] } },
] as const satisfies readonly FittingDef[];

export type FittingKind = typeof FITTINGS[number]['key'];
export const FITTING_KINDS = FITTINGS.map(f => f.key) as readonly FittingKind[];
export const fitting = (key: string | undefined): FittingDef | undefined => (FITTINGS as readonly FittingDef[]).find(f => f.key === key);

/** Every hardware key the kinds name. */
export type FittingHardware = typeof FITTINGS[number]['hardware'][number];
/** What a kind is built with, in the order it names them. */
export const hardwareKeysOf = (kind: string | undefined) => (fitting(kind)?.hardware ?? []) as readonly FittingHardware[];
/** Whether a kind is built with this hardware. */
export const builtWith = (kind: string | undefined, key: FittingHardware): boolean => hardwareKeysOf(kind).includes(key);

const kindsWith = (trait: FittingTrait) => new Set((FITTINGS as readonly FittingDef[]).filter(f => f.traits.includes(trait)).map(f => f.key));
const TRAIT_KINDS = Object.fromEntries((Object.keys(FITTING_TRAITS) as FittingTrait[]).map(t => [t, kindsWith(t)])) as unknown as Record<FittingTrait, ReadonlySet<string>>;
/** Whether a fitting kind has a trait. Use this instead of listing kinds. */
export const hasTrait = (kind: string | undefined, trait: FittingTrait) => kind !== undefined && TRAIT_KINDS[trait].has(kind);

/** How a fitting's front opens in a kitchen unit, where every fitting is behind a front: its own `opens`, else `pull` for a
 * pull-out (B80: the laundry basket, whose home is wardrobes, where its `opens` stays unset), else none (an opening). */
export const kitchenFrontOpening = (kind: string | undefined): FrontOpening | undefined =>
  fitting(kind)?.opens ?? (hasTrait(kind, 'pullout') ? 'pull' : undefined);
/** Whether a kitchen fitting shows its own front where it stands, so no door of the unit hangs over it: one with the
 * `front` trait (a drawer, an appliance, the flap, a pull-out with its front), a pull-out pulled by its own front (B80: the
 * basket), or an open shelf, whose opening is its front. A fitting that is only an inside (shelves, a sink bowl) owns
 * none: the unit's door closes it. Only kitchen fittings: no wardrobe fitting owns a front (a wardrobe's doors hang over
 * its drawers), and the door spaces read it only in a kitchen unit (door-layout.ts doorSpaces). */
export const ownsFront = (kind: string | undefined): boolean => !!fitting(kind)?.kitchen
  && (hasTrait(kind, 'front') || kitchenFrontOpening(kind) === 'pull' || hasTrait(kind, 'openShelf'));
/** Whether a fitting kind suits a kind of furniture (D4: it orders Add item, never refuses): a kitchen unit's when it has a
 * `kitchen` entry, a wardrobe's or storage piece's when it has none or says `inWardrobes`. Whether it goes in is its fit
 * (furniture/fitting-fit.ts). */
export const suits = (key: string | undefined, kind: 'wardrobe' | 'kitchen'): boolean => {
  const kitchen = fitting(key)?.kitchen;
  return kind === 'kitchen' ? !!kitchen : !kitchen || kitchen.inWardrobes === true;
};
/** The kinds that suit a wardrobe (`suits`), by name: what draws or lists each of them can then leave none out. */
export type WardrobeKind = Exclude<typeof FITTINGS[number], { readonly kitchen: object }>['key']
  | Extract<typeof FITTINGS[number], { readonly kitchen: { readonly inWardrobes: true } }>['key'];
export const isWardrobeKind = (kind: FittingKind): kind is WardrobeKind => suits(kind, 'wardrobe');
const menuOrder = (kind: 'wardrobe' | 'kitchen', place = (f: FittingDef) => (kind === 'kitchen' ? f.kitchen?.order : undefined) ?? f.menu!.order) =>
  (FITTINGS as readonly FittingDef[]).filter(f => f.menu).sort((a, b) => place(a) - place(b)).map(f => f.key as FittingKind);
/** Every kind Add item offers, in a wardrobe's menu order. */
export const MENU_KINDS = menuOrder('wardrobe');
/** Every kind Add item offers, in a kitchen unit's menu order. */
export const KITCHEN_MENU_KINDS = menuOrder('kitchen');

/** Everything a fitting kind may be for: its own purposes, and on a plain shelf whatever stands on one (books, bags). */
export const purposesOf = (kind: string | undefined): readonly Purpose[] => {
  const def = fitting(kind);
  return def ? [...def.purposes, ...(def.holdsShelfPossessions ? SHELF_POSSESSIONS.map(p => p.key) : [])] : [];
};
/** Whether a fitting of `kind` may be for `purpose`. */
export const takesPurpose = (kind: string | undefined, purpose: Purpose): boolean => purposesOf(kind).includes(purpose);

/** The purpose a new fitting of `kind` starts with: a shelf what its piece's shelves are for, where the piece says
 * (`keeps`, a storage preset's: cabinet-preset.ts); in a piece whose fittings show their fronts (a kitchen unit:
 * `kitchen`) its kitchen purpose where it has one, else its own. */
export const startingPurpose = (kind: string, kitchen: boolean, keeps?: Purpose): Purpose => {
  const def = fitting(kind)!;
  if (keeps && hasTrait(kind, 'openShelf') && takesPurpose(kind, keeps)) return keeps;
  return (kitchen ? def.kitchen?.purpose : undefined) ?? def.purpose;
};

/** Whether a workshop chooses a fitting kind's lowest and highest height (B50): a kind someone adds from Add item, other
 * than an appliance, whose heights come from its model. Free space keeps its entry's heights. */
export const hasHeightSettings = (kind: string | undefined): boolean => !!fitting(kind)?.menu && !hasTrait(kind, 'appliance');
type MenuFitting = Extract<typeof FITTINGS[number], { readonly menu: unknown }>;
type ApplianceFitting<F> = F extends { readonly traits: readonly (infer T)[] } ? 'appliance' extends T ? F : never : never;
/** A kind with height settings, as a type: one with a menu and without the appliance trait. */
export type HeightSetKind = Exclude<MenuFitting, ApplianceFitting<MenuFitting>>['key'];
/** The kinds with height settings, in FITTINGS order. */
export const HEIGHT_SET_KINDS = FITTING_KINDS.filter(hasHeightSettings) as readonly HeightSetKind[];
/** What a kind's height settings may hold, in whole millimetres: its entry's heights, on a 5 mm step. */
export function fittingHeightPlatformMm(kind: FittingKind | Pick<FittingDef, 'min' | 'max' | 'kitchen'>): { readonly min: number; readonly max: number; readonly step: number } {
  const def = typeof kind === 'string' ? fitting(kind)! : kind, kitchen = def.kitchen?.heights;
  // Its heights on every kind of piece: a kitchen unit's where they differ (a drawer's 10–40 cm there, 15–30 in a wardrobe).
  return { min: Math.min(def.min, kitchen?.min ?? Infinity) * 10, max: Math.max(def.max, kitchen?.max ?? -Infinity) * 10, step: 5 };
}

/** What an appliance of `kind` weighs, empty, in a space `h` high (cm): its entry's weight, following the height where
 * the kind's does (a fridge). Kilograms; 0 for anything that is not an appliance. */
export function applianceKg(kind: string | undefined, h: number): number {
  const def = fitting(kind);
  if (!def?.weightKg) return 0;
  return def.weightByHeight ? def.weightKg * h / def.height : def.weightKg;
}

/** The least height the planner gives a kind (cm): its `planner.min`, else its `min`. */
export const plannerMin = (key: string) => { const f = fitting(key)!; return f.planner?.min ?? f.min; };

/** The planner's limits per kind: [min, max, minWidth, minDepth, default height, price]. */
export function plannerLimits(): Record<string, [number, number, number, number, number, number]> {
  return Object.fromEntries((FITTINGS as readonly FittingDef[]).map(f => {
    const p = f.planner ?? {};
    return [f.key, [p.min ?? f.min, p.max ?? f.max, p.minWidth ?? f.fits.minWidth, p.minDepth ?? f.fits.minDepth, p.height ?? f.height, f.price]];
  }));
}
