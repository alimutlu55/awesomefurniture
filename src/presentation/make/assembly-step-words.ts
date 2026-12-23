/**
 * What Assembly Studio and the saved drawings call each assembly step and say to do in it, with and without a cargo
 * pull-out.
 */
import { assemblyStageSpec } from '../../domain/hardware/hardware-registry';
import type { Stage } from '../../domain/make/make-assembly';
import { drawerStepWords } from '../../domain/make/make-instructions';
import type { MakePiece } from '../../domain/make/make-parts';

const names: Partial<Record<Stage, string>> = { plinth: 'Foundation', carcass: 'Structure', partitions: 'Partitions', top: 'Top', back: 'Back', inside: 'Shelves & interior',
  'drawer-boxes': 'Drawer fronts & bottoms', 'drawer-sides': 'Drawer sides', 'drawer-back': 'Drawer backs', 'drawer-runners': 'Mount drawer runners',
  'cargo-frame': 'Prepare cargo frame', 'cargo-baskets': 'Hook on cargo baskets', drawers: 'Put the drawers on', 'drawer-lock': 'Lock the drawers', 'drawer-test': 'Test drawer travel', fronts: 'Fronts', doors: 'Doors', wall: 'Finishing' };
const cargoNames: Partial<Record<Stage, string>> = {
  'drawer-runners': 'Mount cargo slides (374 mm spacing)',
  'cargo-frame': 'Prepare cargo frame & slide brackets',
  'cargo-baskets': 'Hook on baskets & Separatory dividers',
  drawers: 'Insert & lock cargo mechanism (M4×6)',
  fronts: 'Mount, couple & 3D-adjust cargo front',
  'drawer-test': 'Test 430–450 mm extension & soft-close',
};
const instructions: Partial<Record<Stage, string>> = {
  'cargo-frame': 'Stand the steel cargo frame outside the cabinet. Clip the 4 slide brackets (Mocowanie do prowadnicy) onto basket wires 2–3 (16 / 64 mm) and rear wires 16–17 (192 mm span) at the lower and upper slide levels.',
  'cargo-baskets': 'Rest each wire basket (Kosz 150/200, max load 15 kg) on its front support, lower the rear hooks onto the frame, and clip the 2 transverse wire dividers (Separatory) downward onto the basket gallery rails.',
  plinth: 'Join the plinth and base supports. Keep the frame square and level.',
  carcass: 'Position the base, then bring the side panels into place. Align the prepared holes before securing the joints.',
  partitions: 'Align each partition with the base. Secure the joints while keeping the panels upright.',
  top: 'Lower the top onto the uprights, align the edges and secure each connection.',
  back: 'Square the cabinet, then fit the back using the selected back fixing.',
  inside: 'Fit the supports at matching heights, then position the shelves and interior components.',
  fronts: 'Align the decorative drawer front, then fasten it from inside the box with short front-fixing screws. Keep the front square and the gaps even.',
  doors: 'Fit the hinge plates on the 37 mm line, clip each door on, then adjust it: side, height and depth, to an even gap.',
  wall: 'Position the wall attachments. Use fixings suitable for your wall and follow the hardware manufacturer\'s instructions.',
};
/** Fitting the handles on drawers already in place: pulled out, screwed on from inside through the front. */
export const HANDLE_CAPTION = 'Pull the drawer out · hold the handle on the front · screw it on from inside the drawer.';
export const HANDLE_INSTRUCTION = 'Pull each drawer out. Hold the handle against the front over its two holes and drive the two screws in from inside the drawer, through the front into the handle. Do not overtighten.';
/** The drawer chapters: their caption is shown, and their instruction is the drawer's own, whatever the phase. */
export const DRAWER_STAGES: ReadonlySet<Stage> = new Set(['drawer-boxes', 'drawer-sides', 'drawer-back', 'drawer-runners', 'cargo-frame', 'cargo-baskets', 'drawers', 'drawer-lock', 'fronts', 'drawer-test']);
export const stageInstruction = (s: Stage, piece: MakePiece) => drawerStepWords(piece, s)?.bench ?? instructions[s] ?? assemblyStageSpec(s)?.summary ?? '';
export const cargoInstructions: Partial<Record<Stage, string>> = {
  'drawer-runners': 'Fix the lower full-extension slide (min 50 mm from interior floor, 45 mm front setback) and upper slide (374 mm above lower slide, 192 mm bracket span) to the mounting panel using 4×14 mm screws.',
  'cargo-frame': 'Stand the steel cargo frame outside the cabinet. Clip the 4 slide brackets (Mocowanie do prowadnicy) onto wires 2–3 (16 / 64 mm) and rear wires 16–17 (192 mm span) at the lower and upper slide levels.',
  'cargo-baskets': 'Seat each wire basket (Kosz 150/200, max load 15 kg) onto the frame crossbars, then clip the 2 transverse wire dividers (Separatory) downward onto the upper basket gallery rails.',
  drawers: 'Slide the loaded cargo basket frame onto the lower and upper cabinet slides (374 mm spacing) until the rear hooks engage, '
    + 'then drive 4 × M4×6 machine screws downward through the 4 slide brackets to lock the frame.',
  fronts: 'Screw the 2 front fittings (Mocowania frontu 103.5×36.5 mm, covers removed) to the door back with 4×14 mm screws '
    + '(78 mm horizontal spacing, 374 mm vertical spacing, lower fitting *142 mm from bottom). Couple the door to the frame, '
    + 'perform 3-axis 3D adjustment (Height ⇅, Side ⇄, Depth ⇕), and snap on the 2 "GTV move" protective covers.',
  'drawer-test': 'Pull the cargo unit out to full extension (430 mm travel on L=450 mm slides). Verify smooth telescoping travel, '
    + 'M4×6 bracket lock, Separator divider retention, even 3D-adjusted door reveals, and SLOW soft-close return.',
};
/** A step's instruction as the Studio and the saved drawings write it: a cargo pull-out's own where it has one. */
export const instructionFor = (s: Stage, isCargo: boolean, piece: MakePiece) => (isCargo && cargoInstructions[s]) || stageInstruction(s, piece);
export const stageName = (s: Stage, isCargo: boolean) => (isCargo && cargoNames[s]) || names[s] || assemblyStageSpec(s)?.title || s;
/** The doors chapter says what each moment of it is, in the order a fitter works: cups and plate holes drilled, hinges
 * pressed into the doors, plates screwed to the side panel, each door clipped onto its plates, then adjusted. */
export const hanging = {
  drill: 'Drill the 35 mm hinge cups in the back of each door, and the plate holes in the side panel on the 37 mm line.',
  hinge: 'Press each hinge into its cup, arm towards the door\'s edge, and screw it down.',
  plate: 'Screw a mounting plate to the inside of the side panel, on the 37 mm line, level with each hinge.',
  hang: 'Hold the door just in front of the cabinet, slide each hinge arm onto its plate and press until it clicks.',
  adjust: 'Turn the hinge screws, side, height and depth, until the gaps round the doors are even.',
};
