import { describe, expect, it } from "vitest";
import { earnedOnRoad, earnedOnWayHome } from "../achievements";
import { LEGS, newGame, step, throwStone, STEP } from "../game";
import { HOME_X, newHome, stepHome } from "../home";

const arrived = () => Object.assign(newGame(), { dist: 14900, phase: "arrived" as const });

describe("on the road", () => {
  it("gives nothing before the first rock is behind them", () => {
    expect(earnedOnRoad(newGame(), true)).toEqual([]);
    expect(earnedOnRoad(Object.assign(newGame(), { dist: 1300 }), true)).toEqual(["magi-set-out"]);
  });

  it("gives the rest of the arrival ones only for what was done", () => {
    expect(earnedOnRoad(arrived(), true)).toEqual(["magi-set-out", "magi-house", "magi-all-three", "magi-unharmed"]);
    // Tried again from a later leg.
    expect(earnedOnRoad(arrived(), false)).not.toContain("magi-unharmed");
    // One fell behind, and was met again.
    const met = earnedOnRoad(Object.assign(arrived(), { met: 40 }), true);
    expect(met).toContain("magi-reunited");
    expect(met).toContain("magi-all-three");
    expect(met).not.toContain("magi-unharmed");
    const two = arrived();
    two.men.pop();
    expect(earnedOnRoad(two, true)).toEqual(["magi-set-out", "magi-house"]);
  });

  it("gives the crown when a stone takes it off Herod", () => {
    const g = newGame(2);
    g.stones = 5;
    let crown = false;
    for (let t = 0; t < 8 && !crown; t += STEP) {
      g.safe = 1; // Nothing touches them, so that they get there.
      if (g.herod && g.herod.ahead < 310) throwStone(g);
      step(g, STEP);
      crown = earnedOnRoad(g, false).includes("magi-crown");
    }
    expect(g.dist).toBeGreaterThan(LEGS[2].at);
    expect(crown).toBe(true);
  });
});

describe("on the way home", () => {
  it("gives nothing until they are home", () => {
    expect(earnedOnWayHome(newHome(), true)).toEqual([]);
  });

  it("gives Unseen only for a whole walk without being caught", () => {
    const home = () => {
      const h = newHome();
      h.dist = HOME_X;
      stepHome(h, STEP);
      return h;
    };
    expect(earnedOnWayHome(home(), true)).toEqual(["magi-home", "magi-unseen"]);
    expect(earnedOnWayHome(home(), false)).toEqual(["magi-home"]);
    expect(earnedOnWayHome(Object.assign(home(), { caught: { at: 3, gift: "gold" as const } }), true)).toEqual(["magi-home"]);
  });
});
