import type {
  BindingMode,
  FolioPage,
  FolioSpec,
  ImposedSheet,
  ImposedSlot,
  ImpositionResult,
  InkCoverageEstimate,
  PrintabilityIssue,
  SheetSizeKey,
} from "./types";

/** Landscape physical sheet dimensions in millimeters (width > height) */
export const SHEET_DIMENSIONS_MM: Record<
  SheetSizeKey,
  { label: string; widthMm: number; heightMm: number; region: string }
> = {
  A4: { label: "A4 (297 × 210 mm)", widthMm: 297, heightMm: 210, region: "ISO" },
  LETTER: {
    label: "US Letter (279 × 216 mm)",
    widthMm: 279.4,
    heightMm: 215.9,
    region: "NA",
  },
  A3: { label: "A3 (420 × 297 mm)", widthMm: 420, heightMm: 297, region: "ISO" },
  TABLOID: {
    label: "Tabloid (432 × 279 mm)",
    widthMm: 431.8,
    heightMm: 279.4,
    region: "NA",
  },
};

export const PAPER_STOCKS = [
  { gsm: 70, caliperMm: 0.088, label: "70 gsm Newsprint (0.088 mm)" },
  { gsm: 80, caliperMm: 0.100, label: "80 gsm Copy / Bond (0.100 mm)" },
  { gsm: 100, caliperMm: 0.125, label: "100 gsm Uncoated Text (0.125 mm)" },
  { gsm: 120, caliperMm: 0.150, label: "120 gsm Munken Lynx (0.150 mm)" },
  { gsm: 160, caliperMm: 0.210, label: "160 gsm Card / Cover (0.210 mm)" },
  { gsm: 220, caliperMm: 0.295, label: "220 gsm Heavy Bristol (0.295 mm)" },
] as const;

/** Safe deterministic FNV-1a 32-bit hash for reproducible imposition snapshots */
function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Exact classic saddle-stitch (folio) imposition bijection.
 * For N pages (multiple of 4), produces S = N/4 duplex sheets:
 *   Sheet i (0 = outermost):
 *     Front: [N - 2i, 1 + 2i]
 *     Back:  [2 + 2i, N - 1 - 2i]
 *
 * Notice the invariant: on every side, left + right = N + 1.
 */
