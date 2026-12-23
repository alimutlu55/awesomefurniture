import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import { createEditorMapper } from '../../../saving/application/editor-mapper';
import { technicalDrawings } from '../../../documents/domain/technical-drawings';
import { DEFAULT_BOARD_MM } from '../../../design/domain/make/board-stock';
import { DEFAULT_PLINTH_CM, plinthOf, wardrobePanelThickness } from '../../../furniture/domain/wardrobe/carcass';
import { FIN, MODS } from '../../../furniture/domain/wardrobe/catalog.js';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** The plinth height of the scene's first wardrobe or storage piece (the default plinth when it has none). */
const wardrobePlinthHeight = (scene: EditorScene) => {
  const first = scene.wardrobes.find(w => w.state.product !== 'kitchen');
  return first ? plinthOf(first.state) : DEFAULT_PLINTH_CM;
};

/** What an AI image is made from, under a business's profile: the mapper and the drawings are read with its items. */
export function createImageSpecifications({ studioCtx }: { readonly studioCtx: StudioContext }) {
  const { sceneToProject } = createEditorMapper({ studioCtx });
  /** Full resolved geometry, rather than the smaller intent spec used to create a design. */
  function imageDesignSpecification(scene: EditorScene) {
    const project = sceneToProject({ schemaVersion: 1, id: 'render', name: 'Design', units: 'cm', wardrobes: [] }, scene);
    const input = { studio: scene.studio, pieces: scene.wardrobes.map(({ state, ...piece }) => {
      const { sel: _sel, item: _item, divider: _divider, space: _space, open: _open, ...design } = state;
      return { ...piece, design };
    }) };
    return {
      schemaVersion: 1 as const,
      units: 'cm' as const,
      coordinates: {
        world: 'Right-handed: x right, y up from finished floor, z towards the cabinet front at rotation 0.',
        rotation: 'Degrees about world y; furniture position is its centre in x/z and underside height in y.',
        sections: 'Items and dividers use coordinates from the internal bottom-left of their section.',
        drawings: 'Technical drawing coordinates and dimensions are millimetres; drawing y is elevation or negative world z in plan.',
      },
      construction: {
        panelThickness: scene.wardrobes[0] ? wardrobePanelThickness(studioCtx, scene.wardrobes[0].state) : DEFAULT_BOARD_MM / 10,
        wardrobePlinthHeight: wardrobePlinthHeight(scene),
      },
      finishes: Object.fromEntries(Object.entries(FIN).map(([name, values]) => [name, { color: values[0] }])),
      fittings: Object.fromEntries(Object.entries(MODS).map(([key, value]) => [key, { name: value.n, purpose: value.purpose }])),
      design: {
        ...(project.studio ? { studio: project.studio } : {}),
        ...(project.maxReach === undefined ? {} : { maxReach: project.maxReach }),
        furniture: project.wardrobes.map(({ editorLayout: _layout, preferences: _preferences, ...furniture }) => furniture),
      },
      technicalDrawings: technicalDrawings(studioCtx, input, { preset: 'installation' }),
      presentation: {
        doors: 'Closed in reference images; keep the specified door material and geometry.',
        accuracy: 'Preserve the exact furniture count, proportions, placements, roof profiles, openings, sections and fittings.',
        unknowns: 'Unconfirmed appliance and construction information is identified in the technical drawing review issues; do not invent it.',
      },
    };
  }
  return { imageDesignSpecification };
}
export type ImageDesignSpecification = ReturnType<ReturnType<typeof createImageSpecifications>['imageDesignSpecification']>;
