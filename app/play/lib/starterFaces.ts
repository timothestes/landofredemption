/**
 * The Hero and the Evil Character that stand for each starter deck. Only the
 * picture files, because the rules' own card list brings the whole catalog with it.
 */
export type StarterDeck = 'K' | 'L';

export const STARTER_FACES: Record<StarterDeck, { hero: { name: string; img: string }; villain: { name: string; img: string }; about: string }> = {
  K: {
    hero: { name: 'David, Giant Slayer', img: 'K14-David-Giant-Slayer' },
    villain: { name: 'Pharaoh, Ramses II', img: 'K35-Pharaoh-Ramses-II' },
    about: 'David and Pharaoh',
  },
  L: {
    hero: { name: 'Moses, the Deliverer', img: 'L14-Moses' },
    villain: { name: 'Goliath, Fear Bringer', img: 'L35-Goliath' },
    about: 'Moses and Goliath',
  },
};