function buildSaddleStitchSheets(spec: FolioSpec): {
  sheets: ImposedSheet[];
  totalCreepMm: number;
  spineThicknessMm: number;
} {
  const N = spec.pageCount;
  const S = Math.ceil(N / 4);
  const sheets: ImposedSheet[] = [];
  // Shingling formula: inner sheets travel around the thickness of outer sheets.
  // Each folded sheet adds 2 * caliperMm to the stack; inner sheet offset = i * pi/2 * caliperMm
  // (practical print-shop rule: ~1.5 * caliperMm per sheet step for folded uncoated stock, simplified cleanly to round2).
  const stepCreep = spec.caliperMm * Math.PI * 0.5;
  const totalCreepMm = round2(Math.max(0, S - 1) * stepCreep);
  const spineThicknessMm = round2(S * 2 * spec.caliperMm);

  for (let i = 0; i < S; i++) {
    const frontLeft = N - 2 * i;
    const frontRight = 1 + 2 * i;
    const backLeft = 2 + 2 * i;
    const backRight = N - 1 - 2 * i;
    const creep = round2(i * stepCreep);
    const shortEdgeFlip = spec.duplexFlip === "short-edge";
    const backRotation: 0 | 180 = spec.duplexFlip === "long-edge" ? 180 : 0;

    const effOuter = round2(spec.outerMarginMm - creep);
    const effInner = round2(spec.innerMarginMm + (totalCreepMm - creep) * 0.5);

    const sheetLabel =
      i === 0
        ? "Sheet 1 · Outer Cover Wrap"
        : i === S - 1
          ? `Sheet ${i + 1} · Center Spread`
          : `Sheet ${i + 1} · Inner Folio`;

    const mkSlot = (
      pageNumber: number,
      side: "front" | "back",
      col: number,
      rot: 0 | 180,
    ): ImposedSlot => {
      const isLeft = col === 0;
      const role =
        pageNumber === 1
          ? "Front Cover"
          : pageNumber === N
            ? "Back Cover"
            : i === S - 1 && (pageNumber === N / 2 || pageNumber === N / 2 + 1)
              ? "Center Spread"
              : isLeft
                ? "Verso (Left)"
                : "Recto (Right)";

      const pairSum = N + 1;
      const flipNote =
        side === "back"
          ? shortEdgeFlip
            ? "Printer flips on the short edge, so the back stays upright (0°)."
            : "Printer flips on the long edge, so the back rotates 180° to stay upright after folding."
          : "Front press side stays upright (0°).";

      const proofWhy =
        `Invariant pLeft + pRight = ${pairSum} puts p.${pageNumber} at Sheet ${i + 1} ${side.toUpperCase()} (${isLeft ? "left" : "right"}). ` +
        `${flipNote} ` +
        (creep > 0
          ? `Because ${i} outer sheet${i === 1 ? "" : "s"} (${round2(i * 2 * spec.caliperMm)} mm) wrap outside it, content shifts ${creep.toFixed(2)} mm toward the spine (outer margin becomes ${effOuter.toFixed(2)} mm).`
          : `Outermost sheet establishes the reference trim edge (0.00 mm creep shift).`);

      return {
        pageNumber,
        sheetIndex: i,
        side,
        col,
        row: 0,
        rotationDeg: rot,
        creepOffsetMm: creep,
        effectiveOuterMarginMm: effOuter,
        effectiveInnerMarginMm: effInner,
        role,
        proofWhy,
      };
    };

    sheets.push({
      sheetIndex: i,
      label: sheetLabel,
      cols: 2,
      rows: 1,
      front: [
        mkSlot(frontLeft, "front", 0, 0),
        mkSlot(frontRight, "front", 1, 0),
      ],
      back: [
        mkSlot(backLeft, "back", 0, backRotation),
        mkSlot(backRight, "back", 1, backRotation),
      ],
      foldLines: [
        {
          axis: "x",
          at: 0.5,
          kind: "valley",
          note: "Center spine fold (staple / saddle-stitch)",
        },
      ],
      sheetCreepMm: creep,
    });
  }

  return { sheets, totalCreepMm, spineThicknessMm };
}

/**
 * Exact 1-sheet 8-page quarter-fold pocket zine (the classic DIY slit-and-fold map):
 * Single-sided 4×2 grid:
 *   Top row    (rotated 180°): [p.5, p.4, p.3, p.2]
 *   Bottom row (upright 0°):   [p.6, p.7, p.8, p.1]
 *   Center horizontal slit cuts between cols 1..3 (x = 0.25 to 0.75, y = 0.5).
 */
