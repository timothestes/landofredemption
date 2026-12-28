import { createBattle, type SideSetup } from '../engine';
import { choose } from './helpers';

/** Battles a player can check by eye. Each is a full setup and the choices made, in order. */
export interface WorkedBattle {
  title: string;
  attacker: SideSetup;
  defender: SideSetup;
  choices: string[];
}

const SOUL_K = 'Lost Soul [Exodus 10:10]';
const SOUL_L = 'Lost Soul [I Samuel 2:23]';

export const WORKED_BATTLES: Record<string, WorkedBattle> = {
  negatedAhead: {
    title: 'Moses negates Pharaoh before he blocks',
    attacker: { hand: ['Moses, the Deliverer', 'Swept into the Sea'], deck: ['Burning Incense'] },
    defender: { territory: ['Pharaoh, Ramses II'], bondage: [SOUL_K] },
    choices: ['Attack with Moses', 'Do nothing', 'Block with Pharaoh', 'Play Swept into the Sea'],
  },
  loneHero: {
    title: 'A lone Hero gets past Goliath’s protection',
    attacker: { hand: ['The Prophet of God', "David's Music", 'You Will Be Well'], deck: ['Hannah', 'Abigail'] },
    defender: { hand: ['Goliath, Fear Bringer', 'Philistine Army'], bondage: [SOUL_L] },
    choices: ['Attack with The Prophet of God', 'Draw 2', 'Block with Goliath', 'Look at a hand', "Play David's Music", 'Pass', 'Play You Will Be Well', 'Pass'],
  },
  bandBreaksProtection: {
    title: 'Banding switches Goliath’s protection off',
    attacker: { hand: ['Procession of Prophets', 'Lord of Armies'], territory: ['Abishai'], deck: ['Hannah'] },
    defender: { territory: ['Goliath, Fear Bringer'], bondage: [SOUL_L] },
    choices: ['Attack with Procession', 'Do nothing', 'No Dominant', 'Block with Goliath', 'Look at a hand', 'Play Lord of Armies', 'Band to Abishai', 'Pass'],
  },
  negateWar: {
    title: 'A negate war in special initiative',
    attacker: { hand: ['Ordained Priests', 'Water from a Rock', 'Food for the Priests'], deck: ['Miriam'] },
    defender: { hand: ['Philistine Raiders', 'Quaking with Fear', 'Philistine Chariots'], deck: ['Goliath, Fear Bringer', "Goliath's Spear", 'King Achish'], bondage: [SOUL_L] },
    choices: ['Attack with Ordained Priests', 'Do nothing', 'Block with Philistine Raiders', 'Do nothing', 'Play Quaking with Fear', 'Play Water from a Rock', 'Play Philistine Chariots', 'Play Food for the Priests', 'Do nothing', 'Do nothing', 'Pass'],
  },
  spear: {
    title: 'Negating Goliath’s Spear after it is discarded',
    attacker: { hand: ['Miriam', 'Water from a Rock'] },
    defender: { territory: ["King Achish + Goliath's Spear"], bondage: [SOUL_L] },
    choices: ['Attack with Miriam', 'Do nothing', 'Block with King Achish', "Discard Goliath's Spear", 'Play Water from a Rock', 'Pass'],
  },
  negatedBand: {
    title: 'Negating a band',
    attacker: { hand: ['The Tribal Elders', 'Water from a Rock'] },
    defender: { hand: ['Philistine Army', 'King Achish'], reserve: ["Goliath's Spear"], bondage: [SOUL_L] },
    choices: ['Attack with The Tribal Elders', 'Do nothing', 'Block with Philistine Army', 'Band to King Achish', "Take Goliath's Spear", 'Play Water from a Rock', 'Negate Philistine Army', 'Pass'],
  },
  oneOfTwo: {
    title: 'Discarding one Hero out of two',
    attacker: { hand: ['The Tribal Elders', 'Miriam', 'Burning Bush'] },
    defender: { territory: ["Philistine Archer + Goliath's Spear"], bondage: [SOUL_L] },
    choices: ['Attack with The Tribal Elders', 'Band to Miriam', 'Do nothing', 'Block with Philistine Archer', "Discard Goliath's Spear to discard Miriam", 'Pass'],
  },
  overtaken: {
    title: 'Warrior Overtaken after the only blocker is gone',
    attacker: { hand: ['Miriam', 'Swept into the Sea'], territory: ['Women of Israel'] },
    defender: { hand: ['King Achish', 'Warrior Overtaken'], deck: ['Goliath, Fear Bringer'], bondage: [SOUL_L] },
    choices: ['Attack with Miriam', 'Do nothing', 'No Dominant', 'Block with King Achish', 'No Dominant', 'Play Swept into the Sea', 'Play Warrior Overtaken', 'Take Goliath', 'Look at a hand', 'Pass'],
  },
  negatedDraw: {
    title: 'Negating a draw when one of the cards was already played',
    attacker: { hand: ['Procession of Prophets', 'Loyalty to David'] },
    defender: { hand: ['Philistine Raiders'], deck: ['Taking the Ark', 'King Achish', 'Priests of Dagon'], bondage: [SOUL_L] },
    choices: ['Attack with Procession', 'Do nothing', 'Block with Philistine Raiders', 'Draw 2', 'Play Taking the Ark', 'Look at the top 6', 'Take nothing', 'Play Loyalty to David', 'Negate Philistine Raiders', 'Pass'],
  },
  negateChain: {
    title: 'Burning Bush, then Ruthless, then Evade',
    attacker: { hand: ['Miriam', 'Burning Bush', 'Evade'] },
    defender: { hand: ['Egyptian Archer', 'Divination', 'Ruthless'], deck: ['Subjugating Egyptians', "Pharaoh's Army", 'Make Bricks!', 'Egyptian Horsemen', 'Egyptian Spear', 'Egyptian Soothsayers'], bondage: [SOUL_K] },
    choices: ['Attack with Miriam', 'Do nothing', 'Block with Egyptian Archer', 'Pass', 'Play Divination', 'Look at the top 6', 'Take Egyptian Horsemen', 'Play Burning Bush', 'Play Ruthless', 'Play Evade', 'Negate Ruthless', 'Pass'],
  },
  partialProtection: {
    title: 'Goliath banded with someone who is not protected',
    attacker: { hand: ['Abigail', 'Bravery of David'] },
    defender: { hand: ['Philistine Governors', 'Goliath, Fear Bringer'], bondage: [SOUL_L] },
    choices: ['Attack with Abigail', 'Block with Philistine Governors', 'Band to Goliath', 'Look at a hand', 'Play Bravery of David', 'Pass'],
  },
};

export function runWorkedBattle(b: WorkedBattle) {
  return choose(createBattle(b.attacker, b.defender), ...b.choices);
}
