import type { FieldDescriptor, FieldProblem, NumberFieldDescriptor } from '../construction/field-descriptors';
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
 * what they say it holds the box by, and what they cannot be. */
interface OwnMounting<K extends RunnerMountingKey> {
  readonly fields: readonly FieldDescriptor[];
  hold(mm: (key: string) => number): RunnerHoldings[K];
  problems(runner: RunnerGeometry<K>, no: Refuse): void;
}
/** The ways a business's own runner may carry a drawer. */
const OWN_MOUNTINGS: { readonly [K in RunnerMountingKey]?: OwnMounting<K> } = {
  'under-sides': {
    fields: [
      mm('hookInMm', 'Hook hole, in from the back\'s rear face', 2, 30),
      mm('hookHoleDiameterMm', 'Hook hole, diameter', 1, 12),
      mm('hookHoleDepthMm', 'Hook hole, depth', 2, 40),
      mm('pinInsideMm', 'Pin hole in the bottom, inside the drawer side', 5, 60),
      mm('pinBehindMm', 'Pin hole in the bottom, behind the drawer front', 5, 100),
      mm('pinHoleDiameterMm', 'Pin hole in the bottom, diameter', 2, 20),
    ],
    hold: n => ({
      hook: { inMm: n('hookInMm'), dMm: n('hookHoleDiameterMm'), depthMm: n('hookHoleDepthMm') },
      pin: { insideMm: n('pinInsideMm'), behindMm: n('pinBehindMm'), dMm: n('pinHoleDiameterMm') },
    }),
    problems({ hold: { hook }, wallMm }, no) {
      if (hook.inMm - hook.dMm / 2 <= 0 || hook.inMm + hook.dMm / 2 >= wallMm.min) no('hookInMm', 'the hook hole must be inside the back of a drawer with the thinnest wall');
    },
  },
};
const mountings = Object.keys(OWN_MOUNTINGS) as RunnerMountingKey[];
const ownMounting = (key: RunnerMountingKey) => OWN_MOUNTINGS[key] as OwnMounting<RunnerMountingKey> | undefined;

/**
 * A business's own drawer runner, by the numbers of its maker's sheet. Every number a cut or a hole follows from is asked
 * for and none is taken from the app's runner: a sheet that does not give one is a question for the maker, not a guess.
 */
const FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'sheet', label: 'Maker\'s sheet', maxLength: 120, help: 'The name and edition of the sheet these numbers are from. It is shown with the runner in Make.' },
  { kind: 'choice', key: 'mounting', label: 'How it carries the drawer', from: options(Object.fromEntries(mountings.map(key => [key, RUNNER_MOUNTINGS[key]]))) },
  { kind: 'number', key: 'loadKg', label: 'Load per pair', unit: 'kg', min: 1, max: 200, step: .5 },
  { kind: 'choice', key: 'softClose', label: 'Soft close', from: options({ yes: { name: 'Yes' }, no: { name: 'No' } }) },
  { kind: 'number', key: 'opensPercent', label: 'Opens', unit: '%', min: 50, max: 100, step: .5, help: 'The share of its length it comes out by: 100 is full extension.' },
  { kind: 'list', key: 'lengths', label: 'Lengths', unique: 'lengthMm', help: 'Each length it is sold in. The holes are measured from the front edge of the cabinet side.', fields: [
    mm('lengthMm', 'Runner length', 150, 1200),
    mm('boxMm', 'Drawer box, front to back', 150, 1200),
    mm('firstScrewMm', 'First screw', 5, 1200),
    mm('secondScrewMm', 'Second screw', 5, 1200),
    mm('pegMm', 'Rear hole', 5, 1200),
  ] },
  mm('widthLessMm', 'The box is narrower than its opening by', 1, 200),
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
  mm('pegHoleDiameterMm', 'Rear hole, diameter', 1, 12),
  mm('pegHoleDepthMm', 'Rear hole, depth', 2, 50),
  ...mountings.flatMap(key => ownMounting(key)!.fields.map(field => ({ ...field, when: { key: 'mounting', values: [key] } }))),
];

