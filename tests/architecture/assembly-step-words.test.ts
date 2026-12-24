// What Assembly Studio says of the step on screen: its name, the caption over the film and the instruction in its guide, for
// every stage, with and without a cargo pull-out, and in every phase of a step. Read off a stand-in page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { assemblyStageSpec } from '../../src/catalogue/domain/hardware/hardware-registry';
import type { AssemblyPlan } from '../../src/build/domain/assembly-plan';
import { drawerStepWords } from '../../src/build/domain/make-instructions';
import { type MakePiece, makePiece } from '../../src/build/domain/make-parts';
import { type Stage, STAGES } from '../../src/build/domain/make-sequence';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { stepCaption, stepInstruction, stepMoment, stepPhase } from '../../src/documents/presentation/make/assembly-step-words';
import { createAssemblyStudio } from '../../src/documents/presentation/make/assembly-studio';
import type { MakePlayer } from '../../src/documents/presentation/make/make-player';

type Step = MakePiece['steps'][number];
type Kinds = readonly Step['fittings'][number]['kind'][];
type Way = 'side' | 'height' | 'depth';
/** A moment of a step: how far its parts have come, what is being fixed, and which way a door is being adjusted. */
interface Moment { readonly drill?: number; readonly place?: number; readonly hang?: number; readonly fixing?: Kinds; readonly adjusting?: Way }

/** One element for each selector the studio asks its page for, keeping what is written to it. */
function standInPage() {
  const element = () => ({
    dataset: {} as Record<string, string>, attributes: {} as Record<string, string>, hidden: false, textContent: '', innerHTML: '', value: '',
    style: { setProperty() {} }, classList: { toggle() {}, remove() {} }, addEventListener() {},
    setAttribute(name: string, value: string) { this.attributes[name] = value; },
  });
  const found = new Map<string, ReturnType<typeof element>>();
  const at = (selector: string) => found.get(selector) ?? found.set(selector, element()).get(selector)!;
  const root = { ...element(), querySelector: at, querySelectorAll: () => [], getRootNode: () => ({ activeElement: null }), contains: () => false };
  return { at, doc: { createElement: () => root, defaultView: { performance: { now: () => 0 } } } as unknown as Document };
}

const wardrobe = (drawers: number) => {
  const design = createInitialDesign();
  design.secs[0] = Array.from({ length: drawers }, () => ({ k: 'drawer' as const, h: 20 }));
  return makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Cabinet', x: 0, y: 0, z: 0, angle: 0, design }] }, 1)!;
};
const PLAIN = wardrobe(0), DRAWERS = wardrobe(2);
const withCargo = (piece: MakePiece): MakePiece => ({ ...piece, fittings: [...piece.fittings, { ...piece.fittings[0]!, size: 'cargo 150' }] });
const CARGO = withCargo(PLAIN), CARGO_AND_DRAWERS = withCargo(DRAWERS);
const fittings = (kinds: Kinds): Step['fittings'] => kinds.map(kind => ({ kind, qty: 2 }));

/** The piece at one stage, `kinds` being the hardware of that step, as the studio's page shows it. */
function shown(piece: MakePiece, stage: Stage, { drill = 1, place = 1, hang = 1, fixing, adjusting }: Moment = {}, kinds: Kinds = ['screw'], plan: AssemblyPlan | null = null) {
  const page = standInPage(), studio = createAssemblyStudio(PLATFORM_STUDIO, page.doc, () => {});
  const at: MakePiece = { ...piece, steps: [{ n: 1, stage, boards: [], fittings: fittings(kinds), items: [] }] };
  const player = { head: { step: 0, drill, place, hang, fix: 1, adjust: 1, t: 0 }, playing: false, rate: 1, speed: 1, time: 0, duration: 10, starts: [0],
    fixing: () => fixing ? { lines: [], holes: [], hardware: fittings(fixing) } : null, adjusting: () => adjusting ? { gaps: [], way: adjusting } : null } as unknown as MakePlayer;
  studio.load(at, player, plan);
  studio.update(at, player, false);
  const [, heading, instruction] = /<b>(.*?)<\/b>.*?<p>(.*?)<\/p>/s.exec(page.at('.as-guide-content').innerHTML)!, caption = page.at('.as-drawer-caption');
  const plain = instruction!.replaceAll('&quot;', '"').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
  return { title: page.at('.as-step-title').textContent, heading, caption: caption.textContent, captioned: !caption.hidden, instruction: plain };
}

