import * as THREE from 'three';
import type { Method, MethodRegistry } from '../../domain/construction/method-registry';
import { METHODS } from '../../domain/construction/methods';
import { builtMethods } from '../../domain/construction/piece-methods';
import { cabinetBoards, type MountedBoard } from '../../domain/drawings/cabinet-boards';
import { pieceMethodFittings } from '../../domain/make/method-parts';
import { plinthOf } from '../../domain/wardrobe/carcass';
import { resolveShape } from '../../domain/wardrobe/shape/wardrobe-shape';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import type { BoxBuilder, PrismBuilder } from './frame-geometry';
import { panelBuilder } from './frame-geometry';
import { cabinetLegMesh } from './hardware-models';
import { furnitureLegModel, type LegMaterials } from './furniture-leg-3d';
import { createLegMaterials, type LegResources } from './leg-materials';

import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
/** The materials a method's model is drawn in: the plinth's boards, the hardware's metal, and the legs in sight of a piece
 * that stands on them. */
export interface MethodMaterials {
  readonly plinth: THREE.Material;
  readonly hardware: THREE.Material;
  /** The materials made for this piece alone, disposed with it. */
  readonly owned?: THREE.Material[];
  readonly legs?: (LegMaterials & { readonly helper: THREE.Material }) | undefined;
}

/** The builders a method's model is drawn with: the same as the cabinet frame's (`renderCabinetFrame`), and the piece's
 * boards when the caller has built them already. */
export interface MethodBuilders {
  readonly box: BoxBuilder;
  readonly prism: PrismBuilder;
  readonly materials: MethodMaterials;
  readonly boards?: readonly MountedBoard[] | undefined;
}

/** What a method's model is built from: the piece, its boards (`cabinetBoards`, built once per render), the method being
 * drawn and the frame's builders and materials. */
export interface MethodModelContext extends MethodBuilders {
  readonly design: EditorDesign;
  /** The studio's items, by id: what the lookups read. */
  readonly studioCtx: StudioContext;
  readonly method: Method;
  readonly boards: readonly MountedBoard[];
}

/** Builds one method's model for a piece (built from the hardware-models.ts builders, never new meshes for the same
 * thing), or nothing. */
export type MethodModel = (context: MethodModelContext) => THREE.Object3D | null;

const LEG_ROD = new THREE.CylinderGeometry(1, 1, 1, 14);

/** The piece's plinth-stock boards as `cabinetBoards` sets them out (a frame's rails and bearers, legs' own plinth
 * board), drawn as the frame draws its boards: cabinet-centred, in the plinth material. */
function plinthBoards({ design, boards, box, prism, materials }: MethodModelContext, group: THREE.Group) {
  const { w, d } = design, panel = panelBuilder(box, prism);
  for (const b of boards.filter(board => board.stock === 'plinth')) {
    if (b.outline) panel(b.outline.map(p => ({ x: p.x - w / 2, y: p.y })), b.z1 - b.z0, (b.z0 + b.z1 - d) / 2, materials.plinth, group);
    else box(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, (b.x0 + b.x1 - w) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1 - d) / 2, materials.plinth, group);
  }
}

/**
 * The 3D model key map (B26): a method's `model3d` key to the builder that draws it. One entry per key, so a new method
 * is drawn by adding an entry, never by a branch on a method.
 */
