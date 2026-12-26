import { defineCollection } from '../../../catalogue/domain/collection-registry';
import type { FieldDescriptor } from '../../../catalogue/domain/construction/field-descriptors';
import type { RoomKey } from '../../../design/domain/furniture/furniture-taxonomy';
import type { SpecSet } from '../../../spec/domain/design-spec';
import { ROOM_TEMPLATES, roomTemplate, type RoomTemplate } from './room-templates';

/**
 * A business's own room (B84 own items): a platform room's walls, doors and windows, paint, fixtures and loose furniture
 * (`basedOn`), under its own name and layout, with the sets it places, its own included (`sets`), else its base's
 * furniture as drawn. It is shown only where its room type and everything in it are offered (`readyMadeOffer`), and its
 * sets are laid out when it is opened.
 */
/** The walls a set may stand against, by number: 1 the back, then round the room, as the design spec numbers them. */
const WALLS = Array.from({ length: 12 }, (_, k) => k + 1);

const OWN_ROOM_FIELDS: readonly FieldDescriptor[] = [
  { kind: 'text', key: 'name', label: 'Name', maxLength: 60 },
  { kind: 'text', key: 'description', label: 'Description', maxLength: 160, optional: true, help: 'Absent: the description of the room it is based on.' },
  // The platform's rooms, read from the registry: a room field cannot point at its own collection (a resolution cycle).
  { kind: 'choice', key: 'basedOn', label: 'Based on', help: 'The platform room it starts from: its walls, doors and windows, paint, fixtures and loose furniture.',
    from: { options: ROOM_TEMPLATES.map(room => ({ value: room.id, label: room.name })) } },
  { kind: 'choice', key: 'room', label: 'Room type', optional: true, from: { collection: 'rooms' }, help: 'Absent: its base\'s.' },
  { kind: 'text', key: 'layout', label: 'Layout', maxLength: 40, optional: true, help: 'How its card names its layout beside the other rooms of its type (One wall, L-shaped...). Absent: its base\'s.' },
  { kind: 'list', key: 'sets', label: 'Sets', optional: true, help: 'The furniture sets it places, in order, in place of its base\'s furniture. Absent: its base\'s furniture, as drawn.', fields: [
    { kind: 'choice', key: 'set', label: 'Set', from: { collection: 'furniture-sets' } },
    { kind: 'choice', key: 'against', label: 'Wall', optional: true, help: 'The wall its first leg stands against. Absent: the open floor.',
      from: { options: WALLS.map(n => ({ value: String(n), label: n === 1 ? 'Wall 1, the back' : `Wall ${n}` })) } },
    { kind: 'number', key: 'from', label: 'From the wall\'s left end', unit: 'cm', min: 0, max: 2000, step: 1, optional: true },
    { kind: 'choice', key: 'fill', label: 'Length', optional: true, from: { options: [
      { value: 'wall', label: 'Runs to the wall\'s right end' }, { value: 'own', label: 'Its own length' }] } },
    { kind: 'choice', key: 'hand', label: 'Hand', optional: true, from: { options: [
      { value: 'drawn', label: 'As drawn' }, { value: 'mirrored', label: 'The other way round' }] } },
  ] },
];

/** A row of `sets` as the spec places a set. */
function placement(row: Readonly<Record<string, unknown>>): SpecSet {
  return { set: row['set'] as string, ...(typeof row['against'] === 'string' ? { against: Number(row['against']) } : {}),
    ...(typeof row['from'] === 'number' ? { from: row['from'] } : {}),
    ...(row['fill'] === 'wall' ? { fill: true } : {}), ...(row['hand'] === 'mirrored' ? { mirrored: true } : {}) };
}

/** A room without the furniture that is built in it. */
const emptyRoom = ({ kitchen, wardrobes, storage, sets, ...room }: RoomTemplate['spec']): RoomTemplate['spec'] => room;

function buildOwnRoom(values: Readonly<Record<string, unknown>>, id: string): RoomTemplate {
  const base = roomTemplate(values['basedOn'] as string)!, rows = values['sets'] as readonly Readonly<Record<string, unknown>>[] | undefined;
  return {
    id, name: values['name'] as string, description: (values['description'] as string | undefined) ?? base.description,
    room: (values['room'] as RoomKey | undefined) ?? base.room, layout: (values['layout'] as string | undefined) ?? base.layout,
    spec: rows ? { ...emptyRoom(base.spec), sets: rows.map(placement) } : base.spec,
  };
}

/** The ready-made rooms a business offers. One is shown only where its room type, and everything in it, is
 * offered too (`readyMadeOffer`). Renamable: a business names them its way. */
export const ROOM_TEMPLATES_COLLECTION = defineCollection<RoomTemplate, 'room-templates'>({
  key: 'room-templates', label: 'Ready-made rooms',
  items: () => ROOM_TEMPLATES,
  idOf: template => template.id, labelOf: template => template.name,
  renamable: true,
  ownItem: { fields: OWN_ROOM_FIELDS, build: buildOwnRoom },
});

declare module '../../../catalogue/domain/collection-items' {
  interface CollectionItems {
    'room-templates': RoomTemplate;
  }
}
