import type { IconType } from "react-icons";
import { GiCrown, GiFootsteps, GiHood, GiHouse, GiPolarStar, GiPresent, GiShakingHands, GiThreeFriends } from "react-icons/gi";
import { CHRISTMAS } from "@/lib/christmas";

export interface Achievement {
  /** What player_achievements stores. Never change one that is out: players have earned it. */
  key: string;
  name: string;
  /** How it is earned. */
  how: string;
  icon: IconType;
}

export interface AchievementGroup {
  name: string;
  /** Where to go to earn them. */
  where: string;
  /** Whether they can still be earned. After that, only those who have one see it. */
  open: boolean;
  achievements: Achievement[];
}

/**
 * Every achievement on the site. One that the browser may claim for itself must
 * also be named in the insert policy of player_achievements (migration 146).
 */
export const ACHIEVEMENT_GROUPS: AchievementGroup[] = [
  {
    name: "Christmas 2026",
    where: "Press the star on the Land of Redemption logo, then follow it with the wise men.",
    open: CHRISTMAS,
    achievements: [
      { key: "magi-set-out", name: "Follow the star", how: "Set out for Bethlehem with the wise men", icon: GiPolarStar },
      { key: "magi-reunited", name: "Reunited", how: "Bring back a wise man who fell behind", icon: GiShakingHands },
      { key: "magi-crown", name: "Uncrowned", how: "Knock off Herod’s crown with a stone", icon: GiCrown },
      { key: "magi-house", name: "Gold, frankincense and myrrh", how: "Reach the house in Bethlehem", icon: GiPresent },
      { key: "magi-all-three", name: "All three gifts", how: "Reach the house with all three wise men", icon: GiThreeFriends },
      { key: "magi-unharmed", name: "No one left behind", how: "Go from the desert to the house without losing a wise man", icon: GiFootsteps },
      { key: "magi-home", name: "Another way", how: "Sneak the wise men back home", icon: GiHouse },
      { key: "magi-unseen", name: "Unseen", how: "Get all the way home without being caught", icon: GiHood },
    ],
  },
];

export interface Earned {
  achievement: string;
  /** When, or null while it is only kept on this device. */
  earnedAt: string | null;
}

/** The groups to show, with each achievement's `earned`, or null while it is still to be earned. */
export function withEarned(earned: Earned[], onlyEarned: boolean) {
  const byKey = new Map(earned.map((e) => [e.achievement, e]));
  return ACHIEVEMENT_GROUPS.map((group) => ({
    ...group,
    total: group.achievements.length,
    achievements: group.achievements
      .map((a) => ({ ...a, earned: byKey.get(a.key) ?? null }))
      .filter((a) => a.earned || (group.open && !onlyEarned)),
  })).filter((group) => group.achievements.length > 0);
}
