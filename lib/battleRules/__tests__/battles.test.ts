import { describe, expect, it } from 'vitest';
import { createBattle, isNegated, numbersOf, standing } from '../engine';
import { choose, labels, zoneOf } from './helpers';
import { runWorkedBattle, WORKED_BATTLES as B } from './workedBattles';

const byName = (s: ReturnType<typeof createBattle>, name: string) => s.cards.find((c) => c.name === name)!;
const RESCUE = { winner: 'attacker', rescued: true };
const HELD = { winner: 'defender', rescued: false };

describe('worked battles', () => {
  it(B.negatedAhead.title, () => {
    const s = runWorkedBattle(B.negatedAhead);
    // Not protected, so the lone Moses can underdeck him.
    expect(zoneOf(s, 'Pharaoh, Ramses II')).toBe('deck');
    expect(s.outcome).toEqual(RESCUE);
  });

  it(B.loneHero.title, () => {
    const start = createBattle(B.loneHero.attacker, B.loneHero.defender);
    const shuffled = choose(start, ...B.loneHero.choices.slice(0, 5));
    expect(zoneOf(shuffled, 'Goliath, Fear Bringer')).toBe('battle');
    expect(runWorkedBattle(B.loneHero).outcome).toEqual(RESCUE);
  });

  it(B.bandBreaksProtection.title, () => {
    expect(runWorkedBattle(B.bandBreaksProtection).outcome).toEqual(RESCUE);
  });

  it(B.negateWar.title, () => {
    const start = createBattle(B.negateWar.attacker, B.negateWar.defender);
    const war = choose(start, ...B.negateWar.choices.slice(0, 7));
    // Negating Philistine Chariots would not do: it has to be Quaking with Fear itself.
    expect(labels(war)).toEqual(['Play Food for the Priests to negate Quaking with Fear', 'Do not negate it']);
    expect(zoneOf(choose(war, 'Do not negate it'), 'Ordained Priests')).toBe('discard');
    expect(runWorkedBattle(B.negateWar).outcome).toEqual(RESCUE);
  });

  it(B.spear.title, () => {
    const s = choose(createBattle(B.spear.attacker, B.spear.defender), ...B.spear.choices.slice(0, 5));
    expect(zoneOf(s, 'Miriam')).toBe('battle');
    expect(zoneOf(s, "Goliath's Spear")).toBe('battle');
    expect(runWorkedBattle(B.spear).outcome).toEqual(HELD);
  });

  it(B.negatedBand.title, () => {
    const s = runWorkedBattle(B.negatedBand);
    // He came from hand but goes to territory, and keeps what his own ability took.
    expect(zoneOf(s, 'King Achish')).toBe('territory');
    expect(zoneOf(s, "Goliath's Spear")).toBe('hand');
    expect(s.outcome).toEqual(RESCUE);
  });

  it(B.oneOfTwo.title, () => {
    const s = choose(createBattle(B.oneOfTwo.attacker, B.oneOfTwo.defender), ...B.oneOfTwo.choices.slice(0, 5));
    // Burning Bush is in hand, but a Hero is left in battle, so there is no special initiative.
    expect(s.decision?.player).toBe(1);
    expect(zoneOf(s, 'Miriam')).toBe('discard');
  });

  it(B.overtaken.title, () => {
    const s = runWorkedBattle(B.overtaken);
    expect(zoneOf(s, 'King Achish')).toBe('deck');
    expect(s.outcome).toEqual(HELD);
  });

  it(B.negatedDraw.title, () => {
    const s = choose(createBattle(B.negatedDraw.attacker, B.negatedDraw.defender), ...B.negatedDraw.choices.slice(0, -1));
    expect(zoneOf(s, 'King Achish')).toBe('deck');
    expect(s.cards[s.decks[1][0]].name).toBe('King Achish');
    expect(zoneOf(s, 'Taking the Ark')).toBe('battle');
  });

  it(B.negateChain.title, () => {
    const start = createBattle(B.negateChain.attacker, B.negateChain.defender);
    const divined = choose(start, ...B.negateChain.choices.slice(0, 7));
    expect(zoneOf(divined, 'Egyptian Horsemen')).toBe('hand');
    const bush = choose(divined, 'Play Burning Bush');
    expect(bush.decks[1]).toEqual(start.decks[1]);
    const ruthless = choose(bush, 'Play Ruthless');
    expect(zoneOf(ruthless, 'Divination')).toBe('battle');
    expect(zoneOf(ruthless, 'Egyptian Horsemen')).toBe('hand');
    const evade = choose(ruthless, 'Play Evade', 'Negate Ruthless');
    expect(zoneOf(evade, 'Burning Bush')).toBe('battle');
    expect(zoneOf(evade, 'Divination')).toBe('discard');
    expect(evade.decks[1]).toEqual(start.decks[1]);
  });

  it('keeps following the chain: a negate that is negated no longer works, so what it negated works again', () => {
    const { attacker, defender, choices } = B.negateChain;
    let s = choose(createBattle(attacker, { ...defender, hand: [...defender.hand!, 'Moses kills Egyptian'] }), ...choices.slice(0, 7));
    const off = () => ['Divination', 'Burning Bush', 'Ruthless', 'Evade'].map((n) => isNegated(s, byName(s, n).id));
    s = choose(s, 'Play Burning Bush');
    expect(off()).toEqual([true, false, false, false]);
    s = choose(s, 'Play Ruthless');
    expect(off()).toEqual([false, true, false, false]);
    s = choose(s, 'Play Evade', 'Negate Ruthless');
    expect(off()).toEqual([true, false, true, false]);
    s = choose(s, 'Play Moses kills Egyptian', 'Negate Evade');
    expect(off()).toEqual([false, true, false, true]);
    // Divination works again, so the card it took is back in hand. No negated card left the battle for a hand.
    expect(zoneOf(s, 'Egyptian Horsemen')).toBe('hand');
    expect(['Burning Bush', 'Ruthless', 'Evade'].map((n) => zoneOf(s, n))).not.toContain('hand');
  });

  it(B.partialProtection.title, () => {
    const s = runWorkedBattle(B.partialProtection);
    expect(zoneOf(s, 'Goliath, Fear Bringer')).toBe('territory');
    expect(zoneOf(s, 'Philistine Governors')).toBe('discard');
    expect(s.outcome).toEqual(HELD);
  });
});

