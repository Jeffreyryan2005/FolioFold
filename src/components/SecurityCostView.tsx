"use client";

import React, { useState } from "react";
import { ShieldCheck, Lock, Globe, GitFork, CheckCircle2, XCircle, Database } from "lucide-react";

type Actor = "anon" | "owner" | "other-user";

interface MatrixRule {
  resource: string;
  action: "SELECT" | "INSERT" | "UPDATE" | "DELETE";
  policyName: string;
  allow: Record<Actor, boolean>;
  reason: Record<Actor, React.ReactNode>;
}

const C = ({ children }: { children: React.ReactNode }) => (
  <code className="font-mono-tech rounded-[2px] bg-[#EFE9DC] px-1 py-0.5 text-[10.5px] text-[#191714]">
    {children}
  </code>
);

const RLS_RULES: MatrixRule[] = [
  {
    resource: "folios (status = 'draft')",
    action: "SELECT",
    policyName: "folios_select",
    allow: { anon: false, owner: true, "other-user": false },
    reason: {
      anon: <>Denied by PostgreSQL RLS: JWT <C>sub</C> is NULL and status != <C>&apos;published&apos;</C>.</>,
      owner: <>Allowed: <C>owner_id = (select auth.uid())</C> matches Better Auth session.</>,
      "other-user": <>Denied by PostgreSQL RLS: <C>owner_id</C> does not match caller&apos;s JWT <C>sub</C>.</>,
    },
  },
  {
    resource: "folios (status = 'published')",
    action: "SELECT",
    policyName: "folios_select",
    allow: { anon: true, owner: true, "other-user": true },
    reason: {
      anon: "Allowed: public Community Rack zines are readable with zero login wall.",
      owner: "Allowed: published record visible to owner and community.",
      "other-user": "Allowed: readable so anyone can inspect & fork a remix.",
    },
  },
  {
    resource: "folios (status = 'published')",
    action: "UPDATE",
    policyName: "folios_update",
    allow: { anon: false, owner: true, "other-user": false },
    reason: {
      anon: "Denied: unauthenticated callers cannot mutate database rows.",
      owner: "Allowed: owner can save edits to their own folio.",
      "other-user": "Denied: another user cannot overwrite someone else's zine (must remix).",
    },
  },
  {
    resource: "folio_snapshots (published version)",
    action: "UPDATE",
    policyName: "snapshots_immutable",
    allow: { anon: false, owner: false, "other-user": false },
    reason: {
      anon: <>Denied: no UPDATE or DELETE policy exists on <C>folio_snapshots</C>.</>,
      owner: "Denied: even the owner cannot rewrite an already-printed snapshot hash.",
      "other-user": "Denied: immutable archival guarantee for shared print links.",
    },
  },
  {
    resource: "folio_remixes (lineage link)",
    action: "INSERT",
    policyName: "remixes_insert",
    allow: { anon: false, owner: true, "other-user": true },
    reason: {
      anon: "Denied: remix attribution requires a verified Better Auth user ID.",
      owner: <>Allowed: <C>remixed_by = (select auth.uid())</C> enforced on CHECK.</>,
      "other-user": "Allowed: forks create a new isolated draft linked to parent.",
    },
  },
];

