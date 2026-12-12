import * as THREE from 'three';
import type { EditorItem } from '../../domain/wardrobe/editor-design';
import type { KitchenUnitKey } from '../../domain/kitchen/kitchen-units';
import { DEFAULT_BOARD_MM } from '../../domain/make/board-stock';
import { cornerDoorSide, cornerFrontSplit, cornerPulloutGeometry, fridgeSplit, itemHingeSide, kitchenFrontRect } from '../../domain/kitchen/kitchen-fronts';
import { cargoPulloutGeometry, isTallCargo } from '../../domain/kitchen/cargo-pullout';
import { createFrontParts } from './furniture-parts';
import type { BoxBuilder } from './frame-geometry';
import { frontCoveredByReturn, type FaceWidth } from '../../domain/kitchen/corner-widths';
import { seatHeight } from '../../domain/kitchen/kitchen-seats';
import { kitchenFrontMotion, kitchenFrontSwings } from '../../domain/drawings/fronts';
import { holdsShelves, itemShelfHeights } from '../../domain/kitchen/cupboard-shelves';
import { tiltAngle } from '../../domain/make/front-motions';
import { hingedFront, tiltedFront } from './front-swing';
import { ownsFront } from '../../domain/wardrobe/fittings';

/** What a kitchen front is drawn with. Fronts use the unit's finish; appliances their own metal and glass. */
export interface KitchenFrontMaterials {
  door?: THREE.Material; drawer?: THREE.Material;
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

export function createKitchenFittingRenderer({ box, group, d, rearFace, unit, doorHang, materials, handleless = false, shelfThickness = 1.6,
  panelThickness = DEFAULT_THICKNESS, drawerThickness = DEFAULT_THICKNESS, faceWidths = [],
  cabinetWidth = 0, cabinetHeight = 0, plinthHeight = 0, fridgeDoorSplit, fridgeFrontToTop = false, handle, reveal, shelfSpan, seatSpan = { z0: rearFace, z1: d }, frontStyle, styleMaterials,
  ownFront, hingeAngle }: {
  /** A fitting's front in its own decor (its `decor`, itemFrontTools), at the unit's front thickness; absent: the unit's. */
  ownFront?(decorId: string): THREE.Material | undefined;
  /** How far a door leaf opens on its hinges, in radians (hinges.ts resolveHinge); absent: its fronts stay shut. */
  hingeAngle?(leaf: { x0: number; x1: number; y0: number; y1: number; hinge: 'left' | 'right'; corner?: boolean }): number;
  handleless?: boolean; shelfThickness?: number; panelThickness?: number; drawerThickness?: number;
  fridgeDoorSplit?: number | undefined; fridgeFrontToTop?: boolean;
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
}) {
  const steel = materials.M('#b9bdc2', { metalness: .85, roughness: .32 });
  const glass = materials.M('#1b1e22', { metalness: .3, roughness: .12 });
  const owned: THREE.Material[] = [steel, glass];
  const frontThickness = materials.front.userData.panelThickness ?? DEFAULT_THICKNESS;
  const face = d / 2 + frontThickness / 2;
  const fixedFront = (x0: number, x1: number) => frontCoveredByReturn(x0 + cabinetWidth / 2, x1 + cabinetWidth / 2, faceWidths);
  /** The parts fronts are made of: in the unit's front and door materials, or every front in one decor of its own. */
  const partsIn = (front: THREE.Material, door: THREE.Material) => createFrontParts({ box, group, face, depth: d, rearFace, front, inside: materials.inside,
    door, drawer: materials.drawer ?? materials.inside, metal: materials.hardware ?? steel, handleless, shelfThickness,
    frontThickness, drawerThickness, ...(handle ? { handle } : {}), ...(frontStyle ? { frontStyle } : {}), ...(styleMaterials ? { styleMaterials } : {}), pieceLeft: -cabinetWidth / 2, reveal, shelfSpan });
  const unitParts = partsIn(materials.front, materials.door ?? materials.front), ownParts = new Map<string, ReturnType<typeof partsIn>>();
  const partsFor = (it: EditorItem) => {
    const own = it.decor ? ownFront?.(it.decor) : undefined;
    if (!own) return unitParts;
    return ownParts.get(it.decor!) ?? ownParts.set(it.decor!, partsIn(own, own)).get(it.decor!)!;
  };
  const { panel } = unitParts;
  /** A door leaf of `it` that swings open (kitchenFrontSwings), hung by its hinge edge on the front's outer face: what the
   * leaf and its pull are drawn on. Its own place in the scene when its doors stay shut. */
  const hang = (it: EditorItem, corner = false) => kitchenFrontSwings(it.k) && hingeAngle
    ? (leaf: { x0: number; x1: number; y0: number; y1: number; hinge: 'left' | 'right' }, part: number) => hingedFront(group,
      leaf.hinge === 'left' ? leaf.x0 : leaf.x1, face + frontThickness / 2, { dir: leaf.hinge === 'left' ? 1 : -1, angle: hingeAngle({ ...leaf, corner }), part })
    : undefined;
  /** The front of `it` that tilts open about a horizontal edge (kitchenFrontMotion: a lift-up flap about its top, a
   * drop-down door about its bottom), hung by that edge on its outer face, as far as its hardware opens (tiltAngle): what
   * the front and its pull are drawn on. Its own place in the scene when its fronts stay shut. */
  const tilt = (it: EditorItem, y0: number, y1: number) => {
    const motion = kitchenFrontMotion(it.k), edge = motion === 'tilt-top' ? 'top' as const : motion === 'tilt-bottom' ? 'bottom' as const : undefined;
    return edge && hingeAngle ? tiltedFront(group, edge === 'top' ? y1 : y0, face + frontThickness / 2, { tilt: edge, angle: tiltAngle(edge), part: 0 }) : undefined;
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

  /** Draws one kitchen fitting. `inside` is the bottom and top of the unit's inside, so the end fronts can cover the boards;
   * `outer` is where the unit's left and right faces are, so the fronts at its edges can cover the side panels. */
  function kitchenFitting(it: EditorItem, cx: number, y: number, sw: number, inside: { bottom: number; top: number }, outer?: { left: number; right: number }) {
    const hh = it.h, seat = seatHeight(it.k, y, inside.bottom, panelThickness), { panel, shelves, drawerBox, pull } = partsFor(it);
    if (seat) box(sw, seat, seatSpan.z1 - seatSpan.z0, cx, y + seat / 2, (seatSpan.z0 + seatSpan.z1) / 2 - d / 2, materials.inside);
    // A fitting that is only an inside (shelves, a sink) shows no front: the unit's door closes it (door-renderer.ts).
    if (!ownsFront(it.k)) {
      if (holdsShelves(it.k)) shelves(cx - sw / 2, cx + sw / 2, itemShelfHeights(it, y, y + seat, y + hh));
      return;
    }
    let { x0, x1, y0, y1 } = kitchenFrontRect(unit, cx, y, sw, hh, inside, outer, fridgeFrontToTop && it.k === 'fridge', panelThickness);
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
    const mid = (y0 + y1) / 2, hinge = itemHingeSide(it, { doorHang }), explicit = !!(it.hinge ?? doorHang), pullX = hinge === 'right' ? x0 + 4 : x1 - 4;
    switch (it.k) {
      case 'cutlery': case 'pan': case 'hob': {
        // The front and its pull go on the drawer, to travel with its box.
        const slide = drawerBox(cx, y, sw, hh);
        const front = panel(x0, x1, y0, y1, undefined, slide);
        pull(x1 - x0, frontCentre, it.k === 'pan' ? y1 - Math.min(7, (y1 - y0) / 3) : mid, false, slide, front);
        break;
      }
      case 'corner': {
        // A blind-corner unit: one half is a fixed blind panel where the perpendicular run meets it, the other half
        // is the hinged door with two swing-out kidney trays on a post inside.
        let doorSide = cornerDoorSide(it);
        let { blind, door } = cornerFrontSplit(x0, x1, hinge, doorSide);
        const doorPullX = door.hinge === 'left' ? door.x1 - 4 : door.x0 + 4;
        const installed = faceWidths.some(s => s.strip);
        if (installed) {
          const hidden = faceWidths.find(s => s.covered)!, open = faceWidths.find(s => !s.covered && !s.strip)!;
          if (hidden && open) {
            blind = { x0: hidden.from - cabinetWidth / 2, x1: hidden.to - cabinetWidth / 2 };
            doorSide = open.from < hidden.from ? 'left' : 'right';
          }
          const cornerHinge = explicit ? hinge : (doorSide === 'left' ? 'right' : 'left');
          for (const s of faceWidths) {
            const a = Math.max(x0, s.from - cabinetWidth / 2), b = Math.min(x1, s.to - cabinetWidth / 2);
            if (b <= a || s.strip) continue;
            // The open span is the door: it swings on its hinges, its pull with it.
            const on = s.covered ? undefined : hang(it, true)?.({ x0: a, x1: b, y0, y1, hinge: cornerHinge }, 0), front = panel(a, b, y0, y1, undefined, on);
            if (!s.covered) pull(y1 - y0, cornerHinge === 'left' ? b - 4 : a + 4, y1 - Math.min(12, (y1 - y0) / 4), true, on, front);
          }
        } else {
        panel(blind.x0, blind.x1, y0, y1);
        const fixed = fixedFront(door.x0, door.x1), on = fixed ? undefined : hang(it, true)?.({ ...door, y0, y1 }, 0), leaf = panel(door.x0, door.x1, y0, y1, undefined, on);
        if (fixed) leaf.userData.fixedCornerReturn = true;
        else pull(y1 - y0, doorPullX, y1 - Math.min(12, (y1 - y0) / 4), true, on, leaf);
        }
        const { post, trayW, trayD, trays } = cornerPulloutGeometry(cx, y, sw, hh, d, blind, doorSide);
        box(post.size, post.h, post.size, post.x, y + hh / 2, 0, steel);
        for (const t of trays) {
          box(trayW, 1.4, trayD, cx, t.y, 0, materials.inside);
          box(trayW + .8, 3.6, trayD + .8, cx, t.y + 2, 0, steel);
        }
        break;
      }
      case 'flap': {
        // A lift-up flap turns up about its top edge, its pull along its lower edge with it.
        const on = tilt(it, y0, y1);
        pull(x1 - x0, frontCentre, y0 + 4, false, on, panel(x0, x1, y0, y1, undefined, on));
        break;
      }
      case 'niche': {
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
      case 'fridge': {
        // An integrated fridge behind a door that matches the fronts; a freezer door below in a tall unit.
        // Each door swings on its hinges, its pull with it.
        const split = fridgeSplit(y0, y1, hh, fridgeDoorSplit), door = (a: number, b: number, part: number) => hang(it)?.({ x0, x1, y0: a, y1: b, hinge }, part);
        if (split !== null) {
          const below = door(y0, split, 0), above = door(split, y1, 1), lower = panel(x0, x1, y0, split, undefined, below), upper = panel(x0, x1, split, y1, undefined, above);
          pull(split - y0, pullX, split - 14, true, below, lower);
          pull(y1 - split, pullX, split + 20, true, above, upper);
        } else {
          const on = door(y0, y1, 0);
          pull(hh, pullX, y1 - 16, true, on, panel(x0, x1, y0, y1, undefined, on));
        }
        break;
      }
      case 'cargo': {
        // A slim pull-out is opened from its top edge: a bar across the middle of the front, near the top.
        pull(x1 - x0, frontCentre, y1 - 5, false, undefined, panel(x0, x1, y0, y1));
        const geo = cargoPulloutGeometry(cx, y, sw, hh, d, {
          tiers: it.tiers,
          basketStyle: it.basketStyle,
          mount: it.cargoMount,
          isTall: isTallCargo(hh),
        });
        for (const u of geo.frame.uprights) {
          box(u.x1 - u.x0, u.y1 - u.y0, u.z1 - u.z0, (u.x0 + u.x1) / 2, (u.y0 + u.y1) / 2, (u.z0 + u.z1) / 2 - d / 2, steel);
        }
        for (const c of geo.frame.crossbars) {
          box(c.x1 - c.x0, c.y1 - c.y0, c.z1 - c.z0, (c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2 - d / 2, steel);
        }
        const br = geo.runners.bottom;
        box(br.x1 - br.x0, br.y1 - br.y0, br.z1 - br.z0, (br.x0 + br.x1) / 2, (br.y0 + br.y1) / 2, (br.z0 + br.z1) / 2 - d / 2, steel);
        if (geo.runners.top) {
          const tr = geo.runners.top;
          box(tr.x1 - tr.x0, tr.y1 - tr.y0, tr.z1 - tr.z0, (tr.x0 + tr.x1) / 2, (tr.y0 + tr.y1) / 2, (tr.z0 + tr.z1) / 2 - d / 2, steel);
        }
        for (const b of geo.baskets) {
          const bw = b.base.x1 - b.base.x0, bd = b.base.z1 - b.base.z0, bz = (b.base.z0 + b.base.z1) / 2 - d / 2;
          const baseMat = geo.basketStyle === 'solid' ? materials.inside : steel;
          box(bw, b.base.y1 - b.base.y0, bd, (b.base.x0 + b.base.x1) / 2, (b.base.y0 + b.base.y1) / 2, bz, baseMat);
          const rw = b.rail.x1 - b.rail.x0, rd = b.rail.z1 - b.rail.z0, ry = b.rail.y1;
          box(rw, .3, .3, cx, ry, bz + bd / 2, steel);
          box(rw, .3, .3, cx, ry, bz - bd / 2, steel);
          box(.3, .3, rd, cx - rw / 2, ry, bz, steel);
          box(.3, .3, rd, cx + rw / 2, ry, bz, steel);
          box(rw, .2, .2, cx, b.y + 1.8, bz + bd / 2, steel);
          box(rw, .2, .2, cx, b.y + 1.8, bz - bd / 2, steel);
          box(.2, .2, rd, cx - rw / 2, b.y + 1.8, bz, steel);
          box(.2, .2, rd, cx + rw / 2, b.y + 1.8, bz, steel);
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            box(.25, b.railHeight, .25, cx + sx * (rw / 2 - .15), b.y + b.railHeight / 2, bz + sz * (bd / 2 - .15), steel);
          }
          // Clip-on transverse wire separator (6. Separatory, Manual Pages 1 & 7)
          const sepZ = (b.separator.z0 + b.separator.z1) / 2 - d / 2;
          box(rw, .25, .25, cx, b.separator.y1 - .15, sepZ, steel);
          box(rw - .6, .2, .2, cx, b.separator.y0 + .6, sepZ, steel);
        }
        for (const brk of geo.brackets) {
          box(Math.min(brk.width, sw - 1), brk.height, 1.2, cx, brk.y, face - frontThickness / 2 - .6, steel);
        }
        break;
      }
      case 'basket':
        // A laundry basket's front pulls out on its own runners (B80): its pull across it, as a drawer's, as Make drills it.
        pull(x1 - x0, frontCentre, mid, false, undefined, panel(x0, x1, y0, y1));
        break;
      case 'pantry':
        pull(Math.min(60, hh * .35), pullX, mid, true, undefined, panel(x0, x1, y0, y1));
        shelves(cx - sw / 2, cx + sw / 2, itemShelfHeights(it, y, y, y + hh));
        break;
      default:
        panel(x0, x1, y0, y1);
    }
  }
  return { kitchenFitting, owned };
}
