import type { FieldDescriptor, FieldProblem, NumberFieldDescriptor, RowFieldDescriptor } from '../construction/field-descriptors';
import { MIN_WALL } from '../../../furniture/domain/boards/bore-clearance';
import { BOTTOM_THICKNESS } from '../make/drawer-bottom';
import type { HardwareEntry, HardwareVariantSpec } from './hardware-types';
import { mountingOf, RUNNER_MOUNTINGS, type RunnerGeometry, type RunnerHoldings, type RunnerLength, type RunnerMountingKey } from './runner-geometry';

/** The narrowest opening the app puts a drawer in (its fittings' own least width, fittings.ts `fits`). Millimetres. */
export const NARROWEST_DRAWER_MM = 250;

const mm = (key: string, label: string, min: number, max: number, help?: string): NumberFieldDescriptor =>
  ({ kind: 'number', key, label, unit: 'mm', min, max, step: .1, ...(help ? { help } : {}) });
const options = (keys: Readonly<Record<string, { readonly name: string }>>) => ({ options: Object.entries(keys).map(([value, { name }]) => ({ value, label: name })) });
type Values = Readonly<Record<string, unknown>>;
type Refuse = (path: string, message: string) => void;
/** What a sheet gives of a runner carried one way, beside what every sheet gives: its fields, asked for with that way only,
 * what they say of the runner, and what they cannot be. */
interface OwnMounting<K extends RunnerMountingKey> {
  /** The fields its lengths and its box's width are given in: they mean something else with each way. */
  readonly lengths: FieldDescriptor;
  readonly width: FieldDescriptor;
  readonly fields: readonly FieldDescriptor[];
  /** Its holes in the cabinet's side, of a row of its lengths. */
  holes(row: Values): Pick<RunnerLength, 'screwsMm' | 'pegMm'>;
  pegHole?(mm: (key: string) => number): RunnerGeometry['cabinet']['pegHole'];
  hold(mm: (key: string) => number): RunnerHoldings[K];
  problems(runner: RunnerGeometry<K>, no: Refuse): void;
}
const lengthsField = (key: string, help: string, holes: readonly RowFieldDescriptor[]): FieldDescriptor =>
  ({ kind: 'list', key, label: 'Lengths', unique: 'lengthMm', help, fields: [mm('lengthMm', 'Runner length', 150, 1200), mm('boxMm', 'Drawer box, front to back', 150, 1200), ...holes] });
