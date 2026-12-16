import { findCard, classIsWarrior, classIsWeapon } from '@/lib/cards/lookup';
import { artifactLimit, attachesAsArtifact, isArtifactKind } from '@/spacetimedb/src/attachRules';
import type { GameCard } from '../types';
import { GAME_CARD_LINK, MAX_EQUIPPED_WEAPONS_PER_WARRIOR, attachedChain } from './equipLayout';

/** The fields a class test needs off a GameCard. */
type ClassFields = Pick<GameCard, 'cardName' | 'cardSet' | 'cardImgFile'> &
  Partial<Pick<GameCard, 'cardClass'>>;

/** Forge cards are not in the public card index, so `findCard` can't tell you
 *  their class — their class rides `cardClass` from the granted forge resolver.
 *  When `cardClass` is set (including to '') it is authoritative: a forge card
 *  must never inherit the class of a same-named public card. Everything else
 *  resolves through the public index as before. */
function classOf(card: ClassFields): string | undefined {
  if (card.cardClass !== undefined) return card.cardClass;
  return findCard(card.cardName, card.cardSet, card.cardImgFile)?.class;
}

export function gameCardIsWarrior(card: ClassFields): boolean {
  return classIsWarrior(classOf(card));
}

export function gameCardIsWeapon(card: ClassFields): boolean {
  return classIsWeapon(classOf(card));
}

export function gameCardIsArtifact(card: Pick<GameCard, 'type'>): boolean {
  return isArtifactKind(card.type);
}

/** `card` is on `host` as an active Artifact, not as a weapon. */
export function isOnAsArtifact(card: Pick<GameCard, 'cardName' | 'type'>, host: Pick<GameCard, 'type'>): boolean {
  return attachesAsArtifact({ cardName: card.cardName, cardType: card.type }, { cardType: host.type });
}

/** The warrior has room for a weapon. An Artifact on him doesn't count. */
export function hasRoomForWeapon(warrior: GameCard, zoneCards: GameCard[]): boolean {
  const weapons = zoneCards.filter((c) => c.equippedTo === warrior.instanceId && !isOnAsArtifact(c, warrior));
  return weapons.length < MAX_EQUIPPED_WEAPONS_PER_WARRIOR;
}

/** The cards in `zoneCards` that `artifact` would attach to if it were dropped
 *  on them: face up, able to hold it, and with room left. Never itself or
 *  anything attached to it. Cards that stand on their own come first, so a drop
 *  on a temple with a Book of the Covenant behind it only reaches the Book once
 *  the temple is full. */
export function artifactHostsFor(artifact: GameCard, zoneCards: GameCard[]): GameCard[] {
  if (!gameCardIsArtifact(artifact)) return [];
  const rule = (c: GameCard) => ({ cardName: c.cardName, cardType: c.type, identifier: c.identifier });
  const own = new Set([
    artifact.instanceId,
    ...attachedChain(artifact.instanceId, zoneCards, GAME_CARD_LINK).map((c) => c.instanceId),
  ]);
  const hosts = zoneCards.filter((host) => {
    if (own.has(host.instanceId) || host.isFlipped) return false;
    const taken = zoneCards.filter(
      (c) => c.equippedTo === host.instanceId && c.instanceId !== artifact.instanceId && isOnAsArtifact(c, host),
    );
    return taken.length < artifactLimit(rule(host), rule(artifact));
  });
  return [...hosts.filter((h) => !h.equippedTo), ...hosts.filter((h) => h.equippedTo)];
}
