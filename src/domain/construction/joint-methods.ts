import { defineMethodFamily, methodsWithMaking } from './method-registry';
import { BOLT_ENTRY, CAM_ENTRY, CONFIRMAT_ENTRY, DOWEL_ENTRY } from '../hardware/connectors-hardware';
import { BISCUIT_ENTRY, DOMINO_ENTRY } from '../hardware/joiner-hardware';

/**
 * How the carcass's boards are joined where one board's edge meets another's face: one-piece connectors screwed through
 * the face (confirmat), a cam in the edge board's face gripping a bolt in the face board (no dowels beside it), or glued
 * into both boards (dowels, loose tenons, biscuits), the box closed square in a case clamp while the glue sets. Every kind's default is the confirmat. A piece saved
 * its choice before method families existed, in `construction.joints`, and keeps it there (`savedAs`), so no saved piece
 * changes. Keys are permanent.
 *
 * Make sets out each joint through the method's connector (make-connectors.ts `CONNECTORS`) and decides from what the method
 * is (its `making`, read by `jointMaking`) how each joint is closed as the piece goes together (make-sequence.ts) and
 * whether the plan clamps it (assembly-plan.ts), never from its key.
 */
export const JOINTS = defineMethodFamily({
  key: 'joints', label: 'Joints',
  appliesTo: () => true,
  default: 'confirmat',
  savedAs: 'joints', inMake: true,
});

/** What a joint method is to Make: whether its connector is closed blind as the incoming board travels onto it (a cam
 * or a dowel) rather than driven through the face; the method a joint takes where its own cannot be made (a driven
 * screw has no reach: a dowel; a blind one is captured: a screw); and whether glue holds the joint, so the closed carcass
 * is held square in a case clamp while it sets (the assembly plan). */
export interface JointMaking {
  readonly blind: boolean;
  readonly instead: string;
  readonly glued: boolean;
}

const JOINT_ENTRIES = methodsWithMaking<'joints', JointMaking>([
  { family: 'joints', key: 'confirmat', label: 'Confirmat screws', short: 'Screws', model3d: 'joint-connectors', hardware: [CONFIRMAT_ENTRY.key, DOWEL_ENTRY.key],
    making: { blind: false, instead: 'dowel', glued: false } },
  { family: 'joints', key: 'cam', label: 'Cam fittings', short: 'Cams', model3d: 'joint-connectors', hardware: [CAM_ENTRY.key, CONFIRMAT_ENTRY.key, BOLT_ENTRY.key],
    making: { blind: true, instead: 'confirmat', glued: false } },
  { family: 'joints', key: 'dowel', label: 'Glued dowels', short: 'Dowels', model3d: 'joint-connectors', hardware: [DOWEL_ENTRY.key, CONFIRMAT_ENTRY.key],
    making: { blind: true, instead: 'confirmat', glued: true } },
  { family: 'joints', key: 'domino', label: 'Loose tenons (Domino)', short: 'Domino', model3d: 'joint-connectors', hardware: [DOMINO_ENTRY.key, CONFIRMAT_ENTRY.key],
    making: { blind: true, instead: 'confirmat', glued: true } },
  { family: 'joints', key: 'biscuit', label: 'Biscuits', short: 'Biscuits', model3d: 'joint-connectors', hardware: [BISCUIT_ENTRY.key, CONFIRMAT_ENTRY.key],
    making: { blind: true, instead: 'confirmat', glued: true } },
]);

export const JOINT_METHODS = JOINT_ENTRIES.methods;
export const JOINT_MAKING = JOINT_ENTRIES.making;

/** What the joint method `key` is to Make. */
export function jointMaking(key: string): JointMaking {
  const making = Object.hasOwn(JOINT_MAKING, key) ? JOINT_MAKING[key] : undefined;
  if (!making) throw new Error(`Unknown joint method ${key}`);
  return making;
}
