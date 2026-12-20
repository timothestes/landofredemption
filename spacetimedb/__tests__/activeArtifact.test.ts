import { describe, it, expect } from 'vitest';
import { CARDS } from '@/lib/cards/lookup';
import { artifactsItTurnsDown, convertsToArtifact, type TableCard } from '../src/activeArtifact';

const titleOf = (name: string) => name.replace(/\s*[[(].*$/, '');

let nextId = 1n;
function onTable(cardType: string, extra: Partial<TableCard> = {}): TableCard {
  return {
    id: nextId++,
    zone: 'territory',
    ownerId: 1n,
    cardType,
    specialAbility: '',
    isFlipped: false,
    equippedToInstanceId: 0n,
    ...extra,
  };
}

const BEASTS_MARK = "D: Add a Revelation Evil Character to battle. Convert this card to an Artifact. / A: You may reserve this card to take an evil Revelation card from deck.";
const beastsMark = (extra: Partial<TableCard> = {}) =>
  onTable('Dominant/Artifact/Curse', { specialAbility: BEASTS_MARK, ...extra });

describe('convertsToArtifact', () => {
  it("matches Beast's Mark and Covenant of Time, and no other card", () => {
    const matched = [...new Set(CARDS.filter((c) => convertsToArtifact(c.specialAbility)).map((c) => titleOf(c.name)))].sort();
    expect(matched).toEqual(["Beast's Mark", 'Covenant of Time']);
  });

  it('is false for a blank ability (a Forge card in a Forge game)', () => {
    expect(convertsToArtifact('')).toBe(false);
  });
});

describe('artifactsItTurnsDown', () => {
  it('turns down the face-up Artifact in its owner\'s Territory', () => {
    const book = onTable('Artifact');
    const mark = beastsMark();
    expect(artifactsItTurnsDown(mark, [book, mark])).toEqual([book]);
  });

  it('turns down every face-up Artifact there, however many', () => {
    const a = onTable('Artifact');
    const b = onTable('Artifact');
    const mark = beastsMark();
    expect(artifactsItTurnsDown(mark, [a, mark, b])).toEqual([a, b]);
  });

  it('turns down an earlier card that converted, whatever its printed type', () => {
    const covenantOfTime = onTable('Covenant', { specialAbility: 'GE: Take a good card from Reserve. Convert this card to an Artifact.' });
    const otherMark = beastsMark();
    const mark = beastsMark();
    expect(artifactsItTurnsDown(mark, [covenantOfTime, otherMark, mark])).toEqual([covenantOfTime, otherMark]);
  });

  it('leaves face-down cards, Covenants and Curses, and everything else alone', () => {
    const mark = beastsMark();
    const table = [
      onTable('Artifact', { isFlipped: true }),
      onTable('Covenant'),
      onTable('Curse'),
      onTable('Fortress'),
      onTable('Hero'),
      onTable('GE'),
      mark,
    ];
    expect(artifactsItTurnsDown(mark, table)).toEqual([]);
  });

  it('leaves an Artifact that sits on a card (a temple, a character) alone', () => {
    const mark = beastsMark();
    expect(artifactsItTurnsDown(mark, [onTable('Artifact', { equippedToInstanceId: 99n }), mark])).toEqual([]);
  });

  it("leaves the opponent's Artifacts and Artifacts outside Territory alone", () => {
    const mark = beastsMark();
    const table = [
      onTable('Artifact', { ownerId: 2n }),
      onTable('Artifact', { zone: 'battle' }),
      onTable('Artifact', { zone: 'hand' }),
      mark,
    ];
    expect(artifactsItTurnsDown(mark, table)).toEqual([]);
  });
});
