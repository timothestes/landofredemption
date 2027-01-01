import { describe, expect, it, vi } from 'vitest';
import type { GameCard } from '@/app/shared/types/gameCard';
import type { TargetingRequest } from '@/app/shared/types/gameActions';
import { abilityLabel, CARD_ABILITIES } from '@/lib/cards/cardAbilities';
import { findCard } from '@/lib/cards/lookup';
import { exchangeFilter, isExchange, startExchange, type PileExchange } from '../exchangeAbility';

let next = 1;
function card(name: string, zone: GameCard['zone'], ownerId: GameCard['ownerId'] = 'player1'): GameCard {
  const c = findCard(name);
  if (!c) throw new Error(`no card: ${name}`);
  return {
    instanceId: String(next++), cardName: c.name, type: c.type, brigade: c.brigade, alignment: c.alignment,
    identifier: c.identifier, reference: c.reference, specialAbility: c.specialAbility, zone, ownerId, isFlipped: false,
  } as GameCard;
}
const exchanges = (name: string) => CARD_ABILITIES[name].filter(isExchange);

function run(name: string, index: number, source: GameCard, others: GameCard[]) {
  const asked: TargetingRequest[] = [];
  const table = { cards: [source, ...others], beginTargeting: (r: TargetingRequest) => { asked.push(r); }, openPile: vi.fn(), swap: vi.fn(), say: vi.fn() };
  startExchange(exchanges(name)[index], source.instanceId, table);
  return { ...table, asked };
}

describe('exchange abilities', () => {
  it('reads what is given up, and from where the other card comes', () => {
    expect(exchanges('Merchants of the Earth (RoJ)').map(abilityLabel)).toEqual([
      'Exchange an evil card from hand with an evil N.T. Enhancement from discard pile…']);
    expect(exchanges('Abishai [K]').map(abilityLabel)).toEqual([
      'Exchange this card with a I Samuel Hero from Reserve…', 'Exchange this card with a I Samuel Hero from discard pile…']);
    expect(exchanges('Barak (CoW)').map(abilityLabel)).toEqual(['Exchange this card with Jael in territory…']);
    expect(exchanges('King Osnappar [RR2]').map(abilityLabel)).toEqual(["Exchange your Lost Soul with opponent's Lost Soul…"]);
    expect(exchanges('Complainers [RR2]').map(abilityLabel)).toEqual([
      "Exchange a Hero in battle with opponent's Hero from their discard pile…", "Exchange a Hero in battle with opponent's Hero in territory…"]);
  });

  it('a card from hand is clicked first, then the pile opens', () => {
    const merchants = card('Merchants of the Earth (RoJ)', 'battle');
    const evil = card('Wizard (PC)', 'hand'), good = card('Miriam', 'hand'), theirs = card('Wizard (PC)', 'hand', 'player2');
    const t = run('Merchants of the Earth (RoJ)', 0, merchants, [evil, good, theirs]);
    expect(t.asked).toHaveLength(1);
    expect([evil, good, theirs, merchants].map(t.asked[0].isEligible)).toEqual([true, false, false, false]);
    t.asked[0].onSelect(evil.instanceId);
    expect(t.openPile).toHaveBeenCalledWith(expect.objectContaining({ type: 'exchange_with_discard' }), evil);
  });

  it('the only Jael in your territory is taken without asking; one of theirs, or in battle, is not', () => {
    const barak = card('Barak (CoW)', 'battle'), jael = card('Jael', 'territory');
    expect(run('Barak (CoW)', 0, barak, [jael]).swap).toHaveBeenCalledWith(barak, jael);
    const none = run('Barak (CoW)', 0, barak, [card('Jael', 'territory', 'player2'), card('Jael', 'battle')]);
    expect(none.swap).not.toHaveBeenCalled();
    expect(none.say).toHaveBeenCalledWith('Nothing to exchange: no Jael in territory');
  });

  it("an opponent's card cannot exchange itself", () => {
    const t = run('Barak (CoW)', 0, card('Barak (CoW)', 'battle', 'player2'), [card('Jael', 'territory')]);
    expect(t.swap).not.toHaveBeenCalled();
  });

  it('two Lost Souls: yours, then theirs', () => {
    const osnappar = card('King Osnappar [RR2]', 'battle');
    const soul = 'Lost Soul "Dread" [Exodus 15:16 - K]';
    const [a, b] = [card(soul, 'land-of-bondage'), card(soul, 'land-of-bondage')];
    const [c, d] = [card(soul, 'land-of-bondage', 'player2'), card(soul, 'land-of-bondage', 'player2')];
    const t = run('King Osnappar [RR2]', 0, osnappar, [a, b, c, d]);
    expect([a, b, c, d].map(t.asked[0].isEligible)).toEqual([true, true, false, false]);
    t.asked[0].onSelect(b.instanceId);
    expect([a, b, c, d].map(t.asked[1].isEligible)).toEqual([false, false, true, true]);
    t.asked[1].onSelect(c.instanceId);
    expect(t.swap).toHaveBeenCalledWith(b, c);
  });

  it('"of matching brigade" goes by the card given up', () => {
    const galileans = exchanges('Lost Soul "Galileans" [Luke 13:2]')[0] as PileExchange;
    const gray = { ...card('Wizard (PC)', 'hand'), brigade: 'Gray', reference: 'Acts 8:9' };
    const { matches } = exchangeFilter(galileans, gray);
    expect(matches({ ...gray, brigade: 'Gray/Black' })).toBe(true);
    expect(matches({ ...gray, brigade: 'Black' })).toBe(false);
  });

  it('a meek Hero has no ability, or a meek side', () => {
    const { matches } = exchangeFilter(exchanges('Humble Seeker')[0] as PileExchange, undefined);
    expect(matches(card('Salmon, the Cloaked / Salmon, the Peaceful (LoC)', 'deck'))).toBe(true);
    expect(matches(card('Miriam', 'deck'))).toBe(false);
  });
});
