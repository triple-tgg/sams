import { describe, expect, it } from "vitest";
import { isAcceptedDateText, maskTypedDate, parseTypedDate, typedDateToIso } from "./typedDate";

describe("typedDate", () => {
  it("adds slashes as digits are typed, and lets them be deleted", () => {
    expect(["0", "01", "010", "01/04", "01/042", "01/04/2026", "01042026"].map(maskTypedDate)).toEqual([
      "0", "01", "01/0", "01/04", "01/04/2", "01/04/2026", "01/04/2026",
    ]);
    expect(maskTypedDate("01/")).toBe("01/");
    expect(maskTypedDate("1/4/2026")).toBe("1/4/2026");
  });

  it("reads complete dates day first, with ISO and Buddhist years", () => {
    expect(parseTypedDate("1/4/2026")).toBe("01/04/2026");
    expect(parseTypedDate("2026-04-01")).toBe("01/04/2026");
    expect(parseTypedDate("01/04/2569")).toBe("01/04/2026");
  });

  it("rejects impossible and unfinished dates", () => {
    for (const text of ["31/02/2026", "13/13/2026", "01/04", "01/04/20", "abc"]) {
      expect(parseTypedDate(text)).toBeNull();
      expect(isAcceptedDateText(text)).toBe(false);
    }
    expect(isAcceptedDateText("")).toBe(true);
    expect(isAcceptedDateText("Never")).toBe(true);
  });

  it("converts for the native picker", () => {
    expect(typedDateToIso("01/04/2026")).toBe("2026-04-01");
    expect(typedDateToIso("01/04")).toBe("");
  });
});
