import type { Intro } from '../components/intro-card.ports';

/**
 * How Sketch is presented the first time it opens (the intro card, components/intro-card.ts): four short clips, recorded
 * from Sketch itself by `scripts/record-sketch-intro.cjs`. Raise `version` when a slide changes enough to show again.
 */
const clip = (name: string) => new URL(`./intro/${name}.mp4`, import.meta.url).href;

export const SKETCH_INTRO: Intro = {
  id: 'sketch',
  version: 2,
  title: 'How to sketch',
  slides: [
    { title: 'Draw it as on paper', text: 'Draw the outline in one go, or line by line. When you lift the pen, it is tidied into boards.',
      media: { kind: 'video', src: clip('outline'), label: 'A wardrobe outline drawn in one stroke, tidied into its sides and top' } },
    { title: 'Curve a corner', text: 'Draw a corner curved, in the outline or across it later. Slide How curved to change it.',
      media: { kind: 'video', src: clip('corner'), label: 'A curve drawn across the top corner, then made more curved' } },
    { title: 'Shelves and doors', text: 'Draw lines inside for shelves and uprights. Draw a V in a space for a door, an X for two.',
      media: { kind: 'video', src: clip('inside'), label: 'A shelf and an upright drawn inside, and a V for a door' } },
    { title: 'Fix anything', text: 'Tap a board, a space or a corner to change it. Scratch something out to take it away.',
      media: { kind: 'video', src: clip('fix'), label: 'A shelf dragged up, then scratched out' } },
  ],
};
