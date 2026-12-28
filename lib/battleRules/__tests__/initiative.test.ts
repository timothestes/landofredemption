import { expect, it } from 'vitest';
import { abilityOf } from '../abilities';
import { defOf, isCharacter, isNegated, other, type Player } from '../engine';
import { createGame, playGame, type GameState } from '../game';

/** Whoever is losing by the printed numbers, or undefined when both or neither are. */
function loser(s: GameState): Player | undefined {
  const [attacker, defender] = [s.active, other(s.active)].map((p) => s.cards.filter((c) => c.zone === 'battle' && c.side === p));
  const strength = { attacker: 0, defender: 0 };
  const toughness = { attacker: 0, defender: 0 };
  for (const c of attacker) { strength.attacker += defOf(c).good[0]; toughness.attacker += defOf(c).good[1]; }
  for (const c of defender) { strength.defender += defOf(c).evil[0]; toughness.defender += defOf(c).evil[1]; }
  const shielded = attacker.filter(isCharacter).length === 1
    && defender.some((c) => abilityOf(defOf(c).text)?.protectFromLoneHeroes && !isNegated(s, c.id));
  const attackerBeaten = strength.defender >= toughness.attacker;
  const defenderBeaten = strength.attacker >= toughness.defender && !shielded;
  return attackerBeaten === defenderBeaten ? undefined : attackerBeaten ? s.active : other(s.active);
}

/** Who put the last card in battle, or passed, going by the log alone. */
function lastToPlay(s: GameState): Player {
  const heroIn = (text: string) => s.cards.some((c) => defOf(c).kind === 'hero' && text.startsWith(c.name));
  for (const line of [...s.log].reverse()) {
    const who = s.names.findIndex((name) => line.startsWith(`${name} `)) as Player;
    if (/ (attacks|blocks) with | passes\.$/.test(line)) return who;
    const played = line.match(/ plays (.+)\.$/)?.[1];
    if (played && s.cards.some((c) => c.name === played && defOf(c).kind === 'enhancement')) return who;
    if (/ is added to battle /.test(line)) return other(s.active);
    const broughtIn = line.match(/ brings in (.+)/)?.[1];
    if (broughtIn) return heroIn(broughtIn) ? s.active : other(s.active);
    const exchanged = line.match(/ is exchanged with (.+)/)?.[1];
    if (exchanged && heroIn(exchanged)) return s.active;
  }
  throw new Error('No battle in the log');
}

it('gives initiative to whoever is losing, else to whoever did not play last', () => {
  let seen = 0;
  for (let seed = 1; seed <= 100; seed++) {
    let s = createGame({ seed, turnLimit: 40 });
    for (let n = seed; s.decision && s.game.stage !== 'over'; n = (n * 1103515245 + 12345) % 2147483648) {
      if (s.decision.kind === 'initiative') {
        seen++;
        expect(s.decision.player, `seed ${seed}\n${s.log.slice(-10).join('\n')}`).toBe(loser(s) ?? other(lastToPlay(s)));
      }
      s = playGame(s, Math.floor((n / 2147483648) * s.decision.options.length));
    }
  }
  expect(seen).toBeGreaterThan(500);
}, 30_000);
