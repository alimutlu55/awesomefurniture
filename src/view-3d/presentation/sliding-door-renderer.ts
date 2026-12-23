import { slidingLeafKey } from './front-motion-state';
import { registerFront } from './front-animation';
import { Group } from 'three';
import type { Material, Object3D } from 'three';
import type { EditorState } from '../../editing/application/projects/editor-scene';
import { panelBuilder, type BoxBuilder, type PrismBuilder } from './frame-geometry';
import { createDecorMaterial } from './cabinet-materials';
import { decorateFront } from './front-surface';
import { addMirror, isMirror } from './mirror-surface';
import { handleMesh } from './hardware';
import { getDecor } from '../../catalogue/domain/materials/decor-catalog';
import { resolveMaterials } from '../../catalogue/domain/materials/configured-materials';
import { handlePlacement } from '../../catalogue/domain/wardrobe/handles';
import { doorHandleHeight } from '../../furniture/domain/wardrobe/front-values';
import { FRAME, infillRects, slidingHeights, slidingLeaves, slidingOpenShift, slidingPull, slidingSetup } from '../../furniture/domain/wardrobe/sliding-doors';
import { frontMadeStyle } from '../../furniture/domain/wardrobe/made-fronts';
import { styleGrips } from '../../furniture/domain/wardrobe/front-styles';
import { styledPanel } from './front-style-geometry';
import type { RunningFigure } from './running-figure';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';

type Resources = Parameters<typeof createDecorMaterial>[0];

