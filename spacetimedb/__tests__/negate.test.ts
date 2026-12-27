import { describe, it, expect } from 'vitest';
import { negatableActions, type LoggedAction } from '../src/negate';
import { planUndo, type Board, type RowChange, type UndoStep } from '../src/undoJournal';

type Row = Record<string, any>;
const ME = 1n;
const OPP = 2n;

// ------------------------------------------------------------------ the list

let nextId = 1n;
const log = (...entries: [string, Row?][]): LoggedAction[] =>
  entries.map(([actionType, payload]) => ({ id: nextId++, actionType, payload: JSON.stringify(payload ?? {}) }));
const RAIDERS = { id: '7', name: 'Philistine Raiders' };
const raidersBlock: [string, Row] = ['ENTER_BATTLE', { cardInstanceId: '7', cardName: 'Philistine Raiders' }];
const types = (actions: LoggedAction[], battleOpen: boolean, card = RAIDERS) =>
  negatableActions(actions, card, battleOpen).map((a) => a.actionType);

describe('what a negate can put back', () => {
  it('lists what was done since the card entered battle', () => {
    const actions = log(['ENTER_BATTLE', { cardInstanceId: '3' }], ['DRAW'], raidersBlock, ['DRAW_MULTIPLE'], ['PASS_INITIATIVE']);
    expect(types(actions, true)).toEqual(['DRAW_MULTIPLE']);
  });

  it('leaves out anything from an earlier phase', () => {
    // Storehouse takes a card from Reserve, the phase changes, then it is negated.
    const storehouse = { id: '9', name: 'Storehouse' };
    const actions = log(
      ['MOVE_CARD', { cardInstanceId: '9', from: 'hand', to: 'territory' }],
      ['MOVE_CARD', { cardInstanceId: '4', from: 'reserve', to: 'hand' }],
    );
    expect(types(actions, false, storehouse)).toEqual(['MOVE_CARD']);
    expect(types([...actions, ...log(['SET_PHASE', { phase: 'battle' }])], true, storehouse)).toEqual([]);
  });

  it('leaves out a battle that is over', () => {
    const actions = log(raidersBlock, ['DRAW_MULTIPLE'], ['BATTLE_END']);
    expect(types(actions, false)).toEqual([]);
    // Nor does the next battle of the same phase reach back into it.
    expect(types([...actions, ...log(['ENTER_BATTLE', { cardInstanceId: '3' }])], true)).toEqual([]);
  });

  it('counts one battle as one phase, whenever the phase button is pressed', () => {
    expect(types(log(['ENTER_BATTLE', { cardInstanceId: '3' }], raidersBlock, ['DRAW_MULTIPLE'], ['SET_PHASE', { phase: 'battle' }]), true)).toEqual(['DRAW_MULTIPLE']);
  });

  it('hides what Undo or a negate took back, until the negate is undone', () => {
    const actions = log(raidersBlock, ['DRAW_MULTIPLE']);
    const draw = actions[1].id.toString();
    expect(types([...actions, ...log(['UNDO', { actionIds: [draw] }])], true)).toEqual([]);
    const negated = [...actions, ...log(['NEGATE', { actionIds: [draw] }])];
    expect(types(negated, true)).toEqual([]);
    expect(types([...negated, ...log(['UNDO', { actionIds: [negated[2].id.toString()] }])], true)).toEqual(['DRAW_MULTIPLE']);
  });

  it('lists a Hero taken from the other Territory, and a rescue', () => {
    const actions = log(raidersBlock, ['MOVE_CARD', { cardInstanceId: '3', from: 'territory', to: 'territory', targetOwnerId: '1' }], ['RESCUE_LOST_SOUL']);
    expect(types(actions, true)).toEqual(['MOVE_CARD', 'RESCUE_LOST_SOUL']);
  });

  it('is not cut short by a phase change that was undone', () => {
    const actions = log(['DRAW'], ['SET_PHASE', { phase: 'discard' }]);
    expect(types([...actions, ...log(['UNDO', { actionIds: [actions[1].id.toString()] }])], false)).toEqual(['DRAW']);
  });
});

