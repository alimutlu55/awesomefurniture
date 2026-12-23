/**
 * What a thing inside a piece is, physically. Every fitting kind states one (`FittingDef.nature`), and what can be done
 * with it follows from that, never from the kind: whether it can be the thing chosen, and whether Make has to set
 * something out for it. A piece is made of parts; what is not a part is room, and room is never an object.
 *
 * THIS IS THE ONLY PLACE THAT DEFINES A NATURE. tests/architecture/part-natures.test.ts walks every kind through what its
 * nature promises, in a piece it goes in; what the code does not keep yet is listed there and may only shrink.
 *
 * The space a part needs around it (a rail's drop, a drawer's clear opening) is none of these: it is a measure of its
 * part, drawn as a dimension (geometry/wardrobe-rules/clearances.js), never chosen.
 */
export const NATURES = Object.freeze({
  part: {
    name: 'Part',
    text: 'One made thing with a body and a material: a board, a front, a cover panel. It is chosen where it is drawn, and Make sets out what holds it.',
    chosen: true, made: true,
  },
  assembly: {
    name: 'Assembly',
    text: 'Parts and hardware that work as one: a drawer on its runners, a rail on its supports, an appliance. It is chosen where it is drawn, and it is never empty.',
    chosen: true, made: true,
  },
  room: {
    name: 'Room',
    text: 'Open room between boards put to a use (folded clothes, shoes, boxes). It brings the shelf board that closes it: the board is a part in its own right, the use a label on the room.',
    chosen: true, made: true,
  },
  space: {
    name: 'Space',
    text: 'Room nothing is made for: free space, or the room a set of shelves stands in. It is never chosen, sized or removed as a thing: its boards are. A tap on it chooses the piece, and Add fitting adds there.',
    chosen: false, made: false,
  },
});
export type Nature = keyof typeof NATURES;