/** The studio's own words for a stage; where it has none, the hardware registry's title and summary stand, and no caption. */
type Words = Partial<Record<Stage, { readonly title?: string; readonly caption?: string; readonly instruction?: string }>>;
const FRAME_CAPTION = 'Stand steel chassis outside cabinet · Clip 4 slide brackets onto wires 2–3 and 16–17 (192 mm span).';
const BASKETS_CAPTION = 'Hook wire baskets (Kosz 150/200, max 15 kg) onto frame · Clip 2 transverse Separatory dividers onto rails.';
const WORDS: Words = {
  plinth: { title: 'Foundation', instruction: 'Join the plinth and base supports. Keep the frame square and level.' },
  carcass: { title: 'Structure', instruction: 'Position the base, then bring the side panels into place. Align the prepared holes before securing the joints.' },
  partitions: { title: 'Partitions', instruction: 'Align each partition with the base. Secure the joints while keeping the panels upright.' },
  top: { title: 'Top', instruction: 'Lower the top onto the uprights, align the edges and secure each connection.' },
  back: { title: 'Back', instruction: 'Square the cabinet, then fit the back using the selected back fixing.' },
  inside: { title: 'Shelves & interior', instruction: 'Fit the supports at matching heights, then position the shelves and interior components.' },
  'drawer-boxes': { title: 'Drawer fronts & bottoms' }, 'drawer-sides': { title: 'Drawer sides' }, 'drawer-back': { title: 'Drawer backs' },
  'drawer-runners': { title: 'Mount drawer runners' },
  'cargo-frame': { title: 'Prepare cargo frame', caption: FRAME_CAPTION,
    instruction: 'Stand the steel cargo frame outside the cabinet. Clip the 4 slide brackets (Mocowanie do prowadnicy) onto basket wires 2–3 (16 / 64 mm) '
      + 'and rear wires 16–17 (192 mm span) at the lower and upper slide levels.' },
  'cargo-baskets': { title: 'Hook on cargo baskets', caption: BASKETS_CAPTION,
    instruction: 'Rest each wire basket (Kosz 150/200, max load 15 kg) on its front support, lower the rear hooks onto the frame, '
      + 'and clip the 2 transverse wire dividers (Separatory) downward onto the basket gallery rails.' },
  drawers: { title: 'Put the drawers on' }, 'drawer-lock': { title: 'Lock the drawers' }, 'drawer-test': { title: 'Test drawer travel' },
  fronts: { title: 'Fronts', caption: 'Align decorative front, then fasten from inside with front-fixing screws.',
    instruction: 'Align the decorative drawer front, then fasten it from inside the box with short front-fixing screws. Keep the front square and the gaps even.' },
  doors: { title: 'Doors', instruction: 'Fit the hinge plates on the 37 mm line, clip each door on, then adjust it: side, height and depth, to an even gap.' },
  wall: { title: 'Finishing', instruction: 'Position the wall attachments. Use fixings suitable for your wall and follow the hardware manufacturer\'s instructions.' },
};
const CARGO_FRONT = {
  screw: 'Screw 2 front fittings (103.5×36.5 mm, 78 mm screw pattern, 374 mm vertical spacing, *142 mm from floor) with 4×14 mm screws.',
  place: 'Couple front fittings onto cargo frame upright tongues · Lock & snap on "GTV move" protective covers.',
};
/** What a piece with a cargo pull-out says instead, whether or not it has drawers too. */
const CARGO_WORDS: Words = {
  ...WORDS,
  'drawer-runners': { title: 'Mount cargo slides (374 mm spacing)', caption: 'Lower slide at min 50 mm · Upper slide +374 mm above · 45 mm front setback (4×14 mm screws).',
    instruction: 'Fix the lower full-extension slide (min 50 mm from interior floor, 45 mm front setback) and upper slide '
      + '(374 mm above lower slide, 192 mm bracket span) to the mounting panel using 4×14 mm screws.' },
  'cargo-frame': { title: 'Prepare cargo frame & slide brackets', caption: FRAME_CAPTION,
    instruction: 'Stand the steel cargo frame outside the cabinet. Clip the 4 slide brackets (Mocowanie do prowadnicy) onto wires 2–3 (16 / 64 mm) '
      + 'and rear wires 16–17 (192 mm span) at the lower and upper slide levels.' },
  'cargo-baskets': { title: 'Hook on baskets & Separatory dividers', caption: BASKETS_CAPTION,
    instruction: 'Seat each wire basket (Kosz 150/200, max load 15 kg) onto the frame crossbars, then clip the 2 transverse wire dividers (Separatory) '
      + 'downward onto the upper basket gallery rails.' },
  drawers: { title: 'Insert & lock cargo mechanism (M4×6)', caption: 'Slide loaded cargo frame onto lower & upper slides (374 mm spacing), then lock with 4 × M4×6 screws.',
    instruction: 'Slide the loaded cargo basket frame onto the lower and upper cabinet slides (374 mm spacing) until the rear hooks engage, '
      + 'then drive 4 × M4×6 machine screws downward through the 4 slide brackets to lock the frame.' },
  fronts: { title: 'Mount, couple & 3D-adjust cargo front', caption: CARGO_FRONT.screw,
    instruction: 'Screw the 2 front fittings (Mocowania frontu 103.5×36.5 mm, covers removed) to the door back with 4×14 mm screws '
      + '(78 mm horizontal spacing, 374 mm vertical spacing, lower fitting *142 mm from bottom). Couple the door to the frame, '
      + 'perform 3-axis 3D adjustment (Height ⇅, Side ⇄, Depth ⇕), and snap on the 2 "GTV move" protective covers.' },
  'drawer-test': { title: 'Test 430–450 mm extension & soft-close', caption: 'Pull cargo out (430–450 mm FULL extension) · Check 15 kg stability, Separatory dividers & SLOW soft-close.',
    instruction: 'Pull the cargo unit out to full extension (430 mm travel on L=450 mm slides). Verify smooth telescoping travel, '
      + 'M4×6 bracket lock, Separator divider retention, even 3D-adjusted door reveals, and SLOW soft-close return.' },
};
/** The chapters whose caption shows over the film. */
const CAPTIONED: readonly Stage[] = ['drawer-boxes', 'drawer-sides', 'drawer-back', 'drawer-runners', 'cargo-frame', 'cargo-baskets', 'drawers', 'drawer-lock', 'fronts', 'drawer-test'];
const HANDLES = {
  caption: 'Pull the drawer out · hold the handle on the front · screw it on from inside the drawer.',
  instruction: 'Pull each drawer out. Hold the handle against the front over its two holes and drive the two screws in from inside the drawer, through the front into the handle. Do not overtighten.',
};
const DRILL = 'Prepare the marked holes. The camera shows the drilling sequence.', FIX = 'Align the indicated connection and install the hardware shown.';

