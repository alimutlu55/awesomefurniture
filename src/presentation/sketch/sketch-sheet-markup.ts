/** The sketch sheet's frame (sketch-sheet.ts fills it), laid out as the editor's own panels: a header with the piece's
 * sizes, a rail of tools beside the drawing, a footer with what to do next and Build in 3D, and a side panel for the
 * space picked or the pieces to start from. */
const ICONS = {
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  draw: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  remove: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  inside: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  whole: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
} as const;
const icon = (d: string) => `<svg class="sk-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const rail = (attrs: string, d: string, label: string, key = '') =>
  `<button type="button" class="sk-rail-btn" ${attrs} title="${label}${key ? ' (' + key + ')' : ''}" aria-label="${label}">${icon(d)}<span>${label}</span></button>`;
const size = (key: string, label: string, short: string) =>
  `<label><span class="sk-long">${label}</span><span class="sk-short" aria-hidden="true">${short}</span><input type="number" inputmode="decimal" step="0.1" data-frame="${key}"></label>`;

export const SHEET_MARKUP = `<header class="sk-head"><b class="sk-title">Sketch</b>`
  + `<span class="sk-sizes"><span class="sk-size" hidden>${size('w', 'Width', 'W')}${size('h', 'Height', 'H')}</span>${size('d', 'Depth', 'D')}</span>`
  + `<button type="button" class="sk-done" data-act="close">Done</button></header>`
  + `<nav class="sk-rail" role="toolbar" aria-label="Sketch tools">`
  + rail('data-tool="draw"', ICONS.draw, 'Draw', 'D') + rail('data-tool="select"', ICONS.move, 'Move', 'V')
  + rail('data-act="delete"', ICONS.remove, 'Remove', 'Del') + rail('data-act="fronts" aria-pressed="false"', ICONS.inside, 'See inside')
  + rail('data-act="fit"', ICONS.whole, 'Whole piece') + '<i class="sk-rail-gap"></i>'
  + rail('data-act="undo"', ICONS.undo, 'Undo') + rail('data-act="redo"', ICONS.redo, 'Redo') + `</nav>`
  + `<div class="sk-stage" data-mode="draw">`
  + `<svg class="sk-svg" role="application" tabindex="0" aria-label="The piece seen from the front. Draw a line for each board; drag corner to corner over a space for its doors and drawers."></svg>`
  + `<div class="sk-empty"><b>Start with the sides</b><span>Draw two lines up from the floor, then one across the top. Or start from a piece.</span></div>`
  + `<aside class="sk-menu" aria-label="This space" hidden></aside>`
  + `<aside class="sk-catalog" aria-label="Start from a piece" hidden></aside></div>`
  + `<footer class="sk-foot"><p class="sk-status" role="status"></p>`
  + `<button type="button" class="sk-start" data-catalog-toggle aria-expanded="false">Start from…</button>`
  + `<button type="button" data-act="clear">Clear</button>`
  + `<button type="button" class="sk-build" data-act="build"><span>Build in 3D</span></button></footer>`;
