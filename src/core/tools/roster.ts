import { matchField, detectHeaderRow, matchProductColumn } from "../build/detect";
import { parsePasted } from "../import/file";
import { compareSizes, normalizeSize } from "../normalize/sizes";
import { collapseSpaces, compareText, nameKey } from "../normalize/text";

export interface Player {
  row: number;
  name: string;
  /** Kept as text, so 07 stays 07. */
  number: string;
  size: string;
  team: string;
}

export interface NumberClash {
  team: string;
  number: string;
  players: Player[];
}

const isNumber = (text: string) => /^#?\d{1,3}$/.test(text);
const isSize = (text: string) =>
  text !== "" && !isNumber(text) && normalizeSize(text).system !== "unknown";

type Role = "name" | "firstName" | "lastName" | "number" | "size" | "team";

/** Uses column names when there are any, and otherwise works out what each column holds. */
function findColumns(rows: string[][], header: string[] | null): Partial<Record<Role, number>> {
  const columns: Partial<Record<Role, number>> = {};
  if (header) {
    header.forEach((cell, index) => {
      const field = matchField(cell);
      const role: Role | null =
        field === "name" ||
        field === "firstName" ||
        field === "lastName" ||
        field === "number" ||
        field === "team" ||
        field === "size"
          ? field
          : matchProductColumn(cell)?.attr === "size"
            ? "size"
            : null;
      if (role && columns[role] === undefined) columns[role] = index;
    });
    if (
      columns.name !== undefined ||
      columns.firstName !== undefined ||
      columns.number !== undefined
    )
      return columns;
  }
  const width = Math.max(0, ...rows.map((row) => row.length));
  const share = (index: number, test: (text: string) => boolean) => {
    const filled = rows.map((row) => row[index] ?? "").filter(Boolean);
    return filled.length === 0 ? 0 : filled.filter(test).length / filled.length;
  };
  for (let index = 0; index < width; index += 1) {
    if (columns.number === undefined && share(index, isNumber) >= 0.6) columns.number = index;
    else if (columns.size === undefined && share(index, isSize) >= 0.6) columns.size = index;
    else if (columns.name === undefined) columns.name = index;
    else if (columns.team === undefined) columns.team = index;
  }
  return columns;
}

/** Reads a pasted roster. Handles cells from a spreadsheet, and lines such as "12 Maya Torres". */
export function readRoster(text: string): Player[] {
  const separated = /[\t,;|]/.test(text)
    ? text
    : text
        .replace(/^[ \t]*(#?\d{1,3})[ .:-]+(?=\S)/gm, "$1\t")
        .replace(/(\S)[ :-]+(#?\d{1,3})[ \t]*$/gm, "$1\t$2");
  const sheet = parsePasted(separated).sheets[0]!;
  const rows = sheet.rows.map((row) => row.map((cell) => collapseSpaces(cell.text)));
  const headerRow = detectHeaderRow(sheet);
  const body = rows.slice(headerRow + 1);
  const columns = findColumns(body, headerRow >= 0 ? rows[headerRow]! : null);
  const at = (row: string[], role: Role) =>
    columns[role] === undefined ? "" : (row[columns[role]] ?? "");
  return body
    .map((row, index) => {
      const size = at(row, "size");
      const read = normalizeSize(size);
      return {
        row: headerRow + index + 2,
        name:
          at(row, "name") || [at(row, "firstName"), at(row, "lastName")].filter(Boolean).join(" "),
        number: at(row, "number").replace(/^#/, ""),
        size: size === "" || read.system === "unknown" ? size : read.size,
        team: at(row, "team"),
      };
    })
    .filter((player) => player.name !== "" || player.number !== "");
}

/** The same number twice on one team. 7 and 07 count as the same, because they look alike on a field. */
export function findNumberClashes(players: Player[]): NumberClash[] {
  const groups = new Map<string, Player[]>();
  for (const player of players) {
    if (!/^\d+$/.test(player.number)) continue;
    // 0 and 00 are different jerseys in most sports.
    const number = /^0+$/.test(player.number) ? player.number : player.number.replace(/^0+/, "");
    const key = `${nameKey(player.team)}|${number}`;
    groups.set(key, [...(groups.get(key) ?? []), player]);
  }
  return [...groups.values()]
    .filter((group) => group.length > 1)
    .map((group) => ({ team: group[0]!.team, number: group[0]!.number, players: group }));
}

/** The lowest numbers from 1 to 99 that nobody on the team wears. */
export function freeNumbers(players: Player[], team: string, count = 8): number[] {
  const taken = new Set(
    players
      .filter((player) => nameKey(player.team) === nameKey(team))
      .map((player) => Number(player.number)),
  );
  const free: number[] = [];
  for (let number = 1; number <= 99 && free.length < count; number += 1)
    if (!taken.has(number)) free.push(number);
  return free;
}

export type RosterSort = "name" | "number" | "size";

export function sortRoster(players: Player[], by: RosterSort): Player[] {
  const value = (player: Player) =>
    player.number === "" ? Number.MAX_SAFE_INTEGER : Number(player.number);
  return [...players].sort(
    (a, b) =>
      compareText(a.team, b.team) ||
      (by === "number" ? value(a) - value(b) : by === "size" ? compareSizes(a.size, b.size) : 0) ||
      compareText(a.name, b.name),
  );
}
