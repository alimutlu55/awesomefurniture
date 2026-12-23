/** The most bays a piece has, side by side. */
export const MAX_BAYS = 6;

/** A design holds a width share and a list of fittings for each bay it could have, also past the ones it has now (`n`). */
export const bayWeights = (shares: readonly number[] = []): number[] => [...shares, ...Array<number>(MAX_BAYS).fill(100)].slice(0, MAX_BAYS);
export const bayContents = <Item>(bays: readonly Item[][] = []): Item[][] => [...bays, ...Array.from({ length: MAX_BAYS }, (): Item[] => [])].slice(0, MAX_BAYS);
