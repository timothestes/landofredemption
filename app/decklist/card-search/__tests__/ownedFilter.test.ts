import { describe, it, expect } from "vitest";
import {
  toggledOwnedMode,
  parseOwnedMode,
  ownedModeParam,
} from "../ownedFilter";

describe("toggledOwnedMode (the Owned: Yes / No chips)", () => {
  it("turns a chip on from off", () => {
    expect(toggledOwnedMode("off", "owned")).toBe("owned");
    expect(toggledOwnedMode("off", "missing")).toBe("missing");
  });

  it("turns the active chip off when clicked again", () => {
    expect(toggledOwnedMode("owned", "owned")).toBe("off");
    expect(toggledOwnedMode("missing", "missing")).toBe("off");
  });

  it("switches straight from one chip to the other", () => {
    expect(toggledOwnedMode("owned", "missing")).toBe("missing");
    expect(toggledOwnedMode("missing", "owned")).toBe("owned");
  });
});

describe("parseOwnedMode", () => {
  it("keeps the pre-missing-mode ?owned=true links working", () => {
    expect(parseOwnedMode("true")).toBe("owned");
  });

  it("reads false as the missing mode", () => {
    expect(parseOwnedMode("false")).toBe("missing");
  });

  it("treats absent or junk values as no filtering", () => {
    expect(parseOwnedMode(null)).toBe("off");
    expect(parseOwnedMode("")).toBe("off");
    expect(parseOwnedMode("yes")).toBe("off");
    expect(parseOwnedMode("missing")).toBe("off");
  });
});

describe("ownedModeParam", () => {
  it("omits the param when the filter is off", () => {
    expect(ownedModeParam("off")).toBeNull();
  });

  it("round-trips both active modes through the URL", () => {
    for (const mode of ["owned", "missing"] as const) {
      expect(parseOwnedMode(ownedModeParam(mode))).toBe(mode);
    }
  });
});