function buildQuarterZineSheets(spec: FolioSpec): {
  sheets: ImposedSheet[];
  totalCreepMm: number;
  spineThicknessMm: number;
} {
  const layout: Array<{
    page: number;
    row: number;
    col: number;
    rot: 0 | 180;
    note: string;
  }> = [
    {
      page: 5,
      row: 0,
      col: 0,
      rot: 180,
      note: "Folds backward over p.6; vertical fold flips it upright on the interior left.",
    },
    {
      page: 4,
      row: 0,
      col: 1,
      rot: 180,
      note: "Sits above the center slit; opens into the middle spread opposite p.5.",
    },
    {
      page: 3,
      row: 0,
      col: 2,
      rot: 180,
      note: "Flips down across the horizontal fold to face p.2 on the first interior spread.",
    },
    {
      page: 2,
      row: 0,
      col: 3,
      rot: 180,
      note: "Rotates 180° so folding the top row behind the bottom turns p.2 upright directly behind the cover (p.1).",
    },
    {
      page: 6,
      row: 1,
      col: 0,
      rot: 0,
      note: "Anchored upright on the lower-left edge; becomes the right half of spread p.6–7.",
    },
    {
      page: 7,
      row: 1,
      col: 1,
      rot: 0,
      note: "Forms the interior spread before the back cover after the center slit pushes outward.",
    },
    {
      page: 8,
      row: 1,
      col: 2,
      rot: 0,
      note: "Becomes the back cover once the accordion wraps closed behind p.1.",
    },
    {
      page: 1,
      row: 1,
      col: 3,
      rot: 0,
      note: "Front cover anchor panel — stays upright (0°) at bottom-right before and after folding.",
    },
  ];

  const creep = round2(spec.caliperMm * 2.2);
  const front: ImposedSlot[] = layout.map((item) => ({
    pageNumber: item.page,
    sheetIndex: 0,
    side: "front",
    col: item.col,
    row: item.row,
    rotationDeg: item.rot,
    creepOffsetMm: item.col === 1 || item.col === 2 ? creep : 0,
    effectiveOuterMarginMm: round2(spec.outerMarginMm - (item.col === 1 || item.col === 2 ? creep * 0.4 : 0)),
    effectiveInnerMarginMm: round2(spec.innerMarginMm),
    role:
      item.page === 1
        ? "Front Cover"
        : item.page === 8
          ? "Back Cover"
          : `Panel ${item.page}`,
    proofWhy: `Quarter-fold 4×2 map places p.${item.page} at row ${item.row + 1}, col ${item.col + 1} (${item.rot}°). ${item.note}`,
  }));

  return {
    sheets: [
      {
        sheetIndex: 0,
        label: "Single-Sided 4×2 Sheet (Zero Staples)",
        cols: 4,
        rows: 2,
        front,
        back: [],
        foldLines: [
          { axis: "y", at: 0.5, kind: "valley", note: "Long horizontal fold" },
          {
            axis: "x",
            at: 0.25,
            kind: "mountain",
            note: "Quarter fold (left)",
          },
          {
            axis: "x",
            at: 0.5,
            kind: "mountain",
            note: "Center diamond push fold",
          },
          {
            axis: "x",
            at: 0.75,
            kind: "mountain",
            note: "Quarter fold (right)",
          },
          {
            axis: "y",
            at: 0.5,
            kind: "cut",
            note: "Scissors slit ONLY between middle 2 panels (25%→75%)",
          },
        ],
        sheetCreepMm: creep,
      },
    ],
    totalCreepMm: creep,
    spineThicknessMm: round2(spec.caliperMm * 8),
  };
}

/**
 * Concertina / Accordion fold:
 * Single-sided N-panel strip (4 or 8 panels) arranged in 1 row for 4 panels, or 2×4 cut-and-join for 8 panels.
 */
function buildAccordionSheets(spec: FolioSpec): {
  sheets: ImposedSheet[];
  totalCreepMm: number;
  spineThicknessMm: number;
} {
  const N = spec.pageCount;
  const cols = 4;
  const rows = N > 4 ? 2 : 1;
  const sheets: ImposedSheet[] = [];
  const front: ImposedSlot[] = [];

  for (let p = 1; p <= N; p++) {
    const idx = p - 1;
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const foldKind = col % 2 === 0 ? "mountain" : "valley";
    front.push({
      pageNumber: p,
      sheetIndex: 0,
      side: "front",
      col,
      row,
      rotationDeg: 0,
      creepOffsetMm: 0,
      effectiveOuterMarginMm: round2(spec.outerMarginMm),
      effectiveInnerMarginMm: round2(spec.innerMarginMm),
      role:
        p === 1
          ? "Opening Panel"
          : p === N
            ? "Closing Panel"
            : `Concertina ${p}`,
      proofWhy: `Accordion sequence runs left-to-right at 0° rotation: p.${p} sits at row ${row + 1}, col ${col + 1}. Alternating ${foldKind} crease creates a self-standing zigzag display.`,
    });
  }

  const foldLines: ImposedSheet["foldLines"] = [
    { axis: "x", at: 0.25, kind: "mountain", note: "Crease 1 (mountain)" },
    { axis: "x", at: 0.5, kind: "valley", note: "Crease 2 (valley)" },
    { axis: "x", at: 0.75, kind: "mountain", note: "Crease 3 (mountain)" },
  ];
  if (rows === 2) {
    foldLines.push({
      axis: "y",
      at: 0.5,
      kind: "cut",
      note: "Cut horizontally and butt-tape p.4 edge to p.5 edge for continuous 8-panel strip",
    });
  }

  sheets.push({
    sheetIndex: 0,
    label: rows === 2 ? "Concertina Strip (2 × 4 Panels)" : "Concertina Strip (4 Panels)",
    cols,
    rows,
    front,
    back: [],
    foldLines,
    sheetCreepMm: 0,
  });

  return {
    sheets,
    totalCreepMm: 0,
    spineThicknessMm: round2(spec.caliperMm * N),
  };
}

