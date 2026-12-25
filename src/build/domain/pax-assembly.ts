import type { Vec3 } from '../../basics/domain/geometry/vec3';

export const PAX_MANUAL = 'https://www.ikea.com/ph/en/assembly_instructions/pax-pair-of-sliding-door-frames-rail-white__AA-2213695-8-100.pdf';

export const PAX_KITS = [
  { width: 150, height: 201, ceiling: 205 },
  { width: 200, height: 201, ceiling: 205 },
  { width: 150, height: 236, ceiling: 240 },
  { width: 200, height: 236, ceiling: 240 },
] as const;
export type PaxKit = typeof PAX_KITS[number];

/** The kit a piece this wide and high takes, by its place in PAX_KITS, a centimetre either way; -1 where none does. */
export const paxKitFor = ({ w, h }: { readonly w: number; readonly h: number }) => PAX_KITS.findIndex(kit => Math.abs(kit.width - w) <= 1 && Math.abs(kit.height - h) <= 1);

export const PAX_CHAPTERS = [
  { id: 'cabinet', title: 'Level and secure the PAX frames', seconds: 4, pages: '5–7',
    instruction: 'With two people, confirm both PAX frames are upright, level, flush at the front and anchored to the wall. ' +
      'Screw the adjacent frames together through the indicated system holes. Confirm ceiling clearance before lifting either door frame.' },
  { id: 'upper-rail', title: 'Seat and screw the upper rail', seconds: 7, pages: '8–9',
    instruction: 'Seat the upper running rail across both frames. Set the end fittings against the cabinet sides and fasten them, then drive the four upward fixings shown in step 5.' },
  { id: 'lower-rail', title: 'Seat and screw the lower rail', seconds: 7, pages: '9–10',
    instruction: 'Seat the lower rail flush to the cabinet fronts, with its two guide paths facing out. Set the end fittings and drive the two end screws and four downward fixings.' },
  { id: 'inner-frame', title: 'Build the inner frame and mount its hardware', seconds: 12, pages: '11–13',
    instruction: 'Lay the four aluminium profiles on a protected floor. Seat and tighten all four corner connections. ' +
      'Fit the low upper roller brackets and the short lower guides, two of each. Set the frame tabs as shown before lifting it.' },
  { id: 'inner-hang', title: 'Hang the empty inner frame on the rear lane', seconds: 7, pages: '14',
    instruction: 'With two people, lift the empty frame and tilt its bottom toward you. Set both upper rollers on the rear running lane. Lower them onto the rail, then swing the bottom in toward the lower guide.' },
  { id: 'inner-lock', title: 'Engage both inner lower catches', seconds: 8, pages: '15',
    instruction: 'Run the empty frame to the left until the indicated lower fitting clicks. Slide it to the right and engage the other fitting. Verify both are retained before adding panels.' },
  { id: 'inner-panels', title: 'Load and retain the inner door panels', seconds: 17, pages: '16–20',
    instruction: 'Open the frame retainers and apply the corner protectors. Seat the first panel at the bottom. ' +
      'Fit each intermediate profile and its two retaining pins, followed by the next panel. After the fourth panel, close the top retainer and snap both side retainers back.' },
  { id: 'outer-frame', title: 'Build the outer frame and mount its offset hardware', seconds: 12, pages: '21–23',
    instruction: 'Join the four profiles on a protected floor. Use the tall offset roller brackets and tall lower guides for this frame, two of each. Tighten the four corners and set the tabs before lifting.' },
  { id: 'outer-hang', title: 'Hang the empty outer frame on the front lane', seconds: 7, pages: '24',
    instruction: 'Lift the empty outer frame with two people. Keep its bottom out while both upper rollers engage the front running lane. Lower onto the rail and swing in toward the lower guide.' },
  { id: 'outer-lock', title: 'Engage both outer lower catches', seconds: 8, pages: '25–26',
    instruction: 'Run the frame right until the lower fitting clicks, then left to engage the other one. If a fitting will not engage, stop and use the guide adjustment shown in step 26.' },
  { id: 'outer-panels', title: 'Load and retain the outer door panels', seconds: 17, pages: '27–30',
    instruction: 'Open the frame retainers and use the corner protectors. Seat the four panels bottom to top, locking each intermediate profile with its two pins. Close the top and side retainers.' },
  { id: 'trim', title: 'Fit the side stops, trim and top cover', seconds: 11, pages: '31–34',
    instruction: 'Set the side trim and stops with each door closed against its side. Fasten the side pieces, clip the top cover over the running rail and set the final hardware as shown in step 37.' },
  { id: 'adjust', title: 'Square the leaves at the upper rollers', seconds: 7, pages: '35–36',
    instruction: 'If a closed edge does not meet the side evenly, unlock the upper carrier, adjust the roller heights to bring the leaf plumb, then relock the carrier. Check both ends of each leaf.' },
  { id: 'test', title: 'Test both leaves and the soft-close stops', seconds: 11, pages: '34–36',
    instruction: 'Slide one complete leaf at a time through its full travel. Check that the fixed rails and retained panels stay put, the lower guides remain engaged and both leaves close softly and evenly against the sides.' },
] as const;

