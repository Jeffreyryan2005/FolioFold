import { PDFDocument, rgb, StandardFonts, degrees } from "pdf-lib";
import type { FolioPage, FolioSpec, ImposedSlot, ImpositionResult } from "./types";

const MM_TO_PT = 72 / 25.4;

export type PdfPlateMode = "combined" | "ink-a" | "ink-b";

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [0.1, 0.09, 0.08];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

/**
 * Converts arbitrary Unicode copy into safe WinAnsi (CP1252) text so pdf-lib's
 * built-in Type1 fonts never throw `WinAnsi cannot encode "..."` on math glyphs,
 * arrows, dashes, or user-pasted symbols/emoji.
 */
function toWinAnsi(input: string): string {
  const mapped = input
    .replace(/π/g, "pi")
    .replace(/Π/g, "Pi")
    .replace(/Δ/g, "Delta")
    .replace(/µ/g, "u")
    .replace(/μ/g, "u")
    .replace(/→/g, "->")
    .replace(/←/g, "<-")
    .replace(/↔/g, "<->")
    .replace(/−/g, "-")
    .replace(/[–—]/g, "-")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/≈/g, "~")
    .replace(/≠/g, "!=")
    .replace(/×/g, "x")
    .replace(/÷/g, "/")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, "...")
    .replace(/½/g, "1/2")
    .replace(/¼/g, "1/4")
    .replace(/¾/g, "3/4")
    .replace(/·/g, " - ");

  // Keep only printable ASCII + standard WinAnsi Latin-1 characters (0x20-0x7E, 0xA0-0xFF)
  let out = "";
  for (const ch of mapped) {
    const code = ch.codePointAt(0) ?? 0;
    if (ch === "\n" || ch === "\t") {
      out += ch;
    } else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
      out += ch;
    }
  }
  return out;
}

