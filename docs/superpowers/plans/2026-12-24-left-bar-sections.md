# The insides of the left bar's sections

> Steps 5 to 8 of the left bar (steps 1 to 4: `2026-12-24-left-bar.md`). Ordered by the owner on 24 December 2026:
> "Complete also 1 and 2", the pictures "Add, Room, Fittings, Size" and "Finish, Fronts, Legs & top, Make".

**Goal:** every section of the left bar looks and works as in the two pictures, from the same few parts.

**Not in it:** the layout of phones and upright tablets (up to 900 px stays exactly as it is), and a release.

## What holds for every task

- From 901 px, where the bar stands (`#app[data-left-bar]`). A sheet up to 900 px keeps its markup, its texts and its look.
- One of each part, in the kit: `kit/presentation/section-parts.ts` and `.css`. Add furniture uses them too; no section has a
  card, a chip, a heading or a row of its own.
- Everything shown comes from the registries. A new fitting, group of fittings, room part, material family, door type or
  handle shows by itself. A group without anything in it does not show.
- A choice runs the command it runs today. No section has a second way to change a design.
- Nothing a person can do today is lost: what the pictures leave out stands in the same section, under the filter or below.
- Every new text in the six languages; no em dashes; sizes in the person's unit.
- Module order (`scripts/architecture/modules.json`); a part of a lower module gets what it needs from above through a port.

## Decisions

1. **One head.** `editor/presentation/left-bar-head.ts` stands over the panel of the open section: its title, one line that
   says what it is for (`LEFT_BAR_SECTIONS`), and the card that says what is being changed: picture, name and size of the
   piece, "This door" for a part of it. Where the section can be for every piece (it has a tool of the selection `all`) the
   card is a menu: the part, its piece, every piece in the room. Add furniture keeps its own head, because its pages have
   names. The panels' own headings (`.ph`) are for the sheets and for the panels of no section.
2. **Pages of products.** Room and Fittings are one component, `kit/presentation/product-page.ts`: search, filter, big card,
   chips, groups of cards, rows of ready-made things. Each gives it its data. The Add sheet shows the page beside the bar and
   the old browser as a sheet.
3. **Room / Furniture** goes away beside the bar: Room and Add are the two, and the plan is the big card in Room.
4. **Size** keeps its drawing, its Front and Side and its zoom. Fit between the walls is the big card, Up to the ceiling a
   row, the shapes a row of cards. The other sizes (a wall, a door, a room) get the number fields of the same look.
5. **Finish.** The parts of the piece are chips, Whole piece first. The palettes stand on top. Recent and Favorites are under
   the filter. What was under More follows below.
6. **Fronts** and **Legs & top** show their parts one below the other, each under its heading; the chips lead to them.
   Style and handles show the first four and "All n".
7. **Make** opens a page of what a workshop needs. "Open" takes the piece apart, as Make does today. Design check, storage,
   drawings, exports and Share leave the three dots there, and stand once.

## Tasks

Each ends with its tests, `npm run typecheck`, `npm run check:boundaries` and a commit.

- [ ] **1. The parts and the head.** `section-parts.ts/.css` taken out of `furniture-catalog`; `left-bar-head.ts`; `about` in
  `LEFT_BAR_SECTIONS`. Tests: the head follows the choice (nothing, piece, door, wall, several); the menu changes a piece for
  every piece and back; Add furniture looks as before.
- [ ] **2. Fittings.** `product-page.ts`, `FITTING_GROUPS` and `menu.note` in the fittings' registry, the page in the Add
  sheet. Tests: every offered fitting stands once, in its group; a new group shows by itself; the filter leaves what fits;
  the search finds by translated name; a card adds as before.
- [ ] **3. Room.** The room's products as data (`studio-panel.ts`), the page with the size, the plan, the paints, the groups
  and the shapes; the switch hidden beside the bar. Tests: each product once; with a wall chosen what goes in a wall; without a
  room the shapes first; a size typed there changes the room.
- [ ] **4. Size.** Number tiles, the drawing, Fit, Up to the ceiling, Sections, Shape. Tests: Fit says its reason when it
  cannot; the shape in use says Now; Use changes it.
- [ ] **5. Finish.** Chips, palettes, families, filter. Tests: Whole piece paints the whole piece; a palette is one undo step;
  Recent and Favorites; one door's finish; every piece.
- [ ] **6. Fronts.** Door type, Drawers, Style, Handles on one page. Tests: chips lead to their part; All shows all; one
  door's and one drawer's front; several pieces say Mixed.
- [ ] **7. Legs & top.** Cards for what it stands on, rows for the strips. Tests: a kind without legs of its own.
- [ ] **8. Make.** The page, its rows, the three dots. Tests: each row opens what the menu opened; a feature that is off has no
  row; without furniture it offers pieces to start with.
- [ ] **9.** Six languages, the browser at 1440, 1200 and 1000 px, dark, German, a phone against develop; an independent
  review; the pull request.

## What is most likely to go wrong

- A selection changes while a section is open: the head, the chips and the cards must be the new one's at once.
- A piece that cannot take a choice (a sliding wardrobe and handles, a kitchen unit and doors): the group is gone, not empty.
- A search or filter with no result says so and offers a way out.
- The window goes from 1000 to 800 px while a section is open: the sheet must be the old one, whole.
- Several pieces of different kinds in Finish and Fronts: only what they share is shown as chosen.
