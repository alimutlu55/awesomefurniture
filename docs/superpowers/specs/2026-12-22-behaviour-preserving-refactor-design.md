# Refactor without a change in behaviour: design

Asked for 2026-12-22: improve modularity, readability, maintainability, testability, scalability and performance, and
change nothing the app does. Widened the same day at the owner's word ("deeper work") from the worst places to the whole
app.

## What was found (measured at b4697c8)

The code is in better shape than its size suggests: 1,477 modules in enforced layers, no file over 440 lines, 0.3 %
duplicated lines, 626 test files. What holds it back is in few places:

- **Import loops.** Five groups of modules import each other in a circle at run time: 89 modules (drawings, make,
  kitchen, wardrobe, furniture), 17 (catalog), 3 (studio fixtures), 2 (Size panel) and 2 (DXF). None of them can be
  loaded, tested or moved alone. Fourteen imports cause all of it.
- **Tangled functions.** Of 23,000 functions, 14 take 59 or more decisions each (an `if`, a `?:`, an `&&`). The largest,
  `makePiece` in `build-from-spec.ts`, takes 122 in 137 lines: refusals, defaults, commands and texts in one body.
- **Slow paths.** On one CPU core, with the test suite running beside it: 344 ms for each redraw while a wardrobe is
  resized, 2.2 s to build the largest ready-made kitchen, 6.5 s for its Make report, 4.9 s for Auto design. One small
  function, `constructionOf`, re-validates the same saved record on every read and is 27 to 37 % of the kitchen and the
  Make report.
- **The next hundred.** Below those 14, some 100 more functions take over 30 decisions each.
- **Two languages.** 83 files (10,400 lines: the geometry rules, the presenters, the viewport) are still JavaScript,
  checked loosely beside 1,400 files of strict TypeScript.
- **Code nothing reads.** 40 exported names are used by no source, test or script.

## Goals, in the order they are built

1. No import loop at run time, held by a test.
2. The 14 functions split into named steps that each do one thing, none over 30 decisions, with the same results, the
   same texts and the same order of refusals.
3. The four slow paths faster, by measurement, with identical output, and the unread exports gone.
4. The other functions over 30 decisions, the same way.
5. The JavaScript files are strict TypeScript, all but the locked planner.
6. What the engineering audit (tech debt, architecture, tests, scale) finds and 1 to 5 do not cover, where it changes no
   behaviour; what would change behaviour is listed for the owner and left.

Each goal is a stage that stands by itself: everything passes at its end, and the pull request could be merged there.
Goals 1 to 3 have the plan of this date; 4, 5 and 6 each get their own when they are reached, from the code as it is then.

## Non-goals

- No change in what is built, drawn, saved, said or priced. No golden file, recorded hash or test expectation changes.
- No new dependency, no reformatting of files that are not otherwise touched, no change to CSS or the marketing pages.
- `wardrobe-planner.js` stays as it is: its hash is locked on purpose.
- The architecture check the owner had removed is not brought back. The test for goal 1 says one thing only.

## Approaches considered

1. The worst places only: few files change, each for a reason that can be shown with a number. Chosen first, then found
   too shallow by the owner.
2. **The whole app in stages, the worst places first (chosen).** The parts that carry risk come early, in small commits;
   the mechanical ones (types) come last, when the loops and tangles that would make them hard are gone.
3. A new module structure (packages per domain): the layers are already enforced and the names are good; it would move
   hundreds of files and break every open branch for little.

## How sameness is proved

- The repository's own suite, both type checks, `check:boundaries`, `check:fit`, the build and `check:seo`, before and
  after.
- A comparison of the two trees outside the repository: the same inputs through both, every result hashed. All 78
  ready-made rooms and 80 sets (project, report, Make, films, engine findings), drawings and factory files, 42 Auto
  design cases, pieces at the ends of their sizes, 1,280 random design specs right and wrong, random kitchen settings and
  editor commands, and the 3D view's meshes.
- Anything remembered between calls (a cache) is keyed by the object it is worked out from, and only where that object is
  never changed in place. During the comparison every remembered answer is also worked out afresh and compared.

## Left to the builder

How each function is divided and what the parts are called, following the names around it; which of the profile's later
entries are worth changing once the first are gone.
