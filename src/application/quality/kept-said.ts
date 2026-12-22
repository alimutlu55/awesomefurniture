/** What pieces could not take of a level, in one line: the reasons of one piece, else how many pieces
 * and the reason most of them have. `whys`: each piece's reasons. Undefined where every piece took all of it. */
export function keptSaid(whys: readonly (readonly string[])[]): string | undefined {
  const some = whys.filter(list => list.length);
  if (!some.length) return undefined;
  if (whys.length === 1) return [...new Set(some[0])].join(' ');
  const count = new Map<string, number>();
  for (const why of some.flatMap(list => [...new Set(list)])) count.set(why, (count.get(why) ?? 0) + 1);
  const [first] = [...count].sort((a, b) => b[1] - a[1])[0]!;
  return `${some.length} of ${whys.length} pieces could not take all of it. ${first}`;
}