const rowOf = (row: Values): RunnerLength => ({
  lengthMm: row['lengthMm'] as number, boxMm: row['boxMm'] as number,
  screwsMm: [row['firstScrewMm'] as number, row['secondScrewMm'] as number], pegMm: row['pegMm'] as number,
});

function geometryOf(values: Values): RunnerGeometry {
  const n = (key: string) => values[key] as number, mounting = values['mounting'] as RunnerMountingKey;
  return {
    mounting,
    lengths: (values['lengths'] as readonly Values[]).map(rowOf).sort((p, q) => p.lengthMm - q.lengthMm),
    widthLessMm: n('widthLessMm'), depthBeyondMm: n('depthBeyondMm'), underMm: n('underMm'), overMm: n('overMm'), setbackMm: n('setbackMm'),
    wallMm: { min: n('wallMinMm'), max: n('wallMaxMm') }, bottomUpMm: n('bottomUpMm'), railMm: n('railMm'), opens: n('opensPercent') / 100,
    cabinet: {
      belowBoxMm: Number((n('underMm') - n('holesUpMm')).toFixed(3)), slotMm: n('slotMm'), screwMm: { d: n('screwDiameterMm'), length: n('screwLengthMm') },
      screwHole: { dMm: n('screwHoleDiameterMm'), depthMm: n('screwHoleDepthMm') }, pegHole: { dMm: n('pegHoleDiameterMm'), depthMm: n('pegHoleDepthMm') },
    },
    hold: ownMounting(mounting)!.hold(n),
  };
}

/** What the numbers of a sheet cannot be together, each at the field that is wrong. */
function problems({ runner, boardThicknessMm: side }: HardwareVariantSpec): FieldProblem[] {
  if (!runner || !side) return [];
  const out: FieldProblem[] = [], rule = 'drawer runner rules', no = (path: string, message: string) => { out.push({ path, message: `${message} (${rule})` }); };
  const { lengths, wallMm: wall, cabinet: { screwHole, pegHole, belowBoxMm } } = runner;
  if (wall.min > wall.max) no('wallMaxMm', 'the thickest drawer wall must not be under the thinnest');
  if (side.min > side.max) no('boardMaxMm', 'the thickest cabinet side must not be under the thinnest');
  for (const { lengthMm, boxMm, screwsMm: [first = 0, second = 0], pegMm } of lengths) {
    const at = `the ${lengthMm} mm runner`;
    if (boxMm > lengthMm + runner.depthBeyondMm) no('lengths', `${at}: its box, ${boxMm} mm, is deeper than the runner and the room behind it`);
    if (second <= first) no('lengths', `${at}: its second screw must be behind the first`);
    if (pegMm !== undefined && pegMm <= second) no('lengths', `${at}: its rear hole must be behind its screws`);
    if (pegMm !== undefined && pegMm >= lengthMm) no('lengths', `${at}: its rear hole, ${pegMm} mm in, is past its end`);
  }
  // The box the drawings can still make: as wide as its two walls and as much again between them (make/drawer-box.ts).
  const box = NARROWEST_DRAWER_MM - 2 * mountingOf(runner).sideGapMm(runner, wall.max);
  if (box < 4 * wall.max) no('widthLessMm', `leaves no drawer in a ${NARROWEST_DRAWER_MM} mm opening, the narrowest a drawer goes in`);
  if (screwHole.depthMm >= side.min) no('screwHoleDepthMm', 'the hole for a screw must not go through the thinnest cabinet side');
  if (pegHole && pegHole.depthMm >= side.min) no('pegHoleDepthMm', 'the rear hole must not go through the thinnest cabinet side');
  if (runner.underMm - belowBoxMm > runner.railMm) no('holesUpMm', 'the holes must be behind the rail, no higher than it stands');
  ownMounting(runner.mounting)?.problems(runner, no);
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
