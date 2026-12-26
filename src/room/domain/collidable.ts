import type { P } from '../../basics/domain/drawings/drawing';
import { footprint } from '../../basics/domain/drawings/plan-point';
import type { Studio } from '../../design/domain/studio/studio';
import type { Obstacle } from './studio-obstacles';

/** What a hard thing can stop: a piece of furniture that is put or pushed somewhere, a front on its way open, a person
 * walking past. */
export type Mover = 'piece' | 'front' | 'person';

/** Every kind of hard thing there is. What is decided for each of them is a record over these, so a new one does not
 * compile until it is decided for it too. */
export type HardFamily = 'floor' | 'wall' | 'utility' | 'ceiling' | 'fixture' | 'furnishing' | 'cabinet' | 'worktop' | 'backsplash' | 'plinth';
export interface HardKey { readonly family: HardFamily; readonly id: string }

/** One convex part of a hard thing, as it really is: its outline on the plan, carried up from `bottom` to `top`. */
export interface Solid {
  /** On the drawings' plan (basics/domain/drawings/plan-point.ts), millimetres. */
  readonly points: readonly P[];
  /** Centimetres above the floor. */
  readonly bottom: number;
  readonly top: number;
  /** Its underside over each of its `points`, where that slopes: `bottom` is then the lowest of it. */
  readonly bottoms?: readonly number[] | undefined;
  /** The same as an upright box, where it is one: a piece is pushed and placed against boxes. */
  readonly box?: Obstacle | undefined;
  /** For who walks past: the way its front looks, and what it stands in a row with (absent: nothing but itself). */
  readonly facing?: { readonly x: number; readonly z: number } | undefined;
  readonly row?: string | undefined;
  /** Its back is at a wall and nobody walks beside it: the floor along its side ends there and leads nowhere. */
  readonly endsAtWall?: boolean | undefined;
}

/**
 * A hard object: a wall, a ceiling, a radiator, a bed, a cabinet, a worktop. Each implements this, and whatever moves in a
 * room asks only this, never what it has met: a new kind of hard object is in everything's way as soon as it implements it.
 * The saved data stays plain JSON; what implements this is a view over it, in the room it stands in.
 */
export interface Collidable {
  readonly key: HardKey;
  /** Lowercase noun for messages: "wall", "bed". */
  readonly noun: string;
  /** What of it is in the way of `mover`, in its real shape: nothing where `mover` passes it, as a front passes a doorway. */
  solids(mover: Mover, studio: Studio | undefined): readonly Solid[];
}

/** An upright box as a solid. */
export const boxSolid = (box: Obstacle, passed: Pick<Solid, 'facing' | 'row' | 'endsAtWall'> = {}): Solid =>
  ({ ...passed, points: footprint(box, box.state.w, box.state.d), bottom: box.y, top: box.y + box.state.h, box });
/** The boxes a piece is kept out of by these things. */
export const boxesOf = (things: readonly Collidable[], studio: Studio | undefined): Obstacle[] =>
  things.flatMap(thing => thing.solids('piece', studio)).flatMap(solid => solid.box ?? []);
