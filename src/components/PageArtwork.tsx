"use client";

import React from "react";
import type { FolioPage, FolioSpec } from "@/lib/types";

export type PlateViewMode = "combined" | "ink-a" | "ink-b" | "overprint";

interface PageArtworkProps {
  page: FolioPage;
  spec: FolioSpec;
  plateView?: PlateViewMode;
  compact?: boolean;
  showMargins?: boolean;
  creepMm?: number;
  selected?: boolean;
  onClick?: () => void;
}

/**
 * Editorial miniature zine page renderer.
 * Supports true risograph single-ink drum separation (`ink-a`, `ink-b`, `overprint`)
 * and live margin/creep safe-area overlay.
 */
export function PageArtwork({
  page,
  spec,
  plateView = "combined",
  compact = false,
  showMargins = false,
  creepMm = 0,
  selected = false,
  onClick,
}: PageArtworkProps) {
  const showA = plateView !== "ink-b";
  const showB = plateView !== "ink-a" && spec.inkMode !== "mono";

  const inkAColor =
    plateView === "ink-a" ? "#191714" : plateView === "overprint" ? "#191714" : spec.inkAHex;
  const inkBColor =
    plateView === "ink-b" ? "#191714" : plateView === "overprint" ? spec.inkBHex : spec.inkBHex;

  // Determine paper background & ink layer visibility
  let bg = "#FBF8F1";
  let primaryFg = showA ? inkAColor : "rgba(25,23,20,0.08)";
  let accentFg = showB ? inkBColor : showA ? inkAColor : "rgba(25,23,20,0.08)";
  let quoteFg = showB ? inkBColor : primaryFg;

  if (page.bgTone === "ink-a") {
    if (showA) {
      bg = inkAColor;
      primaryFg = "#FBF8F1";
      accentFg = showB ? inkBColor : "#FBF8F1";
      quoteFg = "#FBF8F1";
    } else {
      bg = "#FFFFFF";
      primaryFg = "rgba(25,23,20,0.06)";
      accentFg = inkBColor;
      quoteFg = inkBColor;
    }
  } else if (page.bgTone === "ink-b") {
    if (showB) {
      bg = inkBColor;
      primaryFg = "#FBF8F1";
      accentFg = showA ? inkAColor : "#FBF8F1";
      quoteFg = "#FBF8F1";
    } else {
      bg = "#FFFFFF";
      primaryFg = showA ? inkAColor : "rgba(25,23,20,0.06)";
      accentFg = "rgba(25,23,20,0.06)";
      quoteFg = showA ? inkAColor : "rgba(25,23,20,0.06)";
    }
  } else if (page.bgTone === "tint") {
    bg = showB ? `${inkBColor}14` : "#FBF8F1";
  }

  // Slight visual plate misregistration offset in "overprint" mode (authentic risograph charm!)
  const regShift = plateView === "overprint" ? "translate(1.2px, -0.9px)" : undefined;
  const lowDpi = page.imageDpi !== null && page.imageDpi < 150;

  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      style={{
        backgroundColor: bg,
        color: primaryFg,
      }}
      className={[
        "relative flex h-full w-full flex-col justify-between overflow-hidden select-none text-left transition-shadow",
        compact ? "p-[7%]" : "p-[9%]",
        selected ? "ring-2 ring-[#C94322] ring-inset" : "",
        onClick ? "cursor-pointer hover:shadow-inner" : "",
      ].join(" ")}
    >
      {/* Subtle geometric risograph halftone motif on cover/diagram pages */}
      {(page.layoutKind === "cover" || page.layoutKind === "diagram") && showB && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          style={{ transform: regShift }}
          className="pointer-events-none absolute right-[-12%] bottom-[8%] h-[58%] w-[58%] opacity-20"
        >
          {page.layoutKind === "cover" ? (
            <>
              <circle cx="50" cy="50" r="38" fill="none" stroke={accentFg} strokeWidth="2.2" />
              <circle cx="50" cy="50" r="24" fill={accentFg} />
              <line x1="10" y1="50" x2="90" y2="50" stroke={bg} strokeWidth="2" />
            </>
          ) : (
            <g stroke={accentFg} strokeWidth="1.2" fill="none">
              <rect x="12" y="14" width="76" height="72" />
              <line x1="12" y1="38" x2="88" y2="38" />
              <line x1="12" y1="62" x2="88" y2="62" />
              <line x1="50" y1="14" x2="50" y2="86" strokeDasharray="3 2" />
              <circle cx="31" cy="26" r="5" fill={accentFg} />
              <circle cx="69" cy="50" r="5" fill={accentFg} />
            </g>
          )}
        </svg>
      )}

      {/* Optional live safe-margin & creep warning box */}
      {showMargins && (
        <div
          aria-hidden="true"
          style={{
            inset: `${Math.min(18, Math.max(4, spec.outerMarginMm * 0.9))}%`,
            borderColor: creepMm > 0.3 ? "#A56B12" : "#0E6970",
          }}
          className="pointer-events-none absolute border border-dashed opacity-70"
        />
      )}

      {/* Low DPI red badge */}
      {lowDpi && (
        <span className="font-mono-tech absolute top-1 right-1 z-10 rounded-[2px] bg-[#C94322] px-1 py-0.5 text-[8px] font-semibold tracking-wider text-[#FBF8F1]">
          {page.imageDpi} DPI
        </span>
      )}

      {/* Top kicker + headline */}
      <div className="relative z-[1] min-w-0">
        {page.kicker && (
          <div
            style={{ color: accentFg, transform: regShift }}
            className={[
              "font-mono-tech truncate font-semibold uppercase tracking-[0.09em]",
              compact ? "text-[clamp(4.5px,0.52vw,7.5px)] mb-0.5" : "text-[clamp(7px,0.7vw,9.5px)] mb-1.5",
            ].join(" ")}
          >
            {page.kicker}
          </div>
        )}

        <h4
          className={[
            "font-serif-display m-0 leading-[1.03] font-semibold tracking-[-0.015em]",
            page.layoutKind === "cover" || page.layoutKind === "manifesto"
              ? compact
                ? "text-[clamp(8.5px,1.25vw,16px)]"
                : "text-[clamp(15px,1.9vw,26px)]"
              : compact
                ? "text-[clamp(7.5px,0.95vw,12px)]"
                : "text-[clamp(12px,1.35vw,18px)]",
          ].join(" ")}
        >
          {page.headline || `Page ${page.pageNumber}`}
        </h4>

        <div
          style={{ backgroundColor: accentFg, transform: regShift }}
          className={compact ? "my-[4%] h-[1.5px] w-6" : "my-[6%] h-[2px] w-10"}
        />

        {!compact && (
          <p className="font-serif-display m-0 line-clamp-6 text-[clamp(8px,0.78vw,10.8px)] leading-[1.38] opacity-90 whitespace-pre-line">
            {page.body}
          </p>
        )}
        {compact && (
          <p className="font-serif-display m-0 line-clamp-3 text-[clamp(4.5px,0.48vw,6.8px)] leading-[1.28] opacity-85">
            {page.body}
          </p>
        )}
      </div>

      {/* Bottom pull-quote & page folio */}
      <div className="relative z-[1] min-w-0 pt-1">
        {page.pullQuote && !compact && (
          <div
            style={{ color: quoteFg, borderColor: accentFg }}
            className="font-mono-tech mb-1 border-l-2 pl-1.5 text-[clamp(6.2px,0.58vw,8px)] leading-[1.28] italic opacity-90"
          >
            {page.pullQuote}
          </div>
        )}
        <div className="font-mono-tech flex items-center justify-between gap-1.5 text-[clamp(5px,0.5vw,7.5px)] opacity-75">
          <span className="min-w-0 truncate">{compact ? "" : page.footnote}</span>
          <span className="shrink-0 font-semibold">
            {String(page.pageNumber).padStart(2, "0")}
          </span>
        </div>
      </div>
    </div>
  );
}
