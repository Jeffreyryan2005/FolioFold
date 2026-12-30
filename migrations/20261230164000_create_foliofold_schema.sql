-- FolioFold Schema + Grants + Row-Level Security (RLS)
-- Textbook AWS Amplify Gen 3 migration:
--   * Uses built-in auth.uid() returning text (wrapped as (select auth.uid()) in policies)
--   * Explicit GRANT statements per role (no 42501 permission denied errors)
--   * RLS enabled on every public table; UPDATE policies define both USING & WITH CHECK
--   * folio_snapshots is strictly immutable (SELECT + INSERT only; zero UPDATE/DELETE grants or policies)

create table public.print_presets (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text, -- NULL = built-in system preset
  slug            text unique not null,
  label           text not null,
  binding         text not null check (binding in ('saddle-stitch', 'quarter-zine', 'accordion')),
  sheet_width_mm  numeric(6,2) not null check (sheet_width_mm between 100 and 1200),
  sheet_height_mm numeric(6,2) not null check (sheet_height_mm between 100 and 1200),
  paper_gsm       integer not null check (paper_gsm between 50 and 400),
  caliper_mm      numeric(5,3) not null check (caliper_mm between 0.050 and 0.800),
  bleed_mm        numeric(4,2) not null default 3.00 check (bleed_mm between 0 and 15),
  inner_margin_mm numeric(4,2) not null default 10.00 check (inner_margin_mm between 2 and 40),
  outer_margin_mm numeric(4,2) not null default 8.00 check (outer_margin_mm between 2 and 40),
  duplex_flip     text not null default 'short-edge' check (duplex_flip in ('short-edge', 'long-edge', 'single-sided')),
  ink_mode        text not null default 'two-ink' check (ink_mode in ('mono', 'two-ink', 'full')),
  created_at      timestamptz not null default now()
);

create index print_presets_owner_idx on public.print_presets (owner_id);
alter table public.print_presets enable row level security;

create policy "presets_select_public_or_own" on public.print_presets for select
  to anon, authenticated
  using (owner_id is null or owner_id = (select auth.uid()));
create policy "presets_insert_own" on public.print_presets for insert
  to authenticated
  with check (owner_id = (select auth.uid()));
create policy "presets_update_own" on public.print_presets for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "presets_delete_own" on public.print_presets for delete
  to authenticated
  using (owner_id = (select auth.uid()));

grant select on public.print_presets to anon, authenticated;
grant insert, update, delete on public.print_presets to authenticated;