function wrapText(text: string, maxChars: number): string[] {
  const paragraphs = toWinAnsi(text).split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const w of words) {
      const candidate = current ? `${current} ${w}` : w;
      if (candidate.length > maxChars && current) {
        lines.push(current);
        current = w;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

/**
 * Generates a real, print-ready imposed PDF directly in the browser using `pdf-lib`.
 * Includes exact mm sheet size, fold lines, center slit markers (for quarter-zines),
 * registration crosshairs, creep offsets, rotation transforms, and optional risograph
 * single-ink master separation (`combined` | `ink-a` | `ink-b`).
 */
export async function generateImposedPdf(
  spec: FolioSpec,
  result: ImpositionResult,
  plate: PdfPlateMode = "combined",
): Promise<Uint8Array> {
  if (!result.canExport) {
    throw new Error(
      `Export blocked by ${result.blockersCount} printability error(s). Resolve blockers before exporting.`,
    );
  }

  const doc = await PDFDocument.create();
  doc.setTitle(toWinAnsi(`${spec.title} - FolioFold (${plate})`));
  doc.setAuthor(toWinAnsi(spec.authorName));
  doc.setSubject(toWinAnsi(`AWS Amplify Your Ideas - ${spec.binding} - hash ${result.impositionHash}`));
  doc.setCreator("FolioFold Imposition Engine");

  const serif = await doc.embedFont(StandardFonts.TimesRomanBold);
  const serifReg = await doc.embedFont(StandardFonts.TimesRoman);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const monoBold = await doc.embedFont(StandardFonts.CourierBold);

  const sheetW = result.sheetWidthMm * MM_TO_PT;
  const sheetH = result.sheetHeightMm * MM_TO_PT;

  const [ar, ag, ab] = hexToRgbTuple(spec.inkAHex);
  const [br, bg, bb] = hexToRgbTuple(spec.inkBHex);
  const inkA = plate === "ink-b" ? null : plate === "ink-a" ? rgb(0.08, 0.08, 0.08) : rgb(ar, ag, ab);
  const inkB = plate === "ink-a" ? null : plate === "ink-b" ? rgb(0.08, 0.08, 0.08) : rgb(br, bg, bb);
  const markColor = rgb(0.35, 0.34, 0.31);
  const paperBg = plate === "combined" ? rgb(0.975, 0.96, 0.93) : rgb(1, 1, 1);

  const pageByNum = new Map<number, FolioPage>();
  for (const p of spec.pages) {
    pageByNum.set(p.pageNumber, p);
  }

  const drawCrosshair = (pdfPage: ReturnType<PDFDocument["addPage"]>, x: number, y: number) => {
    const r = 6;
    pdfPage.drawLine({ start: { x: x - r, y }, end: { x: x + r, y }, thickness: 0.45, color: markColor });
    pdfPage.drawLine({ start: { x, y: y - r }, end: { x, y: y + r }, thickness: 0.45, color: markColor });
    pdfPage.drawCircle({ x, y, size: 3.2, borderColor: markColor, borderWidth: 0.45 });
  };

  const drawSlot = (
    pdfPage: ReturnType<PDFDocument["addPage"]>,
    slot: ImposedSlot,
    cols: number,
    rows: number,
  ) => {
    const slotW = sheetW / cols;
    const slotH = sheetH / rows;
    // PDF origin is bottom-left; row 0 is the top row
    const originX = slot.col * slotW;
    const originY = sheetH - (slot.row + 1) * slotH;

    // Creep shift: for saddle-stitch, nudge left-column page RIGHT toward center spine,
    // right-column page LEFT toward center spine.
    const creepPt = slot.creepOffsetMm * MM_TO_PT;
    const creepShiftX =
      spec.binding === "saddle-stitch"
        ? slot.col === 0
          ? creepPt
          : -creepPt
        : 0;

    const p = pageByNum.get(slot.pageNumber);
    const padOuter = spec.outerMarginMm * MM_TO_PT;
    const padInner = spec.innerMarginMm * MM_TO_PT;
    const padTop = Math.max(18, spec.outerMarginMm * MM_TO_PT);

    // Optional tinted/solid page background fill
    const drawFilled = (color: ReturnType<typeof rgb>, opacity = 1) => {
      pdfPage.drawRectangle({
        x: originX + creepShiftX,
        y: originY,
        width: slotW,
        height: slotH,
        color,
        opacity,
      });
    };

    if (p) {
      if (p.bgTone === "ink-a" && inkA) drawFilled(inkA, 0.94);
      else if (p.bgTone === "ink-b" && inkB) drawFilled(inkB, 0.92);
      else if (p.bgTone === "tint" && inkB) drawFilled(inkB, 0.08);
      else drawFilled(paperBg, 1);
    }

    // Slot crop hairline border
    pdfPage.drawRectangle({
      x: originX,
      y: originY,
      width: slotW,
      height: slotH,
      borderColor: markColor,
      borderWidth: 0.3,
      opacity: 0.45,
    });

    // Safe text box bounds (respecting rotation)
    const cx = originX + slotW / 2 + creepShiftX;
    const cy = originY + slotH / 2;

    const fgPrimary =
      p?.bgTone === "ink-a" || p?.bgTone === "ink-b"
        ? rgb(0.98, 0.96, 0.93)
        : inkA ?? rgb(0.65, 0.65, 0.65);
    const fgAccent =
      p?.bgTone === "ink-a"
        ? inkB ?? rgb(0.98, 0.96, 0.93)
        : p?.bgTone === "ink-b"
          ? rgb(0.98, 0.96, 0.93)
          : inkB ?? inkA ?? rgb(0.2, 0.2, 0.2);

    const drawTextRot = (
      rawText: string,
      localX: number, // relative to slot center
      localY: number,
      size: number,
      font: typeof serif,
      color: ReturnType<typeof rgb>,
    ) => {
      const text = toWinAnsi(rawText);
      if (!text) return;
      if (slot.rotationDeg === 180) {
        pdfPage.drawText(text, {
          x: cx - localX,
          y: cy - localY,
          size,
          font,
          color,
          rotate: degrees(180),
        });
      } else {
        pdfPage.drawText(text, {
          x: cx + localX,
          y: cy + localY,
          size,
          font,
          color,
        });
      }
    };

    const innerLeft = -slotW / 2 + (slot.col === 0 ? padOuter : padInner);
    const topY = slotH / 2 - padTop;
    const maxWChars = Math.max(16, Math.floor((slotW - padOuter - padInner) / 5.2));
    const headChars = Math.max(10, Math.floor((slotW - padOuter - padInner) / (spec.binding === "saddle-stitch" ? 13 : 8.5)));

    // Small registration header
    if (p) {
      const showPrimary = plate !== "ink-b" || p.bgTone === "ink-b" || p.accentInk === "b";
      const showAccent = plate !== "ink-a" || p.bgTone === "ink-a";

      if (showAccent && p.kicker) {
        drawTextRot(p.kicker.toUpperCase(), innerLeft, topY - 8, slot.colsLabelSize ?? (spec.binding === "saddle-stitch" ? 8 : 6), monoBold, fgAccent);
      }

      if (showPrimary) {
        const headlineSize = spec.binding === "saddle-stitch" ? 22 : 12.5;
        const headLines = wrapText(p.headline || `Page ${p.pageNumber}`, headChars).slice(0, 3);
        let yCursor = topY - (spec.binding === "saddle-stitch" ? 40 : 25);
        for (const hl of headLines) {
          drawTextRot(hl, innerLeft, yCursor, headlineSize, serif, fgPrimary);
          yCursor -= headlineSize * 1.12;
        }

        // Rule accent
        if (showAccent) {
          const ruleY = yCursor - 4;
          const x1 = slot.rotationDeg === 180 ? cx - innerLeft : cx + innerLeft;
          const x2 = slot.rotationDeg === 180 ? cx - (innerLeft + slotW * 0.25) : cx + (innerLeft + slotW * 0.25);
          const ry = slot.rotationDeg === 180 ? cy - ruleY : cy + ruleY;
          pdfPage.drawLine({ start: { x: x1, y: ry }, end: { x: x2, y: ry }, thickness: 1.5, color: fgAccent });
        }

        yCursor -= spec.binding === "saddle-stitch" ? 22 : 15;
        const bodySize = spec.binding === "saddle-stitch" ? 10.5 : 6.7;
        const bodyLines = wrapText(p.body, maxWChars).slice(0, spec.binding === "saddle-stitch" ? 18 : 11);
        for (const bl of bodyLines) {
          drawTextRot(bl, innerLeft, yCursor, bodySize, serifReg, fgPrimary);
          yCursor -= bodySize * 1.38;
        }

        if (p.pullQuote && showAccent) {
          const quoteSize = spec.binding === "saddle-stitch" ? 10 : 6.2;
          const qLines = wrapText(`"${p.pullQuote}"`, Math.max(14, maxWChars - 4)).slice(0, 3);
          let qY = -slotH / 2 + (spec.binding === "saddle-stitch" ? 64 : 38);
          for (const ql of qLines) {
            drawTextRot(ql, innerLeft, qY, quoteSize, monoBold, fgAccent);
            qY -= quoteSize * 1.3;
          }
        }
      }

      // Folio footer + page number
      const footY = -slotH / 2 + (spec.binding === "saddle-stitch" ? 20 : 12);
      drawTextRot(
        `${String(slot.pageNumber).padStart(2, "0")} · ${slot.rotationDeg}°`,
        innerLeft,
        footY,
        spec.binding === "saddle-stitch" ? 7.5 : 5.5,
        mono,
        fgAccent,
      );
    }
  };

  for (const sheet of result.sheets) {
    const sides: Array<{ name: "front" | "back"; slots: ImposedSlot[] }> = [
      { name: "front", slots: sheet.front },
    ];
    if (sheet.back.length > 0) sides.push({ name: "back", slots: sheet.back });

    for (const side of sides) {
      const pdfPage = doc.addPage([sheetW, sheetH]);
      pdfPage.drawRectangle({ x: 0, y: 0, width: sheetW, height: sheetH, color: paperBg });

      for (const slot of side.slots) {
        drawSlot(pdfPage, slot, sheet.cols, sheet.rows);
      }

      // Fold & cut lines
      for (const fl of sheet.foldLines) {
        const dashArray = fl.kind === "cut" ? [3, 2] : [6, 5];
        const lineColor = fl.kind === "cut" ? rgb(0.84, 0.25, 0.14) : markColor;
        const thickness = fl.kind === "cut" ? 1.1 : 0.6;

        if (fl.axis === "x") {
          const x = fl.at * sheetW;
          pdfPage.drawLine({
            start: { x, y: 10 },
            end: { x, y: sheetH - 10 },
            thickness,
            color: lineColor,
            dashArray,
          });
        } else {
          const y = (1 - fl.at) * sheetH;
          const isQuarterSlit = spec.binding === "quarter-zine" && fl.kind === "cut";
          pdfPage.drawLine({
            start: { x: isQuarterSlit ? sheetW * 0.25 : 10, y },
            end: { x: isQuarterSlit ? sheetW * 0.75 : sheetW - 10, y },
            thickness,
            color: lineColor,
            dashArray,
          });
        }
      }

      // Registration crosshairs in outer corners
      drawCrosshair(pdfPage, 16, 16);
      drawCrosshair(pdfPage, sheetW - 16, 16);
      drawCrosshair(pdfPage, 16, sheetH - 16);
      drawCrosshair(pdfPage, sheetW - 16, sheetH - 16);

      // Press slug metadata line (tiny margin edge strip)
      const plateLabel =
        plate === "ink-a"
          ? `MASTER A: ${spec.inkAName.toUpperCase()}`
          : plate === "ink-b"
            ? `MASTER B: ${spec.inkBName.toUpperCase()}`
            : "COMBINED PRESS PROOF";
      pdfPage.drawText(
        toWinAnsi(
          `FOLIOFOLD - ${spec.title.toUpperCase()} - ${sheet.label.toUpperCase()} - ${side.name.toUpperCase()} - ${plateLabel} - CREEP ${sheet.sheetCreepMm.toFixed(2)}MM - HASH ${result.impositionHash}`,
        ),
        { x: 30, y: 6, size: 5.5, font: mono, color: markColor },
      );
    }
  }

  return doc.save();
}

// Type guard extension for optional slot label size
declare module "./types" {
  interface ImposedSlot {
    colsLabelSize?: number;
  }
}