/** A finished step's words: a cargo pull-out's own, else its drawers', else the stage's, else the registry's. */
function expected(piece: MakePiece, stage: Stage, cargo: boolean) {
  const own = (cargo ? CARGO_WORDS : WORDS)[stage], spec = assemblyStageSpec(stage)!, drawer = drawerStepWords(piece, stage);
  const cargoSays = cargo && CARGO_WORDS[stage]?.instruction !== WORDS[stage]?.instruction;
  return { title: '01. ' + (own?.title ?? spec.title), heading: 'Install · ' + (own?.title ?? spec.title), caption: own?.caption ?? drawer?.caption ?? '', captioned: CAPTIONED.includes(stage),
    instruction: (cargoSays ? undefined : drawer?.bench) ?? own?.instruction ?? spec.summary };
}

const PIECES = [['a piece without drawers', PLAIN, false], ['a piece with drawers', DRAWERS, false],
  ['a cargo pull-out', CARGO, true], ['a cargo pull-out beside drawers', CARGO_AND_DRAWERS, true]] as const;
for (const [name, piece, cargo] of PIECES) {
  test(`${name}: every stage has its name, caption and instruction`, () => {
    for (const stage of STAGES) assert.deepEqual(shown(piece, stage), expected(piece, stage, cargo), stage);
  });
}
test('the caption and the instruction of every stage are said from the step and its moment alone', () => {
  for (const [name, piece, cargo] of PIECES) for (const stage of STAGES) {
    const step: Step = { n: 1, stage, boards: [], fittings: fittings(['screw']), items: [] }, moment = { phase: 'complete', hardware: step.fittings, way: undefined } as const;
    const { caption, instruction } = expected(piece, stage, cargo);
    assert.deepEqual([stepCaption(step, moment, cargo, piece), stepInstruction(step, moment, cargo, piece)], [caption, instruction], `${name}, ${stage}`);
  }
});
test('the moment of a step is the first thing still to do, and the hardware is what is being fixed, else the step\'s', () => {
  const phase = (drill: number, place: number, hang: number, fixing = false, adjusting = false) => stepPhase({ drill, place, hang }, fixing, adjusting);
  assert.deepEqual([phase(0, 0, 0, true, true), phase(.9, 0, 0, false, true), phase(1, .9, 0, false, true), phase(1, 1, .9, false, true), phase(1, 1, 1, false, true), phase(1, 1, 1)],
    ['fix', 'drill', 'place', 'hang', 'adjust', 'complete']);
  const step: Step = { n: 1, stage: 'doors', boards: [], fittings: fittings(['handle']), items: [] };
  const head = { step: 0, drill: 1, place: 1, hang: 1, fix: 1, adjust: .5, t: 0 }, hinges = fittings(['hinge']);
  assert.deepEqual(stepMoment(step, { head, fixing: () => null, adjusting: () => ({ gaps: [], way: 'side' }) }), { phase: 'adjust', hardware: step.fittings, way: 'side' });
  assert.deepEqual(stepMoment(step, { head, fixing: () => ({ lines: [], holes: [], hardware: hinges }), adjusting: () => null }), { phase: 'fix', hardware: hinges, way: undefined });
});

