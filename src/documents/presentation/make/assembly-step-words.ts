/**
 * What Assembly Studio and the saved drawings call each assembly step and say to do in it, with and without a cargo
 * pull-out; and, of the step on screen, what is being done now, the caption over the film and the guide's instruction.
 */
import { assemblyStageSpec } from '../../../catalogue/domain/hardware/hardware-registry';
import type { Stage } from '../../../build/domain/make-assembly';
import { drawerStepWords } from '../../../build/domain/make-instructions';
import type { MakePiece } from '../../../build/domain/make-parts';
import type { MakePlayer } from './make-player';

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
const HANDLE_CAPTION = 'Pull the drawer out · hold the handle on the front · screw it on from inside the drawer.';
const HANDLE_INSTRUCTION = 'Pull each drawer out. Hold the handle against the front over its two holes and drive the two screws in from inside the drawer, through the front into the handle. Do not overtighten.';
/** The drawer chapters: their caption is shown, and their instruction is the drawer's own, whatever the phase. */
export const DRAWER_STAGES: ReadonlySet<Stage> = new Set(['drawer-boxes', 'drawer-sides', 'drawer-back', 'drawer-runners', 'cargo-frame', 'cargo-baskets', 'drawers', 'drawer-lock', 'fronts', 'drawer-test']);
export const stageInstruction = (s: Stage, piece: MakePiece) => drawerStepWords(piece, s)?.bench ?? instructions[s] ?? assemblyStageSpec(s)?.summary ?? '';
const cargoInstructions: Partial<Record<Stage, string>> = {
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
const hanging = {
  drill: 'Drill the 35 mm hinge cups in the back of each door, and the plate holes in the side panel on the 37 mm line.',
  hinge: 'Press each hinge into its cup, arm towards the door\'s edge, and screw it down.',
  plate: 'Screw a mounting plate to the inside of the side panel, on the 37 mm line, level with each hinge.',
  hang: 'Hold the door just in front of the cabinet, slide each hinge arm onto its plate and press until it clicks.',
  adjust: 'Turn the hinge screws, side, height and depth, until the gaps round the doors are even.',
};

type AssemblyStep = MakePiece['steps'][number];
type StepPhase = 'fix' | 'drill' | 'place' | 'hang' | 'adjust' | 'complete';
/** The step at the time the film shows: what is being done, the hardware it takes, and which way a front is being adjusted. */
export interface StepMoment {
  readonly phase: StepPhase;
  readonly hardware: AssemblyStep['fittings'];
  readonly way: 'side' | 'height' | 'depth' | undefined;
}

/** What is being done now: a joint fixed, else the step's holes drilled, its parts placed, then hung, then adjusted. */
export function stepPhase(head: Pick<MakePlayer['head'], 'drill' | 'place' | 'hang'>, fixing: boolean, adjusting: boolean): StepPhase {
  if (fixing) return 'fix';
  if (head.drill < 1) return 'drill';
  if (head.place < 1) return 'place';
  if (head.hang < 1) return 'hang';
  return adjusting ? 'adjust' : 'complete';
}
/** The step as the player shows it now. */
export function stepMoment(step: AssemblyStep, player: Pick<MakePlayer, 'head' | 'fixing' | 'adjusting'>): StepMoment {
  const fixing = player.fixing(), adjusting = player.adjusting();
  return { phase: stepPhase(player.head, !!fixing, !!adjusting), hardware: fixing?.hardware ?? step.fittings, way: adjusting?.way };
}

/** A wardrobe drawer's own front gets only its handle in this chapter: the drawer is in and locked, pulled out to reach in. */
const handlesOnly = (step: AssemblyStep) => step.stage === 'fronts' && step.fittings.length > 0 && step.fittings.every(f => f.kind === 'handle');

const FRONT_CAPTION = 'Align decorative front, then fasten from inside with front-fixing screws.';
const frameCaptions: Partial<Record<Stage, string>> = {
  'cargo-frame': 'Stand steel chassis outside cabinet · Clip 4 slide brackets onto wires 2–3 and 16–17 (192 mm span).',
  'cargo-baskets': 'Hook wire baskets (Kosz 150/200, max 15 kg) onto frame · Clip 2 transverse Separatory dividers onto rails.',
};
const cargoCaptions: Partial<Record<Stage, string>> = {
  'drawer-runners': 'Lower slide at min 50 mm · Upper slide +374 mm above · 45 mm front setback (4×14 mm screws).',
  'drawer-test': 'Pull cargo out (430–450 mm FULL extension) · Check 15 kg stability, Separatory dividers & SLOW soft-close.',
};
const cargoAdjusting = { height: 'Height ⇅ (top screw)', side: 'Side ⇄ (lateral screws)', depth: 'Depth ⇕ (clamping screws)' };

/** The caption while a cargo pull-out's front goes on: its fittings screwed to it, coupled to the frame, then adjusted. */
function cargoFrontCaption({ phase, way }: StepMoment): string {
  if (phase === 'adjust') return `3D Front Adjustment (REGULACJA): tune ${cargoAdjusting[way ?? 'depth']} · Snap on "GTV move" covers.`;
  if (phase === 'place') return 'Couple front fittings onto cargo frame upright tongues · Lock & snap on "GTV move" protective covers.';
  return 'Screw 2 front fittings (103.5×36.5 mm, 78 mm screw pattern, 374 mm vertical spacing, *142 mm from floor) with 4×14 mm screws.';
}
/** The caption a piece with a cargo pull-out has of its own for a stage. */
function cargoCaption(stage: Stage, moment: StepMoment): string | undefined {
  if (stage === 'fronts') return cargoFrontCaption(moment);
  if (stage !== 'drawers') return cargoCaptions[stage];
  return moment.phase === 'fix' ? 'Lock all 4 basket slide brackets (2–3 & 16–17 pręt) to slides from above with 4 × M4×6 machine screws.'
    : 'Slide loaded cargo frame onto lower & upper slides (374 mm spacing), then lock with 4 × M4×6 screws.';
}
/** The caption over the film: a cargo pull-out's own, else the fronts' or the frame's, else the drawer's; '' where none is said. */
export function stepCaption(step: AssemblyStep, moment: StepMoment, isCargo: boolean, piece: MakePiece): string {
  const { stage } = step, front = stage === 'fronts' ? (handlesOnly(step) ? HANDLE_CAPTION : FRONT_CAPTION) : undefined;
  return (isCargo ? cargoCaption(stage, moment) : front) ?? frameCaptions[stage] ?? drawerStepWords(piece, stage)?.caption ?? '';
}

/** What the doors chapter says at this moment of it; undefined once they hang even, and while neither hinge nor plate goes in. */
function doorInstruction({ phase, hardware }: StepMoment): string | undefined {
  if (phase === 'complete') return undefined;
  if (phase === 'place') return hanging.hang;
  if (phase !== 'fix') return hanging[phase];
  const part = (['hinge', 'plate'] as const).find(kind => hardware.some(f => f.kind === kind));
  return part && hanging[part];
}
/** The guide's instruction: the moment of the doors chapter, a cargo pull-out's own, handles alone, or a drawer chapter's
 * whatever the phase; any other step says how to drill and fix while it does. */
export function stepInstruction(step: AssemblyStep, moment: StepMoment, isCargo: boolean, piece: MakePiece): string {
  const { stage } = step, own = (stage === 'doors' ? doorInstruction(moment) : undefined) ?? (isCargo ? cargoInstructions[stage] : undefined);
  if (own) return own;
  if (handlesOnly(step)) return HANDLE_INSTRUCTION;
  if (DRAWER_STAGES.has(stage) && stage !== 'fronts') return stageInstruction(stage, piece);
  if (moment.phase === 'drill') return 'Prepare the marked holes. The camera shows the drilling sequence.';
  if (moment.phase === 'fix') return 'Align the indicated connection and install the hardware shown.';
  return stageInstruction(stage, piece);
}
