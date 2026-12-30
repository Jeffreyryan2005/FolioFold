"use client";

import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { FolioPage, FolioSpec } from "./types";

let cachedClient: ReturnType<typeof createClient<any>> | undefined;

export function isBackendConfigured(): boolean {
  return Boolean(
    process.env.AMPLIFY_BACKEND_URL && process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  );
}

/**
 * Returns the browser-side Amplify Gen 3 client (PostgREST + Better Auth).
 * Uses `createClient` with build-inlined AMPLIFY_BACKEND_URL and publishable key.
 * Returns null gracefully in local offline preview without a running backend.
 */
export function getBackend() {
  if (typeof window === "undefined") return null;
  if (!isBackendConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(
      process.env.AMPLIFY_BACKEND_URL!,
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY!,
    );
  }
  return cachedClient;
}

interface FolioRow {
  id: string;
  owner_id: string;
  slug: string;
  title: string;
  subtitle: string;
  author_name: string;
  status: "draft" | "published";
  binding: FolioSpec["binding"];
  sheet_size: FolioSpec["sheetSize"];
  paper_gsm: number;
  caliper_mm: number | string;
  bleed_mm: number | string;
  inner_margin_mm: number | string;
  outer_margin_mm: number | string;
  duplex_flip: FolioSpec["duplexFlip"];
  ink_mode: FolioSpec["inkMode"];
  ink_a_hex: string;
  ink_b_hex: string;
  ink_a_name: string;
  ink_b_name: string;
  page_count: number;
  tags: string[];
  remixed_from_id: string | null;
  published_at: string | null;
  updated_at: string;
}

interface FolioPageRow {
  id: string;
  folio_id: string;
  page_number: number;
  layout_kind: FolioPage["layoutKind"];
  kicker: string;
  headline: string;
  body: string;
  pull_quote: string;
  footnote: string;
  accent_ink: FolioPage["accentInk"];
  bg_tone: FolioPage["bgTone"];
  image_dpi: number | null;
}

export async function fetchAccessibleFolios(): Promise<FolioSpec[]> {
  const client = getBackend();
  if (!client) return [];

  const { data: folioRows, error } = await client
    .from("folios")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error || !folioRows || folioRows.length === 0) return [];

  const ids = (folioRows as FolioRow[]).map((f) => f.id);
  const { data: pageRows } = await client
    .from("folio_pages")
    .select("*")
    .in("folio_id", ids)
    .order("page_number", { ascending: true });

  const pagesByFolio = new Map<string, FolioPage[]>();
  for (const row of (pageRows ?? []) as FolioPageRow[]) {
    const arr = pagesByFolio.get(row.folio_id) ?? [];
    arr.push({
      id: row.id,
      pageNumber: row.page_number,
      layoutKind: row.layout_kind,
      kicker: row.kicker,
      headline: row.headline,
      body: row.body,
      pullQuote: row.pull_quote,
      footnote: row.footnote,
      accentInk: row.accent_ink,
      bgTone: row.bg_tone,
      imageDpi: row.image_dpi,
    });
    pagesByFolio.set(row.folio_id, arr);
  }

  return (folioRows as FolioRow[]).map((r) => ({
    id: r.id,
    slug: r.slug,
    ownerId: r.owner_id,
    title: r.title,
    subtitle: r.subtitle,
    authorName: r.author_name,
    status: r.status,
    binding: r.binding,
    sheetSize: r.sheet_size,
    paperGsm: r.paper_gsm,
    caliperMm: Number(r.caliper_mm),
    bleedMm: Number(r.bleed_mm),
    innerMarginMm: Number(r.inner_margin_mm),
    outerMarginMm: Number(r.outer_margin_mm),
    duplexFlip: r.duplex_flip,
    inkMode: r.ink_mode,
    inkAHex: r.ink_a_hex,
    inkBHex: r.ink_b_hex,
    inkAName: r.ink_a_name,
    inkBName: r.ink_b_name,
    pageCount: r.page_count,
    tags: r.tags ?? [],
    remixedFromId: r.remixed_from_id,
    publishedAt: r.published_at,
    updatedAt: r.updated_at,
    pages: pagesByFolio.get(r.id) ?? [],
  }));
}

