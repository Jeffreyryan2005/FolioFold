# I Printed My Own Zines Wrong Too Many Times — So I Built FolioFold on AWS Amplify Gen 3

**Category:** Personal Expression (`#personal-expression`)
**Live App:** https://foliofold.amplify.app
**Source Code (MIT):** https://github.com/Jeffreyryan2005/FolioFold
**Demo Video (< 3 min):** https://youtu.be/Gc0cJcc221Y

---

## The Problem: Paper Is Unforgiving

Anyone who has tried to make an 8-page pocket zine or a 12-page saddle-stitch booklet at home knows the exact moment things fall apart. You hit print, fold the stack in half, and discover that page 11 is upside down, page 6 sits opposite page 9, or the center spread gets sliced right through its page number because three folded sheets push outward past the trim knife.

Most people give up and pay for heavy desktop publishing suites — or fight generic web generators that hand back a flat PDF with zero explanation of *why* pages are arranged the way they are, and no warning before you waste twenty sheets of good uncoated paper.

I built **FolioFold** for the **AWS Amplify your Ideas Competition** so indie writers, teachers, community organizers, photographers, and zine makers can design, understand, verify, and print real folded objects right from a browser tab.

## What I Built

FolioFold opens directly onto a warm, drafting-table studio with zero login wall. You can pick up any of three pre-built editions (*South Indian Filter Coffee*, *Night Transit Notes*, or *Small Press Rules*), drag a slider, and:

- **Fold the press sheet in 3D** — watch a flat 4×2 A4 sheet fold backward along the horizontal crease, open along the center slit, and collapse into a tight 8-page pocket zine; step through stacked saddle-stitch spreads with visible thickness; or fold a standing zigzag concertina accordion.
- **Inspect the exact mathematical proof ("WHY")** — clicking any page slot explains why it landed there, checks the saddle-stitch pair-sum invariant (`pLeft + pRight = N + 1`), reports its exact rotation (`0°` for short-edge duplex, `180°` for long-edge), and shows the exact shingling creep shift (`Δ = (S − 1) × (π/2) × caliper`).
- **Get stopped before ruining paper** — a hard preflight refusal gate blocks impossible jobs instead of silently exporting broken layouts: invalid page counts (`IMP-01`, `IMP-02`, `IMP-03`), single-sided saddle-stitch (`PRT-01`), shingling creep that crushes outer margins below `4 mm` (`CRP-01`), and `< 150 DPI` artwork (`IMG-01`). When blocked, `Export PDF` physically locks until you fix the spec (or hit **Auto-Fix**).
- **Separate two-ink risograph plates & export press-ready PDFs** — preview **Combined**, **Master A**, **Master B**, or intentionally misregistered **Overprint**, estimate ink coverage and per-100-copy run cost, and export millimeter-accurate PDFs directly in the browser via `pdf-lib` with registration crosshairs, fold dashes, and red slit lines.
- **Save private drafts & remix public editions** — when you want to keep your work or share it on the Community Rack, optional sign-in uses **AWS Amplify Gen 3** Better Auth + Serverless PostgreSQL with Row-Level Security (`migrations/20261230164000_create_foliofold_schema.sql`), including immutable published snapshots whose hashes cannot be overwritten even by their owner. I verified **10/10 live RLS checks** against the deployed `preview` database via `scripts/verify-rls.mjs` (private draft reads/updates returned `0` rows to both another signed-in user and `anon`, published rows opened to `anon`, and even the owner received `42501` attempting to `UPDATE` or `DELETE` a snapshot).

## Agent Toolkit Proof

I installed and used the official **AWS Amplify skill (v3)** through the AWS Agent Toolkit:

```powershell
aws agent-toolkit add-skill --skill-name aws-amplify
```

![AWS Agent Toolkit aws-amplify v3 installed](docs/proof/agent-toolkit-amplify-skill.jpg)

## My Biggest "Aha" Moment (Two Actually)

**1. Reading the `aws-amplify` v3 skill saved me from three subtle RLS bugs before my first deploy.**
When I first drafted my PostgreSQL schema from general Postgres habits, I wrote `001_init.sql` with a custom `current_auth_user_id()` helper and assumed RLS policies alone exposed tables. The `aws-amplify` skill immediately flagged all three Amplify Gen 3 realities:
- Migration files must use **14-digit UTC timestamps** (`20261230164000_create_foliofold_schema.sql`), otherwise `deploy` fails with `naming_error`.
- Policies should use Amplify Gen 3's built-in **`(select auth.uid())`** returning `text` (never a hand-rolled identity function).
- **Every table needs explicit `GRANT` statements** for `anon` and `authenticated` — otherwise PostgREST returns `42501 permission denied` even with valid policies.

**2. Paper thickness is a geometry bug hiding in plain sight.**
While building the saddle-stitch view, testing a 16-page booklet on 220 gsm cardstock revealed why my very first real-world zine experiment looked skewed: inner sheets travel a smaller arc around the spine, pushing their outer edge outward by `~1.4 mm`. Modeling that explicitly turned a confusing "printer problem" into an interactive diagram judges and makers can feel immediately.

## One Practical Tip for Other Builders

Keep heavy export/generation logic **in the browser** and keep database migrations **explicitly granted**. Generating imposed PDFs with `pdf-lib` client-side keeps SSR compute practically at zero, eliminates temporary S3 cleanup, and makes exports instantaneous. Also remember: on the Amplify Gen 3 **Basic plan**, inactive backends pause after **7 days** — set up a lightweight ping to `/api/health` (or run `aws amplifygen3 backend resume`) so your app stays awake through judging on February 12, 2027.

## What I Learned & Would Do Differently

- **Visual QA beats intuition every time.** Our first 3D quarter-fold simulator looked neat until a real browser pass caught mirrored back-face text (fixed by matching the back-face rotation axis to the fold axis) and a floating horizontal gap at 95% folded (fixed by collapsing both wings inward to the spine). I also moved all `P.X` and creep badges out of the page artwork into dedicated hairline header strips so nothing overlaps on 390px phones.
- **Next version:** I would add client-side image upload straight onto canvas frames (computing actual pixel-to-mm DPI automatically instead of manual DPI testing), plus multi-signature sewn binding (`32+` pages) and true halftone dot screens for risograph exports.

## Exact Monthly Cost to Run

Everything runs on the **AWS Amplify Gen 3 Basic Plan (`$0/mo`, overages off by default — zero surprise bills)**:

| Resource | Basic Plan Allowance | FolioFold (~1,000 zines/mo) | Monthly Cost |
| :--- | :--- | :--- | :---: |
| Hosting & Global CDN | 100 GB / 1M requests | ~4.2 GB / ~45k requests | **$0.00** |
| SSR Compute & Builds | 5 vCPU-hours | ~0.6 vCPU-hr (PDF runs client-side) | **$0.00** |
| Serverless PostgreSQL | 1 GB · 100 BCU-hours | ~18 MB · ~12 BCU-hours | **$0.00** |
| Better Auth + PostgREST | Bundled with backend | Zero third-party auth fees | **$0.00** |
| **Total** | — | — | **$0.00 / mo** |

*(Note: Optional future scaling onto Pro at $20/mo expands storage to 10 GB and transfer to 1 TB once a press community outgrows 100 GB/month.)*

---

Built solo with AWS Amplify Gen 3, Next.js 15.5, TypeScript, `pdf-lib`, and Vitest. Try the live studio, break a margin on purpose, watch the refusal gate lock the press, and print yourself an 8-page cup-of-coffee guide.
