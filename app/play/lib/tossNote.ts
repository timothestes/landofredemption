import { shortName } from './lostSouls';

/**
 * A toss is written down as a note on the Enhancement, right before it is
 * discarded: "Tossed at Goliath #123". The log keeps it, so both players'
 * tables know which character was hit, also after a reload.
 */
const TOSSED = /^Tossed at (.+) #(\d+)$/;

/** A note holds 40 characters. */
export const tossNote = (target: { id: string; name: string }) => {
  const end = ` #${target.id}`;
  return `Tossed at ${shortName(target.name).slice(0, 30 - end.length).trim()}${end}`;
};

export const isTossNote = (note: string) => TOSSED.test(note);

export function readTossNote(note: string): { name: string; targetId: string } | null {
  const found = TOSSED.exec(note);
  return found && { name: found[1], targetId: found[2] };
}
