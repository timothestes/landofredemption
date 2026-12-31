import type { IconType } from "react-icons";
import { GiCamel, GiCrown, GiFootsteps, GiHood, GiLaurelCrown, GiLaurelsTrophy, GiMountains } from "react-icons/gi";
import { CHRISTMAS } from "@/lib/christmas";

export interface Achievement {
  /** What player_achievements stores. Never change one that is out: players have earned it. */
  key: string;
  name: string;
  /** How it is earned. */
  how: string;
  icon: IconType;
  /** Nothing on the site speaks of it until it is earned. */
  secret?: true;
}

export interface AchievementGroup {
  name: string;
  /** Where to go to earn them. */
  where: string;
  /** Whether they can still be earned. After that, only those who have one see it. */
  open: boolean;
  /** Said in place of `where` once they can no longer be earned. */
  closed?: string;
  achievements: Achievement[];
}

/**
 * Every achievement on the site. One that the browser may claim for itself must
 * also be named in the insert policy of player_achievements (last set in migration 151).
 */
export const ACHIEVEMENT_GROUPS: AchievementGroup[] = [
  {
    name: "Christmas 2026",
    where: "Press the star on the Land of Redemption logo, then follow it with the wise men.",
    open: CHRISTMAS,
    closed: "These could be earned at Christmas 2026.",
    achievements: [
      { key: "magi-crown", name: "Uncrowned", how: "Knock off Herod’s crown with a stone", icon: GiCrown },
      { key: "magi-unharmed", name: "No man left behind", how: "Reach the house without a single wise man getting hit", icon: GiFootsteps },
      { key: "magi-unseen", name: "Unseen", how: "Get all the way home without being caught", icon: GiHood },
      { key: "magi-levels", name: "Moor and mountain", how: "Finish every level on the road to Bethlehem", icon: GiMountains },
      { key: "magi-camel", name: "The last straw", how: "Hit the camel with a stone", icon: GiCamel, secret: true },
    ],
  },
  {
    name: "Against the computer",
    where: "On the Play page, choose Play the computer and pick a starter deck.",
    open: true,
    achievements: [
      { key: "ai-win", name: "First victory", how: "Win a starter deck game against the computer", icon: GiLaurelCrown },
      { key: "ai-wins-10", name: "Battle-tested", how: "Win 5 starter deck games against the computer", icon: GiLaurelsTrophy },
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
    total: group.achievements.filter((a) => !a.secret || byKey.has(a.key)).length,
    achievements: group.achievements
      .map((a) => ({ ...a, earned: byKey.get(a.key) ?? null }))
      .filter((a) => a.earned || (group.open && !onlyEarned && !a.secret)),
  })).filter((group) => group.achievements.length > 0);
}
