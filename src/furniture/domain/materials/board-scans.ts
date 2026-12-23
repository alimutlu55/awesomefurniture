/** Scans whose own file is already as detailed as a board needs, or which the manufacturer offers no larger. */
const LARGE_ALREADY: ReadonlySet<string> = new Set([
  'swiss-krono-d3025-ow.jpg', 'kronospan-k003.jpg', 'kronospan-k105.jpg', 'kronospan-k544.jpg', 'kronospan-k209.jpg',
  'cleaf-fa45-penelope.jpg', 'alpi-10-87.webp',
]);

/**
 * The sharp scan a board in 3D shows once its everyday one is there: the same picture, twice as detailed
 * (public/textures/boards, sources in public/textures/decors/README.md). Cards, panels and AI references keep the everyday
 * file, so only the decors a design uses cost the larger download. Undefined where the everyday scan is the best there is:
 * one already large, or a business's own.
 */
export function boardScan(textureUrl: string): string | undefined {
  const name = /^\/textures\/decors\/([^/]+)\.(?:webp|jpg)$/.exec(textureUrl);
  return name && !LARGE_ALREADY.has(textureUrl.slice('/textures/decors/'.length)) ? `/textures/boards/${name[1]}.webp` : undefined;
}
