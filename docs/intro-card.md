# The intro card: presenting a feature

How a feature is presented the first time someone opens it: a small card at the upper right of the feature's own surface
plays a few slides, each a short looping clip (or a picture) with a title and a line or two, with Back, Next and dots.
**Got it** (or ×) puts it away. It shows once per intro and version, kept in the viewer's browser
(`localStorage['furnidraw.intros']`); a **How to** button in the feature opens it again. Sketch is the first feature to
use it.

## Presenting a feature

1. Write its `Intro` (`components/intro-card.ports.d.ts`) next to the feature: an `id`, a `version`, a `title`, and
   three to five slides. A slide says one thing a person does, in the feature's own words.
2. Record its clips from the feature itself, not drawn by hand, so they stay true to it. Bundle them next to the intro and
   point at them with `new URL('./intro/clip.mp4', import.meta.url).href`, so they are served from any studio's address.
   Keep each a few seconds long, silent, 4:3 (Sketch's are 960×720, sharp on a phone), as small as it stays sharp (H.264, `+faststart`).
3. Create the card where the feature mounts: `createIntroCard({ dom, lifetime, host, opener, intro, storage,
   reducedMotion })`. Call `offer()` when the feature opens (it shows only if not seen at this version) and `close()` when
   it closes. Put a button with `data-intro-open` inside `opener` (a How to on the feature's rail). Include
   `intro-card.css` with the editor's styles.
4. Raise `version` when the slides change enough that someone who has seen them should see them again.

Viewers who asked for less motion get the clips with controls instead of autoplay.

## Sketch's intro

`presentation/sketch/sketch-intro.ts`: drawing the outline, curving a corner, shelves and doors, fixing anything. Its clips
are recorded by `scripts/record-sketch-intro.cjs` from Sketch on a running dev server (Playwright, a pen drawn where the
pointer is, ffmpeg):

```bash
MOBILE_TEST_URL=http://127.0.0.1:4173 node scripts/record-sketch-intro.cjs
```

Checked by `scripts/check-sketch-ink.cjs` (shown the first time, stepped through, not shown again).
