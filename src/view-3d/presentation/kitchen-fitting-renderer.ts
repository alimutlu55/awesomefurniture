import * as THREE from 'three';
import type { EditorItem } from '../../design/domain/wardrobe/editor-design';
import type { KitchenUnitKey } from '../../design/domain/kitchen/kitchen-units';
import { DEFAULT_BOARD_MM } from '../../design/domain/make/board-stock';
import { cornerDoorSide, cornerFrontSplit, cornerPulloutGeometry, itemHingeSide, kitchenFrontRect } from '../../furniture/domain/kitchen/kitchen-fronts';
import { cargoPulloutGeometry } from '../../furniture/domain/kitchen/cargo-pullout';
import { isTallCargo } from '../../furniture/domain/kitchen/cargo-sizes';
import { createFrontParts } from './furniture-parts';
import type { BoxBuilder } from './frame-geometry';
import type { FaceWidth } from '../../furniture/domain/kitchen/corner-widths';
import { seatHeight } from '../../furniture/domain/kitchen/kitchen-seats';
import { kitchenFrontMotion } from '../../furniture/domain/drawings/fronts';
import { tiltAngle } from '../../build/domain/front-motions';
import { applianceKit } from './front-mechanism-3d';
import { laundryBasket } from './laundry-basket-3d';
import { cargoPullout3d } from './cargo-pullout-3d';
import { wasteBins3d } from './waste-bins-3d';
import { tiltedFront } from './front-swing';
import { nearestSet, type FittingSet } from '../../furniture/domain/wardrobe/fitting-sets';
import { hasTrait, ownsFront } from '../../design/domain/wardrobe/fittings';
import { hangsItsFront } from '../../furniture/domain/kitchen/fitting-fronts';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

/** A drawer this high or more takes pots and pans: its pull goes near its top, where a hand finds it (as Make drills it). */
const DEEP_DRAWER = 25;

