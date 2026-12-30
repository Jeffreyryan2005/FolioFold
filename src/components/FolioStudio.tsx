"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  CloudUpload,
  Download,
  FileText,
  GitFork,
  Layers,
  ShieldCheck,
  User,
  Wrench,
  XCircle,
  Grid2x2,
  Box,
  RotateCw,
} from "lucide-react";
import {
  computeImposition,
  PAPER_STOCKS,
  SHEET_DIMENSIONS_MM,
} from "@/lib/imposition";
import {
  cloneFolioAsDraft,
  DEMO_USER_ID,
  SAMPLE_FOLIOS,
} from "@/lib/sample-folios";
import { generateImposedPdf, type PdfPlateMode } from "@/lib/pdf-export";
import type {
  BgTone,
  BindingMode,
  DuplexFlip,
  FolioPage,
  FolioSpec,
  PageLayoutKind,
  SheetSizeKey,
} from "@/lib/types";
import { FoldSimulator3D } from "./FoldSimulator3D";
import { FlatPressSheet } from "./FlatPressSheet";
import { ProofPanel } from "./ProofPanel";
import { CommunityRack } from "./CommunityRack";
import { SecurityCostView } from "./SecurityCostView";
import { PageArtwork, type PlateViewMode } from "./PageArtwork";
import { AuthModal, type AuthUser } from "./AuthModal";
import {
  fetchAccessibleFolios,
  getBackend,
  isBackendConfigured,
  saveFolioToCloud,
} from "@/lib/backend";

type MainTab = "studio" | "proof" | "rack" | "security";
type StageMode = "fold3d" | "sheet" | "spread";
type InspectorTab = "proof" | "edit";

const INK_PALETTES = [
  { name: "Carbon + Vermilion", a: "#1B1917", aName: "Carbon Black", b: "#C94322", bName: "Terracotta Red" },
  { name: "Slate + Harbor Teal", a: "#171A1C", aName: "Slate Black", b: "#0E6970", bName: "Harbor Teal" },
  { name: "Press + Ochre Gold", a: "#181715", aName: "Press Black", b: "#B57614", bName: "Ochre Gold" },
  { name: "Pine + Fluorescent Coral", a: "#1C352D", aName: "Deep Pine", b: "#D14B3E", bName: "Coral Red" },
  { name: "Indigo + Warm Brass", a: "#1E2942", aName: "Prussian Blue", b: "#B47B2B", bName: "Warm Brass" },
] as const;