// --------------------------------------------------------------- putting back

const card = (id: bigint, ownerId: bigint, zone: string, zoneIndex: number, over: Row = {}): Row => ({
  id, ownerId, zone, zoneIndex: BigInt(zoneIndex), posX: '', posY: '', cardType: 'EE', isFlipped: false, notes: '', equippedToInstanceId: 0n, ...over,
});
const board = (cards: Row[], battleState = 'active'): Board => ({
  cards, counters: [], players: [], game: { id: 9n, currentPhase: 'battle', battleState, battleAttackerSeat: '0', lastBattlePlayBySeat: '' },
});
/** `c` as it is now, having come from `from`. */
const moved = (c: Row, from: Row): RowChange => ({
  id: c.id.toString(), b: from, a: Object.fromEntries(Object.keys(from).map((f) => [f, c[f]])), zone: c.zone, ownerId: c.ownerId,
});
const step = (cards: RowChange[], over: Partial<UndoStep> = {}): UndoStep => ({
  change: { cards, counters: [], players: [], game: null, requests: [] }, shuffledSince: false, ...over,
});
function negate(b: Board, steps: UndoStep[], cardId = 7n) {
  const plan = planUndo(b, steps, { cardId: cardId.toString() });
  if (!plan.ok) return plan;
  const now = new Map(b.cards.map((c) => [c.id, c]));
  for (const c of plan.cards.update) now.set(c.id, c);
  return { ...plan, at: (id: bigint) => now.get(id)! };
}

