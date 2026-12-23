/**
 * Deriving each piece once in one pass over a scene.
 *
 * A check or an inspection asks for the same piece's boards and its Make many times: the cutting list, every
 * manufacturing rule and the engine's build model each derive them again, and each derivation is the whole of the
 * piece. `derivingOnce` opens a pass: until it returns, `derivedFor` gives back what was derived for the same piece
 * among the same pieces instead of deriving it again, and `derivedOf` does the same for something derived from one
 * object (the placed pieces of an input).
 *
 * It is a pass, not a store: nothing is kept once `derivingOnce` returns, so an edit can never be answered from
 * before it. That is why it is safe on designs the editor changes in place, but between passes only. An answer is
 * remembered by the objects it was asked about alone, so inside a pass:
 * - there is one studio context, the same for everything asked;
 * - nothing the pass has asked about is changed in place: a change is tried on a copy.
 * The pass must be synchronous (its work may not wait on anything), and what it hands out is shared: never change a
 * derived list, copy it first.
 */
interface Pass {
  readonly ofObject: WeakMap<object, Map<string, unknown>>;
  readonly ofPiece: WeakMap<object, Map<string, WeakMap<object, unknown>>>;
}
let pass: Pass | null = null;

/** Runs `work` as one pass. A pass inside a pass is part of it. */
export function derivingOnce<T>(work: () => T): T {
  if (pass) return work();
  pass = { ofObject: new WeakMap(), ofPiece: new WeakMap() };
  try { return work(); } finally { pass = null; }
}

/** `derive()` for `source`, once a pass. `what` names the derivation. */
export function derivedOf<T>(what: string, source: object, derive: () => T): T {
  if (!pass) return derive();
  let known = pass.ofObject.get(source);
  if (!known) pass.ofObject.set(source, known = new Map());
  if (!known.has(what)) known.set(what, derive());
  return known.get(what) as T;
}

/** `derive()` for `piece` among `pieces`, once a pass. `what` names the derivation. */
export function derivedFor<T>(what: string, piece: object, pieces: object, derive: () => T): T {
  if (!pass) return derive();
  let kinds = pass.ofPiece.get(piece);
  if (!kinds) pass.ofPiece.set(piece, kinds = new Map());
  let among = kinds.get(what);
  if (!among) kinds.set(what, among = new WeakMap());
  if (!among.has(pieces)) among.set(pieces, derive());
  return among.get(pieces) as T;
}
