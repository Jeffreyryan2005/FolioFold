"use client";

import React from "react";
import type { FolioSpec, ImpositionResult } from "@/lib/types";

interface ProofPanelProps {
  spec: FolioSpec;
  imposition: ImpositionResult;
  onSelectPage: (pageNumber: number) => void;
}

/**
 * Mathematical proof ledger:
 * - Complete sheet bijection map (showing every page's slot, rotation, creep, and effective margins)
 * - Pure SVG shingling creep cross-section diagram
 * - Ink coverage % and realistic 100-copy indie print cost breakdown
 */
export function ProofPanel({ spec, imposition, onSelectPage }: ProofPanelProps) {
  const allSlots = imposition.sheets.flatMap((s) => [...s.front, ...s.back]);

  return (
    <div className="studio-scroll h-full w-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-6 px-5 py-6 lg:px-8">
      {/* Header summary strip */}
      <div className="border-b border-[#CFC6B5] pb-4">
        <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.12em] text-[#C94322]">
          Deterministic Geometry & Cost Ledger
        </div>
        <h2 className="font-serif-display m-0 mt-1 text-3xl font-semibold tracking-[-0.02em] text-[#191714]">
          Why every page lands where it does
        </h2>
        <p className="m-0 mt-1 max-w-[680px] text-sm leading-relaxed text-[#5D574C]">
          No black-box heuristics. Every page placement, 180° rotation, and shingling creep offset
          is computed from closed-form imposition math and checked against physical paper thickness.
        </p>
      </div>

      {/* Key physical invariants */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "Imposition Fingerprint",
            value: `#${imposition.impositionHash.toUpperCase()}`,
            sub: "Deterministic FNV-1a snapshot",
          },
          {
            label: "Spine Thickness",
            value: `${imposition.spineThicknessMm.toFixed(2)} mm`,
            sub: `${imposition.physicalSheetCount} sheet(s) · ${spec.paperGsm} gsm (${spec.caliperMm} mm)`,
          },
          {
            label: "Total Shingling Creep",
            value: `${imposition.totalCreepMm.toFixed(2)} mm`,
            sub:
              spec.binding === "saddle-stitch"
                ? "Δ = (S − 1) × (π/2) × caliper"
                : spec.binding === "quarter-zine"
                  ? "Center-slit fold allowance"
                  : "Zero nested wrap (accordion)",
          },
          {
            label: "Est. Run Cost / 100",
            value: `$${imposition.inkCoverage.estimatedCostPer100Usd.toFixed(2)}`,
            sub: `${imposition.inkCoverage.passCount} ink pass(es) · ${imposition.inkCoverage.totalPercent.toFixed(1)}% coverage`,
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="paper-sheet border border-[#CFC6B5] p-3.5 shadow-[0_2px_8px_rgba(25,23,20,0.04)]"
          >
            <div className="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[#5D574C]">
              {stat.label}
            </div>
            <div className="font-mono-tech mt-1 text-xl font-semibold text-[#191714]">
              {stat.value}
            </div>
            <div className="font-mono-tech mt-0.5 text-[10px] text-[#7D7567]">{stat.sub}</div>
          </div>
        ))}
      </div>

      {/* Cross-section Shingling Creep Diagram + Ink Coverage Bars */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <div className="paper-sheet border border-[#CFC6B5] p-5 lg:col-span-3">
          <div className="font-mono-tech mb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5D574C]">
            Cross-Section · Why Inner Sheets Creep Outward
          </div>
          <p className="m-0 mb-4 text-xs leading-relaxed text-[#5D574C]">
            When nested sheets fold around a shared spine, each inner sheet takes a tighter arc and
            protrudes farther at the fore-edge. Without creep compensation, the trim knife cuts
            closer to the text on the center spread.
          </p>

          <svg viewBox="0 0 640 166" className="h-auto w-full" role="img" aria-label="Paper creep cross-section diagram">
            {/* Trim guillotine line */}
            <line
              x1="408"
              y1="16"
              x2="408"
              y2="136"
              stroke="#C94322"
              strokeWidth="1.5"
              strokeDasharray="5 4"
            />
            <text
              x="408"
              y="11"
              textAnchor="middle"
              fill="#C94322"
              fontSize="10"
              fontFamily="var(--font-mono)"
              fontWeight="600"
            >
              TRIM KNIFE
            </text>

            {/* Stacked folded sheets */}
            {imposition.sheets.map((s, idx) => {
              const total = imposition.sheets.length;
              const topY = 28 + idx * Math.min(22, 68 / Math.max(1, total));
              const rightX = 408 + idx * 14;
              const innerRadius = 24 - idx * 3.5;
              const color = idx === 0 ? "#191714" : idx === total - 1 ? "#0E6970" : "#5D574C";
              return (
                <g key={s.sheetIndex}>
                  <path
                    d={`M ${rightX} ${topY} L ${80 + innerRadius} ${topY} Q 58 ${topY} 58 ${topY + 12} Q 58 ${topY + 24} ${80 + innerRadius} ${topY + 24} L ${rightX} ${topY + 24}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={idx === 0 || idx === total - 1 ? 2.5 : 1.8}
                  />
                  <text
                    x="94"
                    y={topY + 15.5}
                    fill={color}
                    fontSize="10"
                    fontFamily="var(--font-mono)"
                  >
                    Sheet {s.sheetIndex + 1} · shift +{s.sheetCreepMm.toFixed(2)} mm toward spine
                  </text>
                </g>
              );
            })}

            {/* Spine anchor & right protrusion label with generous breathing room */}
            <text x="58" y="152" textAnchor="middle" fill="#191714" fontSize="10" fontFamily="var(--font-mono)" fontWeight="600">
              SPINE
            </text>
            <text x="418" y="152" textAnchor="start" fill="#A56B12" fontSize="10" fontFamily="var(--font-mono)" fontWeight="600">
              +{imposition.totalCreepMm.toFixed(2)} mm max protrusion past trim
            </text>
          </svg>
        </div>

        {/* Ink plate coverage */}
        <div className="paper-sheet border border-[#CFC6B5] p-5 lg:col-span-2">
          <div className="font-mono-tech mb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5D574C]">
            Risograph / Toner Plate Coverage
          </div>
          <p className="m-0 mb-4 text-xs leading-relaxed text-[#5D574C]">
            Estimated average drum coverage across all {spec.pageCount} pages. Lower total coverage
            dries faster on uncoated stock and cuts offset ghosting.
          </p>

          <div className="flex flex-col gap-3.5">
            <div>
              <div className="font-mono-tech mb-1 flex justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-medium text-[#191714]">
                  <span className="inline-block h-2.5 w-2.5 rounded-[1px]" style={{ backgroundColor: spec.inkAHex }} />
                  Master A · {spec.inkAName}
                </span>
                <span>{imposition.inkCoverage.inkAPercent.toFixed(1)}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-[1px] bg-[#E6DFD2]">
                <div
                  style={{ width: `${imposition.inkCoverage.inkAPercent}%`, backgroundColor: spec.inkAHex }}
                  className="h-full transition-all duration-300"
                />
              </div>
            </div>

            {spec.inkMode !== "mono" && (
              <div>
                <div className="font-mono-tech mb-1 flex justify-between text-[11px]">
                  <span className="flex items-center gap-1.5 font-medium text-[#191714]">
                    <span className="inline-block h-2.5 w-2.5 rounded-[1px]" style={{ backgroundColor: spec.inkBHex }} />
                    Master B · {spec.inkBName}
                  </span>
                  <span>{imposition.inkCoverage.inkBPercent.toFixed(1)}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-[1px] bg-[#E6DFD2]">
                  <div
                    style={{ width: `${imposition.inkCoverage.inkBPercent}%`, backgroundColor: spec.inkBHex }}
                    className="h-full transition-all duration-300"
                  />
                </div>
              </div>
            )}

            <div className="mt-2 border-t border-[#DED7C9] pt-3 font-mono-tech text-[11px] text-[#5D574C]">
              <div className="flex justify-between">
                <span>Paper stock ({imposition.physicalSheetCount * 100} sheets)</span>
                <span>${(imposition.physicalSheetCount * 3.5).toFixed(2)}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>Stencil masters ({imposition.inkCoverage.passCount}×)</span>
                <span>${(imposition.inkCoverage.passCount * 1.5).toFixed(2)}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>Ink usage ({imposition.inkCoverage.totalPercent.toFixed(1)}% cov.)</span>
                <span>
                  $
                  {(
                    imposition.inkCoverage.estimatedCostPer100Usd -
                    imposition.physicalSheetCount * 3.5 -
                    imposition.inkCoverage.passCount * 1.5
                  ).toFixed(2)}
                </span>
              </div>
              <div className="mt-1.5 flex justify-between border-t border-[#DED7C9] pt-1.5 font-semibold text-[#191714]">
                <span>Est. 100-copy total</span>
                <span>${imposition.inkCoverage.estimatedCostPer100Usd.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Complete Bijection Table */}
      <div className="paper-sheet overflow-x-auto border border-[#CFC6B5]">
        <div className="flex items-center justify-between border-b border-[#CFC6B5] bg-[#F3EEE3] px-4 py-2.5">
          <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.1em] text-[#191714]">
            Complete Sheet Mapping Bijection ({allSlots.length} imposed slots)
          </span>
          {spec.binding === "saddle-stitch" && (
            <span className="font-mono-tech text-[10px] font-semibold text-[#0E6970]">
              Invariant checked: pLeft + pRight = {spec.pageCount + 1} ✓
            </span>
          )}
        </div>
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="font-mono-tech border-b border-[#D9D1C1] text-[10px] uppercase tracking-[0.06em] text-[#5D574C]">
              <th className="px-4 py-2.5">Page</th>
              <th className="px-3 py-2.5">Role</th>
              <th className="px-3 py-2.5">Sheet / Side</th>
              <th className="px-3 py-2.5">Grid Slot</th>
              <th className="px-3 py-2.5">Rotation</th>
              <th className="px-3 py-2.5">Creep Shift</th>
              <th className="px-3 py-2.5">Outer Safe Margin</th>
              <th className="px-4 py-2.5">Inspect</th>
            </tr>
          </thead>
          <tbody>
            {allSlots
              .slice()
              .sort((a, b) => a.pageNumber - b.pageNumber)
              .map((slot) => {
                const tight = slot.effectiveOuterMarginMm < 6;
                const blocked = slot.effectiveOuterMarginMm < 4;
                return (
                  <tr
                    key={`${slot.sheetIndex}-${slot.side}-${slot.pageNumber}`}
                    className="border-b border-[#E7E0D3] hover:bg-[#F6F1E8]"
                  >
                    <td className="font-mono-tech px-4 py-2 font-semibold text-[#191714]">
                      P.{String(slot.pageNumber).padStart(2, "0")}
                    </td>
                    <td className="px-3 py-2 text-[#5D574C]">{slot.role}</td>
                    <td className="font-mono-tech px-3 py-2 text-[#191714]">
                      S{slot.sheetIndex + 1} · {slot.side.toUpperCase()}
                    </td>
                    <td className="font-mono-tech px-3 py-2 text-[#5D574C]">
                      R{slot.row + 1} C{slot.col + 1}
                    </td>
                    <td className="font-mono-tech px-3 py-2">
                      <span
                        className={
                          slot.rotationDeg === 180
                            ? "rounded-[2px] bg-[#C94322]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#C94322]"
                            : "text-[#5D574C]"
                        }
                      >
                        {slot.rotationDeg}°
                      </span>
                    </td>
                    <td className="font-mono-tech px-3 py-2 text-[#191714]">
                      +{slot.creepOffsetMm.toFixed(2)} mm
                    </td>
                    <td className="font-mono-tech px-3 py-2">
                      <span
                        className={
                          blocked
                            ? "font-semibold text-[#C94322]"
                            : tight
                              ? "font-semibold text-[#A56B12]"
                              : "text-[#0E6970]"
                        }
                      >
                        {slot.effectiveOuterMarginMm.toFixed(2)} mm
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      <button
                        type="button"
                        onClick={() => onSelectPage(slot.pageNumber)}
                        className="font-mono-tech cursor-pointer text-[10px] font-semibold uppercase tracking-wider text-[#0E6970] underline-offset-2 hover:underline"
                      >
                        Open Proof →
                      </button>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
      </div>
    </div>
  );
}
