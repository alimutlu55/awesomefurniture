import { esc, icon } from './editor-format.js';

/**
 * What the panels of the left bar are made of, as markup: tabs, headings, cards, rows and one low row. Each looks the same in
 * every panel (section-parts.css). Names are texts and are escaped here; `attributes` and `art` are markup.
 * `bar-only` stands beside the room only, `sheet-only` in a phone's sheet only.
 */

export interface LowCard { readonly attributes: string; readonly art: string; readonly title: string; readonly text?: string }
/** One thing to do, in one low row that is pressed anywhere. `art`: a picture, a drawing or an icon. */
export const lowCard = ({ attributes, art, title, text }: LowCard) => `<button type="button" class="bar-low bar-only" ${attributes}><i aria-hidden="true">${art}</i><span><b>${esc(title)}</b>${text ? `<small>${esc(text)}</small>` : ''}</span>${icon('forward')}</button>`;

/** What a group is called. */
export const groupHeading = (title: string) => `<div class="bar-head bar-only"><b>${esc(title)}</b></div>`;

export interface Tab { readonly attributes: string; readonly label: string; readonly on: boolean }
export const tab = ({ attributes, label, on }: Tab) => `<button type="button" ${attributes} aria-pressed="${on}"><span>${esc(label)}</span></button>`;
/** What a panel shows, in one line of words that goes on to the side. */
export const tabLine = (label: string, tabs: readonly Tab[]) => `<div class="bar-tabs bar-only" role="group" aria-label="${esc(label)}">${tabs.map(tab).join('')}</div>`;

export interface Card {
  readonly attributes: string;
  readonly art: string;
  readonly name: string;
  readonly note?: string | undefined;
  /** Whether it is the one chosen now; without it the card puts something in, or opens it. */
  readonly on?: boolean;
  /** It cannot be taken now: `note` says why. */
  readonly off?: boolean;
  /** Its name is a maker's own, and the same in every language. */
  readonly asWritten?: boolean;
}
export const card = ({ attributes, art, name, note, on, off, asWritten }: Card) => `<button type="button" class="bar-card${off ? ' no' : ''}" ${attributes}`
  + `${on === undefined ? '' : ` aria-pressed="${on}"`}${off ? ' aria-disabled="true"' : ''} title="${esc(note ? name + ' · ' + note : name)}">${art}<b${asWritten ? ' translate="no"' : ''}>${esc(name)}</b>${note ? `<small>${esc(note)}</small>` : ''}</button>`;
export const cardGrid = (cards: readonly string[], classes = '') => `<div class="bar-cards${classes ? ' ' + classes : ''}">${cards.join('')}</div>`;
/** A picture that is not one image of its own, in the frame of a card's. */
export const framed = (picture: string) => `<i class="bar-pic" aria-hidden="true">${picture}</i>`;
/** The picture of a colour or a wood: its colour, and over it its sample where it has one. */
export const swatch = (color: string, picture = '') => `<i class="bar-pic" aria-hidden="true" style="background:${esc(color)}">${picture}</i>`;

export interface Row { readonly attributes: string; readonly icon: string; readonly title: string; readonly note?: string | undefined }
/** One line that opens something: what it is, and what a person finds there. */
export const row = ({ attributes, icon: sign, title, note }: Row) => `<button type="button" class="bar-row" ${attributes}><i aria-hidden="true">${icon(sign)}</i><span><b>${esc(title)}</b>${note ? `<small>${esc(note)}</small>` : ''}</span>`
  + `${icon('next')}</button>`;

/** A line on what follows it. */
export const about = (text: string) => `<p class="bar-about small-note bar-only">${esc(text)}</p>`;
/** Nothing to show, and what a person can do about it. */
export const nothingHere = (text: string, action = '') => `<div class="bar-nothing bar-only"><p>${esc(text)}</p>${action}</div>`;
