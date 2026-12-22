import { defineMethod, defineMethodFamily } from './method-registry';
import { skirtingNotchOf } from '../wardrobe/skirting-cut';

/**
 * What happens to the room's skirting board (baseboard) where a piece stands with its back to a wall: it is taken off
 * behind the piece (every kind's default, and what a design saved before this family reads as), or it stays and the
 * piece's sides are cut round it. The piece keeps its choice wherever it stands; its sides are cut only while a skirting
 * is behind it that they can be cut round (`skirtingCut`, application/projects/skirting-follow.ts). Not for kitchen units:
 * they stand on legs, their sides over the skirting. Keys are permanent.
 */
export const SKIRTING = defineMethodFamily({
  key: 'skirting', label: 'Skirting behind it',
  appliesTo: module => !module.sharedPlinth,
  builds: design => !!skirtingNotchOf(design),
  default: 'taken-off',
});

export const SKIRTING_METHODS = [
  defineMethod({ family: 'skirting', key: 'taken-off', label: 'Taken off behind it', short: 'Taken off', model3d: 'carcass-boards' }),
  defineMethod({ family: 'skirting', key: 'cut-round', label: 'Sides cut round it', short: 'Sides cut round', model3d: 'carcass-boards' }),
];