export const METHOD_MODELS: Readonly<Record<string, MethodModel>> = Object.freeze({
  /** A plinth frame: its rails and bearers, or under a piece with a shaped back one block under each floor board (its boards
   * follow no slope). */
  'plinth-frame': context => {
    const group = new THREE.Group(), { design, box, materials } = context;
    if (!resolveShape(context.studioCtx, design).back) plinthBoards(context, group);
    else {
      const lift = plinthOf(design);
      for (const b of context.boards.filter(board => board.name === 'Base')) box(b.x1 - b.x0, lift, design.d - 6, (b.x0 + b.x1 - design.w) / 2, lift / 2, -1, materials.plinth, group);
    }
    return group;
  },
  /** Adjustable legs where Make sets them out, and the piece's own plinth board when it has one (a kitchen unit's is
   * its run's, drawn by the run). */
  legs: context => {
    const group = new THREE.Group(), { design, boards, materials } = context;
    plinthBoards(context, group);
    for (const leg of pieceMethodFittings({ studioCtx: context.studioCtx, design, boards }).filter(f => f.kind === 'leg')) {
      const at = new THREE.Vector3(leg.at[0] - design.w / 2, leg.at[1], leg.at[2] - design.d / 2);
      group.add(cabinetLegMesh(at, plinthOf(design), LEG_ROD, materials.hardware));
    }
    return group;
  },
  /** Legs in sight where Make sets them out, and the plain legs that help under the middle, dark in the shadow. */
  'furniture-legs': context => {
    const group = new THREE.Group(), { design, boards, materials } = context, plain = { leg: materials.hardware, plate: materials.hardware, glide: materials.hardware, helper: materials.hardware }, legs = materials.legs ?? plain;
    for (const f of pieceMethodFittings({ studioCtx: context.studioCtx, design, boards })) {
      const at = new THREE.Vector3(f.at[0] - design.w / 2, f.at[1], f.at[2] - design.d / 2);
      if (!f.leg) { group.add(cabinetLegMesh(at, plinthOf(design), LEG_ROD, legs.helper)); continue; }
      const leg = furnitureLegModel(f.leg, legs);
      leg.position.copy(at); group.add(leg);
    }
    return group;
  },
  /** A square corner: the frame's own top, side and base; nothing more to draw. */
  'square-corner': () => null,
  /** A formed corner (kerfed or laminated): the frame draws the formed board from its outline (cabinet-frame.ts), so the
   * method adds nothing; its slots and layers are the workshop's, in Make and its files. */
  'formed-corner': () => null,
  /** A carcass method (the top over the sides, rails under a worktop, the sides through): the frame draws its top, rails
   * and sides from the boards as the method sets them out (`cabinetBoards`), so the method adds nothing. */
  'carcass-boards': () => null,
  /** A joint method: its connectors are inside the joints, drawn by Make's own 3D (presentation/make), not the editor's. */
  'joint-connectors': () => null,
  /** A back method: the frame draws the back where the method stands it (`backFaceOf`, back-values.ts). */
  'back-board': () => null,
});

/** The 3D models of a piece's construction methods, under the studio's items. `resources`: what legs in sight get their wood
 * and paint from; without it they are drawn in the hardware's metal. */
export function createMethodModels({ studioCtx, resources }: { readonly studioCtx: StudioContext; readonly resources?: LegResources }) {
  requireStudioCtx(studioCtx, 'createMethodModels');
  const withLegs = resources && createLegMaterials({ studioCtx, resources });

  /** Draws each of the piece's methods through its model key into `group`, leaving out a family whose part the piece does
   * not build (`MethodFamily.builds`). Nothing when the piece has no method; a key with no builder draws nothing (the method
   * walk refuses one). */
  function renderPieceMethods(
    design: EditorDesign, group: Pick<THREE.Group, 'add'>,
    builders: MethodBuilders, models: Readonly<Record<string, MethodModel>> = METHOD_MODELS, registry: MethodRegistry = METHODS,
  ) {
    const built = builtMethods(design, registry);
    if (!built.length) return;
    const boards = builders.boards ?? cabinetBoards(studioCtx, design), materials = withLegs?.(design, builders.materials) ?? builders.materials;
    for (const method of built) {
      const model = Object.hasOwn(models, method.model3d) ? models[method.model3d]!({ studioCtx, ...builders, materials, design, method, boards }) : null;
      if (model) group.add(model);
    }
  }
  return { renderPieceMethods };
}
