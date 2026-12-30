"use client";

import React, { useState } from "react";
import { GitFork, ArrowUpRight, BookOpen } from "lucide-react";
import type { FolioSpec } from "@/lib/types";
import { computeImposition } from "@/lib/imposition";
import { PageArtwork } from "./PageArtwork";

interface CommunityRackProps {
  folios: FolioSpec[];
  activeFolioId: string;
  onOpen: (id: string) => void;
  onRemix: (folio: FolioSpec) => void;
}

export function CommunityRack({ folios, activeFolioId, onOpen, onRemix }: CommunityRackProps) {
  const [filter, setFilter] = useState<"all" | "quarter-zine" | "saddle-stitch" | "accordion">("all");

  const visible = folios.filter((f) => filter === "all" || f.binding === filter);

  return (
    <div className="studio-scroll h-full w-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-6 px-5 py-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#CFC6B5] pb-4">
        <div>
          <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.12em] text-[#C94322]">
            Public Rack · Remixable Editions (RLS Public Read)
          </div>
          <h2 className="font-serif-display m-0 mt-1 text-3xl font-semibold tracking-[-0.02em] text-[#191714]">
            Community Zine Rack
          </h2>
          <p className="m-0 mt-1 max-w-[600px] text-sm text-[#5D574C]">
            Every published edition carries its exact imposition hash and ink recipe. Open any copy
            to inspect its press sheet, or remix a fork into your own private draft.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] p-0.5">
          {(
            [
              ["all", "All"],
              ["quarter-zine", "One-Sheet"],
              ["saddle-stitch", "Saddle-Stitch"],
              ["accordion", "Accordion"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={[
                "font-mono-tech cursor-pointer rounded-[1px] px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider",
                filter === key
                  ? "bg-[#191714] text-[#FBF8F1]"
                  : "text-[#5D574C] hover:text-[#191714]",
              ].join(" ")}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((folio) => {
          const imp = computeImposition(folio);
          const cover = folio.pages[0]!;
          const isActive = folio.id === activeFolioId;
          return (
            <article
              key={folio.id}
              className={[
                "paper-sheet flex flex-col overflow-hidden border transition-shadow",
                isActive
                  ? "border-[#C94322] shadow-[0_8px_24px_rgba(201,67,34,0.14)]"
                  : "border-[#CFC6B5] hover:shadow-[0_10px_24px_rgba(25,23,20,0.1)]",
              ].join(" ")}
            >
              {/* Cover preview */}
              <div className="relative flex aspect-[4/3] items-center justify-center bg-[#E7E0D3] p-5">
                <div className="aspect-[148/210] h-full border border-[#BFB5A2] shadow-[0_10px_20px_rgba(25,23,20,0.2)]">
                  <PageArtwork page={cover} spec={folio} compact />
                </div>
                <div className="font-mono-tech absolute top-2.5 left-2.5 rounded-[2px] bg-[#191714]/90 px-2 py-0.5 text-[9.5px] uppercase tracking-wider text-[#FBF8F1]">
                  {folio.status === "draft" ? "PRIVATE DRAFT" : folio.binding.replace("-", " ")}
                </div>
                <div className="font-mono-tech absolute top-2.5 right-2.5 flex items-center gap-1 rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] px-1.5 py-0.5 text-[9.5px] text-[#5D574C]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: folio.inkAHex }} />
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: folio.inkBHex }} />
                </div>
              </div>

              {/* Metadata */}
              <div className="flex flex-1 flex-col p-4">
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[#7D7567]">
                  {folio.authorName} · {folio.pageCount} pp · {folio.sheetSize}
                </div>
                <h3 className="font-serif-display m-0 mt-1 text-xl font-semibold text-[#191714]">
                  {folio.title}
                </h3>
                <p className="m-0 mt-1 flex-1 text-xs leading-relaxed text-[#5D574C]">
                  {folio.subtitle}
                </p>

                {folio.remixedFromTitle && (
                  <div className="font-mono-tech mt-2 inline-flex items-center gap-1 text-[10px] text-[#0E6970]">
                    <GitFork className="h-3 w-3" /> Remixed from {folio.remixedFromTitle}
                  </div>
                )}

                <div className="font-mono-tech mt-3 flex items-center justify-between border-t border-[#E4DDD0] pt-3 text-[10px] text-[#5D574C]">
                  <span>Hash #{imp.impositionHash.toUpperCase()}</span>
                  <span>${imp.inkCoverage.estimatedCostPer100Usd.toFixed(2)} / 100</span>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpen(folio.id)}
                    className="font-mono-tech inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[2px] border border-[#191714] bg-[#191714] px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[#FBF8F1] hover:bg-[#312D27]"
                  >
                    <BookOpen className="h-3 w-3" />
                    {isActive ? "Active in Studio" : "Open Studio"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemix(folio)}
                    className="font-mono-tech inline-flex cursor-pointer items-center justify-center gap-1 rounded-[2px] border border-[#ABA08D] bg-[#FBF8F1] px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[#191714] hover:border-[#C94322] hover:text-[#C94322]"
                  >
                    <GitFork className="h-3 w-3" />
                    Remix
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      </div>
    </div>
  );
}
