import { describe, expect, it } from 'vitest';
import { shouldAutoCloseSearch } from '../searchClose';

// The table closes a lesson's search of the far seat's deck (Samuel's) once
// the card it takes is out of that deck: a move call only sends the request,
// so the window cannot close itself in the same tick.
const look = { id: '41', zone: 'deck', action: '', status: 'approved', requesterIsMe: true };

describe('closing a lesson search by itself', () => {
  it('closes the learner\'s own look once the card is out of the deck', () => {
    expect(shouldAutoCloseSearch({ gate: { search: '5' }, request: look, searchCardZone: 'land-of-bondage', closedId: null })).toBe(true);
  });

  it('waits while the card is still in the deck', () => {
    expect(shouldAutoCloseSearch({ gate: { search: '5' }, request: look, searchCardZone: 'deck', closedId: null })).toBe(false);
  });

  it('closes it once only', () => {
    expect(shouldAutoCloseSearch({ gate: { search: '5' }, request: look, searchCardZone: 'land-of-bondage', closedId: '41' })).toBe(false);
  });

  it("leaves lesson 3's discard request alone: it carries an action", () => {
    const discard = { ...look, action: 'discard_deck_top' };
    expect(shouldAutoCloseSearch({ gate: { search: '5' }, request: discard, searchCardZone: 'land-of-bondage', closedId: null })).toBe(false);
  });

  it('never closes a search outside a lesson, or on a step with no search', () => {
    expect(shouldAutoCloseSearch({ gate: null, request: look, searchCardZone: 'land-of-bondage', closedId: null })).toBe(false);
    expect(shouldAutoCloseSearch({ gate: {}, request: look, searchCardZone: 'land-of-bondage', closedId: null })).toBe(false);
  });

  it("leaves a look the learner did not make, or one not yet approved", () => {
    expect(shouldAutoCloseSearch({ gate: { search: '5' }, request: { ...look, requesterIsMe: false }, searchCardZone: 'land-of-bondage', closedId: null })).toBe(false);
    expect(shouldAutoCloseSearch({ gate: { search: '5' }, request: { ...look, status: 'pending' }, searchCardZone: 'land-of-bondage', closedId: null })).toBe(false);
    expect(shouldAutoCloseSearch({ gate: { search: '5' }, request: null, searchCardZone: 'land-of-bondage', closedId: null })).toBe(false);
  });
});