/** A rectangle's outline, anticlockwise, in a leaf's own frame. */
const rect = (x0: number, x1: number, y0: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

/** A piece's sliding doors drawn, under the studio's items. */
export function createSlidingDoorRenderer({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createSlidingDoorRenderer');

  /**
   * Sliding doors in the 3D view (furniture/domain/wardrobe/sliding-doors.ts): each leaf on its track (the tracks themselves are let
   * into the top and base and do not show), drawn with the parts a hinged door is: its board as panelBuilder makes it, a
   * glass or mirror decor as decorateFront and the mirror (mirror-surface.ts) draw it, the pull from the handle registry
   * (handleMesh, where handlePlacement puts it) and an aluminium leaf's frame in the handles' metal (its upright profiles are its pull).
   * Each leaf runs along x as far as slidingOpenShift says it goes. The one whose key is `chosen` gets `chosenLook`. The figure
   * runs on over the leaves and an aluminium leaf's panels where they are cut from one panel (`figure`, running-figure.ts).
   */
  function renderSlidingDoors(design: EditorState, group: Object3D, box: BoxBuilder, prism: PrismBuilder, resources: Resources, panel: Material, hardware: Material,
      chosen: string | null, chosenLook: (outline: readonly { x: number; y: number }[], on: Object3D, z: number) => void,
      figure?: RunningFigure): Object3D[] {
      const setup = slidingSetup(studioCtx, design), leaves = slidingLeaves(studioCtx, design), shift = slidingOpenShift(leaves), build = panelBuilder(box, prism);
      const { y0: leafBottom, y1: leafTop } = slidingHeights(studioCtx, design, setup), pull = slidingPull(studioCtx, design);
      const owned = ((group.userData.ownedMaterials ??= []) as Material[]);
      const own = new Map<string, Material>();
      // The fronts' own decor is the doors' material, as a hinged door has it; another (a glass, a mirror) its own.
      const front = resolveMaterials(design).frontDecorId;
      const decor = (id: string | undefined) => {
          if (!id || id === front) return panel;
          let m = own.get(id);
          if (!m) { m = createDecorMaterial(resources, getDecor(studioCtx, id)); own.set(id, m); owned.push(m); }
          return m;
      };
      // The frame is the handle: its upright profiles are what a hand pulls, so they are in the handles' metal.
      const metal = hardware;
      const pivots: Object3D[] = [];
      leaves.forEach((leaf, k) => {
          const pivot = new Group(), w = leaf.x1 - leaf.x0, mid = (leaf.x0 + leaf.x1) / 2;
          pivot.position.set(mid - design.w / 2, 0, leaf.z - design.d / 2);
          const at = (x: number) => x - mid;
          if (leaf.build === 'aluminium') {
              // Two upright handle profiles, the top and bottom rails between them, a transom at each split: the frame is the grip.
              for (const x of [leaf.x0 + FRAME.stile / 2, leaf.x1 - FRAME.stile / 2]) box(FRAME.stile, leafTop - leafBottom, FRAME.depth, at(x), (leafBottom + leafTop) / 2, 0, metal, pivot);
              const across = w - 2 * FRAME.stile;
              box(across, FRAME.rail, FRAME.depth * .9, 0, leafBottom + FRAME.rail / 2, 0, metal, pivot);
              box(across, FRAME.rail, FRAME.depth * .9, 0, leafTop - FRAME.rail / 2, 0, metal, pivot);
              leaf.panels.slice(1).forEach(p => box(across, FRAME.transom, FRAME.depth * .8, 0, p.y0, 0, metal, pivot));
              // Each panel's infill in the opening it shows (the part in the channels is hidden by the frame); a mirror
              // panel is the hinged doors' mirror, reflecting the room.
              for (const r of infillRects(leaf, false)) {
                  const m = decor(r.decorId), glass = getDecor(studioCtx, r.decorId).category === 'glass_mirror', t = glass ? FRAME.infill.glass : FRAME.infill.board;
                  const outline = rect(at(r.x0), at(r.x1), r.y0, r.y1);
                  const face = build(outline, t, 0, m, pivot, figure?.(r));
                  face.castShadow = face.receiveShadow = true;
                  if (isMirror(m)) addMirror(outline, t, 0, m, pivot);
              }
          } else {
              // A board leaf in the style it is made in (made-fronts.ts), glass or mirror as decorateFront draws them, and its
              // pull, unless its style is its own grip.
              const m = decor(leaf.decorId), outline = rect(-w / 2, w / 2, leafBottom, leafTop);
              const made = frontMadeStyle(studioCtx, design, { x0: leaf.x0, x1: leaf.x1, y0: leafBottom, y1: leafTop, decorId: leaf.decorId });
              const onSheet = figure?.({ x0: leaf.x0, x1: leaf.x1, y0: leafBottom, y1: leafTop });
              if (!styledPanel(outline, leaf.depth, 0, made, { face: m, metal: () => hardware, infill: decor }, pivot, { offsetCm: leaf.x0, place: onSheet })) {
                  const face = build(outline, leaf.depth, 0, m, pivot, onSheet);
                  face.castShadow = face.receiveShadow = true;
              }
              decorateFront(outline, leaf.depth, 0, m, pivot);
              const grip = styleGrips(made) ? null : handleMesh(pull, leafTop - leafBottom, hardware, true, leaf.grip === 'left');
              const place = handlePlacement({ x0: leaf.x0, x1: leaf.x1, y0: leafBottom, y1: leafTop, door: true, hinge: leaf.grip === 'left' ? 'right' : 'left' }, pull, doorHandleHeight(design));
              if (grip) { grip.position.set(at(place.x), place.y, leaf.depth / 2); pivot.add(grip); }
          }
          pivot.userData.sliding = leaf.index;
          pivot.userData.damped = setup.softClose;
          // Every leaf is chosen by a tap, one that stays where it closes too (slidingOpener says what its Open slides).
          const key = pivot.userData.leaf = slidingLeafKey(leaf.index);
          if (key === chosen) chosenLook(rect(-w / 2, w / 2, leafBottom, leafTop), pivot, leaf.depth / 2 + .25);
          group.add(pivot);
          registerFront(pivot, group, { kind: 'glide', by: shift[k] ?? 0 }, [{
              x0: leaf.x0 - design.w / 2, x1: leaf.x1 - design.w / 2, y0: leafBottom, y1: leafTop,
              z0: pivot.position.z - leaf.depth / 2, z1: pivot.position.z + leaf.depth / 2,
          }]);
          pivots.push(pivot);
      });
      return pivots;
  }
  return { renderSlidingDoors };
}
