# Handoff B24 · Furniture kinds, categories, rooms and wardrobe shapes offered by a business

## Context in three sentences

The collections for furniture kinds, furniture categories and rooms already exist (B02,
`furniture/furniture-collections.ts`), and `kitchen-studio` and `minimal` already narrow `furniture-kinds`, but nothing
reads what a business offers. Under `kitchen-studio` the Add furniture sheet still shows wardrobes, chests and
sideboards, and an empty session still starts with a wardrobe. B24 makes the Add furniture sheet, the starter links and
the first piece of a new session read the offered kinds, categories, rooms and wardrobe shapes. It also adds two
things: one generic **rename** operation so a business can name categories and rooms in its own words, and a
**wardrobe shapes** collection.

### Background reading

1. [CLAUDE.md](../../CLAUDE.md): commands, layers, guards, how we work.
2. [The plan](../multi-tenant-tasks.md): "First customer", **Rules for every task**, then **B24**, **B23** (own presets
   go into categories there), **B33** ("Laundry" and "Dressing" categories) and **B45** (features switch tools).
3. [docs/adding-a-collection.md](../adding-a-collection.md) (the four operations, the codec) and
   [Business studios](../business-studios.md).
4. `src/domain/furniture/furniture-taxonomy.ts`, `furniture-collections.ts`, `furniture.ts`;
   `src/presentation/editor/furniture-catalog.ts` and `add-menu-presenter.js`.

## Branch

Start from `feature/business-studios` at `f66addeb` or later. Name the branch `claude/biz-B24-furniture-kinds` and open
the PR against `feature/business-studios`.

Base check, before the first commit:
```sh
git merge-base --is-ancestor f66addeb HEAD && echo ok
npm run check:architecture   # passes: 931 files, 62 older entries
node --import tsx --test tests/architecture/furniture-taxonomy.test.ts tests/architecture/collections.test.ts \
  tests/architecture/business-profile*.test.ts tests/architecture/catalog*.test.ts
```

## Scope and compatibility

- **The public app is unchanged.** The platform offers every kind, category, room and shape, so the Add sheet, the
  starter links and the first piece are what they are today. Golden, buildability and baseline hashes stay as they
  are. `editor.html` and `editor.css` should not need to change; if one does, refresh its hash and say why.
- **Saved designs always open and edit.** A design of a kind or shape the business no longer offers opens, edits,
  duplicates and saves as before. Its toolbar is its module's, as `contextual-actions.js` gives it today. Only places
  that **create** a new piece read what is offered.
