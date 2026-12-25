import { esc } from '../../kit/presentation/editor-format.js';
import { framed } from '../../kit/presentation/section-parts';

/** What the Type and Finish of a fixture and of a furnishing are made of (fixture-panel.ts, furnishing-panel.ts): cards for
 * the types and samples for the finishes, beside the room as in every panel there (section-parts.css), in a sheet as
 * fixtures.css has them. */
export interface TypeChoice { readonly attributes: string; readonly on: boolean; readonly art: string; readonly name: string; readonly note: string }
export const typeChoices = (label: string, choices: readonly TypeChoice[], classes = '') => `<div class="fixture-choices bar-cards${classes}" role="group" aria-label="${esc(label)}">`
  + choices.map(({ attributes, on, art, name, note }) => `<button type="button" class="fixture-choice bar-card" ${attributes} aria-pressed="${on}" title="${esc(name + ' · ' + note)}">${framed(art)}<b>${esc(name)}</b><small>${esc(note)}</small></button>`).join('') + '</div>';

export const choicesHeading = (label: string) => `<b class="fixture-label bar-head">${esc(label)}</b>`;

export interface FinishChoice { readonly attributes: string; readonly on: boolean; readonly name: string; readonly color: string }
/** One group of finishes under its name; `surface` says how it shines (`finish-…`). */
export const finishChoices = (label: string, choices: readonly FinishChoice[], surface = '') => choicesHeading(label)
  + `<div class="fixture-swatches bar-cards three" role="group" aria-label="${esc(label)}">`
  + choices.map(({ attributes, on, name, color }) => `<button type="button" class="bar-card" ${attributes} aria-pressed="${on}" title="${esc(name)}"><i class="bar-pic${surface && ' ' + surface}" style="background-color:${color}"></i><span>${esc(name)}</span></button>`).join('') + '</div>';