test('drawers change what a drawer chapter says', () => {
  assert.ok(DRAWERS.drawers.length);
  for (const stage of ['drawer-boxes', 'drawer-sides', 'drawer-back', 'drawer-runners', 'drawers'] as const) {
    assert.ok(drawerStepWords(DRAWERS, stage)?.caption, stage);
    assert.notEqual(shown(DRAWERS, stage).instruction, shown(PLAIN, stage).instruction, stage);
  }
});

test('the doors chapter says what each moment of it is', () => {
  const says = (moment: Moment) => shown(PLAIN, 'doors', moment).instruction;
  assert.equal(says({ drill: .5 }), 'Drill the 35 mm hinge cups in the back of each door, and the plate holes in the side panel on the 37 mm line.');
  assert.equal(says({ fixing: ['hinge', 'screw'] }), 'Press each hinge into its cup, arm towards the door\'s edge, and screw it down.');
  assert.equal(says({ fixing: ['hinge', 'plate'] }), says({ fixing: ['hinge'] }), 'the hinge is said before its plate');
  assert.equal(says({ fixing: ['plate', 'screw'] }), 'Screw a mounting plate to the inside of the side panel, on the 37 mm line, level with each hinge.');
  assert.equal(says({ fixing: ['handle'] }), FIX);
  const hang = 'Hold the door just in front of the cabinet, slide each hinge arm onto its plate and press until it clicks.';
  assert.equal(says({ place: .5 }), hang);
  assert.equal(says({ hang: .5 }), hang);
  assert.equal(says({ adjusting: 'side' }), 'Turn the hinge screws, side, height and depth, until the gaps round the doors are even.');
  assert.equal(says({}), WORDS.doors!.instruction);
});

test('a step is being fixed before it is drilled, placed, hung or adjusted, and in that order', () => {
  const heading = (moment: Moment) => shown(PLAIN, 'doors', moment).heading, instruction = (moment: Moment) => shown(PLAIN, 'doors', moment).instruction;
  assert.equal(heading({ fixing: ['screw'], drill: .5, place: 0, hang: 0, adjusting: 'side' }), 'Connect · Doors');
  assert.equal(heading({ drill: .5, place: 0, hang: 0, adjusting: 'side' }), 'Prepare · Doors');
  assert.equal(heading({ place: 0, hang: 0, adjusting: 'side' }), 'Install · Doors');
  assert.equal(instruction({ hang: 0, adjusting: 'side' }), instruction({ hang: 0 }));
});