export async function saveFolioToCloud(
  spec: FolioSpec,
  status: "draft" | "published",
  impositionHash: string,
): Promise<{ ok: true; folioId: string } | { ok: false; error: string }> {
  const client = getBackend();
  if (!client) return { ok: false, error: "Backend not configured in this environment." };

  const { data: sessionData } = await client.auth.getSession();
  const user = sessionData?.session?.user;
  if (!user) return { ok: false, error: "Sign in first to save or publish to your cloud press." };

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(spec.id);
  const ownedExisting = isUuid && spec.ownerId === user.id;
  const safeSlug = ownedExisting
    ? spec.slug
    : `${spec.slug.replace(/[^a-z0-9-]/gi, "").slice(0, 32)}-${Date.now().toString(36)}`;

  const payload = {
    slug: safeSlug,
    title: spec.title.slice(0, 120),
    subtitle: spec.subtitle.slice(0, 240),
    author_name: (user.name || spec.authorName || "FolioFold Press").slice(0, 80),
    status,
    binding: spec.binding,
    sheet_size: spec.sheetSize,
    paper_gsm: spec.paperGsm,
    caliper_mm: spec.caliperMm,
    bleed_mm: spec.bleedMm,
    inner_margin_mm: spec.innerMarginMm,
    outer_margin_mm: spec.outerMarginMm,
    duplex_flip: spec.duplexFlip,
    ink_mode: spec.inkMode,
    ink_a_hex: spec.inkAHex,
    ink_b_hex: spec.inkBHex,
    ink_a_name: spec.inkAName,
    ink_b_name: spec.inkBName,
    page_count: spec.pageCount,
    tags: spec.tags,
    remixed_from_id:
      spec.remixedFromId &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(spec.remixedFromId)
        ? spec.remixedFromId
        : null,
    published_at: status === "published" ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };

  let folioId = spec.id;
  if (ownedExisting) {
    const { error } = await client.from("folios").update(payload).eq("id", spec.id);
    if (error) return { ok: false, error: `${error.code}: ${error.message}` };
  } else {
    const { data: inserted, error } = await client
      .from("folios")
      .insert(payload)
      .select("id")
      .single();
    if (error || !inserted) return { ok: false, error: error ? `${error.code}: ${error.message}` : "Failed to save folio." };
    folioId = (inserted as { id: string }).id;
  }

  // Upsert all pages cleanly
  const pageRows = spec.pages.map((p) => ({
    folio_id: folioId,
    page_number: p.pageNumber,
    layout_kind: p.layoutKind,
    kicker: p.kicker.slice(0, 60),
    headline: p.headline.slice(0, 140),
    body: p.body.slice(0, 2400),
    pull_quote: p.pullQuote.slice(0, 240),
    footnote: p.footnote.slice(0, 160),
    accent_ink: p.accentInk,
    bg_tone: p.bgTone,
    image_dpi: p.imageDpi,
    updated_at: new Date().toISOString(),
  }));

  const { error: pageErr } = await client
    .from("folio_pages")
    .upsert(pageRows, { onConflict: "folio_id,page_number" });
  if (pageErr) return { ok: false, error: `${pageErr.code}: ${pageErr.message}` };

  // Record an immutable snapshot whenever publishing
  if (status === "published") {
    const { count } = await client
      .from("folio_snapshots")
      .select("id", { count: "exact", head: true })
      .eq("folio_id", folioId);

    const { error: snapErr } = await client.from("folio_snapshots").insert({
      folio_id: folioId,
      version_number: (count ?? 0) + 1,
      imposition_hash: impositionHash,
      payload_json: { title: spec.title, binding: spec.binding, pages: spec.pages },
    });
    if (snapErr) return { ok: false, error: `${snapErr.code}: ${snapErr.message}` };
  }

  // Record remix attribution when applicable
  if (
    !ownedExisting &&
    payload.remixed_from_id
  ) {
    await client.from("folio_remixes").insert({
      parent_folio_id: payload.remixed_from_id,
      child_folio_id: folioId,
      note: `Remixed from studio edition`,
    });
  }

  return { ok: true, folioId };
}
