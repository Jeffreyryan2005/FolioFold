export type BindingMode = "saddle-stitch" | "quarter-zine" | "accordion";
export type SheetSizeKey = "A4" | "LETTER" | "A3" | "TABLOID";
export type DuplexFlip = "short-edge" | "long-edge" | "single-sided";
export type InkMode = "mono" | "two-ink" | "full";
export type PageLayoutKind =
  | "cover"
  | "editorial"
  | "split"
  | "manifesto"
  | "diagram"
  | "colophon";
export type BgTone = "paper" | "tint" | "ink-a" | "ink-b";
export type AccentInk = "a" | "b" | "duotone";

export interface FolioPage {
  id: string;
  pageNumber: number; // 1-indexed reading order
  layoutKind: PageLayoutKind;
  kicker: string;
  headline: string;
  body: string;
  pullQuote: string;
  footnote: string;
  accentInk: AccentInk;
  bgTone: BgTone;
  imageDpi: number | null;
}

export interface FolioSpec {
  id: string;
  slug: string;
  ownerId: string;
  title: string;
  subtitle: string;
  authorName: string;
  status: "draft" | "published";
  binding: BindingMode;
  sheetSize: SheetSizeKey;
  paperGsm: number;
  caliperMm: number; // thickness of a single sheet in mm
  bleedMm: number;
  innerMarginMm: number;
  outerMarginMm: number;
  duplexFlip: DuplexFlip;
  inkMode: InkMode;
  inkAHex: string;
  inkBHex: string;
  inkAName: string;
  inkBName: string;
  pageCount: number;
  tags: string[];
  remixedFromId: string | null;
  remixedFromTitle?: string | null;
  updatedAt: string;
  publishedAt: string | null;
  pages: FolioPage[];
}

export interface ImposedSlot {
  /** 1-indexed reading page number placed in this press slot */
  pageNumber: number;
  /** Physical sheet index (0 = outermost sheet) */
  sheetIndex: number;
  /** Side of the physical press sheet */
  side: "front" | "back";
  /** Grid column (0-indexed from left) */
  col: number;
  /** Grid row (0-indexed from top) */
  row: number;
  /** Rotation in degrees (0 or 180) required so page reads upright after folding */
  rotationDeg: 0 | 180;
  /** Horizontal creep offset in mm (positive = shift toward spine to compensate shingling) */
  creepOffsetMm: number;
  /** Effective outer margin after creep adjustment (mm) */
  effectiveOuterMarginMm: number;
  /** Effective inner/spine margin after creep adjustment (mm) */
  effectiveInnerMarginMm: number;
  /** Exact mathematical role label */
  role: string;
  /** Plain-English proof explaining WHY this page lands here at this rotation and creep */
  proofWhy: string;
}

export interface ImposedSheet {
  sheetIndex: number;
  label: string;
  cols: number;
  rows: number;
  front: ImposedSlot[];
  back: ImposedSlot[];
  /** Physical fold lines in normalized sheet coordinates (0..1) */
  foldLines: Array<{
    axis: "x" | "y";
    at: number;
    kind: "mountain" | "valley" | "cut";
    note: string;
  }>;
  /** Maximum shingling creep delta applied to this sheet in mm */
  sheetCreepMm: number;
}

export type IssueSeverity = "blocker" | "warning" | "ok";

export interface PrintabilityIssue {
  id: string;
  severity: IssueSeverity;
  code: string;
  title: string;
  detail: string;
  fixAction: string;
  affectedPages: number[];
}

export interface InkCoverageEstimate {
  inkAPercent: number;
  inkBPercent: number;
  totalPercent: number;
  estimatedCostPer100Usd: number;
  passCount: number;
}

export interface ImpositionResult {
  sheetWidthMm: number;
  sheetHeightMm: number;
  trimPageWidthMm: number;
  trimPageHeightMm: number;
  physicalSheetCount: number;
  signatureCount: number;
  totalCreepMm: number;
  spineThicknessMm: number;
  sheets: ImposedSheet[];
  issues: PrintabilityIssue[];
  canExport: boolean;
  blockersCount: number;
  warningsCount: number;
  inkCoverage: InkCoverageEstimate;
  /** Deterministic SHA-like fingerprint (FNV-1a hex) of layout + settings */
  impositionHash: string;
}
