/** Lays a plan out as a printable Excel sheet: rounds 1-4, rounds 5-8, then games per player. */
import type { Format } from "../scouting.ts";
import { buildXlsx, type Cell } from "../xlsx.ts";
import { FORMAT_LABEL, gameCounts, sittingOut, type Plan } from "./plan.ts";

const GREEN = "A9D08E";
const YELLOW = "FFD966";
const GRAY = "D9D9D9";
const GAME_FILL: Record<Format, string | undefined> = { mixed: undefined, womens: "D5A6BD", mens: "9FC5E8" };

const FIRST_ROW = 3;
const ROUND_ROWS = 8; // title, header, 4 games, sitting out, and a blank row
const COUNTS_COL = 9;

export function planWorkbook(title: string, plan: Plan, formats: Format[][]) {
  return buildXlsx({
    name: "Lineup",
    widths: [10, 22, 22, 3, 10, 22, 22, 3, 22, 8, 8, 10, 16],
    cells: [
      { row: 1, col: 1, value: title, style: { bold: true, size: 14 }, span: 13 },
      ...plan.rounds.flatMap((_, round) => roundCells(plan, formats, round)),
      ...countCells(plan, formats),
    ],
  });
}

function roundCells(plan: Plan, formats: Format[][], round: number): Cell[] {
  const top = FIRST_ROW + (round % 4) * ROUND_ROWS;
  const left = round < 4 ? 1 : 5;
  const mixed = formats[round][0] === "mixed";
  const heads = mixed ? ["Type", "Player 1 (M)", "Player 2 (F)"] : ["Type", "Player 1", "Player 2"];
  const resting = sittingOut(plan, round).join(", ") || "nobody";

  return [
    {
      row: top, col: left, span: 3,
      value: `Round ${round + 1} - ${mixed ? "Mixed" : "Gendered"}`,
      style: { fill: mixed ? GREEN : YELLOW, bold: true, center: true, border: true },
    },
    ...heads.map((value, i): Cell => ({ row: top + 1, col: left + i, value, style: { fill: GRAY, bold: true, border: true } })),
    ...plan.rounds[round].flatMap((pair, game): Cell[] => {
      const format = formats[round][game];
      const row = top + 2 + game;
      return [
        { row, col: left, value: FORMAT_LABEL[format], style: { fill: GAME_FILL[format], border: true } },
        { row, col: left + 1, value: pair[0], style: { border: true } },
        { row, col: left + 2, value: pair[1], style: { border: true } },
      ];
    }),
    { row: top + 6, col: left, span: 3, value: `Sitting out: ${resting}`, style: { size: 9 } },
  ];
}

function countCells(plan: Plan, formats: Format[][]): Cell[] {
  const line = (row: number, values: (string | number)[], style: Cell["style"]) =>
    values.map((value, i): Cell => ({ row, col: COUNTS_COL + i, value, style }));
  return [
    ...line(FIRST_ROW, ["Player", "Games", "Mixed", "Gendered", "Sits out"], { fill: GRAY, bold: true, border: true }),
    ...gameCounts(plan, formats).flatMap((p, i) =>
      line(FIRST_ROW + 1 + i, [p.name, p.games, p.mixed, p.gendered, p.sitsOut.map((r) => `R${r}`).join(", ")], { border: true }),
    ),
  ];
}
