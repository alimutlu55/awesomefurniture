# Coming back: retention

What brings someone back to FurniDraw, and how the owner can tell whether it works. November 2026.

## Why people did not come back

Two structural reasons, read from the code rather than the numbers (the analytics had five browsers when this was
written, too few to say anything):

1. **A guest's work lives in one browser.** Nobody needs an account, which is right for starting, but the library
   said only "Saved for your next visit in this browser", and accounts were offered only at the end of the ⋮ menu and
   when buying credits. A cleared browser, a new phone or another computer, and the person has nothing to come back to.
2. **Coming back started from nothing.** The last design reopened silently. Nothing said where the work had stopped or
   what would move it on, so a second visit had to rediscover the editor.

And one about measuring it: the retention views (`visits`, `browser_return`, `first_visit_drivers`, `visit_depth`…) were
written but never applied in production, and the app never sent the visit history or `editor_session_summary` they read. Return could not be
measured beyond `retention_cohorts`.

## What a person sees

**Welcome back.** Coming back to the editor after six hours or more, to a design of their own with work in it, a card
over the design names it, says when they were last here, and offers **one** next step, read from the design:

| The design | Next step | Opens |
|---|---|---|
| No furniture yet (a room only) | Add furniture | The Add sheet |
| A piece Auto design can plan, still empty inside | Plan the inside | Auto design on that piece |
| Planned, and the engine's check has blocking findings | Show what to fix (with how many) | Design check |
| Planned, nothing blocks building | Get the drawings | The drawing set |

For a guest it also says *Saved only in this browser* and offers **Keep it safe** (the account sheet on Sign up, with
why) or **Not now** (asked again in 14 days). Signing up already brings the guest's designs along (docs/accounts.md).

The card is top left on wide screens and above the toolbar on phones and tablets (notices take the top there). It goes
at the first touch on the design or a tool, with ×, or Escape, and does not come back in the same visit. It is never
shown for a shared link, a design or spec in the address, a starter, the library, while the "Add your earlier work?"
question is open, or without cloud saving (no identity: no account can be offered).

**Keep your design (first visit).** Waiting for a return to offer an account can be too late: Safari, for one, clears
what a site keeps after a week without a visit, and with it the guest's designs and identity. So a guest (with cloud
saving, not reminded lately, and not already asked by the return card) who has edited a design in this visit is
offered an account once: three minutes after the design first held their work, at the first 12-second pause, so it
never lands under a finger. Same card, same **Keep it safe** / **Not now**; × also holds it back for 14 days, and
touching the design only puts it away. It waits while a panel (the welcome and its fit reveal included), Make, Assembly Studio or a sheet is open.

**The installed app opens your work.** The web app manifest starts at `/editor.html` (it started at the marketing page)
and keeps `id: "/"` so earlier installs stay the same app; a long press offers **Your designs**.

## How it is measured

- `editor_session_started` carries `visit_number`, `days_since_first_visit` and `days_since_last_visit`. A visit is use
  without a half-hour gap (a reload or a second tab is the same visit).
- `editor_session_summary` sums up each visit when the page is hidden: duration, stage (`opened`, `edited`, `explored`:
  Make, Auto design, AI image or drawings, `realized`: a North Star event), the features used, and the furniture mix of
  the open design (low ≤ 110 cm, mid ≤ 180 cm, tall, kitchen units, shaped). It is sent again at each hide; the latest
  per tab counts. `used_catalog` means a piece was added. It has every column `analytics.visits` reads.
- `keep_work_offer_shown` (`worked_s`, `pieces`) and `keep_work_offer_action` (`keep_safe`, `not_now`, `dismissed`,
  `replaced`); `analytics.keep_work_offer` in the same migration.
- `return_card_shown` and `return_card_action` (`next_step`, `keep_safe`, `not_now`, `dismissed`, `replaced` when the
  person started working instead). `account_sheet_opened` has the trigger `keep_work`.
- `analytics.return_card` (`supabase/migrations/20261129115216_return_card_analytics.sql`): by week, step offered and
  whether an account was offered: shown, the first answer, whether the visit then went deep, whether it started an
  account. It reads the events directly, so it works without the missing views.

**Applied on 2026-11-29.** Production had no row for the earlier retention migration (an older note said it had), so
both were applied then, as `20261129115149_retention_analytics` and `20261129115216_return_card_analytics` (the files carry
those versions). All views answer and are readable by `service_role` only. They stay empty until this code is deployed;
then read `analytics.browser_return`, `analytics.first_visit_drivers`, `analytics.return_card` and
`analytics.keep_work_offer` weekly.

## Code

| Layer | File | Owns |
|---|---|---|
| Domain | `src/domain/project/next-step.ts` | `nextStep`, `emptyPieceIndex`, `returnPrompt`, `keepWorkDue`, `RETURN_AFTER_MS`, `KEEP_SAFE_SNOOZE_MS`, `KEEP_WORK_AFTER_MS` |
| Application | `src/application/retention/visits.ts` | What a visit is (`openVisit`), reading a stored record |
| Application | `src/application/analytics/visit-summary.ts` | `createVisitTally`: the visit summed up from the events the editor sends |
| Infrastructure | `src/infrastructure/analytics/visit-history.ts` | `furnidraw.visits` in local storage; touch on hide; the 14-day snooze |
| App | `src/app/return-visit.ts`, `editor.ts`, `analytics-platform.ts` (`withVisitTally`), `design-workspace.ts` | Whether this start is a return; the summary on hide; the card for the first design only |
| Presentation | `src/presentation/retention/` | `return-card.ts`, `keep-work-offer.ts` (the first-visit offer), `card-parts.ts`, ports and styles; `account-sheet.ts` takes `reason: 'keep-work'` |
| Tests | `tests/architecture/retention.test.ts` | Visits, next steps, the card's decision, the summary against `analytics.visits` |

`?return=1` shows the card in an automated browser (it is off there by default, like the welcome) and treats the
visit as a day away; `?return=0` never shows it. `?keepwork=1` / `?keepwork=0` do the same for the first-visit offer.

## Verification

`npm run check`, `tests/architecture/retention.test.ts`, and the card in a browser at 1366, 820 and 375 px with a stand-in
Supabase: [screenshots](verification/return-card/) of desktop, phone, the sign-up it opens, German, and Plan the inside
opening Auto design; the first-visit offer at desktop and 375 px with a faked clock (not before three minutes, shown at a
pause, Not now holds it back, Keep it safe opens Sign up, its events sent).

## Known limits

- Visit history is per browser, like the analytics id: the same person on two devices is two browsers.
- A tab left open for days and brought back is not a new visit and gets no card; only a new start counts.
- Both offers come in the first design a visit opens; a design opened later from the library gets neither.
- No email or push reminder: nothing reaches a person who does not open the app. That needs a sender (SMTP is still to be
  set up, docs/accounts.md) and consent, and is the next lever once accounts are real.
- The first visit recorded after this ships is visit 1 even for older browsers, so `browser_return` starts clean.
- In the editor the card was checked with a stand-in Supabase (no real guest was created in production). Plan the inside
  (opens Auto design), Keep it safe (opens Sign up), Not now, ×, and a touch on the design were clicked through; Get the
  drawings reaches the drawings' credit gate, which had no credit service in that check. Add furniture and Show what to
  fix were not clicked; they call the editor's own Add button and Design check.
