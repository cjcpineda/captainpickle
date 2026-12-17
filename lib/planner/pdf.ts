/** Draws a plan as a one-page PDF to print or share: the rounds with room for points, then games per player. */
import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import type { Format } from "../scouting.ts";
import { FORMAT_LABEL, gameCounts, isPlanned, sittingOut, type Pair, type Plan } from "./plan.ts";

export type PlanHeading = { team: string; date: string };

// Sizes are in points: 72 to an inch, on US Letter paper.
const PAGE = { width: 612, height: 792, margin: 36 };
const GAP = 18;
const COLUMN = (PAGE.width - 2 * PAGE.margin - GAP) / 2;
const ROUND_HEIGHT = 130;
const ROW_HEIGHT = 20;
const POINTS_WIDTH = 30;
const COUNT_COLUMNS = 3;

const INK = rgb(0.07, 0.09, 0.11);
const GRAY = rgb(0.42, 0.45, 0.5);
const LINE = rgb(0.8, 0.82, 0.85);
const RED = rgb(0.84, 0.04, 0.04);
const WHITE = rgb(1, 1, 1);

type TextOptions = { size?: number; bold?: boolean; color?: typeof INK; maxWidth?: number; lines?: number };

export async function planPdf(heading: PlanHeading, plan: Plan, formats: Format[][]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(heading.date);
  const page = doc.addPage([PAGE.width, PAGE.height]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  // `y` is measured down from the top of the page. Text wraps onto `lines` lines, then shrinks to fit maxWidth.
  const text = (value: string, x: number, y: number, options: TextOptions = {}) => {
    const font = options.bold ? bold : regular;
    const safe = printable(value, font);
    const { size = 10, color = INK, maxWidth = Infinity, lines = 1 } = options;
    const room = lines === 1 ? maxWidth : maxWidth * lines * 0.85; // wrapped lines rarely fill up completely
    const fitted = Math.min(size, (size * room) / font.widthOfTextAtSize(safe, size));
    const wrap = lines === 1 ? {} : { maxWidth, lineHeight: fitted * 1.15 };
    page.drawText(safe, { x, y: PAGE.height - y, size: fitted, font, color, ...wrap });
  };
  const line = (x: number, y: number, width: number) =>
    page.drawLine({ start: { x, y: PAGE.height - y }, end: { x: x + width, y: PAGE.height - y }, thickness: 0.75, color: LINE });
  const bar = (x: number, y: number, width: number, height: number, color: typeof INK) =>
    page.drawRectangle({ x, y: PAGE.height - y - height, width, height, color });

  const outline = (x: number, y: number, width: number, height: number) =>
    page.drawRectangle({ x, y: PAGE.height - y - height, width, height, borderColor: GRAY, borderWidth: 0.75 });

  const drawResting = (round: number, x: number, y: number, maxWidth: number, lines: number) => {
    if (!isPlanned(plan, round)) return; // only a finished round can say who's resting
    const resting = sittingOut(plan, round).join(", ") || "Nobody";
    text(`Sitting out: ${resting}`, x, y, { size: 8.5, color: GRAY, maxWidth, lines });
  };

  /** Practice: one line per court, "pair [points] vs [points] pair". Returns where the next thing can go. */
  const drawPractice = (top: number): number => {
    const courts = plan.rounds[0].length / 2;
    const rowHeight = courts > 2 ? 17 : 21;
    const box = { width: 34, height: rowHeight - 3 };
    const left = PAGE.margin;
    const right = PAGE.width - PAGE.margin;
    const namesLeft = left + 90;
    const middle = (namesLeft + right) / 2;
    const pairWidth = middle - 12 - box.width - 8 - namesLeft;
    const pairName = (pair: Pair) => pair.map((name) => name || "______________").join(" & ");

    let y = top;
    plan.rounds.forEach((pairs, round) => {
      line(left, y, right - left);
      text(`Round ${round + 1}`, left, y + 14, { bold: true });
      for (let court = 0; court < courts; court++) {
        const boxTop = y + 3 + court * rowHeight;
        const baseline = boxTop + box.height / 2 + 3.5;
        text(`Court ${court + 1}`, left + 52, baseline, { size: 9, color: GRAY });
        text(pairName(pairs[court * 2]), namesLeft, baseline, { maxWidth: pairWidth });
        outline(middle - 12 - box.width, boxTop, box.width, box.height);
        text("vs", middle - 5, baseline, { size: 9, color: GRAY });
        outline(middle + 12, boxTop, box.width, box.height);
        text(pairName(pairs[court * 2 + 1]), middle + 12 + box.width + 8, baseline, { maxWidth: pairWidth });
      }
      drawResting(round, namesLeft, y + courts * rowHeight + 11, right - namesLeft, 1);
      y += courts * rowHeight + 18;
    });
    return y;
  };

  /** Match day: a box per round with our four pairs, and the points for us and them. */
  const drawMatchRound = (round: number, x: number, top: number) => {
    const oneFormat = new Set(formats[round]).size === 1;
    const label = oneFormat ? FORMAT_LABEL[formats[round][0]] : "Gendered";
    const pointsLeft = (i: number) => x + COLUMN - (2 - i) * (POINTS_WIDTH + 4) + 4;
    bar(x, top, COLUMN, 18, INK);
    text(`ROUND ${round + 1}`, x + 8, top + 13, { bold: true, color: WHITE });
    text(label, x + 66, top + 13, { size: 9, color: WHITE });
    ["Us", "Them"].forEach((side, i) => text(side, pointsLeft(i) + 1, top + 13, { size: 9, color: WHITE }));

    const nameLeft = x + (oneFormat ? 20 : 48);
    const nameWidth = (pointsLeft(0) - nameLeft - 16) / 2;
    plan.rounds[round].forEach((pair, game) => {
      const y = top + 34 + game * ROW_HEIGHT;
      text(oneFormat ? `${game + 1}` : FORMAT_LABEL[formats[round][game]], x + 4, y, { size: 9, color: GRAY });
      pair.forEach((name, spot) => {
        const left = nameLeft + spot * (nameWidth + 8);
        if (name) text(name, left, y, { maxWidth: nameWidth });
        line(left, y + 4, nameWidth); // an empty spot stays as a line to write on
      });
      [0, 1].forEach((i) => line(pointsLeft(i), y + 4, POINTS_WIDTH));
    });
    drawResting(round, x + 4, top + 34 + 4 * ROW_HEIGHT - 2, COLUMN - 8, 2);
  };

  const drawMatch = (top: number): number => {
    plan.rounds.forEach((_, round) => {
      drawMatchRound(round, PAGE.margin + (round % 2) * (COLUMN + GAP), top + Math.floor(round / 2) * ROUND_HEIGHT);
    });
    return top + 4 * ROUND_HEIGHT;
  };

  const drawCounts = (top: number) => {
    text("GAMES PER PLAYER", PAGE.margin, top, { bold: true });
    const counts = gameCounts(plan, formats);
    const rows = Math.ceil(counts.length / COUNT_COLUMNS);
    const width = (PAGE.width - 2 * PAGE.margin - (COUNT_COLUMNS - 1) * GAP) / COUNT_COLUMNS;
    const rowHeight = Math.min(16, (PAGE.height - PAGE.margin - top - 8) / rows); // a big roster gets tighter rows
    counts.forEach((player, i) => {
      const x = PAGE.margin + Math.floor(i / rows) * (width + GAP);
      const y = top + 8 + ((i % rows) + 0.75) * rowHeight;
      text(player.name, x, y, { maxWidth: width - 24 });
      text(`${player.games}`, x + width - 12, y, { bold: true });
      line(x, y + 3, width);
    });
  };

  bar(0, 0, PAGE.width, 6, RED);
  text(heading.date, PAGE.margin, 44, { size: 22, bold: true });
  text(heading.team, PAGE.margin, 62, { size: 11, color: GRAY });

  const roundsEnd = plan.kind === "practice" ? drawPractice(76) : drawMatch(78);
  drawCounts(roundsEnd + 16);

  return doc.save();
}

/** The PDF's built-in font covers Western European letters; anything else becomes "?" instead of failing. */
function printable(value: string, font: PDFFont): string {
  const supported = new Set(font.getCharacterSet());
  return [...value.normalize("NFC")].map((ch) => (supported.has(ch.codePointAt(0)!) ? ch : "?")).join("");
}