/** Estimates real ink plate coverage % from layout density & tone assignments */
function estimateInkCoverage(spec: FolioSpec): InkCoverageEstimate {
  if (spec.pages.length === 0) {
    return {
      inkAPercent: 0,
      inkBPercent: 0,
      totalPercent: 0,
      estimatedCostPer100Usd: 0,
      passCount: spec.inkMode === "mono" ? 1 : spec.inkMode === "two-ink" ? 2 : 4,
    };
  }

  let aSum = 0;
  let bSum = 0;
  for (const p of spec.pages) {
    const textWeight = Math.min(18, (p.headline.length + p.body.length) / 35);
    if (p.bgTone === "ink-a") {
      aSum += 74;
      bSum += p.accentInk === "b" || p.accentInk === "duotone" ? 12 + textWeight * 0.4 : 0;
    } else if (p.bgTone === "ink-b") {
      bSum += 72;
      aSum += 10 + textWeight * 0.4;
    } else if (p.bgTone === "tint") {
      aSum += 10 + textWeight * 0.8;
      bSum += 18 + (p.layoutKind === "diagram" ? 16 : 6);
    } else {
      aSum += 8 + textWeight;
      bSum +=
        p.accentInk === "b"
          ? 9 + (p.layoutKind === "cover" || p.layoutKind === "manifesto" ? 14 : 4)
          : p.accentInk === "duotone"
            ? 14
            : 2;
    }
  }

  const count = spec.pages.length;
  const inkAPercent = round2(Math.min(100, aSum / count));
  const inkBPercent =
    spec.inkMode === "mono" ? 0 : round2(Math.min(100, bSum / count));
  const totalPercent = round2(inkAPercent + inkBPercent);
  const physicalSheets =
    spec.binding === "saddle-stitch" ? Math.ceil(spec.pageCount / 4) : 1;
  const passCount =
    spec.inkMode === "mono" ? 1 : spec.inkMode === "two-ink" ? 2 : 4;
  // Realistic indie risograph / copy-shop unit cost per 100 zines:
  // paper (~$0.035/sheet * sheets * 100) + masters ($1.50/pass) + ink coverage ($0.008/sheet/10% coverage)
  const cost =
    physicalSheets * 100 * 0.035 +
    passCount * 1.5 +
    physicalSheets * 100 * (totalPercent / 100) * 0.04;

  return {
    inkAPercent,
    inkBPercent,
    totalPercent,
    estimatedCostPer100Usd: round2(cost),
    passCount,
  };
}

/**
 * HARD PRINTABILITY REFUSAL GATE:
 * Checks physical reality BEFORE exporting PDF — refuses destructive/impossible jobs
 * instead of silently wasting paper and ink.
 */