describe('the rules underneath', () => {
  const soul = ['Lost Soul [I Samuel 2:23]'];

  it('rescues on mutual destruction', () => {
    const s = choose(createBattle({ hand: ['Joshua, the Faithful'] }, { hand: ['Philistine Army'], bondage: soul }), 'Attack', 'Block', 'Do nothing');
    // 9/7 against 9/7. The attacker did not play last, so has initiative; three passes end it.
    expect(s.decision?.player).toBe(0);
    const end = choose(s, 'Pass', 'Pass', 'Pass');
    expect(end.outcome).toEqual({ winner: 'mutual destruction', rescued: true });
    expect([zoneOf(end, 'Joshua, the Faithful'), zoneOf(end, 'Philistine Army')]).toEqual(['discard', 'discard']);
  });

  it('ends a stalemate with no rescue and nobody discarded', () => {
    const s = createBattle({ hand: ['Miriam'] }, { hand: ['Philistine Archer'], bondage: soul });
    const end = choose(s, 'Attack', 'Do nothing', 'Block', 'Pass', 'Pass', 'Pass');
    expect(end.outcome).toEqual({ winner: 'stalemate', rescued: false });
    expect(zoneOf(end, 'Miriam')).toBe('territory');
  });

  it('counts a negated card’s numbers', () => {
    const s = choose(createBattle({ hand: ['Moses, the Deliverer'] }, { territory: ['Goliath, Fear Bringer'], bondage: soul }), 'Attack', 'Do nothing', 'Block');
    expect(isNegated(s, byName(s, 'Goliath, Fear Bringer').id)).toBe(true);
    expect(numbersOf(s, 1)).toEqual({ strength: 12, toughness: 12 });
  });

  it('gives special initiative when negating a band removes the last character', () => {
    const s = choose(
      createBattle(
        { hand: ['Women of Israel', 'Water from a Rock', 'Evade'], territory: ['Miriam'], deck: ['Moshe'] },
        { hand: ['Philistine Archer', 'No Blacksmiths in Israel', 'Philistine Chariots'], bondage: soul },
      ),
      'Attack with Women of Israel', 'Do nothing', 'Block', 'Do nothing',
      'Play Water from a Rock', 'Band to Miriam', 'Do nothing',
      'Play No Blacksmiths', 'Underdeck Women of Israel', 'Pass', 'Play Philistine Chariots',
    );
    expect(labels(s)).toEqual(['Play Evade to negate Philistine Chariots', 'Do not negate it']);
    expect(zoneOf(choose(s, 'Play Evade'), 'Miriam')).toBe('battle');
    expect(zoneOf(choose(s, 'Do not'), 'Miriam')).toBe('territory');
  });

  it('discards an Enhancement nobody in battle can use any more', () => {
    const s = choose(
      createBattle({ hand: ["Gad, David's Chosen", "David's Messengers", 'Consecration'] }, { hand: ['Terrifying Philistines', 'Taunting the Lord'], bondage: soul }),
      'Attack with Gad', 'Band to David', 'Do nothing', 'Block', 'Play Consecration', 'Do nothing', 'Play Taunting the Lord', 'Bounce Gad',
    );
    // Green Consecration goes with green Gad; purple Messengers cannot use it.
    expect(zoneOf(s, "David's Messengers")).toBe('battle');
    expect(zoneOf(s, 'Consecration')).toBe('discard');
  });

  it('lets a warrior keep a weapon that was played, and no one else', () => {
    const weaponAfter = (blocker: string, ...choices: string[]) => zoneOf(choose(
      createBattle({ hand: ['Daughters of Midian'] }, { hand: [blocker, 'Egyptian Spear'], bondage: soul }),
      'Attack with Daughters', 'Do nothing', `Block with ${blocker}`, ...choices, 'Pass', 'Play Egyptian Spear', 'Do nothing', 'Pass',
    ), 'Egyptian Spear');
    expect(weaponAfter('Egyptian Archer')).toBe('territory');
    // Pharaoh's Officials win and go home, but they are not warriors.
    expect(weaponAfter("Pharaoh's Officials", 'Do nothing')).toBe('discard');
  });

  it('lets the player choose which warrior keeps a weapon', () => {
    const s = choose(
      createBattle({ hand: ["Aaron, Moses' Brother", 'Generations of Priests'] }, { hand: ["Pharaoh's Army", 'Egyptian Archer', 'Egyptian Spear'], bondage: soul }),
      'Attack with Aaron', 'Band to Generations', 'Do nothing', "Block with Pharaoh's Army", 'Band to Egyptian Archer', 'Pass', 'Play Egyptian Spear', 'Do nothing', 'Pass',
    );
    expect(s.decision).toMatchObject({ kind: 'keepWeapon', player: 1 });
    expect(labels(s).sort()).toEqual(['Equip Egyptian Spear to Egyptian Archer', "Equip Egyptian Spear to Pharaoh's Army"]);
    const kept = choose(s, "Equip Egyptian Spear to Pharaoh's Army");
    expect(byName(kept, 'Egyptian Spear').equippedTo).toBe(byName(kept, "Pharaoh's Army").id);
    expect(kept.outcome).toEqual(HELD);
    expect(zoneOf(kept, 'Egyptian Archer')).toBe('territory');
  });

  it('draws for an active Artifact when the opponent draws', () => {
    const s = choose(createBattle({ hand: ['The Prophet of God'], deck: ['Hannah', 'Abigail'] }, { territory: ['Altar of Burnt Offering'], deck: ['King Achish'], bondage: soul }), 'Attack', 'Draw 2');
    expect(s.decision?.player).toBe(1);
    expect(zoneOf(choose(s, 'Draw 1'), 'King Achish')).toBe('hand');
  });

  it('draws for the Fortress only when the Hero ends up attacking alone', () => {
    const side = { hand: ['The Tribal Elders'], territory: ['Wilderness of Sinai', 'Miriam'], deck: ['Evade', 'Moshe', 'Burning Bush'] };
    const alone = choose(createBattle(side, { bondage: soul }), 'Attack with The Tribal Elders', 'Do nothing');
    expect(labels(alone)).toContain('Draw 1');
    const together = choose(createBattle(side, { bondage: soul }), 'Attack with The Tribal Elders', 'Band to Miriam', 'Do nothing');
    expect(labels(together)).not.toContain('Draw 1');
  });

  it('puts a drawn Lost Soul in play and replaces it', () => {
    const s = choose(createBattle({ hand: ['The Prophet of God'], deck: ['Lost Soul [Exodus 10:10]', 'Hannah', 'Abigail', 'Gad, David\'s Chosen'] }, { bondage: soul }), 'Attack', 'Draw 2');
    expect(zoneOf(s, 'Lost Soul [Exodus 10:10]')).toBe('bondage');
    expect(zoneOf(s, 'Abigail')).toBe('hand');
  });

  it('activates a group together, and leaves its bands for last', () => {
    // Tribal Elders is picked first, but "band or draw" is not chosen until Moses has used his ability.
    const s = choose(
      createBattle(
        { hand: ['Women of Israel', 'Pillar of Fire', 'The Tribal Elders', 'Moses, the Deliverer', 'Miriam'], deck: ['Moshe', 'Evade'] },
        { territory: ['Goliath, Fear Bringer'], bondage: soul },
      ),
      'Attack with Women', 'Do nothing', 'Play Pillar', 'Band to The Tribal Elders', 'Band to Moses', 'That is all',
    );
    expect(isNegated(s, byName(s, 'Goliath, Fear Bringer').id)).toBe(true);
    expect(labels(s)).toEqual(['Draw 1', 'Do nothing']);
    expect(zoneOf(choose(s, 'Do nothing', 'Band to Miriam'), 'Miriam')).toBe('battle');
  });

  it('lets the player choose whose ability happens first, within a step', () => {
    const start = choose(
      createBattle(
        { hand: ['Hannah', 'Lord of Armies', 'Abigail', 'Abiathar', 'Abishai'], reserve: ['Covenant with David', 'Jonathan, the Devoted'], deck: ['Given to Israel', 'Evade'] },
        { bondage: soul },
      ),
      'Attack with Hannah', 'Do nothing', 'Do nothing', 'Play Lord of Armies', 'Band to Abishai', 'Band to Abiathar',
    );
    expect(zoneOf(start, 'Lord of Armies')).toBe('played');
    const s = choose(start, 'Band to Abigail');
    // Abishai brings in another Hero, so he is not in the first step. Lord of Armies has done its part.
    expect(labels(s)).toEqual(['Use Abiathar first', 'Use Abigail first']);
    expect(s.decision?.player).toBe(0);
    expect(zoneOf(s, 'Lord of Armies')).toBe('discard');
    const abigailFirst = choose(s, 'Use Abigail');
    expect(abigailFirst.decision?.source).toBe(byName(s, 'Abigail').id);
    const then = choose(abigailFirst, 'Do nothing');
    expect(then.decision?.source).toBe(byName(s, 'Abiathar').id);
    expect(choose(then, 'Do nothing').decision?.source).toBe(byName(s, 'Abishai').id);
  });

  it('uses a weapon before the band of the character carrying it', () => {
    const s = choose(
      createBattle({ hand: ['Miriam'], territory: ['Women of Israel'] }, { territory: ["Philistine Army + Goliath's Spear", 'King Achish'], bondage: soul }),
      'Attack with Miriam', 'Do nothing', 'Block with Philistine Army',
    );
    expect(labels(s)).toContain("Discard Goliath's Spear to discard Women of Israel in territory");
    expect(zoneOf(choose(s, 'Do nothing', 'Band to King Achish'), 'King Achish')).toBe('battle');
  });

  it('rescues a second Lost Soul by winning after Son of God', () => {
    const s = choose(
      createBattle({ hand: ['Miriam', 'Son of God|L'] }, { bondage: [...soul, 'Lost Soul [I Samuel 30:13]'] }),
      'Attack', 'Do nothing', 'Play Son of God', 'Rescue Lost Soul [I Samuel 2:23]', 'Do not block',
    );
    expect(s.outcome).toEqual({ winner: 'attacker', rescued: true });
    expect(s.cards.filter((c) => c.zone === 'redeemed')).toHaveLength(2);
  });

  it('gives initiative to the other player when Murderous Command adds an Evil Character', () => {
    // From a game Tim played: the attacker's Enhancement, then Murderous Command adds an Egyptian.
    const s = choose(
      createBattle(
        { hand: ['Water from a Rock'], territory: ['Jethro, Priest of Midian', "Aaron, Moses' Brother"] },
        { hand: ['Egyptian Soothsayers', 'Murderous Command', "Pharaoh's Army"], territory: ['The Murdering Pharaoh'], bondage: soul },
      ),
      'Attack with Aaron', 'Do nothing', 'No Dominant now', "Block with Pharaoh's Army", 'Band to The Murdering Pharaoh', 'No Dominant now',
      'Play Water from a Rock', "Negate Pharaoh's Army", 'Do nothing', 'Play Murderous Command', 'Discard Jethro, Priest of Midian from territory to add Egyptian Soothsayers',
    );
    expect(standing(s)).toMatchObject({ attackerBeaten: false, defenderBeaten: false });
    expect(s.decision).toMatchObject({ kind: 'initiative', player: 0 });
  });

  it('gives initiative to the other player when a Dominant adds Heroes', () => {
    // The Hero added was the last card played in battle, so in the stalemate the defender has initiative.
    const s = choose(
      createBattle({ hand: ['The Prophet of God', 'Lord of Armies'], territory: ["David's Messengers"] }, { hand: ['Goliath, Fear Bringer'], bondage: soul }),
      'Attack with The Prophet', 'Do nothing', 'No Dominant', 'Block', 'Look at a hand', 'Play Lord of Armies', "Band to David's Messengers", 'Do nothing',
    );
    const { attackerBeaten, defenderBeaten } = standing(s);
    expect([attackerBeaten, defenderBeaten]).toEqual([false, false]);
    expect(s.decision).toMatchObject({ kind: 'initiative', player: 1 });
  });

  it('fails the rescue when an ability leaves both sides without a character', () => {
    // Hannah goes home by her own ability, so there is nobody left to rescue.
    const s = choose(createBattle({ hand: ['Hannah'] }, { hand: ['King Achish'], bondage: soul }), 'Attack', 'Do nothing', 'Withdraw Hannah');
    expect(s.outcome).toEqual({ winner: 'defender', rescued: false });
  });

  it('lets a generic Evil Character enter battle again, and a unique one only once', () => {
    // Bounced out of battle, then added back from hand.
    const after = (blocker: string, ...own: string[]) => zoneOf(choose(
      createBattle(
        { hand: ['Generations of Priests', 'Consecration of Priests'], territory: ['Women of Israel'] },
        { hand: [blocker, 'Murderous Command', 'Make Bricks!'], bondage: ['Lost Soul [Exodus 10:10]'] },
      ),
      'Attack with Generations', 'Do nothing', 'No Dominant', 'Block', ...own, 'No Dominant',
      'Play Consecration', 'Underdeck Make', 'Play Murderous',
    ), blocker);
    expect(after('Subjugating Egyptians')).toBe('battle');
    expect(after('The Murdering Pharaoh')).toBe('hand');
  });

  it('does not exchange for a unique Hero who already fought this turn', () => {
    const start = createBattle({ hand: ['Miriam'], territory: ['The Israelite Foremen'], discard: ['Joshua, the Faithful', 'Moses, the Deliverer', 'Ordained Priests'] }, {});
    for (const c of start.cards) if (['Moses, the Deliverer', 'Ordained Priests'].includes(c.name)) c.entered = true;
    expect(labels(choose(start, 'Attack with The Israelite Foremen'))).toEqual([
      'Exchange with Joshua, the Faithful from the discard pile', 'Exchange with Ordained Priests from the discard pile', 'Do nothing',
    ]);
  });

  it('offers a Dominant again after a pass', () => {
    const s = choose(
      createBattle({ hand: ['Miriam', 'Son of God|L'] }, { hand: ['Philistine Archer'], bondage: soul }),
      'Attack', 'Do nothing', 'No Dominant', 'Block', 'No Dominant', 'Pass',
    );
    expect(labels(s)).toContain('Play Son of God');
  });

  it('lets a player with no blocker find one with Warrior Overtaken', () => {
    const s = choose(
      createBattle({ hand: ['Miriam'], territory: ['Women of Israel'] }, { hand: ['Warrior Overtaken'], deck: ['Goliath, Fear Bringer'], bondage: soul }),
      'Attack with Miriam', 'Do nothing', 'Play Warrior Overtaken', 'Take Goliath',
    );
    expect(zoneOf(s, 'Goliath, Fear Bringer')).toBe('battle');
    expect(zoneOf(s, 'Women of Israel')).toBe('discard');
  });

  it('lets a player discard their own Hero to Warrior Overtaken', () => {
    const s = choose(
      createBattle({ hand: ['Miriam'] }, { hand: ['Warrior Overtaken'], territory: ['Abigail'], deck: ['Goliath, Fear Bringer'], bondage: soul }),
      'Attack with Miriam', 'Do nothing', 'Play Warrior Overtaken', 'Take Goliath',
    );
    expect(zoneOf(s, 'Goliath, Fear Bringer')).toBe('battle');
    expect(zoneOf(s, 'Abigail')).toBe('discard');
  });

  it('can negate a Lost Soul with "Negate a card", and nothing narrower', () => {
    const targets = (negate: string) => labels(choose(
      createBattle({ hand: ['Miriam', negate] }, { hand: ['King Achish'], bondage: ['Lost Soul "Fat" [I Samuel 2:29]'] }),
      'Attack', 'Do nothing', 'Block', `Play ${negate}`,
    )).filter((l) => l.includes('Lost Soul'));
    expect(targets('Evade')).toHaveLength(1);
    expect(targets('Water from a Rock')).toHaveLength(0);
  });

  it('gives a negated weapon a fresh start when it is played again from hand', () => {
    const s = choose(
      createBattle(
        { hand: ['Moses, the Deliverer', 'Consecration of Priests'] },
        { hand: ["Pharaoh's Army", 'Make Bricks!'], territory: ['Egyptian Charioteers + Egyptian Chariots'], deck: ['Ruthless', 'Divination'], bondage: ['Lost Soul [Exodus 10:10]'] },
      ),
      'Attack', 'Negate Egyptian Chariots', 'Do nothing', "Block with Pharaoh's Army", 'Band to Egyptian Charioteers',
      'Play Consecration of Priests', 'Bounce Egyptian Charioteers', 'Play Egyptian Chariots',
    );
    expect(isNegated(s, byName(s, 'Egyptian Chariots').id)).toBe(false);
    expect(isNegated(s, byName(s, 'Consecration of Priests').id)).toBe(true);
  });

  it('settles two cards negating each other in favour of the newer negate', () => {
    // Moses kills Egyptian turns the Covenant off, so Chariots is back, and then negates that same Covenant.
    const s = choose(
      createBattle(
        { hand: ['The Israelite Foremen', 'Covenant with Moses'] },
        { hand: ['Egyptian Archer', 'Ruthless', 'Moses kills Egyptian', 'Gathering Soothsayers'], territory: ['Egyptian Charioteers + Egyptian Chariots'], bondage: ['Lost Soul [Exodus 10:10]'] },
      ),
      'Attack', 'Block', 'Play Ruthless', 'Play Covenant with Moses', 'Negate and discard Egyptian Chariots',
      'Play Moses kills Egyptian', 'Negate Covenant with Moses', 'Play Gathering Soothsayers', 'Band to Egyptian Charioteers',
    );
    expect(isNegated(s, byName(s, 'Covenant with Moses').id)).toBe(true);
    expect(isNegated(s, byName(s, 'Egyptian Chariots').id)).toBe(false);
  });

  it('gives special initiative to what a negate set free before the rest of the negating card', () => {
    // From a game Tim played, and a ruling of December 2026: Swept into the Sea comes back halfway through Burning Bush.
    const s = choose(
      createBattle(
        { hand: ['Moses, the Deliverer', 'Swept into the Sea', 'Burning Bush'] },
        { hand: ['The Murdering Pharaoh', 'Egyptian Chariots', 'Ruthless'], deck: ['Divination', 'Make Bricks!', 'Egyptian Archer'], bondage: ['Lost Soul [Exodus 10:10]'] },
      ),
      'Attack', 'Do nothing', 'Block', 'Play Swept into the Sea', 'Play Egyptian Chariots', 'Draw 2', 'Play Burning Bush',
    );
    expect(zoneOf(s, 'Egyptian Chariots')).toBe('battle');
    expect(zoneOf(choose(s, 'Do not negate it'), 'Egyptian Chariots')).toBe('discard');
    const after = choose(s, 'Play Ruthless to negate Swept into the Sea');
    expect(zoneOf(after, 'The Murdering Pharaoh')).toBe('battle');
    // Ruthless discards Burning Bush without negating it, so Burning Bush still discards all evil Enhancements.
    expect(zoneOf(after, 'Burning Bush')).toBe('discard');
    expect(zoneOf(after, 'Ruthless')).toBe('discard');
    expect(isNegated(after, byName(after, 'Swept into the Sea').id)).toBe(true);
    expect(zoneOf(after, 'Egyptian Chariots')).toBe('discard');
    expect(after.log).toContain('Burning Bush was discarded but not negated, so it still finishes.');
    expect(s.log.at(-2)).toBe('  Swept into the Sea works again, because Egyptian Chariots is negated.');
  });

  it('keeps what a Lost Soul does when put in play until the card that did it is finished', () => {
    const s = choose(
      createBattle(
        { hand: ['David, Giant Slayer', "David's Prayer"] },
        { hand: ['Goliath, Fear Bringer'], deck: ['Lost Soul "Behold" [I Samuel 30:3]', 'Philistine Raiders'], bondage: ['Lost Soul [I Samuel 2:23]'] },
      ),
      'Attack', 'Draw 1', 'Block', 'Do nothing', "Play David's Prayer", 'Play Lost Soul "Behold"',
    );
    expect(labels(s)).toContain('Play Philistine Raiders from the opponent’s deck');
    expect(labels(choose(s, 'Play Philistine Raiders'))).toContain('Look at opponent’s hand');
  });

  it('refuses a card from outside the two decks', () => {
    expect(() => createBattle({ hand: ['Samson'] }, {})).toThrow('Not a K or L starter deck card');
  });
});