const ORDER = ['first', 'second', 'third', 'fourth'] as const;
const screwKey = (which: typeof ORDER[number]) => `${which}ScrewMm`;
const screwField = (which: typeof ORDER[number]) => mm(screwKey(which), `${which[0]!.toUpperCase()}${which.slice(1)} screw`, 5, 1200);
const screwsOf = (row: Values): number[] => ORDER.map(which => row[screwKey(which)] as number | undefined).filter(at => at !== undefined);
/** A hook goes into the box's back with every way: its hole's size is asked for once, for whichever has it. */
const HOOK_DIAMETER = mm('hookHoleDiameterMm', 'Hook hole, diameter', 1, 12), HOOK_DEPTH = mm('hookHoleDepthMm', 'Hook hole, depth', 2, 40);
/** The ways a business's own runner may carry a drawer. */
const OWN_MOUNTINGS: { readonly [K in RunnerMountingKey]: OwnMounting<K> } = {
  'under-sides': {
    lengths: lengthsField('lengths', 'Each length it is sold in. The holes are measured from the front edge of the cabinet side.', [screwField('first'), screwField('second'), mm('pegMm', 'Rear hole', 5, 1200)]),
    width: mm('widthLessMm', 'The box is narrower than its opening by', 1, 200),
    fields: [
      mm('pegHoleDiameterMm', 'Rear hole, diameter', 1, 12),
      mm('pegHoleDepthMm', 'Rear hole, depth', 2, 50),
      mm('hookInMm', 'Hook hole, in from the back\'s rear face', 2, 30),
      HOOK_DIAMETER, HOOK_DEPTH,
      mm('pinInsideMm', 'Pin hole in the bottom, inside the drawer side', 5, 60),
      mm('pinBehindMm', 'Pin hole in the bottom, behind the drawer front', 5, 100),
      mm('pinHoleDiameterMm', 'Pin hole in the bottom, diameter', 2, 20),
    ],
    holes: row => ({ screwsMm: screwsOf(row), pegMm: row['pegMm'] as number }),
    pegHole: n => ({ dMm: n('pegHoleDiameterMm'), depthMm: n('pegHoleDepthMm') }),
    hold: n => ({
      hook: { inMm: n('hookInMm'), dMm: n('hookHoleDiameterMm'), depthMm: n('hookHoleDepthMm') },
      pin: { insideMm: n('pinInsideMm'), behindMm: n('pinBehindMm'), dMm: n('pinHoleDiameterMm') },
    }),
    problems({ hold: { hook }, wallMm }, no) {
      if (hook.inMm - hook.dMm / 2 <= 0 || hook.inMm + hook.dMm / 2 >= wallMm.min) no('hookInMm', 'the hook hole must be inside the back of a drawer with the thinnest wall');
    },
  },
  'under-bottom': {
    lengths: lengthsField('hiddenLengths', 'Each length it is sold in. The screws are measured from the front edge of the cabinet side, the frontmost first.',
      [screwField('first'), screwField('second'), screwField('third'), { ...screwField('fourth'), optional: true, help: 'Left out where the sheet gives this length three.' }]),
    width: mm('insideLessMm', 'The drawer, between its sides, is narrower than its opening by', 1, 200),
    fields: [
      mm('hookInsideMm', 'Hook hole in the back, in from the drawer side', 2, 60),
      mm('hookUpMm', 'Hook hole in the back, over the underside of the bottom', 2, 40),
      HOOK_DIAMETER, HOOK_DEPTH,
      mm('innerScrewMm', 'First screw of a drawer whose front stands inside the cabinet, behind that front', 5, 200),
    ],
    holes: row => ({ screwsMm: screwsOf(row) }),
    hold: n => ({ hook: { insideMm: n('hookInsideMm'), upMm: n('hookUpMm'), dMm: n('hookHoleDiameterMm'), depthMm: n('hookHoleDepthMm') }, innerScrewMm: n('innerScrewMm') }),
    problems(runner, no) {
      const { hold: { hook, innerScrewMm }, wallMm, lengths } = runner, mounting = mountingOf(runner), [web] = mounting.rails(runner, wallMm.max);
      if (hook.insideMm - hook.dMm / 2 <= 0) no('hookInsideMm', 'the hook hole must be inside the back, clear of the drawer\'s side');
      if (hook.upMm - hook.dMm / 2 < BOTTOM_THICKNESS * 10 + MIN_WALL) no('hookUpMm', `the hook hole must be over the drawer's bottom, ${BOTTOM_THICKNESS * 10} mm thick, with ${MIN_WALL} mm of the back between them`);
      if (mounting.sideGapMm(runner, wallMm.max) <= web!.acrossMm[1]) no('insideLessMm', 'leaves no room for the rail beside a drawer with the thickest wall');
      for (const { lengthMm, screwsMm } of lengths) {
        const last = screwsMm.at(-1)! - screwsMm[0]! + innerScrewMm;
        if (last >= lengthMm) no('innerScrewMm', `the ${lengthMm} mm runner: the last screw of a drawer inside the cabinet, ${Number(last.toFixed(1))} mm in, is past its end`);
      }
    },
  },
};
const mountings = Object.keys(OWN_MOUNTINGS) as RunnerMountingKey[];
const ownMounting = (key: RunnerMountingKey) => OWN_MOUNTINGS[key] as OwnMounting<RunnerMountingKey>;
/** These fields of every mounting, each asked for with the ways that have it. */
const withMounting = (of: (own: OwnMounting<RunnerMountingKey>) => readonly FieldDescriptor[]): readonly FieldDescriptor[] =>
  [...new Set(mountings.flatMap(key => of(ownMounting(key))))].map(field => ({ ...field, when: { key: 'mounting', values: mountings.filter(key => of(ownMounting(key)).includes(field)) } }));