function evaluatePrintability(
  spec: FolioSpec,
  sheets: ImposedSheet[],
  trimW: number,
  trimH: number,
  totalCreepMm: number,
): PrintabilityIssue[] {
  const issues: PrintabilityIssue[] = [];

  // 1. Binding <-> Page count feasibility
  if (spec.binding === "quarter-zine" && spec.pageCount !== 8) {
    issues.push({
      id: "page-count-quarter",
      severity: "blocker",
      code: "IMP-01",
      title: "Quarter-fold one-sheet zine requires exactly 8 pages",
      detail: `Selected page count is ${spec.pageCount}. A 4×2 slit-and-fold sheet geometrically produces 8 panels — extra or missing panels cannot fold closed.`,
      fixAction: "Switch page count to 8, or change binding to Saddle-Stitch.",
      affectedPages: [],
    });
  } else if (spec.binding === "saddle-stitch" && spec.pageCount % 4 !== 0) {
    issues.push({
      id: "page-count-saddle",
      severity: "blocker",
      code: "IMP-02",
      title: "Saddle-stitch requires a multiple of 4 pages",
      detail: `Each folded sheet contributes 4 printed faces (2 front, 2 back). ${spec.pageCount} pages leaves blank orphan faces.`,
      fixAction: "Set page count to 4, 8, 12, or 16.",
      affectedPages: [],
    });
  } else if (
    spec.binding === "accordion" &&
    spec.pageCount !== 4 &&
    spec.pageCount !== 8
  ) {
    issues.push({
      id: "page-count-accordion",
      severity: "blocker",
      code: "IMP-03",
      title: "Accordion layout supports 4 or 8 panels",
      detail: `${spec.pageCount} panels does not divide cleanly into a printable 4-column strip.`,
      fixAction: "Set page count to 4 or 8.",
      affectedPages: [],
    });
  }

  // 2. Saddle-stitch duplex trap
  if (spec.binding === "saddle-stitch" && spec.duplexFlip === "single-sided") {
    issues.push({
      id: "duplex-missing",
      severity: "blocker",
      code: "PRT-01",
      title: "Saddle-stitch cannot be printed single-sided",
      detail: "Duplex flipping is required so back faces align behind front faces across the center fold.",
      fixAction: "Select Short-Edge Flip (recommended) or Long-Edge Flip.",
      affectedPages: [],
    });
  }

  // 3. Outer margin crushed by shingling creep (the #1 real-world zine failure!)
  const minEffectiveOuter = Math.min(
    ...sheets.flatMap((s) =>
      [...s.front, ...s.back].map((slot) => slot.effectiveOuterMarginMm),
    ),
  );
  if (minEffectiveOuter < 4) {
    const affected = sheets.flatMap((s) =>
      [...s.front, ...s.back]
        .filter((slot) => slot.effectiveOuterMarginMm < 4)
        .map((slot) => slot.pageNumber),
    );
    issues.push({
      id: "creep-clip",
      severity: "blocker",
      code: "CRP-01",
      title: `Shingling creep clips inner sheet margin (${minEffectiveOuter.toFixed(2)} mm left)`,
      detail: `Total stack creep is ${totalCreepMm.toFixed(2)} mm on ${spec.paperGsm} gsm stock (${spec.caliperMm} mm caliper). Outer margins below 4.00 mm get sliced off when trimming the fore-edge.`,
      fixAction: `Increase Outer Margin to at least ${Math.ceil(4 + totalCreepMm)} mm or step down to 80 gsm stock.`,
      affectedPages: Array.from(new Set(affected)).sort((a, b) => a - b),
    });
  } else if (minEffectiveOuter < 6) {
    issues.push({
      id: "creep-tight",
      severity: "warning",
      code: "CRP-02",
      title: `Tight outer margin after creep (${minEffectiveOuter.toFixed(2)} mm)`,
      detail: `Home desktop printers typically skew ±1.5 mm during duplex feed. Margin may look uneven on inner pages.`,
      fixAction: `Raise Outer Margin to ${Math.ceil(6.5 + totalCreepMm)} mm for forgiving home trimming.`,
      affectedPages: [],
    });
  }

  // 4. Inner gutter too small for binding fold
  if (spec.binding === "saddle-stitch" && spec.innerMarginMm < 7) {
    issues.push({
      id: "gutter-tight",
      severity: "warning",
      code: "GUT-01",
      title: `Spine gutter is narrow (${spec.innerMarginMm} mm)`,
      detail: "Text placed closer than 7 mm to a folded staple spine becomes hard to read without flattening the booklet.",
      fixAction: "Increase Inner Margin to 10–12 mm.",
      affectedPages: [],
    });
  }

  // 5. Minimum printable live-area check
  const liveW = trimW - spec.innerMarginMm - spec.outerMarginMm;
  const liveH = trimH - spec.outerMarginMm * 2;
  if (liveW < 45 || liveH < 60) {
    issues.push({
      id: "live-area-tiny",
      severity: "blocker",
      code: "DIM-01",
      title: "Printable live area collapsed",
      detail: `Margins leave only ${round2(liveW)} × ${round2(liveH)} mm of content space per page.`,
      fixAction: "Reduce margins or move to a larger press sheet (A3 / Tabloid).",
      affectedPages: [],
    });
  }

  // 6. Bleed vs. Bleed-free printer note
  if (spec.bleedMm > 6) {
    issues.push({
      id: "bleed-wide",
      severity: "warning",
      code: "BLD-01",
      title: `Unusually wide bleed (${spec.bleedMm} mm)`,
      detail: "Standard commercial/risograph bleed is 3 mm. Excessive bleed shrinks usable trim area.",
      fixAction: "Set bleed to 2–3 mm.",
      affectedPages: [],
    });
  }

  // 7. Low-DPI raster image refusal
  const lowDpiPages = spec.pages
    .filter((p) => p.imageDpi !== null && p.imageDpi < 150)
    .map((p) => p.pageNumber);
  if (lowDpiPages.length > 0) {
    issues.push({
      id: "low-dpi",
      severity: "blocker",
      code: "IMG-01",
      title: `Low-resolution artwork (< 150 DPI) on page${lowDpiPages.length > 1 ? "s" : ""} ${lowDpiPages.join(", ")}`,
      detail: "Raster artwork under 150 DPI prints visibly pixelated on uncoated paper and triggers muddy halftone rosettes on risograph drums.",
      fixAction: "Replace artwork with >= 300 DPI source (or switch to vector diagram).",
      affectedPages: lowDpiPages,
    });
  }

  // 8. Heavy cardstock home-printer advisory
  if (spec.paperGsm >= 200 && spec.binding === "saddle-stitch" && spec.pageCount >= 12) {
    issues.push({
      id: "heavy-stock-crack",
      severity: "warning",
      code: "STK-01",
      title: `Heavy ${spec.paperGsm} gsm stock may crack at the spine`,
      detail: "Folding 3+ sheets of 200+ gsm cover stock without pre-scoring causes fiber cracking along ink-heavy covers.",
      fixAction: "Score with a bone folder first, or use 100–120 gsm for inner sheets.",
      affectedPages: [1, spec.pageCount],
    });
  }

  if (issues.length === 0) {
    issues.push({
      id: "preflight-pass",
      severity: "ok",
      code: "PRE-OK",
      title: "Preflight clear — safe to send to press",
      detail: `Geometry, creep offset (${totalCreepMm.toFixed(2)} mm), duplex orientation, and safe margins all pass physical print checks.`,
      fixAction: "Export the duplex PDF and print at 100% scale (disable 'Fit to Page').",
      affectedPages: [],
    });
  }

  return issues;
}