/** What a kitchen front is drawn with. Fronts use the unit's finish; appliances their own metal and glass. */
export interface KitchenFrontMaterials {
  door?: THREE.Material; drawer?: THREE.Material; drawerBottom?: THREE.Material;
  front: THREE.Material;
  inside: THREE.Material;
  hardware?: THREE.Material;
  M: (color: string, options?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial;
}

/**
 * Kitchen fittings show their own fronts over the carcass edges: drawer fronts, hinged and lift-up doors,
 * appliance fronts. A front reaches over the bottom and top boards when it is the lowest or highest one,
 * as overlay fronts do. Cabinet-centred x, floor-relative y, centimetres. What sits in the worktop (sink,
 * hob) is drawn with the worktop (kitchen-run-renderer.ts).
 */
const DEFAULT_THICKNESS = DEFAULT_BOARD_MM / 10;

export function createKitchenFittingRenderer({ studioCtx, box, group, d, rearFace, unit, doorHang, materials, handleless = false, shelfThickness = 1.6,
  panelThickness = DEFAULT_THICKNESS, drawerThickness = DEFAULT_THICKNESS, faceWidths = [],
  cabinetWidth = 0, cabinetHeight = 0, plinthHeight = 0, handle, reveal, shelfSpan, seatSpan = { z0: rearFace, z1: d }, frontStyle, styleMaterials,
  ownFront, ownHandle, opens = false, cornerSide, figure, setAt, runner, falseFronts = [] }: {
  /** The unit's false fronts (drawings/fronts.ts `fixedTop`): from its left face and the floor. */
  falseFronts?: readonly { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }[];
  /** Where the figure runs on from front to front (running-figure.ts). */
  figure?: Parameters<typeof createFrontParts>[0]['figure'];
  /** What its drawers run on (piece-runner.ts). */
  runner: Parameters<typeof createFrontParts>[0]['runner'];
  /** A fitting's own handle (its `handle`) and that handle's metal; absent: the unit's. */
  ownHandle?(it: EditorItem): { readonly handle: NonNullable<Parameters<typeof createFrontParts>[0]['handle']>; readonly metal: THREE.Material };
  /** A fitting's front in its own decor (its `decor`, itemFrontTools), at the unit's front thickness; absent: the unit's. */
  ownFront?(decorId: string): THREE.Material | undefined;
  /** Whether its fronts can open (a drop-down door tilts on its pivot); absent: they stay shut. */
  opens?: boolean;
  /** The side a blind corner's door is on, as its opening has it (fitting-fronts.ts cornerDoorSideAt). */
  cornerSide?(it: EditorItem): 'left' | 'right';
  /** The set a fitting made in fixed sizes is in an opening this wide (fitting-sets.ts setIn). */
  setAt?(it: EditorItem, width: number): FittingSet | undefined;
  handleless?: boolean; shelfThickness?: number; panelThickness?: number; drawerThickness?: number;
  handle?: Parameters<typeof createFrontParts>[0]['handle'];
  /** The unit's reveal round its fronts (front-values.ts frontRevealOf). Cm. */
  reveal: number;
  /** A cupboard shelf's extent across x0..x1 and its depth from the rear (kitchen-shelves.ts kitchenShelfSpan). Cm. */
  shelfSpan: Parameters<typeof createFrontParts>[0]['shelfSpan'];
  /** The fixed shelf a cupboard or an appliance over another fitting stands on (kitchen-seats.ts): its depth from the
   * rear, as the drawings cut it (unset: from the back's face to the carcass's front edge). Cm. */
  seatSpan?: { readonly z0: number; readonly z1: number };
  /** The style a front of this rectangle is made in (made-fronts.ts frontMadeStyle). */
  frontStyle?: Parameters<typeof createFrontParts>[0]['frontStyle'];
  styleMaterials?: Parameters<typeof createFrontParts>[0]['styleMaterials'];
  box: BoxBuilder; group: THREE.Group; d: number; rearFace: number; unit: KitchenUnitKey | undefined; doorHang?: 'left' | 'right' | undefined; materials: KitchenFrontMaterials;
  faceWidths?: readonly FaceWidth[]; cabinetWidth?: number; cabinetHeight?: number; plinthHeight?: number;
} & { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createKitchenFittingRenderer');
  const steel = materials.M('#b9bdc2', { metalness: .85, roughness: .32 });
  const glass = materials.M('#1b1e22', { metalness: .3, roughness: .12 });
  const owned: THREE.Material[] = [steel, glass];
  const frontThickness = materials.front.userData.panelThickness ?? DEFAULT_THICKNESS;
  const face = d / 2 + frontThickness / 2;
  /** The parts fronts are made of: in the unit's front and door materials, handle and style, or as one fitting's front has its own. */
  const partsIn = (front: THREE.Material, door: THREE.Material, it?: EditorItem, own = it?.handle ? ownHandle?.(it) : undefined) => createFrontParts({ studioCtx, runner, box, group, face, depth: d, rearFace, front, inside: materials.inside,
    door, drawer: materials.drawer ?? materials.inside, ...(materials.drawerBottom ? { drawerBottom: materials.drawerBottom } : {}),
    metal: materials.hardware ?? steel, ...(own ? { pullMetal: own.metal } : {}), handleless: own ? own.handle.none : handleless, shelfThickness,
    frontThickness, drawerThickness, ...(own ? { handle: own.handle } : handle ? { handle } : {}),
    ...(frontStyle ? { frontStyle: (f: Parameters<typeof frontStyle>[0]) => frontStyle({ ...f, ...(it?.decor ? { decorId: it.decor } : {}), ...(it?.style ? { style: it.style } : {}) }) } : {}),
    ...(styleMaterials ? { styleMaterials } : {}), ...(figure ? { figure } : {}), pieceLeft: -cabinetWidth / 2, reveal, shelfSpan });
  const unitParts = partsIn(materials.front, materials.door ?? materials.front), ownParts = new Map<EditorItem, ReturnType<typeof partsIn>>();
  const partsFor = (it: EditorItem) => {
    if (!it.decor && !it.style && !it.handle) return unitParts;
    const own = it.decor ? ownFront?.(it.decor) : undefined;
    return ownParts.get(it) ?? ownParts.set(it, partsIn(own ?? materials.front, own ?? materials.door ?? materials.front, it)).get(it)!;
  };
  const { panel } = unitParts;
  /** The front of `it` that tilts open about a horizontal edge (kitchenFrontMotion: a lift-up flap about its top, a
   * drop-down door about its bottom), hung by that edge on its outer face, as far as its hardware opens (tiltAngle): what
   * the front and its pull are drawn on. Its own place in the scene when its fronts stay shut. */
  const tilt = (it: EditorItem, y0: number, y1: number) => {
    const motion = kitchenFrontMotion(it.k), edge = motion === 'tilt-top' ? 'top' as const : motion === 'tilt-bottom' ? 'bottom' as const : undefined;
    return edge && opens ? tiltedFront(group, edge === 'top' ? y1 : y0, face + frontThickness / 2, { tilt: edge, angle: tiltAngle(edge), part: 0 }) : undefined;
  };

  let enamel: THREE.Material | undefined;
  /** A washer's or dryer's own front: a white body, a dark control strip along its top and a round door (a steel ring
   * round dark glass) taking `door` of the front's width. Returns the door's centre height and radius. */
  function portholeFront(x0: number, x1: number, y0: number, y1: number, door: number) {
    if (!enamel) owned.push(enamel = materials.M('#eef0ef', { roughness: .35 }));
    panel(x0, x1, y0, y1, enamel);
    const fw = x1 - x0, strip = Math.min(6, (y1 - y0) * .1), front = face + frontThickness / 2 + .2, cx = (x0 + x1) / 2;
    box(Math.max(4, fw - 6), strip, .4, cx, y1 - 2 - strip / 2, front, glass);
    const r = Math.max(4, Math.min(fw * door, y1 - y0 - strip - 10) / 2), cy = y0 + (y1 - y0 - strip - 2) / 2;
    for (const [radius, depth, material] of [[r, .8, steel], [r * .76, 1.2, glass]] as const) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, 36), material);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(cx, cy, front + depth / 2);
      disc.castShadow = true;
      group.add(disc);
    }
    return { cx, cy, r, front, strip };
  }

  for (const s of faceWidths.filter(s => s.strip)) {
    const a = s.from - cabinetWidth / 2, b = s.to - cabinetWidth / 2;
    const part = box(b - a, cabinetHeight - plinthHeight, frontThickness,
      (a + b) / 2, (cabinetHeight + plinthHeight) / 2, face, materials.front);
    part.userData.installationPart = true;
  }
  // Fixed, and no fitting's: a tap on one reaches the unit.
  for (const f of falseFronts) panel(f.x0 - cabinetWidth / 2, f.x1 - cabinetWidth / 2, f.y0, f.y1);

  /** A blind corner's swing-out mechanism: a post on the side its door is, and two kidney trays swinging out round it. Its
   * door and blind panel are hung on the carcass (door-renderer.ts); the side its door is on is its opening's
   * (`cornerSide`), or the open span where a corner's return covers the rest. */
  function cornerMechanism(it: EditorItem, cx: number, y: number, sw: number, front: { x0: number; x1: number }) {
    let doorSide = cornerSide?.(it) ?? cornerDoorSide(it), { blind } = cornerFrontSplit(front.x0, front.x1, itemHingeSide(it, { doorHang }), doorSide);
    const hidden = faceWidths.find(s => s.covered), open = faceWidths.find(s => !s.covered && !s.strip);
    if (faceWidths.some(s => s.strip) && hidden && open) {
      blind = { x0: hidden.from - cabinetWidth / 2, x1: hidden.to - cabinetWidth / 2 };
      doorSide = open.from < hidden.from ? 'left' : 'right';
    }
    const { post, trayW, trayD, trays } = cornerPulloutGeometry(cx, y, sw, it.h, d, blind, doorSide);
    box(post.size, post.h, post.size, post.x, y + it.h / 2, 0, steel);
    for (const t of trays) {
      box(trayW, 1.4, trayD, cx, t.y, 0, materials.inside);
      box(trayW + .8, 3.6, trayD + .8, cx, t.y + 2, 0, steel);
    }
  }

  /** A pull-out's frame in the room between the boards its runners are screwed to, which are drawn with it. */
  function pulloutFrame(it: EditorItem, cx: number, y: number, sw: number, own: readonly { readonly y0: number; readonly y1: number }[]) {
    for (const b of own) box(sw, b.y1 - b.y0, seatSpan.z1 - seatSpan.z0, cx, (b.y0 + b.y1) / 2, (seatSpan.z0 + seatSpan.z1) / 2 - d / 2, materials.inside);
    const mid = y + it.h / 2, y0 = Math.max(y, ...own.filter(b => b.y1 < mid).map(b => b.y1)), y1 = Math.min(y + it.h, ...own.filter(b => b.y0 > mid).map(b => b.y0));
    return cargoPulloutGeometry(cx, y0, sw, y1 - y0, d, { tiers: it.tiers, basketStyle: it.basketStyle, mount: it.cargoMount, isTall: isTallCargo(it.h) });
  }

  /** Draws one kitchen fitting. `inside` is the bottom and top of the unit's inside, so the end fronts can cover the boards;
   * `outer` is where the unit's left and right faces are, so the fronts at its edges can cover the side panels; `own` the
   * fixed boards cut in its space. */
  function kitchenFitting(it: EditorItem, cx: number, y: number, sw: number, inside: { bottom: number; top: number }, outer?: { left: number; right: number }, own: readonly { readonly y0: number; readonly y1: number }[] = []) {
    const hh = it.h, seat = seatHeight(it.k, y, inside.bottom, panelThickness), { panel, drawerBox, pull } = partsFor(it);
    if (seat) box(sw, seat, seatSpan.z1 - seatSpan.z0, cx, y + seat / 2, (seatSpan.z0 + seatSpan.z1) / 2 - d / 2, materials.inside);
    // A fitting that is only an inside (shelves, a sink) shows no front: the unit's door closes it (door-renderer.ts).
    if (!ownsFront(it.k)) return;
    // A front it hangs on the carcass (a fridge's doors, a flap, a blind corner's door and blind panel, a cover) is a leaf of
    // the fronts model, drawn, swung and chosen by door-renderer.ts; a blind corner keeps its swing-out mechanism here.
    if (hangsItsFront(it.k)) {
      if (hasTrait(it.k, 'blindCorner')) cornerMechanism(it, cx, y, sw, kitchenFrontRect(unit, cx, y, sw, hh, inside, outer, false, panelThickness));
      return;
    }
    let { x0, x1, y0, y1 } = kitchenFrontRect(unit, cx, y, sw, hh, inside, outer, false, panelThickness);
    if (it.k !== 'corner' && faceWidths.some(s => s.strip)) {
      for (const s of faceWidths.filter(s => s.covered)) {
        const a = Math.max(x0, s.from - cabinetWidth / 2), b = Math.min(x1, s.to - cabinetWidth / 2);
        if (b > a) panel(a, b, y0, y1).userData.fixedCornerReturn = true;
      }
      const open = faceWidths.filter(s => !s.covered && !s.strip).map(s => ({ a: Math.max(x0, s.from - cabinetWidth / 2), b: Math.min(x1, s.to - cabinetWidth / 2) }))
        .filter(s => s.b > s.a).sort((a, b) => (b.b - b.a) - (a.b - a.a))[0];
      if (!open) return;
      x0 = open.a; x1 = open.b;
    }
    const frontCentre = (x0 + x1) / 2;
    const mid = (y0 + y1) / 2, hinge = itemHingeSide(it, { doorHang }), pullX = hinge === 'right' ? x0 + 4 : x1 - 4;
    switch (it.k) {
      case 'drawer': case 'sdrawer': case 'hob': {
        // The front and its pull go on the drawer, to travel with its box; a deep drawer's pull near its top.
        const slide = drawerBox(cx, y, sw, hh);
        const front = panel(x0, x1, y0, y1, undefined, slide);
        pull(x1 - x0, frontCentre, it.k !== 'hob' && hh >= DEEP_DRAWER ? y1 - Math.min(7, (y1 - y0) / 3) : mid, false, slide, front);
        break;
      }
      case 'shelf': {
        // An open shelf: a board and a few bowls and jars on it.
        box(sw - 1, 1.6, d - 4, cx, y + .8, -.5, materials.inside);
        const count = Math.max(1, Math.floor(sw / 18));
        for (let n = 0; n < count; n++) {
          const jar = new THREE.Mesh(new THREE.CylinderGeometry(4, 3.4, Math.min(12, hh - 4), 18), materials.M(['#e9e4da', '#c9b79c', '#9fb2a6'][n % 3]!, { roughness: .45 }));
          owned.push(jar.material as THREE.Material);
          jar.position.set(cx - sw / 2 + (n + .5) * sw / count, y + 1.6 + Math.min(12, hh - 4) / 2, 0);
          jar.castShadow = true;
          group.add(jar);
        }
        break;
      }
      case 'oven': {
        // Steel fascia with the controls, a glass door, and a handle across its top.
        panel(x0, x1, y0, y1, steel);
        box(Math.max(4, x1 - x0 - 6), Math.max(4, (y1 - y0) * .62), .4, cx, y0 + (y1 - y0) * .4, face + frontThickness / 2 + .2, glass);
        box(Math.max(4, x1 - x0 - 6), 5, .4, cx, y1 - 5, face + frontThickness / 2 + .2, glass);
        pull(sw, cx, y0 + (y1 - y0) * .8);
        break;
      }
      case 'dishwasher': {
        // An integrated dishwasher: a door that matches the fronts, with its handle along the top edge; it drops open about
        // its bottom edge.
        const on = tilt(it, y0, y1);
        pull(x1 - x0, frontCentre, y1 - 5, false, on, panel(x0, x1, y0, y1, undefined, on));
        // It is coupled to the dishwasher's own door by the appliance's fixing kit, a bracket near each corner of its back.
        for (const [edge, inward] of [[x0, 1], [x1, -1]] as const) applianceKit(on ?? group, edge, y0, y1, face - frontThickness / 2, steel, inward);
        break;
      }
      case 'washer': {
        // A washing machine's own front: a wide porthole door and a detergent drawer at the left of the control strip.
        const { front, strip } = portholeFront(x0, x1, y0, y1, .78);
        box(Math.max(3, (x1 - x0) * .3), strip * .7, .6, x0 + 3 + (x1 - x0) * .15, y1 - 2 - strip / 2, front + .2, steel);
        break;
      }
      case 'dryer': {
        // A tumble dryer's own front: a smaller porthole door and its water tank's grip at the right of the control strip.
        const { front, strip } = portholeFront(x0, x1, y0, y1, .7);
        box(Math.max(3, (x1 - x0) * .22), strip * .45, .6, x1 - 3 - (x1 - x0) * .11, y1 - 2 - strip / 2, front + .2, steel);
        break;
      }
      case 'hood': {
        // A canopy hood: a steel front with a darker filter strip along its lower edge.
        panel(x0, x1, y0, y1, steel);
        box(Math.max(4, x1 - x0 - 6), Math.max(1.5, (y1 - y0) * .25), .4, cx, y0 + (y1 - y0) * .3, face + frontThickness / 2 + .2, glass);
        break;
      }
      case 'microwave': {
        // A steel front: a dark glass window on the left, the controls in a column on the right, a handle between them.
        const fw = x1 - x0, front = face + frontThickness / 2 + .2, win = fw * .68, wx = x0 + 3 + (win - 3) / 2;
        panel(x0, x1, y0, y1, steel);
        box(Math.max(4, win - 3), Math.max(4, (y1 - y0) - 8), .4, wx, mid, front, glass);
        box(2.2, Math.max(4, (y1 - y0) * .5), .6, x0 + 3 + win, mid, front + .1, materials.M('#8a8f96', { metalness: .8, roughness: .3 }));
        box(Math.max(3, fw - win - 9), Math.max(3, (y1 - y0) * .55), .4, x1 - (fw - win - 3) / 2 - 1.5, mid, front, glass);
        break;
      }
      case 'cargo': {
        // A slim pull-out on its frame and runners (cargo-pullout-3d.ts), opened from its top edge: a bar across the middle
        // of the front, near the top, on the frame that travels.
        const slide = cargoPullout3d(group, box, pulloutFrame(it, cx, y, sw, own), { cx, sw, d, back: face - frontThickness / 2 }, { steel, solid: materials.inside });
        pull(x1 - x0, frontCentre, y1 - 5, false, slide, panel(x0, x1, y0, y1, undefined, slide));
        break;
      }
      case 'basket': {
        const slide = laundryBasket(group, box, steel, cx, y, sw, hh, d, rearFace);
        pull(x1 - x0, frontCentre, mid, false, slide, panel(x0, x1, y0, y1, undefined, slide));
        break;
      }
      case 'bins': {
        // Waste bins on their frame (waste-bins-3d.ts): the set this opening takes, its front near the top as a cargo's.
        const { set } = setAt?.(it, sw) ?? nearestSet(it.k, sw);
        // Set back by their slope: seen from the front their walls stand edge on, and would show through it as thin lines.
        const plastic = (colour: string) => { const m = materials.M(colour, { roughness: .6, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }); owned.push(m); return m; };
        const slide = wasteBins3d(group, box, set, { cx, sw, floor: y, d }, { steel, plastic });
        pull(x1 - x0, frontCentre, y1 - 5, false, slide, panel(x0, x1, y0, y1, undefined, slide));
        break;
      }
      case 'pantry': {
        // A larder pull-out: its front on a tall frame of baskets, on runners on the base and under the top, as Make sets it
        // out (a cargo frame, cargo-pullout.ts).
        const slide = cargoPullout3d(group, box, pulloutFrame(it, cx, y, sw, own), { cx, sw, d, back: face - frontThickness / 2 }, { steel, solid: materials.inside });
        pull(Math.min(60, hh * .35), pullX, mid, true, slide, panel(x0, x1, y0, y1, undefined, slide));
        break;
      }
      default:
        panel(x0, x1, y0, y1);
    }
  }
  return { kitchenFitting, owned };
}
