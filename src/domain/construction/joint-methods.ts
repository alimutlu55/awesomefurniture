import { defineMethod, defineMethodFamily } from './method-registry';
import { BOLT_ENTRY, CAM_ENTRY, CONFIRMAT_ENTRY, DOWEL_ENTRY } from '../hardware/connectors-hardware';

/**
 * How the carcass's boards are joined where one board's edge meets another's face: one-piece connectors screwed through
 * the face (confirmat), a cam in the edge board's face gripping a bolt in the face board (no dowels beside it), or glued
 * dowels. Every kind's
 * default is the confirmat. A piece saved its choice before method families existed, in `construction.joints`, and keeps
 * it there (`savedAs`), so no saved piece changes. Keys are permanent.
 *
 * Make sets out each joint through the method's connector (make-joints.ts `CONNECTORS`) and decides from what the method
 * is (`JOINT_MAKING`) how each joint is closed as the piece goes together (make-sequence.ts), never from its key.
 */
export const JOINTS = defineMethodFamily({
  key: 'joints', label: 'Joints',
  appliesTo: () => true,
  default: 'confirmat',
  savedAs: 'joints', inMake: true,
});

/** What a joint method is to Make: whether its connector is closed blind as the incoming board travels onto it (a cam
 * or a dowel) rather than driven through the face, and the method a joint takes where its own cannot be made (a driven
 * screw has no reach: a dowel; a blind one is captured: a screw). */
export interface JointMaking {
  readonly blind: boolean;
  readonly instead: string;
}

export const JOINT_METHODS = [
  defineMethod({ family: 'joints', key: 'confirmat', label: 'Confirmat screws', short: 'Screws', model3d: 'joint-connectors', hardware: [CONFIRMAT_ENTRY.key, DOWEL_ENTRY.key] }),
  defineMethod({ family: 'joints', key: 'cam', label: 'Cam fittings', short: 'Cams', model3d: 'joint-connectors', hardware: [CAM_ENTRY.key, CONFIRMAT_ENTRY.key, BOLT_ENTRY.key] }),
  defineMethod({ family: 'joints', key: 'dowel', label: 'Glued dowels', short: 'Dowels', model3d: 'joint-connectors', hardware: [DOWEL_ENTRY.key, CONFIRMAT_ENTRY.key] }),
];

export const JOINT_MAKING: Readonly<Record<string, JointMaking>> = Object.freeze({
  confirmat: { blind: false, instead: 'dowel' },
  cam: { blind: true, instead: 'confirmat' },
  dowel: { blind: true, instead: 'confirmat' },
});

/** What the joint method `key` is to Make. */
export function jointMaking(key: string): JointMaking {
  const making = Object.hasOwn(JOINT_MAKING, key) ? JOINT_MAKING[key] : undefined;
  if (!making) throw new Error(`Joint method ${key} has no JOINT_MAKING entry`);
  return making;
}
