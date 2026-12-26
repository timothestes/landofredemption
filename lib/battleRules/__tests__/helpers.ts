import { play, type BattleState } from '../engine';

/** Make each choice in turn, by the start of its label. Fails if it is not a legal move. */
export function choose(state: BattleState, ...labels: string[]): BattleState {
  return labels.reduce((s, label) => {
    const options = s.decision?.options ?? [];
    const index = options.findIndex((o) => o.label.startsWith(label));
    if (index < 0) throw new Error(`"${label}" is not one of: ${options.map((o) => o.label).join(' | ') || '(battle over)'}`);
    return play(s, index);
  }, state);
}

export const labels = (s: BattleState) => s.decision?.options.map((o) => o.label) ?? [];
export const zoneOf = (s: BattleState, name: string) => s.cards.find((c) => c.name === name)?.zone;
