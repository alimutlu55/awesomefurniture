# The experience layer: welcome, assembly, moods, reveal

The welcome previews a room in the editor. **Edit manually** and **Build** each commit the chosen design
as one undo step. Dismissing the preview restores the original design.

## What a person sees

1. **Space & size** shows six spaces and editable wardrobe sizes in the person's preferred units.
   Switching spaces keeps each space's last valid measurements. **Edit manually** starts with the
   selected room and empty wardrobe. **Plan storage** opens *What goes inside?* where a preset
   supplies sample counts. Editing a count creates **My counts**, available after trying another preset.
   **Build** plans the wardrobe. The menu's **Plan from what I own** reopens the welcome.
2. **Assembly.** The built design goes together in front of them, in a cabinetmaker's order: base, sides,
   back, top, then shelves, rails and drawers slid in from the front, doors last. Each part lands with a soft
   wooden knock (sounds are made as they play, no recordings). The camera frames the design as for any design.
   Whenever Auto design applies a layout to a wardrobe, its fittings fly into the carcass the same way.
3. **Your plan** shows how many items fit and where any shortfall is. **Check size** opens the selected
   wardrobe's dimensions. If items are left over, **Other layouts** opens Auto design. Its first three picks
   favour different capacities. Pin two to compare them side by side or expand the list to see all layouts.
   **Edit layout** selects the wardrobe for direct editing.
   When a narrower width conflicts with a planned rectangular wardrobe's interior, **Preview** tries a
   new layout on a copy. Only **Apply new layout** replaces the old width and interior. Undo restores both.
