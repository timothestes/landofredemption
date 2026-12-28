import { describe, expect, it } from 'vitest';
import { clearOfPanel } from '../CardMenu';

const VIEW = { width: 1440, height: 800 };
const PANEL = { left: 330, top: 600, width: 490, height: 70 };

describe('where a card menu lies', () => {
  it('stays by its card where it covers nothing', () => {
    expect(clearOfPanel({ left: 900, top: 550, width: 200, height: 130 }, { left: 900, top: 690, width: 56, height: 80 }, PANEL, VIEW)).toMatchObject({ left: 900, top: 550 });
  });
  it('goes above the panel for a card under its middle', () => {
    expect(clearOfPanel({ left: 550, top: 550, width: 200, height: 130 }, { left: 550, top: 690, width: 56, height: 80 }, PANEL, VIEW)).toMatchObject({ left: 550, top: 462 });
  });
  it('goes beside the panel for a card near its end', () => {
    expect(clearOfPanel({ left: 790, top: 550, width: 200, height: 130 }, { left: 790, top: 690, width: 56, height: 80 }, PANEL, VIEW)).toMatchObject({ left: 828, top: 550 });
  });
  it('stays where there is no free place', () => {
    const menu = { left: 100, top: 60, width: 200, height: 130 };
    expect(clearOfPanel(menu, { left: 100, top: 200, width: 56, height: 80 }, { left: 8, top: 60, width: 340, height: 90 }, { width: 360, height: 300 })).toMatchObject({ left: 100, top: 60 });
  });
});