export function FolioStudio() {
  const [folios, setFolios] = useState<FolioSpec[]>(SAMPLE_FOLIOS);
  const [activeId, setActiveId] = useState<string>(SAMPLE_FOLIOS[0]!.id);
  const [mainTab, setMainTab] = useState<MainTab>("studio");
  const [stageMode, setStageMode] = useState<StageMode>("fold3d");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("proof");
  const [plateView, setPlateView] = useState<PlateViewMode>("combined");
  const [selectedPage, setSelectedPage] = useState<number>(1);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);

  // Hydrate Better Auth session & cloud folios client-side (zero login wall!)
  useEffect(() => {
    const client = getBackend();
    if (!client) return;
    let cancelled = false;
    (async () => {
      try {
        const { data } = await client.auth.getSession();
        if (!cancelled && data?.session?.user) {
          const u = data.session.user;
          setAuthUser({ id: u.id, email: u.email, name: u.name });
        }
        const remote = await fetchAccessibleFolios();
        if (!cancelled && remote.length > 0) {
          setFolios((prev) => {
            const seen = new Set(remote.map((r) => r.slug));
            return [...remote, ...prev.filter((p) => !seen.has(p.slug))];
          });
        }
      } catch {
        // Offline / unreachable backend keeps local sample studio working cleanly
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCloudSave = async (status: "draft" | "published") => {
    if (!isBackendConfigured()) {
      setExportStatus("Cloud saves activate once connected to Amplify Gen 3.");
      setTimeout(() => setExportStatus(null), 3200);
      return;
    }
    if (!authUser) {
      setAuthOpen(true);
      return;
    }
    setCloudBusy(true);
    try {
      const res = await saveFolioToCloud(activeFolio, status, imposition.impositionHash);
      if (!res.ok) {
        setExportStatus(res.error);
      } else {
        updateFolio((f) => ({
          ...f,
          id: res.folioId,
          ownerId: authUser.id,
          status,
          publishedAt: status === "published" ? new Date().toISOString() : f.publishedAt,
        }));
        setActiveId(res.folioId);
        setExportStatus(
          status === "published"
            ? `Published immutable snapshot #${imposition.impositionHash.toUpperCase()} to PostgreSQL.`
            : "Saved private draft (protected by PostgreSQL RLS).",
        );
      }
    } finally {
      setCloudBusy(false);
      setTimeout(() => setExportStatus(null), 3600);
    }
  };

  const activeFolio = useMemo(
    () => folios.find((f) => f.id === activeId) ?? folios[0]!,
    [folios, activeId],
  );

  const imposition = useMemo(() => computeImposition(activeFolio), [activeFolio]);

  const activePage = useMemo(
    () =>
      activeFolio.pages.find((p) => p.pageNumber === selectedPage) ??
      activeFolio.pages[0]!,
    [activeFolio, selectedPage],
  );

  const activeSlot = useMemo(() => {
    for (const sheet of imposition.sheets) {
      for (const s of [...sheet.front, ...sheet.back]) {
        if (s.pageNumber === selectedPage) return s;
      }
    }
    return imposition.sheets[0]?.front[0] ?? null;
  }, [imposition, selectedPage]);

  const updateFolio = (updater: (prev: FolioSpec) => FolioSpec) => {
    setFolios((list) =>
      list.map((f) =>
        f.id === activeFolio.id
          ? { ...updater(f), updatedAt: new Date().toISOString() }
          : f,
      ),
    );
  };

  const updatePage = (pageNum: number, patch: Partial<FolioPage>) => {
    updateFolio((f) => ({
      ...f,
      pages: f.pages.map((p) => (p.pageNumber === pageNum ? { ...p, ...patch } : p)),
    }));
  };

  const handleBindingChange = (binding: BindingMode) => {
    updateFolio((f) => {
      let nextCount = f.pageCount;
      let nextDuplex: DuplexFlip = f.duplexFlip;
      if (binding === "quarter-zine") {
        nextCount = 8;
        nextDuplex = "single-sided";
      } else if (binding === "accordion") {
        nextCount = f.pageCount >= 8 ? 8 : 4;
        nextDuplex = "single-sided";
      } else {
        if (nextCount % 4 !== 0) nextCount = 8;
        if (nextDuplex === "single-sided") nextDuplex = "short-edge";
      }
      const nextPages = Array.from({ length: nextCount }, (_, idx) => {
        const existing = f.pages.find((p) => p.pageNumber === idx + 1);
        return (
          existing ?? {
            id: `${f.id}-p${idx + 1}`,
            pageNumber: idx + 1,
            layoutKind: "editorial" as PageLayoutKind,
            kicker: `SECTION ${String(idx + 1).padStart(2, "0")}`,
            headline: `Page ${idx + 1}`,
            body: "Add your notes, sketches, or print instructions here.",
            pullQuote: "",
            footnote: f.title.toUpperCase(),
            accentInk: "b" as const,
            bgTone: "paper" as BgTone,
            imageDpi: null,
          }
        );
      });
      return {
        ...f,
        binding,
        pageCount: nextCount,
        duplexFlip: nextDuplex,
        pages: nextPages,
      };
    });
    setSelectedPage(1);
  };

  const handleAutoFix = () => {
    updateFolio((f) => {
      let next = { ...f };
      if (next.binding === "quarter-zine" && next.pageCount !== 8) {
        next.pageCount = 8;
      } else if (next.binding === "saddle-stitch" && next.pageCount % 4 !== 0) {
        next.pageCount = Math.max(4, Math.ceil(next.pageCount / 4) * 4);
      } else if (next.binding === "accordion" && next.pageCount !== 4 && next.pageCount !== 8) {
        next.pageCount = 8;
      }
      if (next.binding === "saddle-stitch" && next.duplexFlip === "single-sided") {
        next.duplexFlip = "short-edge";
      }
      const neededOuter = Math.ceil(6.5 + imposition.totalCreepMm);
      if (next.outerMarginMm < neededOuter) {
        next.outerMarginMm = Math.min(20, neededOuter);
      }
      if (next.binding === "saddle-stitch" && next.innerMarginMm < 10) {
        next.innerMarginMm = 10;
      }
      next.pages = next.pages.map((p) =>
        p.imageDpi !== null && p.imageDpi < 150 ? { ...p, imageDpi: 300 } : p,
      );
      return next;
    });
    setExportStatus("Auto-fixed printability blockers.");
    setTimeout(() => setExportStatus(null), 2600);
  };

  const handleRemix = (source: FolioSpec) => {
    const draft = cloneFolioAsDraft(source, DEMO_USER_ID, "Your Studio Draft");
    setFolios((prev) => [draft, ...prev]);
    setActiveId(draft.id);
    setSelectedPage(1);
    setMainTab("studio");
    setExportStatus(`Remixed "${source.title}" into a private draft.`);
    setTimeout(() => setExportStatus(null), 3200);
  };

  const handleExportPdf = async (plate: PdfPlateMode) => {
    setExportOpen(false);
    try {
      setExportStatus("Generating press-ready PDF...");
      const bytes = await generateImposedPdf(activeFolio, imposition, plate);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${activeFolio.slug}-${plate}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportStatus(`Downloaded ${activeFolio.slug}-${plate}.pdf`);
      setTimeout(() => setExportStatus(null), 3400);
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : "Export failed");
      setTimeout(() => setExportStatus(null), 4000);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#E9E2D5] text-[#191714] lg:h-screen lg:overflow-hidden">
      {/* === SLIM EDITORIAL TOP PRESS BAR === */}
      <header className="z-30 flex min-h-[54px] flex-wrap items-center justify-between gap-2 border-b border-[#BFB5A2] bg-[#FBF8F1] px-4 py-1.5">
        <div className="flex items-center gap-3">
          {/* Crisp Registration Mark Logo */}
          <div className="flex items-center gap-2">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
              <circle cx="12" cy="12" r="7.5" fill="none" stroke="#191714" strokeWidth="1.6" />
              <line x1="12" y1="1.5" x2="12" y2="22.5" stroke="#C94322" strokeWidth="1.5" />
              <line x1="1.5" y1="12" x2="22.5" y2="12" stroke="#191714" strokeWidth="1.5" />
              <circle cx="12" cy="12" r="2.1" fill="#C94322" />
            </svg>
            <div className="leading-none">
              <span className="font-serif-display text-lg font-bold tracking-[-0.02em] text-[#191714]">
                FolioFold
              </span>
              <span className="font-mono-tech ml-2 hidden text-[9.5px] uppercase tracking-[0.1em] text-[#7D7567] sm:inline">
                IMPOSITION STUDIO
              </span>
            </div>
          </div>

          <span className="hidden h-5 w-px bg-[#D4CCBC] md:block" />

          {/* Folio Switcher */}
          <label className="sr-only" htmlFor="folio-switcher">
            Select Folio
          </label>
          <select
            id="folio-switcher"
            value={activeId}
            onChange={(e) => {
              setActiveId(e.target.value);
              setSelectedPage(1);
            }}
            className="font-mono-tech w-auto max-w-[230px] cursor-pointer truncate rounded-[2px] border border-[#CFC6B5] bg-[#F3EEE3] px-2.5 py-1 pr-6 text-[11px] font-medium text-[#191714] outline-none hover:border-[#191714] sm:max-w-[300px]"
          >
            {folios.map((f) => (
              <option key={f.id} value={f.id}>
                {f.status === "draft" ? "Draft · " : ""}
                {f.title} ({f.pageCount}p)
              </option>
            ))}
          </select>
        </div>

        {/* Center Navigation Tabs (always labeled & accessible on mobile!) */}
        <nav aria-label="Workspace views" className="flex items-center gap-0.5 rounded-[2px] border border-[#CFC6B5] bg-[#F3EEE3] p-0.5">
          {(
            [
              ["studio", "Studio", "Studio", Layers],
              ["proof", "Proof & Cost", "Proof", FileText],
              ["rack", "Rack", "Rack", BookOpen],
              ["security", "RLS & AWS", "AWS", ShieldCheck],
            ] as const
          ).map(([key, label, shortLabel, Icon]) => (
            <button
              key={key}
              type="button"
              aria-label={label}
              title={label}
              onClick={() => setMainTab(key)}
              className={[
                "font-mono-tech inline-flex cursor-pointer items-center gap-1 rounded-[1px] px-2 py-1 text-[10px] font-medium uppercase tracking-[0.05em] transition-colors sm:gap-1.5 sm:px-2.5 sm:text-[10.5px]",
                mainTab === key
                  ? "bg-[#191714] text-[#FBF8F1]"
                  : "text-[#5D574C] hover:text-[#191714]",
              ].join(" ")}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span className="hidden sm:inline">{label}</span>
              <span className="sm:hidden">{shortLabel}</span>
            </button>
          ))}
        </nav>

        {/* Right Actions: Preflight Pill + Export PDF */}
        <div className="relative flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMainTab("studio");
              setInspectorTab("proof");
            }}
            className={[
              "font-mono-tech hidden cursor-pointer items-center gap-1 rounded-[2px] border px-2 py-1 text-[10px] font-semibold uppercase tracking-wider sm:inline-flex",
              imposition.blockersCount > 0
                ? "border-[#C94322] bg-[#C94322]/10 text-[#C94322]"
                : imposition.warningsCount > 0
                  ? "border-[#A56B12] bg-[#A56B12]/10 text-[#A56B12]"
                  : "border-[#0E6970] bg-[#0E6970]/10 text-[#0E6970]",
            ].join(" ")}
          >
            {imposition.blockersCount > 0 ? (
              <>
                <XCircle className="h-3 w-3" />
                {imposition.blockersCount} Blocker{imposition.blockersCount > 1 ? "s" : ""}
              </>
            ) : imposition.warningsCount > 0 ? (
              <>
                <AlertTriangle className="h-3 w-3" />
                {imposition.warningsCount} Warning{imposition.warningsCount > 1 ? "s" : ""}
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3 w-3" />
                Press Ready
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleCloudSave("draft")}
            disabled={cloudBusy}
            title="Save private draft to PostgreSQL (RLS owner-only)"
            className="font-mono-tech hidden cursor-pointer items-center gap-1 rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[#191714] hover:border-[#0E6970] hover:text-[#0E6970] disabled:opacity-50 xl:inline-flex"
          >
            <CloudUpload className="h-3 w-3" />
            Save
          </button>

          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            title={authUser ? `Signed in as ${authUser.name || authUser.email}` : "Sign in to save private drafts"}
            className={[
              "font-mono-tech hidden cursor-pointer items-center gap-1 rounded-[2px] border px-2 py-1.5 text-[10px] font-medium uppercase tracking-wider md:inline-flex",
              authUser
                ? "border-[#0E6970]/60 bg-[#0E6970]/10 text-[#0E6970]"
                : "border-[#CFC6B5] bg-[#FBF8F1] text-[#5D574C] hover:border-[#191714] hover:text-[#191714]",
            ].join(" ")}
          >
            <User className="h-3 w-3" />
            <span className="hidden lg:inline">{authUser ? "Account" : "Sign in"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleRemix(activeFolio)}
            title="Fork into your own private draft"
            className="font-mono-tech hidden cursor-pointer items-center gap-1 rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2.5 py-1.5 text-[10.5px] font-medium uppercase tracking-wider text-[#191714] hover:border-[#191714] md:inline-flex"
          >
            <GitFork className="h-3 w-3" />
            Remix
          </button>

          <button
            type="button"
            disabled={!imposition.canExport}
            aria-disabled={!imposition.canExport}
            onClick={() => setExportOpen((o) => !o)}
            className={[
              "font-mono-tech inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider transition-colors",
              imposition.canExport
                ? "cursor-pointer border-[#C94322] bg-[#C94322] text-[#FBF8F1] hover:bg-[#AE371B]"
                : "cursor-not-allowed border-[#C4BCAE] bg-[#E3DDD0] text-[#7D7567] opacity-80",
            ].join(" ")}
          >
            <Download className="h-3.5 w-3.5" />
            {imposition.canExport ? "Export PDF" : "Locked"}
          </button>

          {exportOpen && imposition.canExport && (
            <div className="paper-sheet absolute top-11 right-0 z-50 w-60 border border-[#ABA08D] p-2 shadow-[0_12px_28px_rgba(25,23,20,0.2)]">
              <div className="font-mono-tech mb-1.5 border-b border-[#DED7C9] px-2 pb-1 text-[9.5px] font-semibold uppercase tracking-wider text-[#5D574C]">
                Choose Press Plate
              </div>
              {(
                [
                  ["combined", "Combined Duplex PDF", "Full proof w/ crop & fold marks"],
                  ["ink-a", `Master A · ${activeFolio.inkAName}`, "Black stencil drum separation"],
                  ["ink-b", `Master B · ${activeFolio.inkBName}`, "Spot-color drum separation"],
                ] as Array<[PdfPlateMode, string, string]>
              ).map(([mode, title, desc]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleExportPdf(mode)}
                  className="block w-full cursor-pointer rounded-[2px] px-2 py-2 text-left hover:bg-[#EFE9DC]"
                >
                  <div className="font-mono-tech text-[11px] font-semibold text-[#191714]">
                    {title}
                  </div>
                  <div className="text-[10.5px] text-[#5D574C]">{desc}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Subtle status toast */}
      {exportStatus && (
        <div className="font-mono-tech border-b border-[#0E6970]/30 bg-[#0E6970] px-4 py-1.5 text-center text-[11px] text-[#FBF8F1]">
          {exportStatus}
        </div>
      )}

      {/* === MAIN CONTENT === */}
      {mainTab === "proof" && (
        <main className="drafting-desk flex-1 overflow-hidden">
          <ProofPanel
            spec={activeFolio}
            imposition={imposition}
            onSelectPage={(p) => {
              setSelectedPage(p);
              setInspectorTab("proof");
              setMainTab("studio");
            }}
          />
        </main>
      )}

      {mainTab === "rack" && (
        <main className="drafting-desk flex-1 overflow-hidden">
          <CommunityRack
            folios={folios}
            activeFolioId={activeFolio.id}
            onOpen={(id) => {
              setActiveId(id);
              setSelectedPage(1);
              setMainTab("studio");
            }}
            onRemix={handleRemix}
          />
        </main>
      )}

      {mainTab === "security" && (
        <main className="drafting-desk flex-1 overflow-hidden">
          <SecurityCostView />
        </main>
      )}

      {mainTab === "studio" && (
        <main className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[276px_minmax(0,1fr)_304px]">
          {/* LEFT RAIL: Physical Press Controls & Hard Preflight Gate */}
          <aside className="studio-scroll order-2 flex flex-col gap-4 border-b border-[#BFB5A2] bg-[#F5F0E6] p-4 lg:order-1 lg:overflow-y-auto lg:border-r lg:border-b-0">
            {/* Binding */}
            <section>
              <div className="font-mono-tech mb-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5D574C]">
                Binding Structure
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ["quarter-zine", "1-Sheet"],
                    ["saddle-stitch", "Saddle"],
                    ["accordion", "Accordion"],
                  ] as Array<[BindingMode, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleBindingChange(key)}
                    className={[
                      "font-mono-tech cursor-pointer rounded-[2px] border py-1.5 text-[10px] font-medium uppercase tracking-wider",
                      activeFolio.binding === key
                        ? "border-[#191714] bg-[#191714] text-[#FBF8F1]"
                        : "border-[#CFC6B5] bg-[#FBF8F1] text-[#5D574C] hover:border-[#191714]",
                    ].join(" ")}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            {/* Sheet & Stock */}
            <section className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="sheet-select"
                  className="font-mono-tech mb-1 block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#5D574C]"
                >
                  Press Sheet
                </label>
                <select
                  id="sheet-select"
                  value={activeFolio.sheetSize}
                  onChange={(e) =>
                    updateFolio((f) => ({ ...f, sheetSize: e.target.value as SheetSizeKey }))
                  }
                  className="font-mono-tech w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2 py-1.5 text-[10.5px] text-[#191714]"
                >
                  {Object.entries(SHEET_DIMENSIONS_MM).map(([key, v]) => (
                    <option key={key} value={key}>
                      {key} · {Math.round(v.widthMm)}×{Math.round(v.heightMm)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="count-select"
                  className="font-mono-tech mb-1 block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#5D574C]"
                >
                  Pages
                </label>
                <select
                  id="count-select"
                  value={activeFolio.pageCount}
                  onChange={(e) =>
                    updateFolio((f) => ({ ...f, pageCount: parseInt(e.target.value, 10) }))
                  }
                  className="font-mono-tech w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2 py-1.5 text-[10.5px] text-[#191714]"
                >
                  {[4, 8, 10, 12, 16].map((n) => (
                    <option key={n} value={n}>
                      {n} pp{n === 10 ? " (test)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* Stock Caliper */}
            <section>
              <label
                htmlFor="stock-select"
                className="font-mono-tech mb-1 block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#5D574C]"
              >
                Paper Stock & Caliper
              </label>
              <select
                id="stock-select"
                value={activeFolio.paperGsm}
                onChange={(e) => {
                  const gsm = parseInt(e.target.value, 10);
                  const found = PAPER_STOCKS.find((s) => s.gsm === gsm);
                  updateFolio((f) => ({
                    ...f,
                    paperGsm: gsm,
                    caliperMm: found?.caliperMm ?? 0.12,
                  }));
                }}
                className="font-mono-tech w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2 py-1.5 text-[11px] text-[#191714]"
              >
                {PAPER_STOCKS.map((s) => (
                  <option key={s.gsm} value={s.gsm}>
                    {s.label}
                  </option>
                ))}
              </select>
            </section>

            {/* Duplex Flip */}
            <section>
              <label
                htmlFor="duplex-select"
                className="font-mono-tech mb-1 block text-[10px] font-semibold uppercase tracking-[0.08em] text-[#5D574C]"
              >
                Printer Duplex Flip
              </label>
              <select
                id="duplex-select"
                value={activeFolio.duplexFlip}
                onChange={(e) =>
                  updateFolio((f) => ({ ...f, duplexFlip: e.target.value as DuplexFlip }))
                }
                className="font-mono-tech w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2 py-1.5 text-[11px] text-[#191714]"
              >
                <option value="short-edge">Short-Edge Flip (0° back)</option>
                <option value="long-edge">Long-Edge Flip (180° back)</option>
                <option value="single-sided">Single-Sided (no duplex)</option>
              </select>
            </section>

            {/* Margin Calipers */}
            <section className="flex flex-col gap-2.5 border-t border-[#D8D0C0] pt-3">
              <div>
                <div className="font-mono-tech mb-1 flex justify-between text-[10px] uppercase tracking-wider text-[#5D574C]">
                  <span>Outer Margin</span>
                  <strong className="text-[#191714]">{activeFolio.outerMarginMm.toFixed(1)} mm</strong>
                </div>
                <input
                  type="range"
                  min={2}
                  max={20}
                  step={0.5}
                  value={activeFolio.outerMarginMm}
                  onChange={(e) =>
                    updateFolio((f) => ({ ...f, outerMarginMm: parseFloat(e.target.value) }))
                  }
                  className="caliper-slider"
                />
              </div>
              <div>
                <div className="font-mono-tech mb-1 flex justify-between text-[10px] uppercase tracking-wider text-[#5D574C]">
                  <span>Inner Gutter</span>
                  <strong className="text-[#191714]">{activeFolio.innerMarginMm.toFixed(1)} mm</strong>
                </div>
                <input
                  type="range"
                  min={3}
                  max={24}
                  step={0.5}
                  value={activeFolio.innerMarginMm}
                  onChange={(e) =>
                    updateFolio((f) => ({ ...f, innerMarginMm: parseFloat(e.target.value) }))
                  }
                  className="caliper-slider"
                />
              </div>
            </section>

            {/* Two-Ink Risograph Palette & Plate Separation */}
            <section className="border-t border-[#D8D0C0] pt-3">
              <div className="font-mono-tech mb-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5D574C]">
                Two-Ink Palette
              </div>
              <div className="flex flex-wrap gap-1.5">
                {INK_PALETTES.map((pal) => {
                  const active =
                    activeFolio.inkAHex === pal.a && activeFolio.inkBHex === pal.b;
                  return (
                    <button
                      key={pal.name}
                      type="button"
                      title={pal.name}
                      onClick={() =>
                        updateFolio((f) => ({
                          ...f,
                          inkAHex: pal.a,
                          inkAName: pal.aName,
                          inkBHex: pal.b,
                          inkBName: pal.bName,
                        }))
                      }
                      className={[
                        "inline-flex cursor-pointer items-center gap-0.5 rounded-[2px] border p-1",
                        active
                          ? "border-[#191714] bg-[#FBF8F1] ring-1 ring-[#191714]"
                          : "border-[#CFC6B5] bg-[#FBF8F1] hover:border-[#5D574C]",
                      ].join(" ")}
                    >
                      <span className="h-3.5 w-3.5 rounded-[1px]" style={{ backgroundColor: pal.a }} />
                      <span className="h-3.5 w-3.5 rounded-[1px]" style={{ backgroundColor: pal.b }} />
                    </button>
                  );
                })}
              </div>

              <div className="font-mono-tech mt-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5D574C]">
                Drum Plate Preview
              </div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ["combined", "Combined"],
                    ["ink-a", "Master A"],
                    ["ink-b", "Master B"],
                    ["overprint", "Misreg"],
                  ] as Array<[PlateViewMode, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPlateView(key)}
                    className={[
                      "font-mono-tech cursor-pointer rounded-[2px] border py-1 text-[10px] uppercase tracking-wider",
                      plateView === key
                        ? "border-[#0E6970] bg-[#0E6970] text-[#FBF8F1]"
                        : "border-[#CFC6B5] bg-[#FBF8F1] text-[#5D574C] hover:border-[#191714]",
                    ].join(" ")}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            {/* Hard Printability Refusal Gate */}
            <section className="mt-auto border-t border-[#D8D0C0] pt-3">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.1em] text-[#191714]">
                  Preflight Gate
                </span>
                {imposition.blockersCount > 0 && (
                  <button
                    type="button"
                    onClick={handleAutoFix}
                    className="font-mono-tech inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#191714] px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[#FBF8F1] hover:bg-[#C94322]"
                  >
                    <Wrench className="h-2.5 w-2.5" />
                    Auto-Fix
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2">
                {imposition.issues.map((issue) => (
                  <div
                    key={issue.id}
                    className={[
                      "rounded-[2px] border p-2.5 text-[11px] leading-snug",
                      issue.severity === "blocker"
                        ? "border-[#C94322] bg-[#C94322]/10 text-[#6F1E0C]"
                        : issue.severity === "warning"
                          ? "border-[#A56B12] bg-[#A56B12]/10 text-[#5C3A06]"
                          : "border-[#0E6970]/60 bg-[#0E6970]/8 text-[#0A4A4F]",
                    ].join(" ")}
                  >
                    <div className="font-mono-tech flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-wider">
                      {issue.severity === "blocker" ? (
                        <XCircle className="h-3 w-3 shrink-0" />
                      ) : issue.severity === "warning" ? (
                        <AlertTriangle className="h-3 w-3 shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                      )}
                      <span>{issue.code}</span>
                    </div>
                    <div className="mt-1 font-semibold">{issue.title}</div>
                    <div className="mt-0.5 opacity-85">{issue.fixAction}</div>
                  </div>
                ))}
              </div>
            </section>
          </aside>

          {/* CENTER STAGE: Drafting Table (FIRST on mobile so 3D magic is above the fold!) */}
          <section className="drafting-desk order-1 flex min-h-[470px] flex-col overflow-hidden border-b border-[#BFB5A2] lg:order-2 lg:min-h-0 lg:border-b-0">
            {/* Stage Sub-Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFC6B5] bg-[#EFE9DC]/90 px-4 py-2">
              <div className="flex items-center gap-1 rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] p-0.5">
                {(
                  [
                    ["fold3d", "3D Fold Simulator", Box],
                    ["sheet", "Flat Press Sheet", Grid2x2],
                    ["spread", "Page Grid", BookOpen],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStageMode(key)}
                    className={[
                      "font-mono-tech inline-flex cursor-pointer items-center gap-1.5 rounded-[1px] px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider",
                      stageMode === key
                        ? "bg-[#191714] text-[#FBF8F1]"
                        : "text-[#5D574C] hover:text-[#191714]",
                    ].join(" ")}
                  >
                    <Icon className="h-3 w-3" />
                    {label}
                  </button>
                ))}
              </div>

              <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#5D574C]">
                {imposition.physicalSheetCount} sheet{imposition.physicalSheetCount === 1 ? "" : "s"} ·{" "}
                {activeFolio.binding.replace("-", " ")} · creep{" "}
                <strong className="text-[#191714]">{imposition.totalCreepMm.toFixed(2)} mm</strong>
              </div>
            </div>

            <div className="flex-1 overflow-hidden">
              {stageMode === "fold3d" && (
                <FoldSimulator3D
                  spec={activeFolio}
                  imposition={imposition}
                  plateView={plateView}
                  selectedPage={selectedPage}
                  onSelectPage={(p) => {
                    setSelectedPage(p);
                    setInspectorTab("proof");
                  }}
                />
              )}

              {stageMode === "sheet" && (
                <FlatPressSheet
                  spec={activeFolio}
                  imposition={imposition}
                  plateView={plateView}
                  selectedPage={selectedPage}
                  onSelectPage={(p) => {
                    setSelectedPage(p);
                    setInspectorTab("proof");
                  }}
                />
              )}

              {stageMode === "spread" && (
                <div className="studio-scroll grid h-full grid-cols-2 gap-4 overflow-y-auto p-5 sm:grid-cols-3 lg:grid-cols-4">
                  {activeFolio.pages.map((p) => (
                    <div key={p.id} className="flex flex-col gap-1.5">
                      <div className="aspect-[148/210] w-full border border-[#BFB5A2] shadow-[0_6px_14px_rgba(25,23,20,0.12)]">
                        <PageArtwork
                          page={p}
                          spec={activeFolio}
                          plateView={plateView}
                          compact
                          selected={selectedPage === p.pageNumber}
                          onClick={() => {
                            setSelectedPage(p.pageNumber);
                            setInspectorTab("edit");
                          }}
                        />
                      </div>
                      <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#5D574C]">
                        P.{String(p.pageNumber).padStart(2, "0")} · {p.layoutKind}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* RIGHT INSPECTOR: Mathematical "WHY" Proof + Live Page Editor */}
          <aside className="studio-scroll order-3 flex flex-col border-t border-[#BFB5A2] bg-[#FBF8F1] lg:overflow-y-auto lg:border-t-0 lg:border-l">
            <div className="grid grid-cols-2 border-b border-[#CFC6B5] bg-[#F3EEE3]">
              {(
                [
                  ["proof", "Fold Proof (WHY)"],
                  ["edit", `Edit P.${String(selectedPage).padStart(2, "0")}`],
                ] as Array<[InspectorTab, string]>
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setInspectorTab(tab)}
                  className={[
                    "font-mono-tech cursor-pointer border-b-2 py-2.5 text-[10px] font-semibold uppercase tracking-[0.08em]",
                    inspectorTab === tab
                      ? "border-[#C94322] bg-[#FBF8F1] text-[#191714]"
                      : "border-transparent text-[#5D574C] hover:text-[#191714]",
                  ].join(" ")}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-1 flex-col gap-4 p-4">
              {/* Quick page number selector strip */}
              <div className="flex flex-wrap gap-1">
                {activeFolio.pages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPage(p.pageNumber)}
                    className={[
                      "font-mono-tech h-6 min-w-[26px] cursor-pointer rounded-[2px] border px-1 text-[10px] font-semibold",
                      selectedPage === p.pageNumber
                        ? "border-[#C94322] bg-[#C94322] text-[#FBF8F1]"
                        : p.imageDpi !== null && p.imageDpi < 150
                          ? "border-[#C94322] bg-[#C94322]/15 text-[#C94322]"
                          : "border-[#CFC6B5] bg-[#F3EEE3] text-[#5D574C] hover:border-[#191714]",
                    ].join(" ")}
                  >
                    {p.pageNumber}
                  </button>
                ))}
              </div>

              {inspectorTab === "proof" && activeSlot && (
                <div className="flex flex-col gap-3.5">
                  {/* Miniature upright preview */}
                  <div className="flex items-start gap-3">
                    <div className="aspect-[148/210] w-[92px] shrink-0 border border-[#BFB5A2] shadow-sm">
                      <PageArtwork page={activePage} spec={activeFolio} plateView={plateView} compact />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#C94322]">
                        {activeSlot.role}
                      </div>
                      <h3 className="font-serif-display m-0 mt-0.5 text-lg leading-tight font-semibold text-[#191714]">
                        {activePage.headline}
                      </h3>
                      <div className="font-mono-tech mt-2 flex flex-wrap gap-1.5 text-[10px]">
                        <span className="rounded-[2px] bg-[#EFE9DC] px-1.5 py-0.5 text-[#191714]">
                          S{activeSlot.sheetIndex + 1} · {activeSlot.side.toUpperCase()}
                        </span>
                        <span className="inline-flex items-center gap-0.5 rounded-[2px] bg-[#EFE9DC] px-1.5 py-0.5 text-[#191714]">
                          <RotateCw className="h-2.5 w-2.5" /> {activeSlot.rotationDeg}°
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Plain-English Proof Box */}
                  <div className="rounded-[2px] border border-[#0E6970]/40 bg-[#0E6970]/6 p-3">
                    <div className="font-mono-tech mb-1 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#0E6970]">
                      Exact Mathematical Justification
                    </div>
                    <p className="m-0 text-xs leading-relaxed text-[#191714]">
                      {activeSlot.proofWhy}
                    </p>
                  </div>

                  {/* Margin Breakdown */}
                  <div className="border-t border-[#E4DDD0] pt-3 font-mono-tech text-[11px]">
                    <div className="mb-1.5 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[#5D574C]">
                      Effective Margins (After Creep)
                    </div>
                    <div className="flex justify-between py-1 border-b border-[#EFE9DC]">
                      <span className="text-[#5D574C]">Creep Offset</span>
                      <span className="font-semibold text-[#A56B12]">+{activeSlot.creepOffsetMm.toFixed(2)} mm</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[#EFE9DC]">
                      <span className="text-[#5D574C]">Outer Safe Margin</span>
                      <span
                        className={
                          activeSlot.effectiveOuterMarginMm < 4
                            ? "font-semibold text-[#C94322]"
                            : activeSlot.effectiveOuterMarginMm < 6
                              ? "font-semibold text-[#A56B12]"
                              : "font-semibold text-[#0E6970]"
                        }
                      >
                        {activeSlot.effectiveOuterMarginMm.toFixed(2)} mm
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[#EFE9DC]">
                      <span className="text-[#5D574C]">Inner Spine Gutter</span>
                      <span className="font-semibold text-[#191714]">{activeSlot.effectiveInnerMarginMm.toFixed(2)} mm</span>
                    </div>
                    <div className="flex justify-between py-1">
                      <span className="text-[#5D574C]">Est. 100-copy run</span>
                      <span className="font-semibold text-[#191714]">${imposition.inkCoverage.estimatedCostPer100Usd.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              )}

              {inspectorTab === "edit" && (
                <div className="flex flex-col gap-3">
                  <div>
                    <label className="font-mono-tech mb-1 block text-[9.5px] font-semibold uppercase tracking-wider text-[#5D574C]">
                      Kicker
                    </label>
                    <input
                      type="text"
                      value={activePage.kicker}
                      onChange={(e) => updatePage(selectedPage, { kicker: e.target.value })}
                      className="font-mono-tech w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2.5 py-1.5 text-[11px] text-[#191714] outline-none focus:border-[#191714]"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[9.5px] font-semibold uppercase tracking-wider text-[#5D574C]">
                      Headline
                    </label>
                    <input
                      type="text"
                      value={activePage.headline}
                      onChange={(e) => updatePage(selectedPage, { headline: e.target.value })}
                      className="font-serif-display w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2.5 py-1.5 text-sm font-semibold text-[#191714] outline-none focus:border-[#191714]"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[9.5px] font-semibold uppercase tracking-wider text-[#5D574C]">
                      Body Copy
                    </label>
                    <textarea
                      rows={4}
                      value={activePage.body}
                      onChange={(e) => updatePage(selectedPage, { body: e.target.value })}
                      className="w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2.5 py-1.5 text-xs leading-relaxed text-[#191714] outline-none focus:border-[#191714]"
                    />
                  </div>
                  <div>
                    <label className="font-mono-tech mb-1 block text-[9.5px] font-semibold uppercase tracking-wider text-[#5D574C]">
                      Pull Quote
                    </label>
                    <input
                      type="text"
                      value={activePage.pullQuote}
                      onChange={(e) => updatePage(selectedPage, { pullQuote: e.target.value })}
                      className="w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2.5 py-1.5 text-xs italic text-[#191714] outline-none focus:border-[#191714]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-mono-tech mb-1 block text-[9.5px] font-semibold uppercase tracking-wider text-[#5D574C]">
                        Surface Tone
                      </label>
                      <select
                        value={activePage.bgTone}
                        onChange={(e) =>
                          updatePage(selectedPage, { bgTone: e.target.value as BgTone })
                        }
                        className="font-mono-tech w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2 py-1.5 text-[11px]"
                      >
                        <option value="paper">Paper</option>
                        <option value="tint">Spot Tint</option>
                        <option value="ink-a">Solid Ink A</option>
                        <option value="ink-b">Solid Ink B</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-mono-tech mb-1 block text-[9.5px] font-semibold uppercase tracking-wider text-[#5D574C]">
                        Layout
                      </label>
                      <select
                        value={activePage.layoutKind}
                        onChange={(e) =>
                          updatePage(selectedPage, {
                            layoutKind: e.target.value as PageLayoutKind,
                          })
                        }
                        className="font-mono-tech w-full rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-2 py-1.5 text-[11px]"
                      >
                        <option value="cover">Cover</option>
                        <option value="editorial">Editorial</option>
                        <option value="manifesto">Manifesto</option>
                        <option value="diagram">Diagram</option>
                        <option value="split">Split</option>
                        <option value="colophon">Colophon</option>
                      </select>
                    </div>
                  </div>
                  {/* Simulated Raster DPI Preflight Stress-Test */}
                  <div className="border-t border-[#E4DDD0] pt-3">
                    <div className="font-mono-tech mb-1 flex justify-between text-[9.5px] uppercase tracking-wider text-[#5D574C]">
                      <span>Artwork Resolution (Test IMG-01)</span>
                      <strong className={activePage.imageDpi !== null && activePage.imageDpi < 150 ? "text-[#C94322]" : "text-[#191714]"}>
                        {activePage.imageDpi === null ? "Vector" : `${activePage.imageDpi} DPI`}
                      </strong>
                    </div>
                    <input
                      type="range"
                      min={72}
                      max={300}
                      step={6}
                      value={activePage.imageDpi ?? 300}
                      onChange={(e) =>
                        updatePage(selectedPage, { imageDpi: parseInt(e.target.value, 10) })
                      }
                      className="caliper-slider"
                    />
                  </div>
                </div>
              )}
            </div>
          </aside>
        </main>
      )}
      <AuthModal
        open={authOpen}
        user={authUser}
        onClose={() => setAuthOpen(false)}
        onAuthChange={async (u) => {
          setAuthUser(u);
          if (u) {
            const remote = await fetchAccessibleFolios();
            if (remote.length > 0) {
              setFolios((prev) => {
                const seen = new Set(remote.map((r) => r.slug));
                return [...remote, ...prev.filter((p) => !seen.has(p.slug))];
              });
            }
          }
        }}
      />
    </div>
  );
}
