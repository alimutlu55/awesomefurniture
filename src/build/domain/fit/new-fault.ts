/** What is wrong with a piece as it is built: the rule it breaks, and what is said of it. */
export interface Fault { readonly rule: string; readonly what: string }

/** The same fault whatever its size: an old one that measures a little different is not new. */
const kindOf = (fault: Fault) => fault.rule + '|' + fault.what.replace(/[\d.]+/g, '#');

/** The first fault a piece has `now` that it had not `before`; undefined where it has none. */
export function newFault(before: readonly Fault[], now: readonly Fault[]): Fault | undefined {
  const known = before.map(kindOf);
  return now.find(fault => {
    const at = known.indexOf(kindOf(fault));
    if (at >= 0) known.splice(at, 1);
    return at < 0;
  });
}
