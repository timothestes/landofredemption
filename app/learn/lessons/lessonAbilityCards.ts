// Beginnings cards with a right-click ability of their own, which a lesson has
// the learner use from the card menu. No printed card has these names, so the
// play table's name-keyed ability registry can carry them. Everything that
// otherwise insists a teaching card has no abilities (the name check, the card
// and lesson tests) exempts exactly these. Dependency-free, so the scripts can
// import it.
export const LESSON_ABILITY_CARDS: readonly string[] = ['Cruel Taskmaster', 'Samuel'];

// Teaching cards without an ability that share their name with a printed card
// that has one. The card menu leaves it out for a teaching card
// (CardContextMenu), so a learner never sees it.
export const PRINTED_NAMESAKES: readonly string[] = ['Miriam'];