export interface PaxLeaf {
  readonly x: number;
  readonly z: number;
  readonly upperAxleZ: number;
  readonly outer: boolean;
}
export interface PaxLayout {
  readonly kit: PaxKit;
  readonly depth: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly frameDepth: number;
  readonly railTop: number;
  readonly railBottom: number;
  readonly travel: number;
  readonly leaves: readonly [PaxLeaf, PaxLeaf];
}

/** The sizes label a purchased kit. Unpublished profile and mechanism dimensions are for the installation view. */
export function paxLayout(kit: PaxKit): PaxLayout {
  const depth = 58, frameDepth = 2.3, edge = 1, overlap = 3;
  const frameWidth = (kit.width - 2 * edge + overlap) / 2;
  const railTop = kit.height - 1.15, railBottom = 7.8;
  const x = kit.width / 2 - edge - frameWidth / 2;
  return { kit, depth, frameWidth, frameHeight: railTop - railBottom - 1.5, frameDepth, railTop, railBottom, travel: 2 * x,
    leaves: [
      { x, z: depth / 2 + 2.4, upperAxleZ: depth / 2 + 1.4, outer: false },
      { x: -x, z: depth / 2 + 5.85, upperAxleZ: depth / 2 + 3.65, outer: true },
    ] };
}

const unit = (p: number) => Math.max(0, Math.min(1, p));
const ease = (p: number) => { const t = unit(p); return t * t * (3 - 2 * t); };
const segment = (p: number, from: number, until: number) => ease((p - from) / (until - from));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const sweep = (p: number) => p < .5 ? ease(p * 2) : 1 - ease((p - .5) * 2);

export interface PaxLeafState {
  readonly x: number; readonly y: number; readonly z: number;
  /** Positive tilt rotates the bottom outward about the upper roller line. */
  readonly tilt: number;
  readonly track: boolean;
  readonly assembled: number;
  readonly carriers: number;
  readonly guides: number;
  readonly locks: readonly [number, number];
  readonly panels: readonly number[];
  readonly unseal: number;
  readonly retaining: number;
  readonly adjust: number;
}
export interface PaxState {
  readonly join: number;
  readonly upperRail: number;
  readonly lowerRail: number;
  readonly trim: number;
  readonly leaves: readonly PaxLeafState[];
}

/** One rigid transform per leaf. Everything from carrier to panel retainer rides on the same transform. */
export function paxState(layout: PaxLayout, chapter: number, progress: number): PaxState {
  const part = (id: typeof PAX_CHAPTERS[number]['id']) => {
    const k = PAX_CHAPTERS.findIndex(c => c.id === id);
    return chapter > k ? 1 : chapter < k ? 0 : unit(progress);
  };
  const leaves = layout.leaves.map((leaf, j): PaxLeafState => {
    const key = leaf.outer ? 'outer' : 'inner';
    const build = part(`${key}-frame`), hang = part(`${key}-hang`), lock = part(`${key}-lock`), fill = part(`${key}-panels`);
    const carry = segment(hang, 0, .48), seat = segment(hang, .48, .65), square = segment(hang, .65, .96);
    const floorX = leaf.outer ? -layout.frameWidth * .6 : layout.frameWidth * .6;
    const floorZ = layout.depth / 2 + 32 + layout.frameHeight;
    const angle = .13, turn = lerp(-Math.PI / 2, angle, segment(hang, .02, .34));
    // The top edge is the pivot. The rollers translate vertically onto the rail and then stay fixed as the bottom swings in.
    const topX = layout.leaves[0].x;
    const first = leaf.outer ? 0 : -layout.travel, second = leaf.outer ? -layout.travel : 0;
    const lockX = lerp(lerp(0, first, segment(lock, 0, .38)), second, segment(lock, .48, .92));
    const test = unit(part('test') * 2 - j);
    const adjust = part('adjust');
    return {
      x: lerp(floorX, topX, carry) + lockX + (leaf.outer ? 1 : -1) * layout.travel * sweep(test),
      y: Math.max(lerp(2.4, layout.railTop + 1.9, carry), layout.frameHeight * Math.cos(turn) + 2.4) - seat * 1.9,
      z: lerp(floorZ, leaf.upperAxleZ, segment(hang, .27, .48)),
      tilt: turn * (1 - square),
      track: hang >= .65,
      assembled: segment(build, 0, .45),
      carriers: segment(build, .45, .72),
      guides: segment(build, .72, 1),
      locks: [segment(lock, .38, .48), segment(lock, .92, 1)],
      panels: Array.from({ length: 4 }, (_, n) => segment(fill, .08 + n * .205, .255 + n * .205)),
      unseal: segment(fill, 0, .08),
      retaining: segment(fill, .89, 1),
      adjust: segment(part('trim'), .7, 1) * (1 - segment(adjust, j * .5 + .13, j * .5 + .4)),
    };
  });
  return { join: part('cabinet'), upperRail: part('upper-rail'), lowerRail: part('lower-rail'), trim: part('trim'), leaves };
}

/** Close-up point for the director, in the installation's centered coordinate system. */
export function paxDetail(layout: PaxLayout, chapter: number): Vec3 | undefined {
  const id = PAX_CHAPTERS[chapter]?.id;
  if (id === 'upper-rail' || id === 'adjust') return [0, layout.railTop, layout.depth / 2 + 3];
  if (id === 'lower-rail') return [0, layout.railBottom, layout.depth / 2 + 3];
  return undefined;
}
