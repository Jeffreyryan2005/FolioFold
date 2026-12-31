# FolioFold

**A print-ready zine, booklet & risograph imposition studio with live 3D folding, paper-thickness creep proofs, hard printability checks, and PostgreSQL Row-Level Security — built on AWS Amplify Gen 3.**

Built for the **AWS Amplify your Ideas Competition** (`#personal-expression`).

| Resource | Link |
| :--- | :--- |
| **Live App (AWS Amplify Gen 3)** | https://foliofold.amplify.app |
| **Demo Video (< 3 min)** | https://youtu.be/Gc0cJcc221Y |
| **Builder Center Project** | https://builder.aws.com/project/3OEjxWaz0xfXmlsZ3nxYmsXhaTJ/foliofold-3d-zine-booklet-and-risograph-imposition-studio |
| **Builder Center Article** | https://builder.aws.com/content/3OEiNGbzwzIXwTISmzLunPcF8Ls/i-printed-my-own-zines-wrong-too-many-times-so-i-built-foliofold-on-aws-amplify-gen-3 |
| **Agent Toolkit Skill Proof** | [docs/proof/agent-toolkit-amplify-skill.jpg](docs/proof/agent-toolkit-amplify-skill.jpg) |
| **License** | [MIT License](LICENSE) |

---

## Why This Exists

Making a folded booklet or 8-page one-sheet zine sounds easy until you try to print one. Pages come out upside-down on the duplex flip, nested sheets creep outward past the trim knife, low-DPI images turn muddy on uncoated stock, and professional imposition software costs hundreds of dollars a year.

**FolioFold** opens straight onto a live, zero-login drafting table where anyone can:

1. **Watch their flat press sheet fold in 3D** — pure GPU-accelerated CSS 3D geometry for **8-page quarter-fold pocket zines** (with center slit), **4–16 page saddle-stitch booklets** (with stacked thickness and page-turning), and **4–8 panel standing accordions**.
2. **Read the exact mathematical proof ("WHY")** for every page slot — invariant `pLeft + pRight = N + 1`, exact rotation angle (`0°` or `180°`), shingling creep shift (`Δ = (S − 1) × (π/2) × caliper`), and effective outer margin after trimming.
3. **Catch impossible print jobs before wasting paper** — the preflight refusal gate blocks invalid page counts (`IMP-01/02/03`), single-sided saddle-stitch (`PRT-01`), crushed creep margins (`CRP-01`), and `< 150 DPI` artwork (`IMG-01`), locking PDF export until fixed (with one-click **Auto-Fix**).
4. **Separate two-ink risograph plates & export press-ready PDFs** — inspect **Combined**, **Master A**, **Master B**, or **Misreg** overprint previews and export real millimeter-accurate PDFs directly in the browser via `pdf-lib` (with corner registration crosshairs, dashed fold creases, scissors slit markers, and creep shifts).
5. **Save private drafts & remix public editions** — backed by **AWS Amplify Gen 3** Serverless PostgreSQL, Better Auth, PostgREST, and strict Row-Level Security (`(select auth.uid())`), including immutable published snapshots.

---

## Architecture (AWS Amplify Gen 3 · `$0.00/mo` Basic Plan)

- **Hosting & SSR:** Next.js `15.5` + TypeScript via `@aws-amplifygen3/adapter-nextjs` (global CDN, AWS WAF & Shield Standard)
- **Authentication:** Better Auth via `@aws-amplifygen3/auth-js` (email & password, zero login wall on `/`)
- **Database & API:** Serverless PostgreSQL + PostgREST Data API (`@aws-amplifygen3/backend-client-js`)
- **Migrations & RLS:** Ordered timestamped SQL files in [`migrations/`](migrations/):
  - `20261230164000_create_foliofold_schema.sql` — `print_presets`, `folios`, `folio_pages`, `folio_snapshots` (immutable: SELECT + INSERT only), `folio_remixes` with explicit `GRANT`s, indexed `owner_id`, and `(select auth.uid())` policies
  - `20261230164100_seed_print_presets.sql` — standard A4 / US Letter / A3 / Tabloid paper stocks
