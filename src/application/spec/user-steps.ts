import { HOME_USER, PIECE_USERS, type PieceUserDef, type PieceUserKey, pieceUserDef } from '../../domain/ergonomics/piece-users';
import { takesUser } from '../commands/piece-user-commands';
import type { SpecStepDef } from './spec-step-types';

const WHO = [HOME_USER, ...PIECE_USERS.map(user => user.key)];
const asked = PIECE_USERS.flatMap((user: PieceUserDef) => user.height ? [{ ...user.height, who: user.label.toLowerCase() }] : []);

/** Who uses a piece (ergonomics/piece-users.ts), as Size's "Used by" row says it. `usedBy` on a new wardrobe or storage
 * piece says it before the piece is made, so a child's desk starts at the child's height. */
export const USER_STEPS: readonly SpecStepDef[] = [
  { key: 'used-by', sets: true, room: true, does: `Says who uses the piece: \`${HOME_USER}\` the person the home is for, ${PIECE_USERS.map(user => `\`${user.key}\` ${user.label.toLowerCase()}`).join(', ')}. `
      + 'Its reach, its comfort notes and what Auto design plans in it follow them; its size stays: working-height or resize changes it. `usedBy` on a new piece starts it at their height.',
    fields: { who: { is: 'choice', what: 'Who uses it', of: () => WHO, names: WHO },
      height: { is: 'number', what: `How tall ${asked.map(user => `${user.who} is, in cm; left out, ${user.start}`).join('; ')}`, min: Math.min(...asked.map(user => user.least)), max: Math.max(...asked.map(user => user.most)), optional: true } },
    tools: ['piece:resize', 'all:all-user'],
    offeredOn: design => takesUser({ state: design }), applies: design => takesUser({ state: design }) || 'A kitchen is made for the whole home: give "personHeight".',
    fits: () => true, sample: () => { const first = PIECE_USERS.find(user => pieceUserDef(user.key).height); return first ? { who: first.key, height: pieceUserDef(first.key).height!.start } : { who: HOME_USER }; },
    run: ({ piece, value: { who, height } }) => {
      const { cabinet, commands } = piece!;
      commands.setPieceUser(who === HOME_USER ? null : { key: who as PieceUserKey, height: height === undefined ? undefined : Number(height) }, [cabinet.id]);
    } },
];
