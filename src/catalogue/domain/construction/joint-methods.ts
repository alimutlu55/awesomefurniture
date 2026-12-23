import type { JointSystem } from '../../../design/domain/make/make-construction';
import { defineMethodFamily, methodsWithMaking } from './method-registry';
import { BOLT_ENTRY, CAM_ENTRY, CONFIRMAT_ENTRY, DOWEL_ENTRY } from '../hardware/connectors-hardware';
import { BISCUIT_ENTRY, DOMINO_ENTRY } from '../hardware/joiner-hardware';
import { CABINEO_ENTRY, CLAMEX_ENTRY } from '../hardware/knockdown-hardware';

/**
 * How the carcass's boards are joined where one board's edge meets another's face: one-piece connectors screwed through
 * the face (confirmat), a cam in the edge board's face gripping a bolt in the face board (no dowels beside it), glued
 * into both boards (dowels, loose tenons, biscuits), the box closed square in a case clamp while the glue sets, or
 * tightened from inside once the boards meet (Cabineo, Clamex P-14). Every kind's default is the confirmat. A piece saved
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

/** How a joint's connector closes as the piece goes together: `driven` through the face board from outside (a
 * confirmat); `travel`, the incoming board travelling onto what stands out of the other (a cam bolt, a dowel, a tenon);
 * `inside`, tightened from inside the piece once the boards meet, needing neither (a Cabineo's screw from its pocket, a
 * Clamex's lever through its access hole). */
export type JointClosing = 'driven' | 'travel' | 'inside';

/** What a joint method is to Make: how its connector closes (`closes`); the method a joint takes where its own cannot be
 * made (a driven screw has no reach: a dowel; one the board cannot travel onto, or a connector that cannot join these
 * boards: a screw); and whether glue holds the joint, so the closed carcass is held square in a case clamp while it sets
 * (the assembly plan). */
export interface JointMaking {
  readonly closes: JointClosing;
  readonly instead: string;
  readonly glued: boolean;
}

const JOINT_ENTRIES = methodsWithMaking<'joints', JointMaking>([
  { family: 'joints', key: 'confirmat', label: 'Confirmat screws', short: 'Screws', model3d: 'joint-connectors', hardware: [CONFIRMAT_ENTRY.key, DOWEL_ENTRY.key],
    making: { closes: 'driven', instead: 'dowel', glued: false } },
  { family: 'joints', key: 'cam', label: 'Cam fittings', short: 'Cams', model3d: 'joint-connectors', hardware: [CAM_ENTRY.key, CONFIRMAT_ENTRY.key, BOLT_ENTRY.key],
    making: { closes: 'travel', instead: 'confirmat', glued: false } },
  { family: 'joints', key: 'dowel', label: 'Glued dowels', short: 'Dowels', model3d: 'joint-connectors', hardware: [DOWEL_ENTRY.key, CONFIRMAT_ENTRY.key],
    making: { closes: 'travel', instead: 'confirmat', glued: true } },
  { family: 'joints', key: 'domino', label: 'Loose tenons (Domino)', short: 'Domino', model3d: 'joint-connectors', hardware: [DOMINO_ENTRY.key, CONFIRMAT_ENTRY.key],
    making: { closes: 'travel', instead: 'confirmat', glued: true } },
  { family: 'joints', key: 'biscuit', label: 'Biscuits', short: 'Biscuits', model3d: 'joint-connectors', hardware: [BISCUIT_ENTRY.key, CONFIRMAT_ENTRY.key],
    making: { closes: 'travel', instead: 'confirmat', glued: true } },
  { family: 'joints', key: 'cabineo', label: 'Cabineo connectors', short: 'Cabineo', model3d: 'joint-connectors', hardware: [CABINEO_ENTRY.key, CONFIRMAT_ENTRY.key],
    making: { closes: 'inside', instead: 'confirmat', glued: false } },
  { family: 'joints', key: 'clamex', label: 'Clamex P-14 connectors', short: 'Clamex', model3d: 'joint-connectors', hardware: [CLAMEX_ENTRY.key, CONFIRMAT_ENTRY.key],
    making: { closes: 'inside', instead: 'confirmat', glued: false } },
]);

export const JOINT_METHODS = JOINT_ENTRIES.methods;
export const JOINT_MAKING = JOINT_ENTRIES.making;

/** What the joint method `key` is to Make. */
export function jointMaking(key: string): JointMaking {
  const making = Object.hasOwn(JOINT_MAKING, key) ? JOINT_MAKING[key] : undefined;
  if (!making) throw new Error(`Unknown joint method ${key}`);
  return making;
}

export const JOINT_SYSTEMS = JOINT_METHODS.map(method => method.key) as unknown as readonly [JointSystem, ...JointSystem[]];
