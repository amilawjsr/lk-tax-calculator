import { expect, it } from "vitest";
import { DEFAULT_PROFILE, NO_EXTRAS, type Profile } from "../profile";
import { decodeProfile, encodeProfile } from "../share";

it("survives a round trip through a link", () => {
  const p: Profile = {
    ...DEFAULT_PROFILE,
    mode: "foreign",
    year: "2027",
    basic: 312_500,
    variable: 40_000,
    epf: false,
    extras: { ...NO_EXTRAS, interest: 120_000, solar: 600_000 },
  };
  expect(decodeProfile(`#${encodeProfile(p)}`)).toEqual(p);
});

it("ignores chapter anchors and bad values", () => {
  expect(decodeProfile("#bands")).toBeNull();
  expect(decodeProfile("")).toBeNull();
  expect(decodeProfile("#basic=-5&fixed=abc")?.basic).toBe(0);
});
