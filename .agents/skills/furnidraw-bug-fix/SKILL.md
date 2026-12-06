---
name: furnidraw-bug-fix
description: Fix a bug in FurniDraw, the wardrobe and kitchen cabinet editor in this repo. Use whenever the user reports something broken, wrong or odd in the app (a board in the wrong place, a door that won't open, a sketch that tidies wrongly, a save that fails, a phone layout that breaks), even if they don't say "bug" or "fix". Not for new features or refactors.
---

# FurniDraw bug fix

FurniDraw is a browser editor for built-in furniture: wardrobes, kitchen cabinets, rooms (Studio), Sketch, Make,
technical drawings, credits and accounts. Vite + Three.js r128, Supabase for saving and accounts, a Cloudflare
worker for `/api`. The repo's `CLAUDE.md` is the source of truth for where code lives and which guards must stay
green. Read it first, every time, because it changes often.

The fix is not done until three things hold: the bug was seen happening, a test now fails without the fix and
passes with it, and `npm run check` is green. A fix nobody saw fail is a guess, and this codebase has many rules
that a quick patch can quietly break.

## 1. Get ready

Work in this repo with the terminal. If `node_modules` is missing, run `npm ci` first. Make a branch for the fix
(`fix/<short-name>`) off the branch the user is on. Never commit to `develop` or `main`.

## 2. Pin down the bug

From the user's words, write down: what they did, what they expected, what happened, and where (wardrobe, kitchen,
Studio, Sketch, Make, drawings, Finish panel, saving, sign-in, credits), on desktop or phone. Ask one short question
only when you can't reproduce without the answer (for example, which design or which piece).

Find the owning module with the "Where a change goes" table in `CLAUDE.md`, then read the doc it links (for example
`docs/sketch.md`). Check "Known gaps" too: if the behaviour is listed there, it is a known limit, not a regression,
so tell the user and ask whether they want it built rather than fixed.

## 3. Reproduce before changing anything

Pick the cheapest way to see the bug happen:

- **Domain or command logic** (geometry, planner, Sketch rules, Make, drawings, credits): a `node:test` in
  `tests/architecture/<area>.test.ts` that builds the design (see `board-overlap.test.ts`, `design-spec.test.ts`
  for how designs are made: `createEditorState`, `createFromTemplate`, `createKitchenDesign`, the design spec) and
  asserts what should be true. Run it alone: `node --import tsx --test tests/architecture/<file>.test.ts`.
- **Only visible in the browser** (taps, drags, panels, camera, phone layout): a Playwright script in
  `scripts/check-<thing>.cjs` in the style of `check-door-selection.cjs`. Open the editor with a design from a spec
  in the URL (`/#spec=` + encoded JSON), drive it, and read state with `window.furnidraw.describe()`. Test at
  1440×900 with the mouse and at 375×812 with touch. Start Vite first (`npm run dev`, port 5173).

Run the test on the unfixed code and confirm it fails for the reason the user described. If you can't make the bug
happen, stop and tell the user what you tried, rather than changing code on a guess.

## 4. Read the errors and logs

Look at what the system already says before guessing:

- **Browser:** collect `pageerror` and console errors in the Playwright script, or ask the user for what the
  browser console shows.
- **Saving, sign-in, guest handover, credits, AI images:** ask the user for the Supabase logs (dashboard, Logs:
  API, Postgres, Auth, Edge Functions) around the time they hit the bug, or read them with the Supabase CLI if it is
  linked to the project. Read the migrations in `supabase/migrations/` for the table or function involved. Never run
  SQL that changes data in the hosted project.
- **`/api` routes** (`src/app/api-router.ts`, `worker.ts`): read `safe-error.ts` to see what the user saw versus what
  was logged. `npx wrangler tail` shows live worker logs if the user is signed in to Cloudflare.

## 5. Find the root cause and fix it where it belongs

State the cause in one or two plain sentences before writing the fix: what the code did, and why that produced what
the user saw. Fix it in the module that owns the concern (per `CLAUDE.md`), not with a special case in the
presentation layer. Keep the layer import rules (`npm run check:boundaries`), and ask the registries rather than
copying their contents.

These guards protect real behaviour, so never edit them to make a fix pass:

- Golden tests: re-record (`UPDATE_GOLDEN=1 npm test`) only if the fix is meant to change Auto design output, and say
  why in the commit.
- Baseline hashes (`tests/fixtures/editor-baseline.json`) for `wardrobe-planner.js`, `editor.html`, `editor.css`:
  refresh in the same commit only when you changed one of those on purpose.
- Buildability: a new defect there is real. Fix what Make sets out, never the check.
- Architecture ratchet (`scripts/architecture-baseline.json`): never raise a number or add a file.

If an existing test expected the buggy behaviour, change that expectation only when the user's report makes the right
behaviour clear, and say so in the commit.

## 6. Prove it

1. The new test passes with the fix (and failed before it).
2. `npm run check` passes (what CI runs).
3. If the editor UI changed: `npm run check:mobile` (Vite on port 4173), and screenshots at desktop and 375 px.

If any step couldn't run, say exactly which, and why.

## 7. Commit

A move or rename is its own commit, never mixed with the fix. Write the message the way this repo does: a subject
naming the area and what now works, in the user's words rather than code names, then a short body saying what was
wrong, why, and what happens now. For example:

```
Sketch: adding a shelf no longer cuts the frame down to it

A top drawn a hand's slip short of a side (a few cm) was not read as
reaching it, so the next commit took the shelf as the top and tidied
the sides down to it. A top or base now reaches a side within 8 cm and
is drawn out to it.
```

Push the branch only when the user asks, and never force-push.

## 8. Report back

Keep it short: what was wrong and why, what changed (files), the test that now guards it, what was verified
(with screenshots for UI fixes), and anything not verified.
