/**
 * Where a turnable piece's turn handle goes: a ring round the piece at the level the piece itself is at (the floor under
 * one that stands, its underside for one that hangs), and the ↻ button on that ring at the front left. One rule for every
 * piece that turns (a wardrobe, a kitchen unit, a bed), so the handle is always right by the piece it turns.
 * Centimetres; `x` along the piece's width and `z` towards its front, from its middle.
 */
import { piecePoint } from '../../../kit/domain/pieces/piece-motion';

/** The ring stands this far out from the piece's corners. */
export const TURN_RING_MARGIN = 16;
/** The furthest the button stands in front of the piece's front. A wide piece's ring swings far out in front of it, so
 * there the button slides round the ring towards the front left corner instead. */
export const TURN_REACH = 30;
/** The nearest it stands in front: on a narrow, deep piece (a single bed) the same bearing would put it beside the piece. */
const TURN_NEAR = 12;
/** Above the piece's own level: the ring just clear of the floor, the button just over the ring. */
export const TURN_RING_LIFT = .5, TURN_BUTTON_LIFT = .8;
/** The button's bearing on the ring where the reach allows it: this far left of the middle, as a share of the radius. */
const BUTTON_LEFT = .55;

export const turnRingRadius = (width: number, depth: number) => Math.hypot(width, depth) / 2 + TURN_RING_MARGIN;

/** The button's place on the ring, in the piece's own frame: front left, within reach of its front. */
export function turnButtonAt(width: number, depth: number): { x: number; z: number } {
  const radius = turnRingRadius(width, depth), front = depth / 2;
  const z = Math.min(Math.max(radius * Math.sqrt(1 - BUTTON_LEFT * BUTTON_LEFT), front + TURN_NEAR), front + TURN_REACH);
  return { x: -Math.sqrt(radius * radius - z * z), z };
}

/** The button's place in the room, for a piece standing or hanging there (`y` is its underside). */
export function turnHandleIn(body: { readonly x: number; readonly y: number; readonly z: number; readonly angle: number; readonly width: number; readonly depth: number }) {
  const at = turnButtonAt(body.width, body.depth), p = piecePoint(body, at.x, at.z);
  return { x: p.x, y: body.y + TURN_BUTTON_LIFT, z: p.z };
}