4. **Moods** (Look in the ⋮ menu): **Living** (as it will look at home), **Maquette** (a white card architect's model),
   **Workshop** (a blueprint of lines). Workshop adds **Take apart** (an exploded view), **Flat front elevation** (the view
   turns square to the wardrobe and flattens, at the person's zoom) and **Open shop drawings**. The look, the hour, the lamp and Sounds are
   remembered in the browser.
5. **Light through the room's windows.** In a room with a window, daylight comes in through its largest window: the sun
   shines through it for the time of day (high and nearly straight in at midday, low from the side at sunset), and the walls
   and ceiling shadow the rest through an invisible light shell (`viewport/room-light-shell.ts`) that stays whole while the
   view lowers walls or hides the ceiling. The sky seen through the window lights the room and bounces round it. Without a
   window, or without a room, the editor keeps its own studio light.
6. **The day dial** (`experience/day-dial.ts`): the sun button in the top bar opens a slim bar above the toolbar. Drag the
   sun from 6:00 to 23:00 and the light follows live (`viewport/daylight.ts` `timeAt` blends the named times; the sun's path
   through the window is `sunPathAt`). 12:30 with no lamp lit is the colour reference. The bulb goes round the room's lamp:
   **A** (automatic: off by day, on through dusk from 18:30, full at 20:30, `litLamp`), 2700, 3000, 4000, 6500 K, off. The
   lamp hangs under the middle of the ceiling (`lampPlace`), coloured from the Planckian locus (`colour-temperature.ts`) and
   partly adapted by the eye (`room-lighting.ts`). The dot is the viewer's time now. While the sun is dragged nothing is
   saved or counted; letting go saves the hour and sends `scene_mood_changed`.

## Files

| Layer | File | What it owns |
|---|---|---|
| Domain | `wardrobe/possessions.ts` | An `icon` for every possession; `possessionIcon(p)` |
| Presentation | `experience/experience.ts` | Composition: wires everything below into the editor, the per-frame hook, `neutral()` for captures, `persisted()` for saving during previews |
| Presentation | `experience/welcome.ts`, `welcome-size.ts`, `welcome.css`, `space-art.ts` | The welcome sheet, its steps and counting, the space drawings |
| Presentation | `experience/spaces.ts` | The spaces offered (`SPACES`) and ways of living (`PERSONAS`) as design specs; belongings shared between wardrobes |
| Presentation | `experience/spec-worker.ts`, `spec-worker-client.ts` | `buildFromSpec` (Auto design included) off the page's thread, built ahead while the person counts |
| Presentation | `experience/reveal.ts` | The fit reveal; `fitSummary(report)` |
| Presentation | `experience/mood-control.ts`, `experience/day-dial.ts`, `experience.css` | The Look panel (from the ⋮ menu); the day dial and its top-bar button |
| Presentation | `experience/stage-framing.ts` | Keeps the design in the free part of the view beside or above the welcome sheet |
| Presentation | `experience/wood-sounds.ts`, `preferences.ts` | Synthesised knocks and chord; the viewer's own choices in local storage |
| Viewport | `viewport/assembly-motion.ts` | Parts flying in (`play`) and the exploded view (`explode`); pure `assemblyPhase`, `assemblyApproach`, `explodedOffset` |
| Viewport | `viewport/scene-looks.ts` | Living, maquette, workshop: materials changed in place and put back exactly; edge lines |
| Viewport | `viewport/daylight.ts` | `TIMES_OF_DAY` (the first is the editor's own light) and the night lamps (`lampSpots`) |
| Viewport | `viewport/workshop-lens.ts` | The blueprint grid and the dolly zoom (`dollyZoom`) |
| Viewport | `viewport/scene-lighting.ts` | `MIDDAY_LIGHT`, `set(setting)` for a time of day, `setLamp`, and `setBoards` (how catalog boards take the light) |
| Domain | `lighting/colour-temperature.ts`, `lighting/room-light.ts` | Kelvin to colour; the room's windows, the sun through them, `ROOM_LAMPS` and where the lamp hangs |
| Viewport | `viewport/room-lighting.ts`, `viewport/room-light-shell.ts` | One light from the time of day, the window and the lamp; the closed room the sun sees |
| Viewport | `viewport/viewport-resources.js`, `frame-renderer.js` | `frameHooks`: per-frame work after the camera is placed, before the frame is drawn |

## Decisions (keep them)

- **The scene's mood is not the design.** Looks and light are per viewer (local storage), never saved in a project,
  and `neutral()` draws the plain scene for AI image references and design thumbnails.
- **Materials are changed in place and restored exactly**, including a board's own shader (`onBeforeCompile`) and
  maps. New surfaces (a rebuilt wardrobe) are directed in the frame they appear, so nothing flashes.
- **The camera stays the editor's.** The workshop lens and the stage framing change the camera only after the editor
  has placed it each frame, and give it back unchanged (`applyView`) when they end. Every framing and gesture keeps working.
- **The zoom is the person's.** A framing (selecting, a panel, a piece added, room editing, Make) turns and pans the camera
  at the distance they chose (`cameraTransition` in `viewport/camera-controller.js`); as a sheet or the window changes the
  view's height the furniture keeps its size on screen. Only a design opened (startup, a load, a reset), a fit they asked for
  (a double tap on empty space, Fit in the Assembly Studio), a return to their own view and the guided film they play set
  the distance. The 2D plan fits itself the first time it shows; Sketch when a drawing starts or a template is chosen, and on Fit.
- **A preview is not saved.** While the welcome previews a space, `editor.scene()` (what is autosaved and what agents
  describe) is still the design it opened over.
- **Automated browsers start without the welcome** (`navigator.webdriver`), so scripted checks and assistants drive the
  editor directly. `?welcome=1` shows it anyway; `?welcome=0` never does. A design link (`#design=`, `#spec=`) opens
  the design instead.
- **Panels are the editor's panels.** The welcome and the reveal are `.pop.editor-panel`: the shared rules in
  `mobile-sheet.css` place and style them, and `mountMobileSheet` gives them the handle and gestures. The mood
  panel is a `.dd` dropdown mounted like the menu. None of them blurs the 3D view behind it.
- **12:30 with no lamp lit is the colour reference.** Catalog boards show their measured colours there (indoors the eye's
  adaptation to the room's soft daylight is `INDOOR_ADAPTATION`, measured so Cashmere Grey matches its swatch within two
  sRGB levels). Under any other light (`boardTint` 0.8) the light's own colour reaches the boards, so a finish can be judged
  under a warm lamp, sunset or cool daylight.
- **Phones first.** Nothing moves the camera on its own (no sways or sweeps: the person's gestures are never
  fought). Night lights the whole scene with at most two lights (the strips glow in every section); the looks
  walk the scene only after a rebuild; shadows are redrawn when parts have landed, not while they fly.
- **Reduced motion:** no assembly, instant lens; the CSS animations stop.
- Listeners, timers, frames and observers go through the editor `lifetime` (`experience/lifetime.ports.d.ts`).

## Adding to it

- **A space:** one entry in `SPACES` (room by template or size, ceilings, wardrobes with their `share`) and a drawing in
  `space-art.ts`. `tests/architecture/experience.test.ts` builds every space, empty and planned.
- **A time of day:** the dial blends `TIMES_OF_DAY` at the hours in `DAY_KEYS` (`daylight.ts`) and the sun's path at `SUN_KEYS`
  (`room-light.ts`); a backdrop per named time in `experience.css`.
- **A look:** a `SceneLook`, its surfaces in `surfaceLook`, a tile in `mood-control.ts` and a backdrop in `experience.css`.

## Known limits

- The welcome builds wardrobes only (as the design spec does); kitchens start from Add furniture.
- Kitchen units get no night lamps.
- One room lamp, without shadows (a point light's shadow costs six renders); the ceiling's downlights are drawn but share it.
- The sun's direction is relative to the window, not to a compass: the room has no north. Sloped ceilings do not shadow the
  sun (the light shell's ceiling is flat at the lowest wall's height).
- Sounds cannot be verified by the automated checks; they are quiet and follow the Sounds switch.
- The workshop's flat elevation squares to the active wardrobe; an L-shaped run shows one side at a time.
