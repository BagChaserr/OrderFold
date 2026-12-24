import { describe, expect, it } from "vitest";
import { findNumberClashes, freeNumbers, readRoster, sortRoster } from "@/core/tools/roster";
import { planShirts, splitByShare, tallySizes } from "@/core/tools/sizes";

describe("tallySizes", () => {
  it("counts mixed spellings and sorts them by size", () => {
    expect(tallySizes("Large\nL\nsm, XXL\n2XL\nYouth M").sizes).toEqual([
      { size: "YM", count: 1 },
      { size: "S", count: 1 },
      { size: "L", count: 2 },
      { size: "2XL", count: 2 },
    ]);
  });
  it("reads counts beside sizes", () => {
    expect(tallySizes("L x 12\nMedium: 8\nXL\t5\nS=2")).toMatchObject({ total: 27, unclear: [] });
  });
  it("leaves unclear entries out of the total and says so", () => {
    const result = tallySizes("L\n2 XL\nbanana");
    expect(result.total).toBe(1);
    expect(result.unclear.map((entry) => entry.text)).toEqual(["2 XL", "banana"]);
  });
  it("is empty for empty text", () =>
    expect(tallySizes(" \n,\n")).toEqual({ sizes: [], total: 0, unclear: [] }));
});

describe("splitting shirts", () => {
  it("always adds up exactly", () => {
    for (let total = 0; total < 300; total += 7) {
      const parts = splitByShare(total, [5, 15, 28, 27, 15, 7, 3]);
      expect(parts.reduce((sum, part) => sum + part, 0)).toBe(total);
      expect(parts.every((part) => part >= 0)).toBe(true);
    }
    expect(splitByShare(10, [0, 0])).toEqual([0, 0]);
  });
  it("adds extras by rounding up", () => {
    const plan = planShirts(75, 5, [
      { size: "M", share: 1 },
      { size: "L", share: 1 },
    ]);
    expect(plan).toMatchObject({ extras: 4, total: 79 });
    expect(planShirts(100, 5, [{ size: "M", share: 1 }]).extras).toBe(5);
  });
});

describe("rosters", () => {
  it("reads column names, spreadsheets cells and plain lines", () => {
    expect(readRoster("Player\tNumber\tJersey Size\nMaya Torres\t07\tYouth M")).toEqual([
      { row: 2, name: "Maya Torres", number: "07", size: "YM", team: "" },
    ]);
    expect(readRoster("Maya Torres, 12, L\nDev Raman, 3, XL")).toMatchObject([
      { name: "Maya Torres", number: "12", size: "L" },
      { name: "Dev Raman", number: "3" },
    ]);
    expect(readRoster("12 Maya Torres\n#3 Dev Raman")).toMatchObject([
      { name: "Maya Torres", number: "12" },
      { name: "Dev Raman", number: "3" },
    ]);
    expect(readRoster("Maya Torres 12\nDev Raman 3")).toMatchObject([
      { name: "Maya Torres", number: "12" },
      { name: "Dev Raman", number: "3" },
    ]);
  });
  it("finds repeated numbers within a team only", () => {
    const players = readRoster(
      "Name,Team,Number\nA,Red,7\nB,Red,07\nC,Blue,7\nD,Red,0\nE,Red,00\nF,Red,\nG,Red,",
    );
    const clashes = findNumberClashes(players);
    expect(clashes).toHaveLength(1);
    expect(clashes[0]!.players.map((player) => player.name)).toEqual(["A", "B"]);
    expect(freeNumbers(players, "red", 8)).toEqual([1, 2, 3, 4, 5, 6, 8, 9]);
  });
  it("sorts by number with missing numbers last", () => {
    const players = readRoster("Name,Number\nA,\nB,10\nC,9");
    expect(sortRoster(players, "number").map((player) => player.name)).toEqual(["C", "B", "A"]);
  });
});
