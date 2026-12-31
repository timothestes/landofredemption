import { describe, expect, it } from 'vitest';
import { firstTab } from '../playTab';

describe('the tab to start on with no last game', () => {
  const now = new Date('2026-12-31T12:00:00Z');

  it('is people for an account more than 7 months old', () => {
    expect(firstTab('2026-05-01T00:00:00Z', now)).toBe('people');
  });

  it('is the computer for a newer account, and when signed out', () => {
    expect(firstTab('2026-06-15T00:00:00Z', now)).toBe('computer');
    expect(firstTab(undefined, now)).toBe('computer');
  });
});