test('a board step says how to drill and fix while it does, a drawer chapter keeps its own instruction', () => {
  for (const stage of STAGES.filter(s => !CAPTIONED.includes(s) && s !== 'doors').concat('fronts')) {
    assert.equal(shown(DRAWERS, stage, { drill: .5 }).instruction, DRILL, stage);
    assert.equal(shown(DRAWERS, stage, { fixing: ['screw'] }).instruction, FIX, stage);
    for (const moment of [{ place: .5 }, { hang: .5 }, { adjusting: 'side' }] as const) assert.equal(shown(DRAWERS, stage, moment).instruction, shown(DRAWERS, stage).instruction, stage);
  }
  for (const stage of CAPTIONED) if (stage !== 'fronts') for (const moment of [{ drill: .5 }, { fixing: ['screw'] }, { place: .5 }] as const)
    assert.equal(shown(DRAWERS, stage, moment).instruction, shown(DRAWERS, stage).instruction, stage);
});

test('a fronts step of handles alone says how they go on; on a cargo pull-out its front is still said', () => {
  for (const moment of [{}, { drill: .5 }, { fixing: ['handle'] }] as const) {
    const { caption, instruction } = shown(DRAWERS, 'fronts', moment, ['handle', 'handle']);
    assert.deepEqual({ caption, instruction }, HANDLES);
  }
  assert.equal(shown(DRAWERS, 'fronts', {}, ['handle', 'screw']).caption, WORDS.fronts!.caption);
  assert.equal(shown(DRAWERS, 'fronts', {}, []).caption, WORDS.fronts!.caption, 'no hardware is no handles');
  assert.equal(shown(DRAWERS, 'drawer-lock', {}, ['handle']).instruction, shown(DRAWERS, 'drawer-lock').instruction, 'only the fronts step');
  const cargo = shown(CARGO, 'fronts', {}, ['handle']);
  assert.deepEqual([cargo.caption, cargo.instruction], [CARGO_FRONT.screw, CARGO_WORDS.fronts!.instruction]);
});

test('a cargo front\'s caption follows the film: screwed on, coupled, then adjusted one way at a time', () => {
  const caption = (moment: Moment) => shown(CARGO, 'fronts', moment).caption;
  for (const moment of [{}, { drill: .5 }, { fixing: ['screw'] }, { hang: .5 }] as const) assert.equal(caption(moment), CARGO_FRONT.screw);
  assert.equal(caption({ place: .5 }), CARGO_FRONT.place);
  const adjust = (way: string) => `3D Front Adjustment (REGULACJA): tune ${way} · Snap on "GTV move" covers.`;
  assert.equal(caption({ adjusting: 'height' }), adjust('Height ⇅ (top screw)'));
  assert.equal(caption({ adjusting: 'side' }), adjust('Side ⇄ (lateral screws)'));
  assert.equal(caption({ adjusting: 'depth' }), adjust('Depth ⇕ (clamping screws)'));
  assert.equal(caption({ adjusting: 'depth', place: .5 }), CARGO_FRONT.place, 'not adjusted before it is on');
});

test('a cargo pull-out going in says how it is locked while its screws go in', () => {
  assert.equal(shown(CARGO, 'drawers', { fixing: ['screw'] }).caption, 'Lock all 4 basket slide brackets (rods 2–3 & 16–17) to slides from above with 4 × M4×6 machine screws.');
  assert.equal(shown(CARGO, 'drawers', { place: .5 }).caption, CARGO_WORDS.drawers!.caption);
});

test('a sliding door step says its plan\'s summary in every phase, and its stage\'s without a plan', () => {
  const step = { n: 1, title: 'Hang', summary: 'Lift leaf 2 onto the rear track.', minutes: 5, people: 2, places: [], fixes: [], checks: [] };
  const plan = { steps: [step], tools: [], before: [], people: 2, minutes: 5, method: { text: '' } } as unknown as AssemblyPlan;
  for (const stage of STAGES.filter(s => s.startsWith('sliding-'))) {
    for (const moment of [{}, { drill: .5 }, { fixing: ['screw'] }] as const) assert.equal(shown(PLAIN, stage, moment, ['screw'], plan).instruction, 'Lift leaf 2 onto the rear track.', stage);
    assert.equal(shown(PLAIN, stage).instruction, assemblyStageSpec(stage)!.summary, stage);
  }
  assert.equal(shown(PLAIN, 'top', {}, ['screw'], plan).instruction, WORDS.top!.instruction, 'another step keeps its own words');
});
