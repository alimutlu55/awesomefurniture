import { addFurnitureSet, roomPlan, setPlan } from '../../application/commands/ready-made-commands';
import { buildStarterDesign } from '../../application/projects/build-starter-design';
import type { SpecOffer } from '../../application/spec/build-from-spec';
import type { EditorScene } from '../../application/projects/editor-scene';
import type { ProjectDocument } from '../../domain/project/project';
import type { FeaturesPort } from '../../domain/features/feature-on';
import type { ReadyMadeCards } from './furniture-catalog';
import { readyPlanArt } from './ready-made-art';
import { roomIsPlanned, setIsPlanned } from '../../domain/sets/set-requirements';
import { buildInBackground } from '../experience/spec-worker-client';

interface ReadyMadePorts {
  readonly offer: SpecOffer;
  readonly features: FeaturesPort;
  readonly scene: () => EditorScene;
  /** Puts a whole design in the editor as one undo step (editor-runtime.ts replaceDesign). */
  readonly replace: (project: ProjectDocument) => void;
  readonly toast: (message: string) => void;
  /** Runs `fn` after the toast has painted: a set with wardrobes is planned by Auto design, which takes a moment. */
  readonly later: (fn: () => void | Promise<void>) => void;
}

/**
 * Add furniture's ready-made cards (furniture-catalog.ts): the sets and rooms the business offers, with their features on
 * (`furniture-sets`; `room-templates`, which needs a room). A set is added to the design along the first wall it fits; a
 * room opens in place of the design. Either is one undo step, and the toast says so.
 */
export function createReadyMade({ offer, features, scene, replace, toast, later }: ReadyMadePorts): ReadyMadeCards | undefined {
  if (!features.on('furniture-sets')) return undefined;
  // Where Auto design is off, a set or room it would plan is not offered (`setIsPlanned`).
  const autoDesign = features.on('auto-design'), setOf = (id: string) => offer.furnitureSets.find(entry => entry.id === id)?.item;
  const sets = offer.furnitureSets.filter(({ item }) => autoDesign || !setIsPlanned(item));
  const rooms = features.on('room-templates') ? offer.roomTemplates.filter(({ item }) => autoDesign || !roomIsPlanned(item.spec, setOf)) : [];
  const pictures = new Map<string, string>();
  const art = (kind: 'set' | 'room', id: string) => {
    const key = kind + ':' + id;
    if (!pictures.has(key)) {
      const plan = kind === 'set' ? setPlan(id, offer) : roomPlan(id, offer);
      pictures.set(key, plan ? readyPlanArt(plan) : '');
    }
    return pictures.get(key)!;
  };
  return {
    sets: sets.map(({ id, label, item }) => ({ id, label, description: item.description, category: item.category, rooms: item.rooms })),
    rooms: rooms.map(({ id, label, item }) => ({ id, label, description: item.description, room: item.room })),
    art,
    addSet(id) {
      const label = sets.find(entry => entry.id === id)?.label ?? 'The furniture';
      toast(`Setting out ${label.toLowerCase()}…`);
      later(async () => {
        // Built in the worker: Auto design planning the set's wardrobes never holds the page.
        const added = await addFurnitureSet(scene(), id, offer, (spec, onto) => buildInBackground(spec, offer, onto, 'ready-made'));
        if (!added.ok) { toast(added.message); return; }
        replace(added.project);
        const covering = added.covers ? ` It covers the ${added.covers} there: every wall it fits on has one.` : '';
        toast(`${label} added${added.wall ? ' along wall ' + added.wall : ''}.${covering} Undo takes it out.`);
      });
    },
    openRoom(id) {
      const label = rooms.find(entry => entry.id === id)?.label ?? 'The room';
      toast(`Setting out ${label.toLowerCase()}…`);
      later(() => {
        const project = buildStarterDesign({ kind: 'room', room: id }, 'ready-made-room', offer);
        if (!project) { toast(`${label} could not be set out here.`); return; }
        replace(project);
        toast(`${label} opened in place of your design. Undo goes back to it.`);
      });
    },
  };
}
