import { describe, expect, it } from "vitest";
import { computeImposition } from "./imposition";
import { generateImposedPdf } from "./pdf-export";
import { SAMPLE_FOLIOS } from "./sample-folios";
import type { FolioSpec } from "./types";

function makeSaddle(pageCount: number, overrides: Partial<FolioSpec> = {}): FolioSpec {
  const base = SAMPLE_FOLIOS[1]!;
  return {
    ...base,
    id: `test-${pageCount}`,
    binding: "saddle-stitch",
    pageCount,
    pages: Array.from({ length: pageCount }, (_, i) => ({
      ...base.pages[i % base.pages.length]!,
      id: `p-${i + 1}`,
      pageNumber: i + 1,
    })),
    ...overrides,
  };
}

describe("FolioFold deterministic imposition engine", () => {
  it("satisfies bijection & pair-sum invariant (pLeft + pRight = N + 1) for saddle-stitch 4, 8, 12, 16", () => {
    for (const N of [4, 8, 12, 16]) {
      const res = computeImposition(makeSaddle(N));
      expect(res.physicalSheetCount).toBe(N / 4);
      expect(res.canExport).toBe(true);

      const seen: number[] = [];
      for (const sheet of res.sheets) {
        const [fL, fR] = sheet.front;
        const [bL, bR] = sheet.back;
        expect(fL!.pageNumber + fR!.pageNumber).toBe(N + 1);
        expect(bL!.pageNumber + bR!.pageNumber).toBe(N + 1);
        seen.push(fL!.pageNumber, fR!.pageNumber, bL!.pageNumber, bR!.pageNumber);
      }
      expect(seen.sort((a, b) => a - b)).toEqual(
        Array.from({ length: N }, (_, i) => i + 1),
      );
    }
  });

  it("rotates back press slots 180° for long-edge duplex and keeps 0° for short-edge", () => {
    const shortRes = computeImposition(makeSaddle(8, { duplexFlip: "short-edge" }));
    const longRes = computeImposition(makeSaddle(8, { duplexFlip: "long-edge" }));
    expect(shortRes.sheets[0]!.back.every((s) => s.rotationDeg === 0)).toBe(true);
    expect(longRes.sheets[0]!.back.every((s) => s.rotationDeg === 180)).toBe(true);
  });

  it("computes monotonically increasing creep for inner saddle-stitch sheets", () => {
    const res = computeImposition(makeSaddle(16, { paperGsm: 160, caliperMm: 0.21 }));
    const creeps = res.sheets.map((s) => s.sheetCreepMm);
    expect(creeps[0]).toBe(0);
    expect(creeps[1]!).toBeGreaterThan(creeps[0]!);
    expect(creeps[2]!).toBeGreaterThan(creeps[1]!);
    expect(creeps[3]!).toBeGreaterThan(creeps[2]!);
    expect(res.totalCreepMm).toBe(creeps[3]);
  });

  it("places all 8 pages cleanly in classic quarter-fold 4x2 slit zine", () => {
    const zine = SAMPLE_FOLIOS[0]!;
    const res = computeImposition(zine);
    expect(res.physicalSheetCount).toBe(1);
    expect(res.canExport).toBe(true);
    const front = res.sheets[0]!.front;
    expect(front.length).toBe(8);
    expect(front.filter((s) => s.row === 0).every((s) => s.rotationDeg === 180)).toBe(true);
    expect(front.filter((s) => s.row === 1).every((s) => s.rotationDeg === 0)).toBe(true);
    expect(front.map((s) => s.pageNumber).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("hard-refuses impossible / destructive print jobs", () => {
    // 1. Single-sided saddle-stitch
    const singleSided = computeImposition(makeSaddle(8, { duplexFlip: "single-sided" }));
    expect(singleSided.canExport).toBe(false);
    expect(singleSided.issues.some((i) => i.code === "PRT-01")).toBe(true);

    // 2. Non-multiple of 4 saddle-stitch
    const badCount = computeImposition(makeSaddle(10));
    expect(badCount.canExport).toBe(false);
    expect(badCount.issues.some((i) => i.code === "IMP-02")).toBe(true);

    // 3. Quarter-fold wrong page count
    const badQuarter = computeImposition({ ...SAMPLE_FOLIOS[0]!, pageCount: 12 });
    expect(badQuarter.canExport).toBe(false);
    expect(badQuarter.issues.some((i) => i.code === "IMP-01")).toBe(true);

    // 4. Creep crushing outer margin
    const crushed = computeImposition(
      makeSaddle(16, { paperGsm: 220, caliperMm: 0.295, outerMarginMm: 5 }),
    );
    expect(crushed.canExport).toBe(false);
    expect(crushed.issues.some((i) => i.code === "CRP-01")).toBe(true);

    // 5. Low-DPI artwork refusal
    const lowDpiSpec = makeSaddle(8);
    lowDpiSpec.pages[2]!.imageDpi = 72;
    const lowDpiRes = computeImposition(lowDpiSpec);
    expect(lowDpiRes.canExport).toBe(false);
    expect(lowDpiRes.issues.some((i) => i.code === "IMG-01")).toBe(true);
  });

  it("produces deterministic imposition hashes and real proof text", () => {
    const a = computeImposition(SAMPLE_FOLIOS[0]!);
    const b = computeImposition(SAMPLE_FOLIOS[0]!);
    expect(a.impositionHash).toBe(b.impositionHash);
    expect(a.sheets[0]!.front[0]!.proofWhy).toContain("Quarter-fold 4×2 map");
  });

  it("exports valid press PDFs for all 3 sample folios and all ink plates (including π & Unicode)", async () => {
    for (const folio of SAMPLE_FOLIOS) {
      const imp = computeImposition(folio);
      for (const plate of ["combined", "ink-a", "ink-b"] as const) {
        const bytes = await generateImposedPdf(folio, imp, plate);
        expect(bytes.byteLength).toBeGreaterThan(1500);
        // PDF magic header "%PDF-"
        expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
      }
    }

    // Extra Unicode stress test (math symbols, arrows, emoji)
    const wild = structuredClone(SAMPLE_FOLIOS[1]!);
    wild.pages[0]!.headline = "π ≈ 3.14 → 🚀 © ½";
    wild.pages[0]!.body = "Formula: Δ = (S − 1) × (π/2) × 450 µm ≤ 2.0 mm";
    const wildBytes = await generateImposedPdf(wild, computeImposition(wild), "combined");
    expect(wildBytes.byteLength).toBeGreaterThan(1500);
  });
});
