/** The sketch sheet's frame (sketch-sheet.ts fills it), laid out as the editor's own panels: a header with the piece's
 * sizes, a rail of tools beside the drawing, what goes inside to drag in on its other side, a footer with what to do next and Build in 3D, and a side panel for the
 * space picked or the pieces to start from. */
const ICONS = {
  move: 'M5 3l14 8-6 1.8L10 19z',
  draw: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  erase: 'M8.5 19h11M4.6 14.4l8.8-8.8a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L12 19H8.5l-3.9-3.9a.5.5 0 0 1 0-.7zM9 10l6 6',
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  inside: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  add: 'M12 5v14M5 12h14',
  size: 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v3',
  more: 'M4.5 12h1M11.5 12h1M18.5 12h1',
  clear: 'M5 7h14M10 11v6M14 11v6M7 7l1 13h8l1-13M9 7V4h6v3',
  whole: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01',
} as const;
const icon = (d: string) => `<svg class="sk-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const rail = (attrs: string, d: string, label: string, key = '', own = '') =>
  `<button type="button" class="sk-rail-btn${own && ' ' + own}" ${attrs} title="${label}${key ? ' (' + key + ')' : ''}" aria-label="${label}">${icon(d)}<span>${label}</span></button>`;
const shut = '<button type="button" class="skp-x sk-shut" data-bar-show="" aria-label="Close">×</button>';
const size = (key: string, label: string, short: string) =>
  `<label><span class="sk-long">${label}</span><span class="sk-short" aria-hidden="true">${short}</span><input type="number" inputmode="decimal" step="0.1" data-frame="${key}"></label>`;

export const SHEET_MARKUP = `<header class="sk-head"><b class="sk-title">Sketch</b>`
  + `<span class="sk-steps">${rail('data-act="undo"', ICONS.undo, 'Undo')}${rail('data-act="redo"', ICONS.redo, 'Redo')}</span>`
  + `<span class="sk-sizes">${shut}<span class="sk-size" hidden>${size('w', 'Width', 'W')}${size('h', 'Height', 'H')}</span>${size('d', 'Depth', 'D')}</span>`
  + `<button type="button" class="sk-leave" data-act="leave" aria-label="Cancel"><span class="sk-long">Cancel</span><span class="sk-short" aria-hidden="true">×</span></button></header>`
  + `<nav class="sk-rail" role="toolbar" aria-label="Sketch">`
  + rail('data-tool="move" aria-pressed="false"', ICONS.move, 'Move', 'V') + rail('data-tool="draw" aria-pressed="true"', ICONS.draw, 'Draw', 'P')
  + rail('data-tool="erase" aria-pressed="false"', ICONS.erase, 'Erase', 'E') + '<hr class="sk-rail-line">'
  + rail('data-act="undo"', ICONS.undo, 'Undo', '', 'sk-wide') + rail('data-act="redo"', ICONS.redo, 'Redo', '', 'sk-wide')
  // On a phone Fittings, Size and More each open a row in the tools' place (sketch-bar.ts); See inside is there while there are doors.
  + rail('data-act="fronts" aria-pressed="false"', ICONS.inside, 'See inside', '', 'sk-inside') + rail('data-bar-show="fittings" aria-expanded="false"', ICONS.add, 'Fittings', '', 'sk-add')
  + rail('data-bar-show="size" aria-expanded="false"', ICONS.size, 'Size', '', 'sk-narrow') + rail('data-bar-show="more" aria-expanded="false"', ICONS.more, 'More', '', 'sk-narrow')
  + rail('data-act="fit"', ICONS.whole, 'Whole piece', '', 'sk-wide')
  + rail('data-intro-open', ICONS.help, 'How to', '', 'sk-wide') + `</nav>`
  + `<div class="sk-more" role="toolbar" aria-label="More">${shut}${rail('data-act="fit"', ICONS.whole, 'Whole piece')}`
  + `${rail('data-intro-open', ICONS.help, 'How to')}${rail('data-act="clear"', ICONS.clear, 'Clear')}</div>`
  + `<div class="sk-stage">`
  + `<svg class="sk-svg" role="application" tabindex="0" aria-label="The piece seen from the front. Draw it as on paper: what you draw is tidied when you lift the pen. Tap anything to change it."></svg>`
  // A hand drawing a piece's outline in one go, a corner curved, again and again until the first stroke.
  + `<div class="sk-empty"><svg class="sk-ghost" viewBox="0 0 120 150" aria-hidden="true"><path pathLength="1" d="M22 140V40Q22 14 48 14H98V140"/></svg>`
  + `<b>Draw it as on paper</b><span>The outline in one go, then lines inside for shelves and uprights. Add drawers and rails.<span class="sk-long"> Or start from a piece.</span></span></div></div>`
  + `<aside class="sk-pop" aria-label="What is picked" hidden></aside>`
  + `<aside class="sk-catalog" aria-label="Start from a piece" hidden></aside>`
  + `<aside class="sk-kit" aria-label="Fittings"><p class="skp-label">Drag in</p>${shut}<div class="sk-cards"></div></aside>`
  + `<div class="sk-held" aria-hidden="true" hidden></div>`
  + `<footer class="sk-foot"><p class="sk-status" role="status"></p>`
  + `<button type="button" class="sk-start" data-catalog-toggle aria-expanded="false">Start from…</button>`
  + `<button type="button" class="sk-clear" data-act="clear">Clear</button>`
  + `<button type="button" class="sk-build" data-act="build"><span>Build in 3D</span></button></footer>`;
