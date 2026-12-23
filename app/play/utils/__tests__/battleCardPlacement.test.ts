import { describe, expect, it } from 'vitest';
import { placeBattleCard } from '../battleCardPlacement';

const band = { x: 100, y: 200, width: 1000, height: 200, label: '' };
const size = { cardWidth: 65, cardHeight: 90 };
const place = (posX: number, posY: number, owner: 'my' | 'opponent', cardType = 'Hero') =>
  placeBattleCard({ posX: String(posX), posY: String(posY), cardType }, owner, band, size, 0.065);

describe('placeBattleCard', () => {
  it('draws each player\'s characters upright for their owner on their own half', () => {
    expect(place(0.6, 0.2, 'my')).toEqual({ x: 700, y: 240, rotation: 0 });
    expect(place(0.6, 0.2, 'opponent')).toEqual({ x: 500, y: 360, rotation: 180 });
  });

  it('turns a Hero banded in from the opponent the way of my side, level with my Heroes', () => {
    // The place 0.67, 0.2 on my half, in the opponent's coordinates.
    const banded = place(1 - 0.67 - 0.065, 1 - 0.2 - 0.45, 'opponent');
    expect(banded.rotation).toBe(0);
    expect(banded.x).toBeCloseTo(770);
    expect(banded.y).toBeCloseTo(place(0.6, 0.2, 'my').y);
  });

  it('turns my own Hero around when the opponent bands to it', () => {
    const banded = place(1 - 0.6 - 0.065, 1 - 0.2 - 0.45, 'my');
    expect(banded.rotation).toBe(180);
    expect(banded.x).toBeCloseTo(500);
    expect(banded.y).toBeCloseTo(place(0.6, 0.2, 'opponent').y);
  });

  it('leaves an enhancement facing its owner, whichever half it lies on', () => {
    expect(place(0.2, 0.2, 'my', 'GE').rotation).toBe(0);
    expect(place(0.2, 0.2, 'opponent', 'EE').rotation).toBe(180);
  });

  it('keeps a banded Hero inside a band barely a card tall, as the Heroes beside it are kept', () => {
    const low = { ...band, height: 95 };
    const at = (posX: number, posY: number, owner: 'my' | 'opponent') =>
      placeBattleCard({ posX: String(posX), posY: String(posY), cardType: 'Hero' }, owner, low, size, 0.065);
    expect(at(0.265, 1 - 0.2 - 90 / 95, 'opponent').y).toBeCloseTo(at(0.6, 0.2, 'my').y);
  });
});