/**
 * Computes the complete deterministic imposition plan, fold proofs, creep offsets,
 * ink coverage cost estimate, and hard printability refusal verdict for a FolioSpec.
 */
export function computeImposition(spec: FolioSpec): ImpositionResult {
  const sheet = SHEET_DIMENSIONS_MM[spec.sheetSize];
  const layoutBuilt =
    spec.binding === "quarter-zine"
      ? buildQuarterZineSheets(spec)
      : spec.binding === "accordion"
        ? buildAccordionSheets(spec)
        : buildSaddleStitchSheets(spec);

  const firstSheet = layoutBuilt.sheets[0]!;
  const trimPageWidthMm = round2(sheet.widthMm / firstSheet.cols);
  const trimPageHeightMm = round2(sheet.heightMm / firstSheet.rows);

  const issues = evaluatePrintability(
    spec,
    layoutBuilt.sheets,
    trimPageWidthMm,
    trimPageHeightMm,
    layoutBuilt.totalCreepMm,
  );

  const blockersCount = issues.filter((i) => i.severity === "blocker").length;
  const warningsCount = issues.filter((i) => i.severity === "warning").length;
  const inkCoverage = estimateInkCoverage(spec);

  const fingerprintInput = JSON.stringify({
    binding: spec.binding,
    sheetSize: spec.sheetSize,
    pageCount: spec.pageCount,
    paperGsm: spec.paperGsm,
    caliperMm: spec.caliperMm,
    bleedMm: spec.bleedMm,
    innerMarginMm: spec.innerMarginMm,
    outerMarginMm: spec.outerMarginMm,
    duplexFlip: spec.duplexFlip,
    inkMode: spec.inkMode,
    pages: spec.pages.map((p: FolioPage) => `${p.pageNumber}:${p.headline}:${p.bgTone}:${p.accentInk}:${p.imageDpi}`),
  });

  return {
    sheetWidthMm: sheet.widthMm,
    sheetHeightMm: sheet.heightMm,
    trimPageWidthMm,
    trimPageHeightMm,
    physicalSheetCount: layoutBuilt.sheets.length,
    signatureCount: 1,
    totalCreepMm: layoutBuilt.totalCreepMm,
    spineThicknessMm: layoutBuilt.spineThicknessMm,
    sheets: layoutBuilt.sheets,
    issues,
    canExport: blockersCount === 0,
    blockersCount,
    warningsCount,
    inkCoverage,
    impositionHash: fnv1aHex(fingerprintInput),
  };
}
