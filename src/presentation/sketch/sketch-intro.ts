import type { Intro } from '../components/intro-card.ports';

/**
 * How Sketch is presented the first time it opens (the intro card, components/intro-card.ts): four short clips, recorded
 * from Sketch itself by `scripts/record-sketch-intro.cjs`, each showing exactly what its slide says. Raise `version` when
 * a slide changes enough to show again.
 */
const clip = (name: string) => new URL(`./intro/${name}.mp4`, import.meta.url).href;

export const SKETCH_INTRO: Intro = {
  id: 'sketch',
  version: 3,
  title: 'Sketch',
  slides: [
    { title: 'Draw it like on paper', text: 'Draw the outline of your piece in one go, or line by line. Lift the pen and it straightens into boards.',
      media: { kind: 'video', src: clip('outline'), label: 'An outline drawn in one stroke straightens into a piece, with its size' } },
    { title: 'Add shelves and uprights', text: 'Draw a line across a space for a shelf, or down it for an upright. Each one fits the space it is drawn in.' },
    { title: 'Curve a corner', text: 'Draw a corner round and it is built curved. Tap any corner to set how curved it is.' },
    { title: 'Change anything', text: 'Tap a space to give it a door, drawers or a rail. Scratch a board out to take it away.' },
  ],
};
