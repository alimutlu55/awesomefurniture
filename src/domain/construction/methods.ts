import { methodRegistry } from './method-registry';
import { BASE, BASE_METHODS } from './base-methods';
import { CORNER, CORNER_METHODS } from './corner-methods';
import { CARCASS, CARCASS_METHODS } from './carcass-methods';
import { JOINTS, JOINT_METHODS } from './joint-methods';
import { BACK, BACK_METHODS } from './back-methods';
import { TOP_EDGE, TOP_EDGE_METHODS } from './top-edge-methods';
import { DRAWER_BOX, DRAWER_BOX_METHODS } from './drawer-box-methods';
import { SKIRTING, SKIRTING_METHODS } from './skirting-methods';

/** Every method family the platform knows and its methods, in a stable order. Declare a family and its methods next to
 * what they describe and list them here. B28: the base (plinth frame or legs); the corners (square, kerfed, laminated);
 * the carcass (top over the sides, rails under a worktop, sides through); the joints (confirmat, cam, dowel); the back
 * (nailed, grooved); the top's edge (square, rounded, slanted); the drawer boxes (cams, glued dowels); the
 * skirting behind it (taken off, the sides cut round it). Never copy these lists: ask `METHODS`. */
export const METHODS = methodRegistry([BASE, CORNER, CARCASS, JOINTS, BACK, TOP_EDGE, DRAWER_BOX, SKIRTING],
  [...BASE_METHODS, ...CORNER_METHODS, ...CARCASS_METHODS, ...JOINT_METHODS, ...BACK_METHODS, ...TOP_EDGE_METHODS, ...DRAWER_BOX_METHODS, ...SKIRTING_METHODS]);
