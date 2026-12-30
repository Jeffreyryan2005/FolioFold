"use client";

import React, { useMemo } from "react";
import { Scissors, RotateCw, ArrowRight, ArrowLeft } from "lucide-react";
import type { FolioPage, FolioSpec, ImposedSheet, ImposedSlot, ImpositionResult } from "@/lib/types";
import { PageArtwork, type PlateViewMode } from "./PageArtwork";

interface FlatPressSheetProps {
  spec: FolioSpec;
  imposition: ImpositionResult;
  plateView: PlateViewMode;
  selectedPage: number;
  onSelectPage: (pageNumber: number) => void;
}

function RegistrationMark({ className }: { className: string }) {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 16 16"
      className={`pointer-events-none absolute text-[#5D574C] opacity-75 ${className}`}
    >
      <circle cx="8" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="0.9" />
      <line x1="8" y1="0" x2="8" y2="16" stroke="currentColor" strokeWidth="0.9" />
      <line x1="0" y1="8" x2="16" y2="8" stroke="currentColor" strokeWidth="0.9" />
    </svg>
  );
}

export function FlatPressSheet({
  spec,
  imposition,
  plateView,
  selectedPage,
  onSelectPage,
}: FlatPressSheetProps) {
  const pageMap = useMemo(() => {
    const m = new Map<number, FolioPage>();
    for (const p of spec.pages) m.set(p.pageNumber, p);
    return m;
  }, [spec.pages]);

  const aspectRatio = `${imposition.sheetWidthMm} / ${imposition.sheetHeightMm}`;

  const renderSide = (sheet: ImposedSheet, side: "front" | "back", slots: ImposedSlot[]) => {
    const hasSlit = sheet.foldLines.some((fl) => fl.kind === "cut" && spec.binding === "quarter-zine");
    return (
      <div key={`${sheet.sheetIndex}-${side}`} className="flex flex-col gap-2">
        <div className="font-mono-tech flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-[0.08em] text-[#5D574C]">
          <span className="font-semibold text-[#191714]">
            {sheet.label} · {side === "front" ? "FRONT (SIDE A)" : "BACK (SIDE B)"}
          </span>
          <span>
            {imposition.sheetWidthMm}×{imposition.sheetHeightMm} mm · creep{" "}
            <strong className={sheet.sheetCreepMm > 0 ? "text-[#A56B12]" : "text-[#191714]"}>
              {sheet.sheetCreepMm.toFixed(2)} mm
            </strong>
          </span>
        </div>

        {/* Physical Sheet Container */}
        <div
          style={{ aspectRatio }}
          className="paper-sheet relative flex w-full flex-col border border-[#ABA08D] p-[4.5%] pb-[5.2%] shadow-[0_12px_28px_rgba(25,23,20,0.12)]"
        >
          <RegistrationMark className="top-1.5 left-1.5" />
          <RegistrationMark className="top-1.5 right-1.5" />
          <RegistrationMark className="bottom-1.5 left-1.5" />
          <RegistrationMark className="bottom-1.5 right-1.5" />

          <div
            style={{
              gridTemplateColumns: `repeat(${sheet.cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${sheet.rows}, minmax(0, 1fr))`,
            }}
            className="relative grid h-full w-full flex-1 gap-[1px] bg-[#D4CCBC] p-[1px]"
          >
            {slots
              .slice()
              .sort((a, b) => a.row - b.row || a.col - b.col)
              .map((slot) => {
                const page = pageMap.get(slot.pageNumber);
                if (!page) return null;
                const isSelected = selectedPage === slot.pageNumber;
                const creepShiftPct =
                  spec.binding === "saddle-stitch" && slot.creepOffsetMm > 0
                    ? Math.min(3.5, (slot.creepOffsetMm / imposition.trimPageWidthMm) * 100 * 3.0)
                    : 0;

                return (
                  <div
                    key={`${slot.side}-${slot.pageNumber}`}
                    className={[
                      "relative flex min-h-0 flex-col bg-[#FBF8F1]",
                      isSelected ? "z-10 ring-2 ring-[#C94322]" : "",
                    ].join(" ")}
                  >
                    {/* Dedicated non-overlapping slot metadata gutter strip */}
                    <div className="font-mono-tech flex shrink-0 items-center justify-between gap-1 border-b border-[#DED7C9] bg-[#F1ECE0] px-1.5 py-0.5 text-[clamp(6.5px,0.62vw,9px)] text-[#191714]">
                      <span className="inline-flex items-center gap-1 font-semibold whitespace-nowrap">
                        P.{slot.pageNumber}
                        {slot.rotationDeg === 180 && (
                          <span className="inline-flex items-center gap-0.5 text-[#C94322]">
                            <RotateCw className="h-2.5 w-2.5" />
                            180°
                          </span>
                        )}
                      </span>
                      {spec.binding === "saddle-stitch" && slot.creepOffsetMm > 0 && (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[#A56B12] whitespace-nowrap">
                          {slot.col === 0 ? (
                            <>
                              +{slot.creepOffsetMm.toFixed(2)}mm
                              <ArrowRight className="h-2.5 w-2.5" />
                            </>
                          ) : (
                            <>
                              <ArrowLeft className="h-2.5 w-2.5" />
                              +{slot.creepOffsetMm.toFixed(2)}mm
                            </>
                          )}
                        </span>
                      )}
                    </div>

                    {/* Pure unobstructed page artwork */}
                    <div className="relative min-h-0 flex-1 overflow-hidden">
                      <div
                        style={{
                          transform: [
                            creepShiftPct
                              ? `translateX(${slot.col === 0 ? creepShiftPct : -creepShiftPct}%)`
                              : "",
                            slot.rotationDeg === 180 ? "rotate(180deg)" : "",
                          ]
                            .filter(Boolean)
                            .join(" "),
                        }}
                        className="h-full w-full transition-transform duration-200"
                      >
                        <PageArtwork
                          page={page}
                          spec={spec}
                          plateView={plateView}
                          compact={sheet.cols >= 4}
                          showMargins
                          creepMm={slot.creepOffsetMm}
                          selected={isSelected}
                          onClick={() => onSelectPage(slot.pageNumber)}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

            {/* Fold & Cut guide overlays (thin lines only — zero text colliding on panels) */}
            {sheet.foldLines.map((fl, idx) => {
              const isCut = fl.kind === "cut";
              if (fl.axis === "x") {
                return (
                  <div
                    key={idx}
                    aria-hidden="true"
                    style={{ left: `${fl.at * 100}%` }}
                    className={[
                      "pointer-events-none absolute top-0 bottom-0 z-20 -translate-x-1/2 border-l-2",
                      isCut ? "border-dashed border-[#C94322]" : "border-dashed border-[#0E6970]/75",
                    ].join(" ")}
                  />
                );
              }
              const isQuarterSlit = spec.binding === "quarter-zine" && isCut;
              return (
                <div
                  key={idx}
                  aria-hidden="true"
                  style={{
                    top: `${fl.at * 100}%`,
                    left: isQuarterSlit ? "25%" : 0,
                    right: isQuarterSlit ? "25%" : 0,
                  }}
                  className={[
                    "pointer-events-none absolute z-20 -translate-y-1/2 border-t-2",
                    isCut ? "border-dashed border-[#C94322]" : "border-dashed border-[#0E6970]/75",
                  ].join(" ")}
                />
              );
            })}
          </div>

          {/* Crisp bottom slug line inside sheet margin (never overlaps artwork) */}
          <div className="font-mono-tech absolute right-6 bottom-1 left-6 flex items-center justify-between gap-2 text-[clamp(6px,0.6vw,8.5px)] uppercase tracking-[0.06em] text-[#6E675A]">
            <span className="truncate">
              {side.toUpperCase()} · {spec.duplexFlip.toUpperCase()} · {spec.paperGsm} GSM
              {hasSlit ? " · CUT CENTER RED SLIT ONLY" : ""}
            </span>
            <span className="shrink-0">PLATE: {plateView.toUpperCase()}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="studio-scroll flex h-full flex-col gap-6 overflow-y-auto p-4 sm:p-5 lg:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#CFC6B5] pb-3">
        <div>
          <h2 className="font-serif-display m-0 text-xl font-semibold text-[#191714]">
            Imposed Press Sheets ({imposition.physicalSheetCount} physical sheet{imposition.physicalSheetCount === 1 ? "" : "s"})
          </h2>
          <p className="font-mono-tech m-0 mt-0.5 text-[10.5px] text-[#5D574C]">
            Trim {imposition.trimPageWidthMm}×{imposition.trimPageHeightMm} mm · Metadata strips sit above each cell with zero artwork overlap · Click any slot for its fold proof
          </p>
        </div>
        <div className="font-mono-tech flex flex-wrap items-center gap-2 text-[9.5px] uppercase tracking-wider">
          <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#0E6970]/40 bg-[#0E6970]/10 px-2 py-0.5 text-[#0E6970]">
            Dashed Teal · Fold
          </span>
          <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#C94322]/40 bg-[#C94322]/10 px-2 py-0.5 text-[#C94322]">
            <Scissors className="h-2.5 w-2.5" />
            Dashed Red · Cut Slit
          </span>
          {imposition.totalCreepMm > 0 && (
            <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#A56B12]/40 bg-[#A56B12]/10 px-2 py-0.5 text-[#A56B12]">
              Creep Max {imposition.totalCreepMm.toFixed(2)} mm
            </span>
          )}
        </div>
      </div>

      {imposition.sheets.map((sheet) => (
        <div
          key={sheet.sheetIndex}
          className={
            sheet.back.length > 0
              ? "grid grid-cols-1 gap-6 xl:grid-cols-2"
              : "grid grid-cols-1 gap-6"
          }
        >
          {renderSide(sheet, "front", sheet.front)}
          {sheet.back.length > 0 && renderSide(sheet, "back", sheet.back)}
        </div>
      ))}
    </div>
  );
}