/**
 * A business's own drawer runner, by the numbers of its maker's sheet. Every number a cut or a hole follows from is asked
 * for and none is taken from the app's runner: a sheet that does not give one is a question for the maker, not a guess.
 */
const FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'sheet', label: 'Maker\'s sheet', maxLength: 120, help: 'The name and edition of the sheet these numbers are from. It is shown with the runner in Make.' },
  { kind: 'choice', key: 'mounting', label: 'How it carries the drawer', from: options(Object.fromEntries(mountings.map(key => [key, RUNNER_MOUNTINGS[key]]))),
    help: 'The price of a pair is with the locks it comes with or needs at the front.' },
  { kind: 'number', key: 'loadKg', label: 'Load per pair', unit: 'kg', min: 1, max: 200, step: .5 },
  { kind: 'choice', key: 'softClose', label: 'Soft close', from: options({ yes: { name: 'Yes' }, no: { name: 'No' } }) },
  { kind: 'number', key: 'opensPercent', label: 'Opens', unit: '%', min: 50, max: 100, step: .5, help: 'The share of its length it comes out by: 100 is full extension.' },
  ...withMounting(own => [own.lengths]),
  ...withMounting(own => [own.width]),
  mm('depthBeyondMm', 'Depth behind the runner', 0, 100, 'What the cabinet must be deeper by, inside, than the runner is long.'),
  mm('underMm', 'Room under the box', 4, 40),
  mm('overMm', 'Room over the box', 0, 40),
  mm('setbackMm', 'The box starts behind the cabinet\'s front edge by', 0, 30),
  mm('wallMinMm', 'Thinnest drawer wall', 8, 30),
  mm('wallMaxMm', 'Thickest drawer wall', 8, 30),
  mm('bottomUpMm', 'The drawer bottom, over the lower edge of its sides', 2, 30),
  mm('boardMinMm', 'Thinnest cabinet side', 12, 60),
  mm('boardMaxMm', 'Thickest cabinet side', 12, 60),
  mm('railMm', 'Height of the rail on the cabinet', 8, 100),
  mm('holesUpMm', 'Holes in the cabinet side, over the board under the drawer', 2, 100),
  mm('slotMm', 'Step between the rail\'s holes', 0, 128, 'A screw in the way of another part goes this far along. 0 where each screw has one place.'),
  mm('screwDiameterMm', 'Screw diameter', 2, 8),
  mm('screwLengthMm', 'Screw length', 8, 50),
  mm('screwHoleDiameterMm', 'Hole for a screw, diameter', 1, 12),
  mm('screwHoleDepthMm', 'Hole for a screw, depth', 2, 50),
  ...withMounting(own => own.fields),
];

function geometryOf(values: Values): RunnerGeometry {
  const n = (key: string) => values[key] as number, mounting = values['mounting'] as RunnerMountingKey, own = ownMounting(mounting), pegHole = own.pegHole?.(n);
  return {
    mounting,
    lengths: (values[own.lengths.key] as readonly Values[]).map(row => ({ lengthMm: row['lengthMm'] as number, boxMm: row['boxMm'] as number, ...own.holes(row) }))
      .sort((p, q) => p.lengthMm - q.lengthMm),
    widthLessMm: n(own.width.key), depthBeyondMm: n('depthBeyondMm'), underMm: n('underMm'), overMm: n('overMm'), setbackMm: n('setbackMm'),
    wallMm: { min: n('wallMinMm'), max: n('wallMaxMm') }, bottomUpMm: n('bottomUpMm'), railMm: n('railMm'), opens: n('opensPercent') / 100,
    cabinet: {
      belowBoxMm: Number((n('underMm') - n('holesUpMm')).toFixed(3)), slotMm: n('slotMm'), screwMm: { d: n('screwDiameterMm'), length: n('screwLengthMm') },
      screwHole: { dMm: n('screwHoleDiameterMm'), depthMm: n('screwHoleDepthMm') }, ...pegHole ? { pegHole } : {},
    },
    hold: own.hold(n),
  };
}

