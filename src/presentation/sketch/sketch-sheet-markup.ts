/** The sketch sheet's frame (sketch-sheet.ts fills it): tools over the drawing as on a drawing board, the piece's sizes,
 * the hint, Clear and Create 3D model, the fronts menu and the catalogue. */
const ICONS = {
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  select: 'M5 3l13 8-6 1.5L9 19z',
  draw: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  delete: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  fronts: 'M4 4h16v16H4zM4 4l16 16',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12 4 7.5',
} as const;
const icon = (d: string) => `<svg class="sk-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const tool = (attrs: string, d: string, title: string) => `<button type="button" class="sk-tool" ${attrs} title="${title}" aria-label="${title}">${icon(d)}</button>`;

export const SHEET_MARKUP = `<div class="sk-stage" data-mode="draw">`
  + `<svg class="sk-svg" role="application" tabindex="0" aria-label="Drawing, front view. Drag up or down for an upright, sideways for a shelf, diagonally for a door or drawers."></svg>`
  + `<p class="sk-empty">Draw furniture</p>`
  + `<div class="sk-bar sk-bar-tools" role="toolbar" aria-label="Sketch tools"><b class="sk-brand">Sketch</b>`
  + tool('data-act="undo"', ICONS.undo, 'Undo (Ctrl+Z)') + tool('data-act="redo"', ICONS.redo, 'Redo (Ctrl+Y)') + '<i class="sk-sep"></i>'
  + tool('data-tool="select"', ICONS.select, 'Select and move (V)') + tool('data-tool="draw"', ICONS.draw, 'Draw: boards with lines, fronts with a slant (D)') + '<i class="sk-sep"></i>'
  + tool('data-act="delete"', ICONS.delete, 'Delete (Del)') + tool('data-act="fronts" aria-pressed="false"', ICONS.fronts, 'Hide the fronts: see what is inside')
  + tool('data-act="fit"', ICONS.fit, 'Fit the drawing') + `</div>`
  + `<div class="sk-bar sk-bar-size"><span class="sk-size" hidden><label><span class="sk-long">Width</span><span class="sk-short">W</span> <input type="number" inputmode="decimal" step="0.1" data-frame="w"></label>`
  + `<label><span class="sk-long">Height</span><span class="sk-short">H</span> <input type="number" inputmode="decimal" step="0.1" data-frame="h"></label></span>`
  + `<label><span class="sk-long">Depth</span><span class="sk-short">D</span> <input type="number" inputmode="decimal" step="0.1" data-frame="d"></label>`
  + `<button type="button" class="sk-close" data-act="close" aria-label="Close the sketch">×</button></div>`
  + `<p class="sk-hint">Drag up or down for an upright, sideways for a shelf, diagonally for a door or drawers</p>`
  + `<div class="sk-actions"><span class="sk-status" role="status"></span><button type="button" data-act="clear">Clear</button>`
  + `<button type="button" class="sk-build" data-act="build">${icon(ICONS.cube)}<span>Create 3D model</span></button></div>`
  + `<div class="sk-menu" role="dialog" aria-label="Fronts and inside" hidden></div></div>`
  + `<div class="sk-catalog"></div>`;
