import { pickerPreview } from '../../room/presentation/picker-preview';
import { ROOM_PARTS, roomPartArt, studioChoices } from '../../room/presentation/studio-art';
import { isWallUtility, OPENING_KINDS } from '../../design/domain/studio/wall-utilities';
import { STUDIO_DEFAULTS, type OpeningKind } from '../../design/domain/studio/studio';
import { CEILING_SHAPES } from '../../room/domain/studio-ceiling';
import { ceilingArt } from '../../room/presentation/studio-ceiling-panel';
import { FIXTURES } from '../../design/domain/studio/fixtures/fixture-kinds';
import { fixtureCardArt } from './fixture-art';
import { FURNISHINGS } from '../../design/domain/studio/furnishings/furnishing-kinds';
import { furnishingCardArt } from './furnishing-art';
import { esc, measureNumber, unitSuffix } from '../../kit/presentation/editor-format.js';
import type { ProductGroup } from '../../kit/presentation/product-page';
import type { RoomSelection } from '../../editing/application/room-selection';

interface StudioPanelPorts {
  readonly dom: ReturnType<typeof import('../../kit/presentation/editor-dom.js').createEditorDom>;
  readonly model: Pick<import('../../editing/application/projects/editor-model.js').EditorModel, 'scene'>;
  readonly sceneCommands: Readonly<Pick<ReturnType<typeof import('../application/commands/studio-commands').createStudioCommands>, 'addStudioRoom' | 'addStudioWall'>>;
  readonly getSelection: () => RoomSelection;
  readonly callbacks: {
    /** A built-in room was placed (or removed): show it whole. */
    placed(): void;
    chooseCeiling(shape: string): void;
    /** A door, a window or a utility was chosen: it goes on the selected wall, else on the one selected next. */
    chooseOpening(kind: OpeningKind): void;
    /** A toilet, a basin or another fixture was chosen: add it to the wall in view (or the selected one). */
    chooseFixture(kind: string): void;
    /** A bed, a rug or other furnishing was chosen: add it where its kind goes in the room. */
    chooseFurnishing(kind: string): void;
    /** A wall was added: select it for editing. */
    added(selection: RoomSelection): void;
  };
}

type RoomShape = ReturnType<typeof studioChoices>[number];
/** Something a person puts in a room, and the category of the phone's sheet it is in. */
interface RoomProduct {
  readonly category: 'rooms' | 'room' | 'openings' | 'utilities' | 'ceilings' | 'fixtures' | 'furnishings';
  /** What its press adds, as `bind` reads it. */
  readonly attributes: string;
  readonly name: string;
  readonly description: string;
  /** Its size, or what its name does not say. */
  readonly note?: string | undefined;
  /** What the search finds it by too. */
  readonly words?: string | undefined;
  readonly art: string;
  /** Why it cannot be added now. */
  readonly blocked?: string | undefined;
}

/** The group of whole rooms: the last one, and the first while there is no room yet. */
const ROOMS = 'rooms';
/** The groups of the Room page, in the order they stand, and which of them go on a chosen wall. */
const ROOM_GROUPS: readonly { readonly id: string; readonly label: string; readonly holds: readonly RoomProduct['category'][]; readonly onWall: readonly RoomProduct['category'][] }[] = [
  { id: 'openings', label: 'Doors and windows', holds: ['openings'], onWall: ['openings'] },
  { id: 'walls', label: 'Walls and ceiling', holds: ['room', 'ceilings'], onWall: ['ceilings'] },
  { id: 'utilities', label: 'Pipes and power', holds: ['utilities'], onWall: ['utilities'] },
  { id: 'fixtures', label: 'Bathroom', holds: ['fixtures'], onWall: ['fixtures'] },
  { id: 'furnishings', label: 'Furnishings', holds: ['furnishings'], onWall: [] },
  { id: ROOMS, label: 'Add room', holds: ['rooms'], onWall: [] },
];

const sizeNote = (width: number, other: number) => `${measureNumber(width)} × ${measureNumber(other)}${unitSuffix()}`;
/** How large a kind is that there is only one of. */
const kindNote = (types: readonly { readonly size: { readonly width: number; readonly depth: number } }[]) =>
  types.length > 1 ? undefined : sizeNote(types[0]!.size.width, types[0]!.size.depth);

