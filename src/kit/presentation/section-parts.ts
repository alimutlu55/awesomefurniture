import { esc, icon } from './editor-format.js';

/**
 * What the sections of the left bar are made of, as markup: one big card, headings, chips, cards and rows. Each looks the
 * same in every section (section-parts.css). Names are texts and are escaped here; `attributes` and `art` are markup.
 * `bar-only` stands beside the room only, `sheet-only` in a phone's sheet only.
 */

export interface HeroCard {
  readonly art: string;
  readonly title: string;
  readonly text: string;
  /** What kind of thing it is, or the size it is about. */
  readonly tag?: string;
  readonly action: { readonly attributes: string; readonly icon: string; readonly label: string };
}
/** The one thing worth doing first in a section. */
export const heroCard = ({ art, title, text, tag, action }: HeroCard) => `<div class="bar-hero bar-only">${art}<div><b>${esc(title)}</b><p>${esc(text)}</p>`
  + `<div>${tag ? `<small>${esc(tag)}</small>` : ''}<button type="button" class="bar-do" ${action.attributes}>${icon(action.icon)}<span>${esc(action.label)}</span></button></div></div></div>`;

export interface LowCard { readonly attributes: string; readonly art: string; readonly title: string; readonly text: string }
/** One thing to do, in one low row that is pressed anywhere. */
export const lowCard = ({ attributes, art, title, text }: LowCard) => `<button type="button" class="bar-low bar-only" ${attributes}><i aria-hidden="true">${art}</i><span><b>${esc(title)}</b><small>${esc(text)}</small></span>${icon('forward')}</button>`;

/** What a group of cards is called, how many there are, and what else its line holds. */
export const groupHeading = (title: string, count?: number, tools = '') => `<div class="bar-head bar-only"><b>${esc(title)}</b>${count === undefined ? '' : `<small>${count}</small>`}${tools}</div>`;

/** Pictures or a list: how the cards of the page are shown. */
export const lookToggle = (asList: boolean) => `<span class="bar-look" role="group" aria-label="Show as">${[['parts', 'Pictures', !asList], ['list', 'List', asList]].map(([sign, name, on]) =>
  `<button type="button" data-look="${sign}" aria-label="${name}" title="${name}" aria-pressed="${on}">${icon(sign as string)}</button>`).join('')}</span>`;

export interface Chip { readonly attributes: string; readonly label: string; readonly on: boolean; readonly sign?: string | undefined; readonly count?: number }
export const chip = ({ attributes, label, on, sign, count }: Chip) => `<button type="button" ${attributes} aria-pressed="${on}">${sign ? `<i class="bar-only" aria-hidden="true">${sign}</i>` : ''}`
  + `<span>${esc(label)}</span>${count === undefined ? '' : `<small>${count}</small>`}</button>`;
/** Chips in one line that goes on to the side. */
export const chipLine = (label: string, chips: readonly Chip[]) => `<div class="bar-chips bar-only" role="group" aria-label="${esc(label)}">${chips.map(chip).join('')}</div>`;

export interface Card {
  readonly attributes: string;
  readonly art: string;
  readonly name: string;
  readonly note?: string | undefined;
  /** What a press does: `add` puts it in, `use` says so in words on the card; without either the card is a choice. */
  readonly press?: 'add' | { readonly icon: string; readonly label: string };
  /** It is the one chosen now. */
  readonly on?: boolean;
  /** It cannot be taken now: `note` says why. */
  readonly off?: boolean;
  /** Its name is a maker's own, and the same in every language. */
  readonly asWritten?: boolean;
}
/** What a card's press does, as its corner or its foot says it; a thing that cannot be put in says only why. */
const pressMark = (press: Card['press'], off: Card['off']) => press === 'add' ? (off ? '' : `<i class="bar-plus" aria-hidden="true">${icon('plus')}</i>`)
  : press ? `<i class="bar-use" aria-hidden="true">${icon(press.icon)}<span>${esc(press.label)}</span></i>` : '';
export const card = ({ attributes, art, name, note, press, on, off, asWritten }: Card) => `<button type="button" class="bar-card${off ? ' no' : ''}" ${attributes}`
  + `${press === 'add' || on === undefined ? '' : ` aria-pressed="${on}"`}${off ? ' aria-disabled="true"' : ''} title="${esc(note ? name + ' · ' + note : name)}">${art}<b${asWritten ? ' translate="no"' : ''}>${esc(name)}</b>${note ? `<small>${esc(note)}</small>` : ''}`
  + `${pressMark(press, off)}</button>`;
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
export const about = (text: string) => `<p class="bar-about bar-only">${esc(text)}</p>`;
/** Nothing to show, and what a person can do about it. */
export const nothingHere = (text: string, action = '') => `<div class="bar-nothing bar-only"><p>${esc(text)}</p>${action}</div>`;
