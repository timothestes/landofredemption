import { describe, it, expect } from 'vitest';
import { findCard } from '@/lib/cards/lookup';
import type { GameCard } from '../../types';
import { artifactHostsFor, gameCardIsWarrior, gameCardIsWeapon } from '../equipClass';

// The equip hit-test used to resolve Warrior/Weapon class purely through
// `findCard()` against the public card index. Forge cards are never in that
// index, so every Forge card read as "not a Warrior" and could neither host
// nor be a weapon (bug: forge "Red Dragon", class Warrior, refused weapons).
// `cardClass` is the Forge-resolved class and, when present, is authoritative.

const base = { cardName: '', cardSet: '', cardImgFile: '' };

describe('gameCardIsWarrior', () => {
  it('uses the forge-resolved class when present', () => {
    expect(gameCardIsWarrior({ ...base, cardName: 'Red Dragon', cardSet: 'Forge', cardClass: 'Warrior' })).toBe(true);
  });

  it('is false for a forge card whose class is empty', () => {
    expect(gameCardIsWarrior({ ...base, cardName: 'Red Dragon', cardSet: 'Forge', cardClass: '' })).toBe(false);
  });

  it('never falls back to a same-named public card when the class is known', () => {
    // A forge card named exactly like a public Warrior must not inherit the
    // public card's class — forge data is the only truth for forge cards.
    // 'Goliath (LoC)' is Warrior-class in the public index.
    expect(gameCardIsWarrior({ ...base, cardName: 'Goliath (LoC)', cardSet: 'Forge', cardClass: '' })).toBe(false);
  });

  it('falls back to the public card index for non-forge cards', () => {
    expect(gameCardIsWarrior({ ...base, cardName: 'Red Dragon (RoJ)', cardSet: 'RoJ' })).toBe(true);
    expect(gameCardIsWarrior({ ...base, cardName: 'Red Dragon (L)', cardSet: 'Main' })).toBe(false);
  });

  it('handles compound forge classes', () => {
    expect(gameCardIsWarrior({ ...base, cardClass: 'Warrior/Weapon' })).toBe(true);
  });

  it('is false for an unknown card with no class', () => {
    expect(gameCardIsWarrior({ ...base, cardName: 'Not A Real Card' })).toBe(false);
  });
});

describe('gameCardIsWeapon', () => {
  it('uses the forge-resolved class when present', () => {
    expect(gameCardIsWeapon({ ...base, cardName: 'Sword of the Spirit', cardSet: 'Forge', cardClass: 'Weapon' })).toBe(true);
    expect(gameCardIsWeapon({ ...base, cardName: 'Red Dragon', cardSet: 'Forge', cardClass: 'Warrior' })).toBe(false);
  });

  it('falls back to the public card index for non-forge cards', () => {
    expect(gameCardIsWeapon({ ...base, cardName: "Abishai's Spear", cardSet: 'Ki' })).toBe(true);
    expect(gameCardIsWeapon({ ...base, cardName: 'Red Dragon (RoJ)', cardSet: 'RoJ' })).toBe(false);
  });
});

describe('artifactHostsFor', () => {
  const inTerritory = (cardName: string, extra: Partial<GameCard> = {}): GameCard => {
    const found = findCard(cardName)!;
    return {
      instanceId: cardName, cardName, type: found.type, identifier: found.identifier, brigade: found.brigade,
      reference: found.reference, isFlipped: false, ...extra,
    } as GameCard;
  };
  const herods = inTerritory("Herod's Temple (GoC)");
  const tabernacle = inTerritory('The Tabernacle (Promo)');
  const heavenly = inTerritory('Heavenly Temple (RoJ)');
  const hosts = (artifact: GameCard, zone: GameCard[]) =>
    artifactHostsFor(artifact, [...zone, artifact]).map((c) => c.cardName);

  it('offers a temple Artifact only the temples it belongs in', () => {
    const zone = [herods, tabernacle, heavenly];
    expect(hosts(inTerritory('Book of the Covenant (PoC)'), zone)).toEqual([tabernacle.cardName]);
    expect(hosts(inTerritory('Golden Censer (RoJ)'), zone)).toEqual([heavenly.cardName]);
    expect(hosts(inTerritory('Temple Veil (GoC)'), zone)).toEqual([herods.cardName, tabernacle.cardName]);
  });

  it('sends a Covenant dropped on a temple to the Book on it, not to the temple', () => {
    const book = inTerritory('Book of the Covenant (PoC)', { equippedTo: tabernacle.instanceId });
    expect(hosts(inTerritory('Covenant with Moses (PoC)'), [tabernacle, book])).toEqual([book.cardName]);
  });
});
