import type { Intro } from '../../../kit/presentation/components/intro-card.ports';

/**
 * How Sketch is presented the first time it opens (the intro card, components/intro-card.ts): four short clips, recorded
 * from Sketch itself by `scripts/record-sketch-intro.cjs`, each showing exactly what its slide says, and a picture of
 * its last moment. Raise `version` when
 * a slide changes enough to show again.
 */
const clip = (name: string) => ({
  kind: 'video' as const, src: new URL(`./intro/${name}.mp4`, import.meta.url).href, poster: new URL(`./intro/${name}.webp`, import.meta.url).href,
});

export const SKETCH_INTRO: Intro = {
  id: 'sketch',
  version: 4,
  title: 'Sketch',
  slides: [
    { title: 'Draw it like on paper', text: 'Draw the outline of your piece in one go, or line by line. Lift the pen and it straightens into boards.',
      media: { ...clip('outline'), label: 'An outline drawn in one stroke straightens into a piece, with its size' } },
    { title: 'Add shelves and uprights', text: 'Draw a line across a space for a shelf, or down it for an upright. Each one fits the space it is drawn in.',
      media: { ...clip('inside'), label: 'An upright drawn down the piece, then shelves drawn across the spaces beside it' } },
    { title: 'Curve a corner', text: 'Draw a corner round and it is built curved. Tap any corner to set how curved it is.',
      media: { ...clip('corner'), label: 'A curve drawn across the top corner makes it curved; How curved is slid to curve it more' } },
    { title: 'Drag in what it holds', text: 'Drag in drawers, rails and more, one at a time. Drag anything again to move it, or tap it to change it.',
      media: { ...clip('change'), label: 'Two drawers and a hanging rail dragged into a space one by one, then a drawer dragged to another space' } },
  ],
};
