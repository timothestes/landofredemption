import { describe, expect, it } from 'vitest';
import { MAX_LEAN, UNWATCHED, caretX, faceFor, fieldGaze, lookAcross, type Watched } from '../authMascotFace';

const watching = (over: Partial<Watched>): Watched => ({ ...UNWATCHED, touched: true, ...over });

describe("BaboonyTim's face on the auth pages", () => {
  it('keeps the face the page gave him until a field is entered', () => {
    expect(faceFor('sad', UNWATCHED)).toEqual({ mood: 'sad', mouthOpen: false, cover: null });
    expect(faceFor('question', UNWATCHED).mood).toBe('question');
    expect(faceFor('sad', watching({ field: 'email' })).mood).toBe('happy');
    // And does not go back to it when the field is left.
    expect(faceFor('sad', watching({ field: null })).mood).toBe('happy');
  });

  it('opens his mouth once the email has its @, while that field is being typed in', () => {
    expect(faceFor('happy', watching({ field: 'email', hasAt: false })).mouthOpen).toBe(false);
    expect(faceFor('happy', watching({ field: 'email', hasAt: true })).mouthOpen).toBe(true);
    expect(faceFor('happy', watching({ field: 'password', hasAt: true })).mouthOpen).toBe(false);
    expect(faceFor('happy', watching({ field: null, hasAt: true })).mouthOpen).toBe(false);
  });

  it('covers his eyes for the password, and peeks only when it is on show', () => {
    expect(faceFor('happy', watching({ field: 'password' })).cover).toBe('eyes');
    expect(faceFor('happy', watching({ field: 'password', shown: true })).cover).toBe('peek');
    expect(faceFor('happy', watching({ field: 'email', shown: true })).cover).toBeNull();
    expect(faceFor('happy', watching({ field: null, shown: true })).cover).toBeNull();
  });
});

describe('where BaboonyTim looks as a field is typed in', () => {
  const field = { left: 100, width: 300 };

  it('puts the caret at the end of what is typed', () => {
    expect(caretX(field, 14, 0)).toBe(114);
    expect(caretX(field, 14, 50)).toBe(164);
  });

  it('keeps the caret inside a field whose text has scrolled', () => {
    expect(caretX(field, 14, 5000)).toBe(386);
  });

  it('turns as far as the caret is from his middle, and no further than half the field', () => {
    // He sits over the middle of the field.
    expect(lookAcross(250, 250, 300)).toBe(0);
    expect(lookAcross(175, 250, 300)).toBe(-0.5);
    expect(lookAcross(400, 250, 300)).toBe(1);
    // On a phone he sits over its right-hand end: he never looks right of straight down.
    expect(lookAcross(114, 380, 300)).toBe(-1);
    expect(lookAcross(380, 380, 300)).toBe(0);
    expect(lookAcross(0, 0, 0)).toBe(0);
  });

  it('looks down at the field, and across with the caret', () => {
    expect(fieldGaze(0)).toEqual({ x: 0, y: 13 });
    expect(fieldGaze(-1)).toEqual({ x: -15, y: 13 });
    expect(fieldGaze(0.5).x).toBe(7.5);
  });

  it('leans only a little', () => {
    expect(MAX_LEAN).toBeLessThanOrEqual(5);
  });
});