/** What the numbers of a sheet cannot be together, each at the field that is wrong. */
function problems({ runner, boardThicknessMm: side }: HardwareVariantSpec): FieldProblem[] {
  if (!runner || !side) return [];
  const out: FieldProblem[] = [], rule = 'drawer runner rules', no = (path: string, message: string) => { out.push({ path, message: `${message} (${rule})` }); };
  const { lengths, wallMm: wall, cabinet: { screwHole, pegHole, belowBoxMm } } = runner, own = ownMounting(runner.mounting);
  if (wall.min > wall.max) no('wallMaxMm', 'the thickest drawer wall must not be under the thinnest');
  if (side.min > side.max) no('boardMaxMm', 'the thickest cabinet side must not be under the thinnest');
  for (const { lengthMm, boxMm, screwsMm, pegMm } of lengths) {
    const at = `the ${lengthMm} mm runner`, row = (message: string) => no(own.lengths.key, `${at}: ${message}`), last = screwsMm.at(-1)!;
    if (boxMm > lengthMm + runner.depthBeyondMm) row(`its box, ${boxMm} mm, is deeper than the runner and the room behind it`);
    screwsMm.forEach((screw, k) => { if (k && screw <= screwsMm[k - 1]!) row(`its ${ORDER[k]} screw must be behind the ${ORDER[k - 1]}`); });
    if (last >= lengthMm) row(`its last screw, ${last} mm in, is past its end`);
    if (pegMm !== undefined && pegMm <= last) row('its rear hole must be behind its screws');
    if (pegMm !== undefined && pegMm >= lengthMm) row(`its rear hole, ${pegMm} mm in, is past its end`);
  }
  // The box the drawings can still make: as wide as its two walls and as much again between them (make/drawer-box.ts), its
  // two runners each in its own half of the opening.
  const mounting = mountingOf(runner), box = NARROWEST_DRAWER_MM - 2 * mounting.sideGapMm(runner, wall.max);
  if (box < 4 * wall.max || mounting.rails(runner, wall.max).some(rail => 2 * rail.acrossMm[1] > NARROWEST_DRAWER_MM)) no(own.width.key, `leaves no drawer in a ${NARROWEST_DRAWER_MM} mm opening, the narrowest a drawer goes in`);
  if (screwHole.depthMm >= side.min) no('screwHoleDepthMm', 'the hole for a screw must not go through the thinnest cabinet side');
  if (pegHole && pegHole.depthMm >= side.min) no('pegHoleDepthMm', 'the rear hole must not go through the thinnest cabinet side');
  if (runner.underMm - belowBoxMm > runner.railMm) no('holesUpMm', 'the holes must be behind the rail, no higher than it stands');
  own.problems(runner, no);
  return out;
}

export const OWN_RUNNER: NonNullable<HardwareEntry['ownVariant']> = {
  fields: FIELDS,
  build(values, id, { asset }) {
    const picture = values['picture'] as string | undefined;
    return {
      key: id, name: values['name'] as string, code: values['code'] as string, sizeLabel: values['code'] as string, supplier: values['supplier'] as string,
      ...(picture ? { picture: asset(picture) } : {}),
      sheet: values['sheet'] as string, loadKg: values['loadKg'] as number, softClose: values['softClose'] === 'yes',
      boardThicknessMm: { min: values['boardMinMm'] as number, max: values['boardMaxMm'] as number },
      runner: geometryOf(values),
    };
  },
  check: problems,
};