-- Folios (private drafts vs published community editions)
create table public.folios (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null default auth.uid(),
  slug            text unique not null,
  title           text not null check (char_length(title) between 1 and 120),
  subtitle        text not null default '' check (char_length(subtitle) <= 240),
  author_name     text not null default 'Anonymous Press' check (char_length(author_name) <= 80),
  status          text not null default 'draft' check (status in ('draft', 'published')),
  binding         text not null check (binding in ('saddle-stitch', 'quarter-zine', 'accordion')),
  sheet_size      text not null default 'A4' check (sheet_size in ('A4', 'LETTER', 'A3', 'TABLOID')),
  paper_gsm       integer not null default 100 check (paper_gsm between 50 and 400),
  caliper_mm      numeric(5,3) not null default 0.120 check (caliper_mm between 0.050 and 0.800),
  bleed_mm        numeric(4,2) not null default 3.00,
  inner_margin_mm numeric(4,2) not null default 10.00,
  outer_margin_mm numeric(4,2) not null default 8.00,
  duplex_flip     text not null default 'short-edge' check (duplex_flip in ('short-edge', 'long-edge', 'single-sided')),
  ink_mode        text not null default 'two-ink' check (ink_mode in ('mono', 'two-ink', 'full')),
  ink_a_hex       text not null default '#191714' check (ink_a_hex ~ '^#[0-9A-Fa-f]{6}$'),
  ink_b_hex       text not null default '#C94322' check (ink_b_hex ~ '^#[0-9A-Fa-f]{6}$'),
  ink_a_name      text not null default 'Carbon Black',
  ink_b_name      text not null default 'Terracotta Red',
  page_count      integer not null check (page_count in (4, 8, 12, 16)),
  tags            text[] not null default '{}',
  remixed_from_id uuid references public.folios(id) on delete set null,
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index folios_owner_idx on public.folios (owner_id);
create index folios_published_idx on public.folios (status, published_at desc) where status = 'published';
alter table public.folios enable row level security;

create policy "folios_select_pub_or_own" on public.folios for select
  to anon, authenticated
  using (status = 'published' or owner_id = (select auth.uid()));
create policy "folios_insert_own" on public.folios for insert
  to authenticated
  with check (owner_id = (select auth.uid()));
create policy "folios_update_own" on public.folios for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy "folios_delete_own" on public.folios for delete
  to authenticated
  using (owner_id = (select auth.uid()));

grant select on public.folios to anon, authenticated;
grant insert, update, delete on public.folios to authenticated;

-- Ordered pages belonging to a folio (inherit visibility/ownership from parent folio)
create table public.folio_pages (
  id              uuid primary key default gen_random_uuid(),
  folio_id        uuid not null references public.folios(id) on delete cascade,
  page_number     integer not null check (page_number between 1 and 16),
  layout_kind     text not null default 'editorial' check (layout_kind in ('cover', 'editorial', 'split', 'manifesto', 'diagram', 'colophon')),
  kicker          text not null default '' check (char_length(kicker) <= 60),
  headline        text not null default '' check (char_length(headline) <= 140),
  body            text not null default '' check (char_length(body) <= 2400),
  pull_quote      text not null default '' check (char_length(pull_quote) <= 240),
  footnote        text not null default '' check (char_length(footnote) <= 160),
  accent_ink      text not null default 'b' check (accent_ink in ('a', 'b', 'duotone')),
  bg_tone         text not null default 'paper' check (bg_tone in ('paper', 'tint', 'ink-a', 'ink-b')),
  image_dpi       integer check (image_dpi is null or image_dpi between 36 and 1200),
  updated_at      timestamptz not null default now(),
  unique (folio_id, page_number)
);

create index folio_pages_folio_idx on public.folio_pages (folio_id, page_number);
alter table public.folio_pages enable row level security;

create policy "pages_select_pub_or_own" on public.folio_pages for select
  to anon, authenticated
  using (exists (
    select 1 from public.folios f
    where f.id = folio_pages.folio_id
      and (f.status = 'published' or f.owner_id = (select auth.uid()))
  ));
create policy "pages_insert_own" on public.folio_pages for insert
  to authenticated
  with check (exists (
    select 1 from public.folios f
    where f.id = folio_pages.folio_id and f.owner_id = (select auth.uid())
  ));
create policy "pages_update_own" on public.folio_pages for update
  to authenticated
  using (exists (
    select 1 from public.folios f
    where f.id = folio_pages.folio_id and f.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.folios f
    where f.id = folio_pages.folio_id and f.owner_id = (select auth.uid())
  ));
create policy "pages_delete_own" on public.folio_pages for delete
  to authenticated
  using (exists (
    select 1 from public.folios f
    where f.id = folio_pages.folio_id and f.owner_id = (select auth.uid())
  ));

grant select on public.folio_pages to anon, authenticated;
grant insert, update, delete on public.folio_pages to authenticated;

-- Immutable published snapshots (SELECT + INSERT only: even owners cannot mutate history!)
create table public.folio_snapshots (
  id              uuid primary key default gen_random_uuid(),
  folio_id        uuid not null references public.folios(id) on delete cascade,
  owner_id        text not null default auth.uid(),
  version_number  integer not null check (version_number >= 1),
  imposition_hash text not null,
  payload_json    jsonb not null,
  created_at      timestamptz not null default now(),
  unique (folio_id, version_number)
);

create index folio_snapshots_owner_idx on public.folio_snapshots (owner_id);
create index folio_snapshots_folio_idx on public.folio_snapshots (folio_id, version_number desc);
alter table public.folio_snapshots enable row level security;

create policy "snapshots_select_pub_or_own" on public.folio_snapshots for select
  to anon, authenticated
  using (
    owner_id = (select auth.uid())
    or exists (
      select 1 from public.folios f
      where f.id = folio_snapshots.folio_id and f.status = 'published'
    )
  );
create policy "snapshots_insert_own" on public.folio_snapshots for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

-- Intentionally NO UPDATE or DELETE grants or policies!
grant select on public.folio_snapshots to anon, authenticated;
grant insert on public.folio_snapshots to authenticated;

-- Remix lineage attribution graph
create table public.folio_remixes (
  id              uuid primary key default gen_random_uuid(),
  parent_folio_id uuid not null references public.folios(id) on delete cascade,
  child_folio_id  uuid unique not null references public.folios(id) on delete cascade,
  remixed_by      text not null default auth.uid(),
  note            text not null default '' check (char_length(note) <= 200),
  created_at      timestamptz not null default now(),
  check (parent_folio_id <> child_folio_id)
);

create index folio_remixes_parent_idx on public.folio_remixes (parent_folio_id);
create index folio_remixes_user_idx on public.folio_remixes (remixed_by);
alter table public.folio_remixes enable row level security;

create policy "remixes_select_public" on public.folio_remixes for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.folios f
      where f.id = folio_remixes.parent_folio_id and f.status = 'published'
    )
    or remixed_by = (select auth.uid())
  );
create policy "remixes_insert_own" on public.folio_remixes for insert
  to authenticated
  with check (remixed_by = (select auth.uid()));

grant select on public.folio_remixes to anon, authenticated;
grant insert on public.folio_remixes to authenticated;
