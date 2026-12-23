/** One shelf unit from the possessions catalogue. Dimensions include the gaps between bindings. */
const bindings = ['#344544', '#c4aa85', '#8a5542', '#eee2ce', '#67756a', '#4d4741', '#a8855f'];
const widths = [3, 2.3, 3.2, 2.1, 2.7, 3.1, 2.6];
const heights = [22, 21, 24, 19, 20, 23, 23];

export function bookRun(width: number, height: number, depth: number, index: number,
  draw: (colour: string, w: number, h: number, d: number, x: number, y: number, z: number) => void) {
  let left = -width / 2;
  for (let i = 0; i < widths.length; i++) {
    const j = (i + index * 3) % widths.length;
    const pitch = widths[j]! * width / 19, h = heights[j]! * height / 24;
    const w = pitch * .96, x = left + pitch / 2, d = depth * (.92 + (j % 3) * .04);
    left += pitch;
    const colour = bindings[(j + index * 2) % bindings.length]!;
    draw(colour, w, h - .08, d, x, (h - .08) / 2, (depth - d) / 2);
    draw('#e6d9c1', w * .81, .08, d * .93, x, h - .04, (depth - d) / 2 - .2);
    if (j % 2 === 0) for (const y of [h * .18, h * .81])
      draw('#c6a575', w * .87, .36, .12, x, y, depth / 2 - .03);
  }
}