- **Client-Side PDF & 3D Engine:** `pdf-lib` + deterministic imposition engine ([`src/lib/imposition.ts`](src/lib/imposition.ts)) — zero server CPU cost per export

---

## Run Locally

### Prerequisites
- Node.js `>= 22.12`
- npm
- *(Optional for local PostgreSQL + Auth stack)* Docker or Finch + AWS CLI `>= 2.43`

### 1. Install, Test & Start Studio
```bash
git clone https://github.com/Jeffreyryan2005/FolioFold.git
cd FolioFold
npm install
npm run typecheck
npm test
npm run dev
```
Open `http://localhost:3000`. The full interactive studio, 3D simulator, Flat Press Sheet, Proof & Cost ledger, and client-side PDF exporter work immediately without signing in.

### 2. Run Full Local Amplify Gen 3 Stack (Optional)
```bash
aws agent-toolkit add-skill --skill-name aws-amplify
aws amplifygen3 local run
```
`local run` boots PostgreSQL, Better Auth, and PostgREST in Docker, applies `migrations/`, and injects `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` into Next.js.

### 3. Verify Live PostgreSQL RLS Policies (`10/10` Verified on `preview`)
```bash
AMPLIFY_BACKEND_URL=<endpoint> \
AMPLIFY_BACKEND_PUBLISHABLE_KEY=<publishable-key> \
VERIFY_RLS_PASSWORD="<throwaway-password>" \
node scripts/verify-rls.mjs
```
Tests `owner`, `other-user`, and `anon` across drafts, published editions, and immutable snapshot mutation attempts:
- Owner reads own draft (`rows=1`), **Other user denied** (`rows=0`), **Anon denied** (`rows=0`), **Other user UPDATE denied** (`rows=0`)
- Published edition readable by **Anon** (`rows=1`) with zero login wall
- Even **Owner blocked** from `folio_snapshots` `UPDATE` (`42501`) and `DELETE` (`42501`) — both throwaway test users deleted immediately afterwards.

---

## Deploy to AWS Amplify Gen 3

```bash
aws login
aws amplifygen3 deploy                 # preview environment
aws amplifygen3 deploy -e production   # production (after verifying preview)
```

> **Note:** On the `$0/mo` Basic plan, inactive backends pause after 7 days. Run `aws amplifygen3 backend resume` or keep light health traffic hitting `/api/health`.

---

## Repository Structure

```text
├── amplify.jsonc                          # Amplify Gen 3 config & Next.js adapter
├── migrations/
│   ├── 20261230164000_create_foliofold_schema.sql
│   └── 20261230164100_seed_print_presets.sql
├── scripts/verify-rls.mjs                 # Automated negative RLS verification
├── src/
│   ├── app/                               # Next.js App Router + /api/health
│   ├── components/
│   │   ├── FolioStudio.tsx                # 3-rail drafting workbench
│   │   ├── FoldSimulator3D.tsx            # Pure CSS 3D folding viewport
│   │   ├── FlatPressSheet.tsx             # Imposed press sheets & creep overlay
│   │   ├── PageArtwork.tsx                # Two-ink risograph plate renderer
│   │   ├── ProofPanel.tsx                 # Bijection table, creep SVG & ink cost
│   │   ├── CommunityRack.tsx              # Public rack & 1-click remix
│   │   ├── SecurityCostView.tsx           # Live RLS matrix & $0.00/mo cost ledger
│   │   └── AuthModal.tsx                  # Optional Better Auth account modal
│   └── lib/
│       ├── imposition.ts                  # Deterministic imposition + refusal gate
│       ├── imposition.test.ts             # Vitest invariants & blocker suite
│       ├── pdf-export.ts                  # Client-side pdf-lib plate exporter
│       ├── backend.ts                     # Amplify Gen 3 SDK wrapper
│       └── sample-folios.ts               # 3 pre-built editable zines
└── LICENSE                                # MIT
```

## License

MIT — see [LICENSE](LICENSE).
