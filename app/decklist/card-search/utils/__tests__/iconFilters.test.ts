import { describe, it, expect } from "vitest";
import { toggledIconFilters } from "../iconFilters";

describe("toggledIconFilters", () => {
  it("joins an icon picked after switching Icon Mode to OR with OR", () => {
    const blue = toggledIconFilters([], "Blue", "OR");
    expect(toggledIconFilters(blue, "Red", "OR")).toEqual([
      { icon: "Blue", operator: "OR" },
      { icon: "Red", operator: "OR" },
    ]);
  });

  it("uses whatever mode is current, AND NOT included", () => {
    expect(toggledIconFilters([], "Hero", "AND NOT")).toEqual([{ icon: "Hero", operator: "AND NOT" }]);
    expect(toggledIconFilters([], "Hero", "AND")).toEqual([{ icon: "Hero", operator: "AND" }]);
  });

  it("removes an icon that is already picked and leaves the rest as they were", () => {
    const picked = [
      { icon: "Blue", operator: "OR" as const },
      { icon: "Red", operator: "AND" as const },
      { icon: "Hero", operator: "AND" as const },
    ];
    expect(toggledIconFilters(picked, "Red", "OR")).toEqual([
      { icon: "Blue", operator: "OR" },
      { icon: "Hero", operator: "AND" },
    ]);
  });
});
