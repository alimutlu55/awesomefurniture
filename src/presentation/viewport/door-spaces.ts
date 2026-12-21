import { Color, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { Material, Object3D } from 'three';
import type { EditorState } from '../../application/projects/editor-scene';
import { doorFit, type DoorArea } from '../../domain/wardrobe/door-layout';
import { doorOver, spaceArea } from '../../domain/wardrobe/door-plans';
import { openDoorSpaces } from '../../domain/wardrobe/door-shaping';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';

/** A drag across spaces while placing doors: from one space to another (bay.row). */
export interface DoorDraft { readonly from: string; readonly to: string }

const DASH = 3, GAP = 2, LINE = .5;
const flat = (colour: string, opacity: number) => new MeshBasicMaterial({ color: new Color(colour).convertSRGBToLinear(), toneMapped: false,
    transparent: true, opacity, depthWrite: false, depthTest: false });

/** A rectangle's outline as flat strips on the piece's front: dashed, or solid. */
function outline(group: Object3D, area: DoorArea, z: number, w: number, material: Material, dashed: boolean, order: number) {
    const edge = (x0: number, y0: number, x1: number, y1: number) => {
        const length = Math.hypot(x1 - x0, y1 - y0), along = x1 !== x0;
        const pieces = dashed ? Math.max(1, Math.floor((length + GAP) / (DASH + GAP))) : 1, dash = dashed ? DASH : length;
        const spare = length - (pieces * dash + (pieces - 1) * (dashed ? GAP : 0));
        for (let i = 0; i < pieces; i++) {
            const at = spare / 2 + i * (dash + GAP) + dash / 2, strip = new Mesh(new PlaneGeometry(along ? dash : LINE, along ? LINE : dash), material);
            strip.position.set(along ? x0 + at - w / 2 : x0 - w / 2, along ? y0 : y0 + at, z);
            strip.renderOrder = order;
            group.add(strip);
        }
    };
    const inset = LINE / 2, a = { x0: area.x0 + inset, x1: area.x1 - inset, y0: area.y0 + inset, y1: area.y1 - inset };
    edge(a.x0, a.y0, a.x1, a.y0); edge(a.x0, a.y1, a.x1, a.y1); edge(a.x0, a.y0, a.x0, a.y1); edge(a.x1, a.y0, a.x1, a.y1);
}

/** A piece's door spaces drawn, under the studio's items. */
export function createDoorSpaces({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createDoorSpaces');

  /**
   * While placing doors on the chosen piece: a dashed outline on each open space (a door opening without a door that takes one), and the
   * rectangle a drag covers (`draft`), blue when one door can hang over it and red when it cannot. Drawn over the piece as
   * the editor's guides are, true to their colour under any light. Taps and drags are read from the piece's front
   * (door-mode.ts), not from these.
   */
  function renderDoorSpaces(design: EditorState, widths: readonly number[], group: Object3D, draft?: DoorDraft | null): void {
      const z = design.d / 2 + Math.max(doorFit(studioCtx, design).standoff, 0) + 1.6, top = (y: number) => Number.isFinite(y) ? y : design.h;
      const dash = flat('#2a2520', .6), owned = ((group.userData.ownedMaterials ??= []) as Material[]);
      owned.push(dash);
      for (const space of openDoorSpaces(studioCtx, design, widths))
          outline(group, { ...space, y1: top(space.y1) }, z, design.w, dash, true, 20);
      if (!draft) return;
      const area = spaceArea(studioCtx, design, widths, [draft.from, draft.to]), ok = !!area && !('reason' in doorOver(studioCtx, design, widths, draft.from, draft.to));
      if (!area) return;
      const colour = ok ? '#0a84ff' : '#d9443a', fill = flat(colour, .22), line = flat(colour, .95);
      owned.push(fill, line);
      const plate = new Mesh(new PlaneGeometry(area.x1 - area.x0, area.y1 - area.y0), fill);
      plate.position.set((area.x0 + area.x1) / 2 - design.w / 2, (area.y0 + area.y1) / 2, z + .1);
      plate.renderOrder = 21;
      group.add(plate);
      outline(group, area, z + .2, design.w, line, false, 22);
  }
  return { renderDoorSpaces };
}
