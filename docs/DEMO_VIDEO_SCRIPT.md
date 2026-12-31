# FolioFold — Demo Video Script (2:40, Natural Human Voice)

> **CRITICAL RULE CHECKLIST (DO NOT SKIP):**
> 1. Total duration: **UNDER 3:00** (target **2:35 – 2:45**).
> 2. Upload publicly to **YouTube** (Unlisted is risky — set to **Public**!).
> 3. **Line 1 of the YouTube description** MUST start with `#AWSAmplifyCompetition` (exact capitalization).
> 4. **Verbal mention** of `"AWS Amplify your Ideas Competition"` (included at **0:18** below!).
> 5. **NO synthetic TTS / `edge-tts`**, **NO copyrighted background music** (pure clean mic audio, optional quiet room tone!).

---

## YouTube Title & Description (Copy-Paste)

**Title:** `FolioFold — 3D Zine & Booklet Imposition Studio on AWS Amplify Gen 3`

**Description:**
```text
#AWSAmplifyCompetition

FolioFold turns any 8-page pocket zine, 12-page saddle-stitch booklet, or 8-panel accordion into a verified, print-ready duplex PDF — with live 3D folding, paper-thickness creep proofs, two-ink risograph plate separation, and PostgreSQL Row-Level Security on AWS Amplify Gen 3 ($0.00/mo Basic plan).

Live app: https://foliofold.amplify.app
GitHub (MIT): https://github.com/Jeffreyryan2005/FolioFold
Builder Center Article: https://builder.aws.com/content/3OEiNGbzwzIXwTISmzLunPcF8Ls/i-printed-my-own-zines-wrong-too-many-times-so-i-built-foliofold-on-aws-amplify-gen-3
Category: Personal Expression (#personal-expression)
```

---

## Shot-by-Shot Script (~2:40 total)

### `0:00 – 0:15` · Physical Hook (Hold real printed zine on camera!)
- **On screen:** Hold a **real printed, folded A4 copy** of *South Indian Filter Coffee* exported from FolioFold. Flip open two pages toward the camera so the viewer sees it's real ink on real paper.
- **Voice:**
  > "This is an eight-page booklet folded from one single sheet of A4 paper — printed at my corner xerox shop for ten rupees, zero staples. The first three times I tried printing zines at home, pages came out upside down or the inner spread got sliced by the trim edge."

### `0:15 – 0:30` · Competition Intro + Instant Zero-Login Studio
- **On screen:** Cut to the live Amplify Gen 3 URL in browser (`/`). Drag the 3D zine slightly to orbit it.
- **Voice:**
  > "So for the **AWS Amplify your Ideas Competition**, I built **FolioFold** — a free, browser-based imposition studio powered by **AWS Amplify Gen 3**. There's no login wall. You open the link and you're straight on the drafting table."

### `0:30 – 1:00` · The Magic Moment: 3D Folding + Flat Press Sheet
- **On screen:** Drag the Fold Progress slider smoothly from `0%` → `50%` → `100%` (showing the top row folding back, center slit opening, and collapsing tightly into the closed pocket zine). Then click **`Flat Press Sheet`**.
- **Voice:**
  > "Start flat at zero percent — notice the top row is rotated 180 degrees. Scrub forward and watch why: the horizontal fold flips those four panels upright, the center red slit opens into a diamond, and the sheet collapses into a pocket booklet with zero staples. Switch to **Flat Press Sheet** and you get the exact press layout with registration crosshairs and cut marks — zero overlapping labels."

### `1:00 – 1:30` · Exact Proof ("WHY") + Two-Ink Risograph Plates
- **On screen:** Switch to **`Night Transit Notes (12pp)`**, click Page 6 on the sheet to show **`Fold Proof (WHY)`**, then toggle Drum Plate Preview: `Combined` → `Master A` → `Master B` → `Misreg`.
- **Voice:**
  > "For a twelve-page saddle-stitch booklet, clicking any page prints the exact mathematical proof — `pLeft + pRight = 13`, rotation angle, and how much paper thickness pushes the center spread outward. Makers printing on a risograph can inspect **Master A**, **Master B**, or overprint misregistration before touching a stencil drum."

### `1:30 – 2:00` · Hard Printability Refusal Gate + Auto-Fix
- **On screen:** Set **Pages** to `10 pp (test)`. Point out the red `IMP-02` blocker card and the disabled **`LOCKED`** export button. Click **`Auto-Fix`** → `Export PDF` unlocks → export **`Combined Duplex PDF`**.
- **Voice:**
  > "Instead of silently exporting a ruined PDF, FolioFold refuses impossible print jobs. Try ten pages on saddle-stitch — it blocks immediately and locks export. Drop artwork below 150 DPI or crush the creep margin, same thing. Hit **Auto-Fix**, export unlocks, and `pdf-lib` builds the exact millimeter-accurate duplex PDF right inside the browser — zero server compute cost."

### `2:00 – 2:28` · Proof & Cost + Amplify Gen 3 Security (RLS)
- **On screen:** Click **`Proof & Cost`** (brief 5s pan over SVG creep diagram & itemized `$17.84 / 100 copies` breakdown), then click **`RLS & AWS`** and toggle **`Anonymous` → `Other User (JWT B)` → `Owner (JWT A)`**.
- **Voice:**
  > "Under the hood, FolioFold runs on AWS Amplify Gen 3's **$0-a-month Basic plan** — Next.js SSR, Better Auth, PostgREST, and Serverless PostgreSQL. Private drafts are isolated inside Postgres Row-Level Security using `auth.uid()`, and publishing locks an immutable snapshot hash even the owner can't tamper with."

### `2:28 – 2:42` · Close (Hold physical zine again!)
- **On screen:** Flash back briefly to `Community Rack` (click `Remix` once) or hold the printed booklet beside your screen.
- **Voice:**
  > "Pick a zine from the rack, remix it into your own draft, verify the math, and print something you can actually put in someone's hands. Try **FolioFold** live at the link below — thank you!"