/** What can be added to the room: its walls and whole plans, and what goes on, under and between them. */
export function createStudioPanel({ dom, model, sceneCommands, getSelection, callbacks }: StudioPanelPorts) {
  let choices: readonly RoomShape[] | undefined;
  const active = () => model.scene.studio?.template ?? 'none';
  const room = () => !!model.scene.studio;

  /** The parts of a room: its walls, and what goes in them. */
  const parts = (): RoomProduct[] => ROOM_PARTS.map(({ kind, name, description, ...part }) => ({
    category: isWallUtility(kind) ? 'utilities' : kind === 'wall' ? 'room' : 'openings', attributes: `data-add-room="${kind}"`, name, description, words: 'words' in part ? part.words : undefined,
    note: kind === 'door' || kind === 'window' ? sizeNote(STUDIO_DEFAULTS[kind].width, STUDIO_DEFAULTS[kind].height) : undefined, art: pickerPreview(kind, () => roomPartArt(kind)),
    blocked: kind !== 'wall' && !room() ? 'Add a room first' : undefined,
  }));
  /** What stands under its ceiling, on its walls and on its floor. */
  const pieces = (): RoomProduct[] => [
    ...CEILING_SHAPES.map((shape): RoomProduct => ({ category: 'ceilings', attributes: `data-add-ceiling="${shape.id}"`, name: shape.name, description: shape.description, note: 'note' in shape ? shape.note : undefined, art: pickerPreview(shape.id, () => ceilingArt(shape)) })),
    ...FIXTURES.map(({ key, name, description, types }): RoomProduct => ({ category: 'fixtures', attributes: `data-add-fixture="${key}"`, name, description, note: kindNote(types), art: pickerPreview(key, () => fixtureCardArt(key)) })),
    ...FURNISHINGS.map(({ key, name, description, types }): RoomProduct => ({ category: 'furnishings', attributes: `data-add-furnishing="${key}"`, name, description, note: kindNote(types), art: pickerPreview(key, () => furnishingCardArt(key)) })),
  ];
  /** The shapes a room can have, each with its picture. */
  const rooms = () => choices ??= studioChoices('product-art studio-plan-art').map(({ art, ...shape }) => ({ ...shape, art: pickerPreview('plan-' + shape.id, () => art) }));
  const wholeRooms = (): RoomProduct[] => rooms().map(({ id, name, description, art }) => ({ category: 'rooms', attributes: `data-studio="${id}"`, name, description, words: description, art }));

  const button = ({ attributes, name, description, art, blocked }: RoomProduct, extra = '') =>
    `<button type="button" class="room-product${blocked ? ' no' : ''}" ${attributes}${blocked ? ' aria-disabled="true"' : ''}${extra} title="${esc(blocked ?? description)}">${art}<span>${esc(name)}</span></button>`;
  /** Buttons for both layouts: parts first, then rooms. `extra` adds the phone catalogue's attributes. */
  function buttons(listed: readonly RoomProduct[], extra: (category: RoomProduct['category']) => string) {
    const inside = listed.map(part => button(part, extra(part.category)));
    const whole = rooms().map(({ id, name, description, art }) => `<button type="button" class="room-product room-choice" data-studio="${id}" aria-pressed="false"${extra('room')}`
      + ` title="${esc('Add ' + name + (room() ? ' beside your rooms' : ' room') + ' · ' + description)}">${art}<span>${esc(name + ' room')}</span></button>`);
    // Without a room, show room plans before individual parts.
    return (room() ? [...inside, ...whole] : [...whole, ...inside]).join('');
  }

  function render() {
    dom.$('#padd-room').innerHTML = buttons(parts().filter(part => part.category === 'room'), () => '');
    const chosen = rooms().find(c => c.id === active());
    dom.$('#studio-caption').textContent = active() === 'custom' ? 'Your own room · select a wall to change it'
      : chosen ? chosen.name + ': ' + chosen.description : 'Add a room, or walls one by one, around your wardrobes.';
  }
  /** The shared catalogue filters walls, wall attachments and ceiling shapes into their own pickers. */
  const products = () => {
    const hidden = (category: RoomProduct['category']) => ` data-product-category="${category}" hidden`;
    return buttons(parts(), hidden) + pieces().map(piece => button(piece, hidden(piece.category))).join('');
  };
  /** What can be added, group by group, for the page beside the room; with a wall chosen, what goes on it. */
  function groups(): ProductGroup[] {
    const all = [...parts(), ...pieces(), ...wholeRooms()], onWall = getSelection()?.kind === 'wall';
    const inOrder = room() ? ROOM_GROUPS : [...ROOM_GROUPS].sort((a, b) => Number(b.id === ROOMS) - Number(a.id === ROOMS));
    return inOrder.map(({ id, label, holds, ...of }) => ({ id, label, products: all.filter(({ category }) => (onWall ? of.onWall : holds).includes(category))
      .map(({ attributes, name, note, words, art, blocked }) => ({ attributes, name, words, note: blocked ?? note, art, off: !!blocked })) })).filter(group => group.products.length);
  }

  function bind(listen: (target: EventTarget, type: string, handler: (e: Event) => void) => void) {
    listen(dom.$('#pop2'), 'click', e => {
      const button = (e.target as Element).closest<HTMLElement>('[data-studio],[data-add-room],[data-add-ceiling],[data-add-fixture],[data-add-furnishing]');
      if (!button) return;
      if (button.dataset.addCeiling) { callbacks.chooseCeiling(button.dataset.addCeiling); return; }
      if (button.dataset.addFixture) { callbacks.chooseFixture(button.dataset.addFixture); return; }
      if (button.dataset.addFurnishing) { callbacks.chooseFurnishing(button.dataset.addFurnishing); return; }
      const studio = button.dataset.studio, part = button.dataset.addRoom;
      if (studio) {
        if (sceneCommands.addStudioRoom(studio as never)) callbacks.placed();
        return;
      }
      const sel = getSelection();
      const wall = sel?.kind === 'wall' ? sel.id : sel?.kind === 'opening' ? model.scene.studio?.openings.find(o => o.id === sel.id)?.wall : undefined;
      if (part === 'wall') {
        const id = sceneCommands.addStudioWall(wall);
        if (id) callbacks.added({ kind: 'wall', id });
      } else if (part && (OPENING_KINDS as readonly string[]).includes(part)) {
        callbacks.chooseOpening(part as OpeningKind);
      }
    });
  }

  return { render, products, groups, bind };
}
