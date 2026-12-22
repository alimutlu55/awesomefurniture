import { defineCollection } from '../catalog/collection-registry';
import { BACK_METHODS } from '../construction/back-methods';
import { DRAWER_BOX_METHODS } from '../construction/drawer-box-methods';
import { RUNNER_ENTRY } from '../hardware/drawer-hardware';
import { EDGE_CONSTRUCTION_MM } from '../make/make-construction';
import { BOX_BOARDS, HINGE_NEEDS, QUALITY_LEVELS, type BoxBoard, type HingeNeed, type QualityLevel } from './quality-levels';

const methodOptions = (methods: readonly { readonly key: string; readonly label: string }[]) => methods.map(({ key, label }) => ({ value: key, label }));

/** The quality levels a business offers, under its own names, and levels of its own: each of the five answers one it can
 * build. A level it cannot (it does not offer the runner, say) is not shown (`offeredLevels`, application/quality). */
export const QUALITY_LEVELS_COLLECTION = defineCollection<QualityLevel, 'quality-levels'>({
  key: 'quality-levels', label: 'Quality levels',
  items: () => QUALITY_LEVELS,
  idOf: level => level.key, labelOf: level => level.label,
  renamable: true,
  ownItem: {
    fields: [
      { kind: 'text', key: 'name', label: 'Name', maxLength: 24 },
      { kind: 'choice', key: 'runner', label: 'Drawer runners', from: { collection: RUNNER_ENTRY.collection!.key } },
      { kind: 'choice', key: 'lighterRunner', label: 'Runners for a piece that cannot take them', optional: true, from: { collection: RUNNER_ENTRY.collection!.key },
        help: 'A heavy runner is not made short: a shallow piece gets these instead. Left out, it keeps the runners it has.' },
      { kind: 'choice', key: 'boxes', label: 'Drawer boxes', from: { options: methodOptions(DRAWER_BOX_METHODS) } },
      { kind: 'choice', key: 'boxBoard', label: 'Board of the drawer boxes', from: { options: BOX_BOARDS } },
      { kind: 'choice', key: 'hinges', label: 'Hinges', from: { options: HINGE_NEEDS } },
      { kind: 'number', key: 'edgeTapeMm', label: 'Tape on the edges people touch', unit: 'mm', ...EDGE_CONSTRUCTION_MM.edgeTapeMm },
      { kind: 'choice', key: 'back', label: 'Back', from: { options: methodOptions(BACK_METHODS) } },
    ],
    build: (values, id) => ({
      key: id, label: values['name'] as string,
      runners: [values['runner'] as string, ...(values['lighterRunner'] ? [values['lighterRunner'] as string] : [])],
      boxes: { method: values['boxes'] as string, board: values['boxBoard'] as BoxBoard },
      hinges: values['hinges'] as HingeNeed, edgeTapeMm: values['edgeTapeMm'] as number, back: values['back'] as string,
    }),
  },
});