- Not here:
  - own furniture kinds, own categories and own shapes (no `ownItem`);
  - own presets placed in categories (B23);
  - which piece presets are offered (the `piece-presets` collection, B23);
  - features switching tools (B45);
  - the marketing pages (`presentation/marketing/`, the platform's own site);
  - the design spec and the agent API (see decision 6).

## What exists today (verified at `f66addeb`)

- **The collections** (`furniture/furniture-collections.ts`):
  - `FURNITURE_KINDS_COLLECTION` (`furniture-kinds`, items `FURNITURE`: wardrobe, kitchen);
  - `FURNITURE_CATEGORIES_COLLECTION` (`furniture-categories`, 7 entries; the 5 leaves are wardrobe, chests,
    sideboards, shoe-cabinets, kitchen);
  - `ROOMS_COLLECTION` (`rooms`: bedroom, living, hallway, kitchen);
  - all registered in `catalog/collections.ts`. None has slots or `ownItem`.
- **Fixtures:** `kitchen-studio.json` sets `furniture-kinds: { allow: ['kitchen'] }`; `minimal.json` sets
  `{ allow: ['wardrobe'] }`; `joinery.json` sets neither.
- **Where items get a category:** each `FurnitureModule` (`wardrobe-module.ts:19` `category: 'wardrobe'`,
  `kitchen-module.ts:12` `category: 'kitchen'`) and each `PIECE_PRESETS` entry. `furniture-taxonomy.test.ts` walks
  both lists.
- **A piece preset is a piece of the wardrobe module:** `createPresetDesign(id)` gives a design whose
  `furnitureKind(...)` is `'wardrobe'`. Ask that; do not write "presets are wardrobes".
- **The Add sheet** (`add-menu-presenter.js` `renderAddChoices`):
  - It builds every card into `.mobile-add-products`, each tagged `data-product-category`: the wardrobe card
    (`data-add-wardrobe`), the shape cards (`shapeTemplates()`, `shape-art.ts:30`, all of `SHAPE_TEMPLATES`), the
    piece preset cards (`piecePresetButtons()`, `piece-preset-art.ts:25`), and `roomProducts()`, which includes
    `kitchenPanel.products()` (category `kitchen`, `kitchen-panel.ts:37`).
  - `#padd-shapes` lists every shape too.
  - `renderFurnitureCatalog` (`furniture-catalog.ts:18`) shows a tile for each leaf category that has cards, a room
    filter over `ROOMS`, and `c.label` / `categoryPath` for names.
  - `SCENE_CATEGORIES` (line 19) is built from `leafCategories()`.
- **Opening Add:**
  - `openSceneAdd(ports, context)` (`shell-bindings.js:13`) is called with `'furniture'` by `#add-furniture-btn`.
  - The contextual toolbar's `new` action (`mount-editor-bindings.js:375`) calls it with `furnitureKind(state)`, which
    opens "Add a wardrobe" or "Add a cabinet" for the active piece's kind.
- **The CatalogPort:** `CatalogPort.offered(key)` (`catalog/catalog-port.ts`) reaches presentation through
  `editor-runtime.ts:86` (`catalog`), already passed to several presenters. `createInspectorPresenter` (`editor-runtime.ts:239`) and
  `createAddMenuPresenter` (`inspector-presenter.js:28`) do not get it yet.
- **Starter links:**
  - `starterDesignFromUrl(url)` (`project/starter-design.ts:12`) accepts `?starter=wardrobe&shape=` from
    `STARTER_WARDROBE_SHAPES` (`regular`, `alcove`, `under-stairs`), `?starter=kitchen` and `?starter=piece&preset=`.
  - `app/editor.ts:65` and `app/design-workspace.ts` call it.
  - `buildStarterDesign` (`application/projects/build-starter-design.ts`) builds the design.
- **The first piece of an empty session:** `createEditorModel(initialScene)` (`application/projects/editor-model.ts:13`)
  defaults to one `createEditorState()` wardrobe. `editor-runtime.ts:90,164,359` use that default, at startup and when
  a design is replaced by nothing.
- **The welcome** builds wardrobes only (CLAUDE.md Known gaps). It runs when `features.on('welcome')`
  (`editor-runtime.ts:309`).
- **Shapes:**
  - `SHAPE_TEMPLATES` (`wardrobe/shape/shape-templates.ts:25`): regular, sloped, stepped, under-stairs, alcove
    ("Recessed"), attic, window, custom.
  - `SHAPE_TEMPLATE_IDS` (`wardrobe-shape.ts:17`) adds `room`, the shape that follows a ceiling, which the code owns.
  - The project codec (`project-codec.ts:103`) and the design-spec codec (`design-spec-codec.ts:67`) compile them as
    enums.
- **Collection choice:** `CollectionChoice` (`resolve-collection.ts:16`) has `allow`, `own`, `defaults`, `retired`.
  The profile codec builds each collection's object at `business-profile-codec.ts:55-60` and refuses unknown keys.

## Decisions

### 1. Rename: one generic operation, for collections that allow it

A business renames categories ("Armoires" for "Wardrobes"). This is a fifth operation of the collection framework, not
code for categories:
- `defineCollection({ …, renamable: true })`. Default `false`. Set it on `furniture-categories`, `rooms` and
  `wardrobe-shapes`; nothing else.
- `CollectionChoice.labels?: Record<id, string>`.
- `resolveCollection` checks each entry:
  - the collection is renamable, else a problem at `labels`;
  - the id is known, else a problem at `labels.<id>`;
  - the text is valid by `checkField` with a text descriptor `{ kind: 'text', key: 'label', label: 'Name',
    maxLength: 40 }`. Declare that descriptor once in `resolve-collection.ts`, beside `OWN_ID_FIELD`.
- The resolved entries' `label` is the business's name. `item` stays the registry's own object.
  `known` and `offered` both carry it, so a retired or unoffered item keeps its business name where it is still shown.
- The profile codec accepts `labels` only for a renamable collection (`z.record(z.string(), z.string())`); otherwise
  the key is refused as unknown. A profile without `labels` is byte-for-byte unchanged.
- `docs/adding-a-collection.md`: a "Rename" row in the operations table and the field in the declaring table.

### 2. Wardrobe shapes are a collection

- Add `WARDROBE_SHAPES_COLLECTION` in a new `wardrobe/shape/shape-collections.ts`:
  - `key: 'wardrobe-shapes'`, `label: 'Wardrobe shapes'`, `items: () => SHAPE_TEMPLATES`;
  - `idOf: t => t.id`, `labelOf: t => t.name`, `renamable: true`;
  - register it in `collections.ts` after `rooms`.
- `room` is not an item: it is the code's own shape for a ceiling and is never offered as a template.
- Saved ids stay compiled. The `template` and `shape` fields of the codecs keep their enums: shapes have no own items,
  so the known shapes are always the registry. B18's plan note listed `template`/`shape` for B24; record in the plan
  that they stay compiled until a task adds own shapes, and why.

### 3. One domain answer for "what Add furniture offers"

In `furniture/furniture-offer.ts` (pure, no DOM), add:

```ts
export interface FurnitureOffer {
  /** Offered kinds, offered categories, rooms and shapes, in registry order, with the business's labels. */
  readonly kinds: readonly CollectionEntry<FurnitureModule>[];
  readonly categories: readonly CollectionEntry<FurnitureCategory>[];
  readonly rooms: readonly CollectionEntry<typeof ROOMS[number]>[];
  readonly shapes: readonly CollectionEntry<ShapeTemplate>[];
  offersKind(kind: string): boolean;
  offersShape(id: string): boolean;
  /** The label a category is shown with: the business's name, else the registry's. */
  categoryLabel(id: string): string;
}
export function furnitureOffer(port: Pick<CatalogPort, 'offered'>): FurnitureOffer;
```

- **What a category holds:** the offered kinds' modules (`module.category`) and the piece presets whose design is of an
  offered kind (`furnitureKind(createPresetDesign(p.id))`). A category is a tile when it is offered and holds something.
  Under `kitchen-studio` that is `kitchen` alone.
- **Rooms:**
  - the room filter shows the offered rooms;
  - a tile shows under a room when the category is filed in it;
  - "All rooms" shows every tile;
  - a category whose rooms are all unoffered shows only under "All rooms".
- **Category path:** `categoryPath` keeps returning registry labels. The sheet maps each id through `categoryLabel`, so
  a parent category the business does not offer still names the path.
- `defaultCatalogPort()` gives the platform's offer: every kind, category, room and shape, with today's labels. A test
  pins that it equals today's lists.

### 4. Who reads the offer (only these)

- **The Add sheet:** `editor-runtime.ts` builds `furnitureOffer(catalog)` once and passes `offer` to
  `createInspectorPresenter` (add it to `inspector-presenter.ports.d.ts`), which passes it to `createAddMenuPresenter`.
  The mount bindings get it the same way for the `new` action.
  - the wardrobe card, the shape cards and `#padd-shapes` are drawn only for an offered kind and offered shapes;
  - piece preset cards only where their kind is offered;
  - kitchen cards (`kitchenPanel.products()`) only where `kitchen` is offered;
  - `renderFurnitureCatalog` takes the offer for its tiles, room buttons and names. `furniture-catalog.ts` imports no
    registry list.
  - Shape names on cards use the offered entry's label.
- **The `new` toolbar action** (`mount-editor-bindings.js:375`) opens the piece's own kind's Add context when that kind
  is offered, and otherwise Add furniture (`'furniture'`).
- **Starter links:**
  - `starterDesignFromUrl(url, offer?)` returns `null` for a kind, a shape or a preset's kind that is not offered. With
    no `offer`, it behaves exactly as today.
  - `app/editor.ts` and `app/design-workspace.ts` pass the offer, built from `activeCatalog()` in `src/app`.
  - A refused starter opens the session as if there were no starter.
- **The first piece of an empty session:**
  - it is a new piece of the first offered kind;
  - `createEditorModel(initialScene, newId, firstKind = 'wardrobe')` builds the default scene through that kind's
    module;
  - `editor-runtime.ts` passes `firstKind` from the offer at its three call sites;
  - for the platform (wardrobe first) the scene is deep-equal to today's. Under `kitchen-studio` it is the base unit
    `buildStarterDesign({ kind: 'kitchen' })` would make. Reuse the module's `newDesign()` or the existing kitchen
    path; do not write a second way to make a first unit.
- **The welcome** runs only when `features.on('welcome')` and the offer has `wardrobe`, since it builds wardrobes.
  Write that condition once, in `editor-runtime.ts`.

Not readers: `contextual-actions.js` toolbars, duplication, Reset, `furnitureModule` and the taxonomy lookups. They
work on every **known** kind. Known equals the registry, because there are no own kinds or categories, so these
lookups stay as they are. Say so in the plan; B24's plan line about `activeCatalog()` lookups is out of date
(B19 made lookups read `installed-items.ts`).

### 5. Fixtures

- `joinery.json`: `furniture-categories.labels` in French (`wardrobe` "Armoires", `chests` "Commodes",
  `sideboards` "Buffets et meubles TV", `shoe-cabinets` "Meubles à chaussures", `kitchen` "Cuisines"), and
  `rooms.labels` (`bedroom` "Chambre", `living` "Salon", `hallway` "Entrée", `kitchen` "Cuisine").
- `minimal.json`: `wardrobe-shapes: { allow: ['regular'] }`.
- `kitchen-studio.json`: unchanged (it already offers kitchens only).
- Update the fixtures README and keep the codec's byte-for-byte formatting.

### 6. Out of scope, written in the plan as known limits

- The design spec and the agent API still accept every kind and shape. Under `minimal`, a spec with `shape: 'attic'`
  builds an attic wardrobe. Checking the spec against the offer needs the spec's options to carry it. Note it for B23,
  which already touches the spec for own presets.
- The marketing pages' starter buttons are the platform's.

## Work, in ordered commits

1. **Rename:** `renamable`, `CollectionChoice.labels`, the resolver's checks and labels, the codec, and
   `docs/adding-a-collection.md`. Tests in `collections.test.ts` and `business-profile.test.ts`:
   - a label shown in `offered` and `known`;
   - a label for an unknown id;
   - `labels` on a collection that is not renamable;
   - an empty label, a label over 40 characters and a label with markup;
   - a profile without labels, byte for byte.
2. **Shapes:** `WARDROBE_SHAPES_COLLECTION`, registered; the registry walk in `collections.test.ts` covers it.
3. **The offer:** `furniture-offer.ts` with `furniture-offer.test.ts`, covering the platform, each fixture, a label and
   a room filter.
4. **The Add sheet** and the `new` action read the offer.
5. **Starter links**, the empty session's first piece and the welcome.
6. **Fixtures**, their README, the plan's B24 *As built* and known limits, and `docs/business-studios.md`.

## Acceptance criteria

- [ ] **Under `kitchen-studio`:**
  - Add furniture shows one tile, "Kitchen cabinets", and no wardrobe, shape or storage card;
  - the room filter shows the four rooms, and every room but Kitchen shows no tile;
  - `?starter=wardrobe&width=240&shape=regular` opens no wardrobe;
  - an empty session starts with one base unit;
  - a saved wardrobe still opens, edits and duplicates.
- [ ] **Under `minimal`:**
  - Add furniture shows Wardrobes, Chests of drawers, Sideboards and TV units, and Shoe cabinets (piece presets are
    B23's), but not Kitchen cabinets;
  - the only shape card is Regular;
  - `?shape=alcove` is refused;
  - a design saved with `shape.template: 'sloped'` opens and keeps its sloped top.
- [ ] **Under `joinery`:** the tiles are "Armoires", "Commodes", "Buffets et meubles TV", "Meubles à chaussures",
  "Cuisines"; the room filter reads "Chambre", "Salon", "Entrée", "Cuisine".
- [ ] **The platform:** the offer equals today's lists; an empty session's scene is deep-equal to today's; golden,
  buildability and baseline hashes pass without re-recording.
- [ ] **Profiles:** a profile with `labels` on `furniture-kinds` (not renamable) is refused at
  `collections.furniture-kinds.labels`; a label for an unknown category is refused at
  `collections.furniture-categories.labels.<id>`.
- [ ] `furniture-taxonomy.test.ts` passes, and a new test checks for each fixture that every tile it offers holds at
  least one card of an offered kind.

## Tests to run and what to report

- `node --import tsx --test tests/architecture/furniture-taxonomy.test.ts tests/architecture/furniture-offer.test.ts
  tests/architecture/collections.test.ts tests/architecture/business-profile*.test.ts tests/architecture/catalog*.test.ts
  tests/architecture/golden.test.ts tests/architecture/buildability.test.ts`.
- `npm run typecheck`, `npm run typecheck:editor`, `npm run check:architecture`, `npm run check:boundaries`.
- `scripts/check-add-item-flow.cjs` (Playwright, `/opt/node-tools/node_modules/playwright`, Vite on 4173) on the
  platform. If you can open a business host locally (`scripts/check-businesses.cjs`), run the Add furniture sheet
  under `kitchen-studio` and `joinery` and report what it shows; if not, say so.
- In the PR: each criterion with its evidence, the offer for each fixture (tiles, rooms, shapes), and what was not
  verified.