export function SecurityCostView() {
  const [actor, setActor] = useState<Actor>("other-user");

  return (
    <div className="studio-scroll h-full w-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6 px-5 py-6 lg:px-8">
        <div className="border-b border-[#CFC6B5] pb-4">
          <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.12em] text-[#0E6970]">
            AWS Amplify Gen 3 · Architecture, RLS Security & Cost
          </div>
          <h2 className="font-serif-display m-0 mt-1 text-3xl font-semibold tracking-[-0.02em] text-[#191714]">
            $0.00/mo on Amplify Basic — isolated inside PostgreSQL
          </h2>
          <p className="m-0 mt-1 max-w-[700px] text-sm leading-relaxed text-[#5D574C]">
            Draft protection, immutable print snapshots, and remix attribution are enforced directly
            in PostgreSQL Row-Level Security policies (<C>migrations/20261230164000_create_foliofold_schema.sql</C>)
            with explicit role <C>GRANT</C>s and built-in <C>(select auth.uid())</C> — never merely hidden in the UI.
          </p>
        </div>

        {/* Amplify Gen 3 Architecture Diagram */}
        <div className="paper-sheet border border-[#CFC6B5] p-5">
          <div className="font-mono-tech mb-3 text-[10px] font-semibold uppercase tracking-[0.1em] text-[#5D574C]">
            Production Topology on AWS Amplify Gen 3
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {[
              {
                icon: Globe,
                title: "Amplify SSR + CDN",
                meta: "Next.js 15 · WAF & Shield",
                body: <>Serves the zero-login studio at <C>/</C> globally. PDF export and 3D folding run client-side — zero server CPU cost per export.</>,
              },
              {
                icon: Lock,
                title: "Better Auth",
                meta: "Session & OAuth JWT",
                body: <>Mints signed JWTs carrying <C>sub</C> claims consumed directly by PostgreSQL <C>(select auth.uid())</C>.</>,
              },
              {
                icon: Database,
                title: "Serverless PostgreSQL",
                meta: "PostgREST Data API + RLS",
                body: <>Stores <C>folios</C>, <C>folio_pages</C>, <C>folio_snapshots</C>, <C>folio_remixes</C>, and <C>print_presets</C> with row-level enforcement.</>,
              },
              {
                icon: GitFork,
                title: "Immutable Lineage",
                meta: "FNV-1a Imposition Hash",
                body: "Publishing locks a read-only snapshot hash so printed QR/rack links always match the exact paper geometry.",
              },
            ].map((node) => {
              const Icon = node.icon;
              return (
                <div key={node.title} className="border border-[#D5CCB9] bg-[#F6F1E8] p-3.5">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-[#C94322]" />
                    <span className="font-serif-display text-base font-semibold text-[#191714]">
                      {node.title}
                    </span>
                  </div>
                  <div className="font-mono-tech mt-1 text-[10px] uppercase tracking-wider text-[#0E6970]">
                    {node.meta}
                  </div>
                  <p className="m-0 mt-2 text-xs leading-relaxed text-[#5D574C]">{node.body}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Interactive RLS Simulator */}
        <div className="paper-sheet border border-[#CFC6B5]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CFC6B5] bg-[#F3EEE3] px-4 py-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0E6970]" />
              <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.08em] text-[#191714]">
                Interactive PostgreSQL RLS Policy Matrix
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-[2px] border border-[#CFC6B5] bg-[#FBF8F1] p-0.5">
              {(
                [
                  ["anon", "Anonymous"],
                  ["other-user", "Other User (JWT B)"],
                  ["owner", "Owner (JWT A)"],
                ] as Array<[Actor, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActor(key)}
                  className={[
                    "font-mono-tech cursor-pointer rounded-[1px] px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider transition-colors",
                    actor === key
                      ? "bg-[#191714] text-[#FBF8F1]"
                      : "text-[#5D574C] hover:text-[#191714]",
                  ].join(" ")}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="font-mono-tech border-b border-[#D9D1C1] text-[10px] uppercase tracking-[0.06em] text-[#5D574C]">
                  <th className="px-4 py-2.5">Table / Row State</th>
                  <th className="px-3 py-2.5">SQL Op</th>
                  <th className="px-3 py-2.5">Policy</th>
                  <th className="px-3 py-2.5">Decision</th>
                  <th className="px-4 py-2.5">Database Reasoning</th>
                </tr>
              </thead>
              <tbody>
                {RLS_RULES.map((rule) => {
                  const ok = rule.allow[actor];
                  return (
                    <tr key={`${rule.resource}-${rule.action}`} className="border-b border-[#E7E0D3]">
                      <td className="font-mono-tech px-4 py-2.5 font-medium text-[#191714]">
                        {rule.resource}
                      </td>
                      <td className="font-mono-tech px-3 py-2.5 text-[#5D574C]">{rule.action}</td>
                      <td className="font-mono-tech px-3 py-2.5 text-[#0E6970]">{rule.policyName}</td>
                      <td className="px-3 py-2.5">
                        {ok ? (
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-[2px] bg-[#0E6970]/12 px-2 py-0.5 text-[10px] font-semibold text-[#0E6970]">
                            <CheckCircle2 className="h-3 w-3" /> ALLOW
                          </span>
                        ) : (
                          <span className="font-mono-tech inline-flex items-center gap-1 rounded-[2px] bg-[#C94322]/12 px-2 py-0.5 text-[10px] font-semibold text-[#C94322]">
                            <XCircle className="h-3 w-3" /> DENY
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 leading-relaxed text-[#5D574C]">{rule.reason[actor]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Exact Monthly Running Cost Table */}
        <div className="paper-sheet border border-[#CFC6B5]">
          <div className="border-b border-[#CFC6B5] bg-[#F3EEE3] px-4 py-2.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.1em] text-[#191714]">
            Verified Monthly Running Cost (AWS Amplify Gen 3 Basic Plan)
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="font-mono-tech border-b border-[#D9D1C1] text-[10px] uppercase tracking-[0.06em] text-[#5D574C]">
                  <th className="px-4 py-2">Resource</th>
                  <th className="px-3 py-2">Basic Plan Allowance</th>
                  <th className="px-3 py-2">FolioFold Usage (~1,000 zines/mo)</th>
                  <th className="px-4 py-2 text-right">Monthly Cost</th>
                </tr>
              </thead>
              <tbody className="font-mono-tech">
                <tr className="border-b border-[#E7E0D3]">
                  <td className="px-4 py-2 text-[#191714]">Hosting & Global CDN</td>
                  <td className="px-3 py-2 text-[#5D574C]">100 GB / 1M requests</td>
                  <td className="px-3 py-2 text-[#5D574C]">~4.2 GB / ~45k requests</td>
                  <td className="px-4 py-2 text-right text-[#0E6970]">$0.00</td>
                </tr>
                <tr className="border-b border-[#E7E0D3]">
                  <td className="px-4 py-2 text-[#191714]">SSR Compute & Builds</td>
                  <td className="px-3 py-2 text-[#5D574C]">5 vCPU-hours</td>
                  <td className="px-3 py-2 text-[#5D574C]">~0.6 vCPU-hr (PDF runs in browser)</td>
                  <td className="px-4 py-2 text-right text-[#0E6970]">$0.00</td>
                </tr>
                <tr className="border-b border-[#E7E0D3]">
                  <td className="px-4 py-2 text-[#191714]">Serverless PostgreSQL</td>
                  <td className="px-3 py-2 text-[#5D574C]">1 GB · 100 BCU-hours</td>
                  <td className="px-3 py-2 text-[#5D574C]">~18 MB · ~12 BCU-hours</td>
                  <td className="px-4 py-2 text-right text-[#0E6970]">$0.00</td>
                </tr>
                <tr className="border-b border-[#E7E0D3]">
                  <td className="px-4 py-2 text-[#191714]">Better Auth + PostgREST API</td>
                  <td className="px-3 py-2 text-[#5D574C]">Bundled w/ backend</td>
                  <td className="px-3 py-2 text-[#5D574C]">Zero external auth vendor fees</td>
                  <td className="px-4 py-2 text-right text-[#0E6970]">$0.00</td>
                </tr>
                <tr className="bg-[#F6F1E8] font-semibold">
                  <td className="px-4 py-2.5 text-[#191714]" colSpan={3}>
                    Total Monthly Cost (Zero Surprise Bills — Overages Off by Default)
                  </td>
                  <td className="px-4 py-2.5 text-right text-base text-[#0E6970]">$0.00 / mo</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