describe('putting back what a negated card did', () => {
  it('returns a drawn card to the deck and leaves the one already played', () => {
    // Raiders draw Taking the Ark and King Achish; Taking the Ark is then played.
    const ark = card(1n, OPP, 'battle', 0);
    const achish = card(2n, OPP, 'hand', 0);
    const drawn = step([
      { id: '1', b: { zone: 'deck', zoneIndex: 0n }, a: { zone: 'hand', zoneIndex: 0n }, zone: 'hand', ownerId: OPP },
      moved(achish, { zone: 'deck', zoneIndex: 1n }),
    ]);
    const result = negate(board([ark, achish, card(3n, OPP, 'deck', 2)]), [drawn]);
    if (!('at' in result)) throw new Error(result.reason);
    expect([result.at(1n).zone, result.at(2n).zone, result.at(2n).zoneIndex]).toEqual(['battle', 'deck', 1n]);
    expect(result.stayed).toBe(1);
  });

  it('leaves a drawn Lost Soul in play', () => {
    const soul = card(1n, OPP, 'land-of-bondage', 0);
    const other = card(2n, OPP, 'hand', 0);
    const result = negate(board([soul, other]), [step([moved(soul, { zone: 'deck', zoneIndex: 0n }), moved(other, { zone: 'deck', zoneIndex: 1n })])]);
    if (!('at' in result)) throw new Error(result.reason);
    expect([result.at(1n).zone, result.at(2n).zone]).toEqual(['land-of-bondage', 'deck']);
  });

  it('sends a banded character to Territory with its weapon, not back to hand', () => {
    const achish = card(2n, OPP, 'battle', 1, { cardType: 'Evil Character' });
    const spear = card(3n, OPP, 'battle', 2, { equippedToInstanceId: 2n });
    const result = negate(board([achish, spear, card(4n, OPP, 'territory', 0, { posX: '0.1', posY: '0.1' })]), [step([moved(achish, { zone: 'hand', zoneIndex: 0n })])]);
    if (!('at' in result)) throw new Error(result.reason);
    expect([result.at(2n).zone, result.at(3n).zone, result.at(3n).equippedToInstanceId]).toEqual(['territory', 'territory', 2n]);
    expect(result.at(2n).posX).not.toBe('');
  });

  it('does not count a weapon that went home with its character as left behind', () => {
    const hero = card(1n, OPP, 'battle', 0, { cardType: 'Hero' });
    const sword = card(2n, OPP, 'battle', 1, { equippedToInstanceId: 1n });
    const result = negate(board([hero, sword]), [step([moved(hero, { zone: 'territory', zoneIndex: 0n }), moved(sword, { zone: 'territory', zoneIndex: 1n })])]);
    if (!('at' in result)) throw new Error(result.reason);
    expect([result.at(1n).zone, result.at(2n).zone, result.at(2n).equippedToInstanceId, result.stayed]).toEqual(['territory', 'territory', 1n, 0]);
  });

  it('gives back a Hero taken from the other Territory, with its weapon', () => {
    const hero = card(1n, OPP, 'territory', 3, { cardType: 'Hero' });
    const sword = card(2n, OPP, 'territory', 4, { equippedToInstanceId: 1n });
    const take = step([moved(hero, { ownerId: ME, zoneIndex: 0n }), moved(sword, { ownerId: ME, zoneIndex: 1n })]);
    const result = negate(board([hero, sword]), [take]);
    if (!('at' in result)) throw new Error(result.reason);
    expect([result.at(1n).ownerId, result.at(2n).ownerId, result.at(2n).equippedToInstanceId]).toEqual([ME, ME, 1n]);
  });

  it('sends an exchanged character back where it came from', () => {
    const abishai = card(7n, ME, 'reserve', 0, { cardType: 'Hero' });
    const david = card(2n, ME, 'battle', 0, { cardType: 'Hero' });
    const result = negate(board([abishai, david]), [
      step([moved(david, { zone: 'reserve', zoneIndex: 0n })], { groupId: 5n }),
      step([moved(abishai, { zone: 'battle', zoneIndex: 0n })], { groupId: 5n }),
    ]);
    if (!('at' in result)) throw new Error(result.reason);
    expect([result.at(7n).zone, result.at(2n).zone]).toEqual(['battle', 'reserve']);
  });

  it('brings back a card that discarded itself, and the Hero it discarded', () => {
    // King Achish carries Goliath's Spear, which is discarded to discard Miriam.
    const spear = card(7n, OPP, 'discard', 0);
    const miriam = card(2n, ME, 'discard', 0, { cardType: 'Hero' });
    const achish = card(3n, OPP, 'battle', 0, { cardType: 'Evil Character' });
    const result = negate(board([spear, miriam, achish]), [
      step([moved(miriam, { zone: 'battle', zoneIndex: 1n })]),
      step([moved(spear, { zone: 'battle', zoneIndex: 2n, equippedToInstanceId: 3n })]),
    ]);
    if (!('at' in result)) throw new Error(result.reason);
    expect([result.at(7n).zone, result.at(7n).equippedToInstanceId, result.at(2n).zone]).toEqual(['battle', 3n, 'battle']);
  });

  it('never takes the negated card itself out of play', () => {
    const raiders = card(7n, OPP, 'battle', 0, { cardType: 'Evil Character' });
    expect(negate(board([raiders]), [step([moved(raiders, { zone: 'hand', zoneIndex: 0n })])]).ok).toBe(false);
  });

  it('shuffles a deck again when a searched card returns to it', () => {
    const found = card(1n, OPP, 'hand', 0);
    const result = negate(board([found, card(2n, OPP, 'deck', 0)]), [step([moved(found, { zone: 'deck', zoneIndex: 4n })], { shuffledSince: true })]);
    expect(result.ok && result.reshuffle).toEqual([{ ownerId: OPP, zone: 'deck' }]);
  });

  it('leaves the phase and the battle alone', () => {
    const hero = card(1n, ME, 'hand', 0);
    const s = step([moved(hero, { zone: 'deck', zoneIndex: 0n })]);
    s.change.game = { b: { battleState: '' }, a: { battleState: 'active' } };
    const result = negate(board([hero]), [s]);
    expect(result.ok && result.game).toBe(null);
  });
});
