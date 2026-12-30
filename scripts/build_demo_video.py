"""
FolioFold — Broadcast-Grade Animated Demo Video Builder (1920x1080, 30 fps)
Combines:
  * Animated editorial title / cold-open / proof / outro sequences (Chromium HTML/CSS/SVG @ 1920x1080)
  * REAL live browser screen recordings captured directly from https://foliofold.amplify.app
  * Natural neural voiceover (edge-tts en-US-AndrewMultilingualNeural w/ fallback)
  * Exact synced burned-in editorial captions + sidecar .srt file for YouTube CC
  * Subtle procedural paper-transition click (zero copyrighted music!)
  * Loudness-normalized H.264/AAC MP4 strictly under 3:00
"""
from __future__ import annotations

import asyncio
import json
import math
import os
import re
import shutil
import subprocess
import sys
import wave
from pathlib import Path

import edge_tts
import imageio_ffmpeg
import numpy as np
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "docs" / "media"
WORK = OUT_DIR / "_work"
AUDIO_DIR = WORK / "audio"
CLIPS_DIR = WORK / "clips"
RAW_VID_DIR = WORK / "raw_vid"

for d in (OUT_DIR, WORK, AUDIO_DIR, CLIPS_DIR, RAW_VID_DIR):
    d.mkdir(parents=True, exist_ok=True)

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
APP_URL = os.environ.get("FOLIOFOLD_URL", "https://foliofold.amplify.app")
W, H, FPS = 1920, 1080, 30

VOICES = [
    "en-US-AndrewMultilingualNeural",
    "en-US-BrianMultilingualNeural",
    "en-GB-RyanNeural",
    "en-US-GuyNeural",
]

# Scene script (~2:25–2:40 total, well under the 3:00 hard cap)
# Includes explicit verbal mention of "AWS Amplify your Ideas Competition" in Scene 01!
SCENES = [
    {
        "id": "01_hook",
        "kind": "animated_intro",
        "text": (
            "One sheet of A4 paper. Eight folded pages. Zero staples. "
            "Until you actually print it — and half your pages end up upside down, or sliced right through the margin. "
            "For the AWS Amplify your Ideas Competition, I built FolioFold: a free imposition studio on AWS Amplify Gen 3."
        ),
    },
    {
        "id": "02_live_3d",
        "kind": "live_3d",
        "text": (
            "Open the live app and there is no login wall — you land straight on a warm drafting table. "
            "Start flat at zero percent and notice the top row sits rotated one hundred eighty degrees. "
            "Scrub forward and watch the geometry unfold in real time: the horizontal crease flips those panels upright, "
            "the center slit opens, and one sheet collapses tightly into a pocket-ready zine."
        ),
    },
    {
        "id": "03_flat_proof",
        "kind": "live_flat_proof",
        "text": (
            "Switch to Flat Press Sheet for the exact layout ready for any printer — registration crosshairs, fold dashes, "
            "the red scissors slit, and dedicated metadata strips with zero overlap over artwork. "
            "Click any page and FolioFold prints the plain-English mathematical proof of why it sits at that exact slot and angle."
        ),
    },
    {
        "id": "04_saddle_riso",
        "kind": "live_saddle_riso",
        "text": (
            "Now open a twelve-page saddle-stitch booklet. Three nested sheets stack physical thickness, "
            "pushing the center spread outward — that's shingling creep, calculated from real paper caliper. "
            "And makers printing on a risograph can separate Master A, Master B, or overprint misregistration before burning a single stencil."
        ),
    },
    {
        "id": "05_refusal_pdf",
        "kind": "live_refusal",
        "text": (
            "Here is the safety net that saves real paper. Set saddle-stitch to ten pages and the preflight gate blocks export immediately — "
            "the button visibly locks instead of ruining a print run. "
            "Hit Auto-Fix, export unlocks, and pdf-lib generates a millimeter-accurate duplex PDF right inside the browser, with zero server compute cost."
        ),
    },
    {
        "id": "06_proof_cost",
        "kind": "live_cost",
        "text": (
            "The Proof and Cost ledger shows every invariant at a glance: the creep cross-section diagram, "
            "drum ink coverage bars, an itemized hundred-copy run estimate, and the complete sheet bijection table checking left plus right equals thirteen."
        ),
    },
    {
        "id": "07_rls_aws",
        "kind": "live_rls",
        "text": (
            "Under the hood, FolioFold runs for zero dollars a month on Amplify Gen 3's Basic plan — Next.js SSR, Better Auth, PostgREST, and Serverless PostgreSQL. "
            "Private drafts are isolated inside Postgres Row-Level Security using auth dot uid, and publishing locks an immutable snapshot hash even the owner cannot edit. "
            "We verified ten out of ten live RLS checks directly against the deployed database."
        ),
    },
    {
        "id": "08_outro",
        "kind": "animated_outro",
        "text": (
            "Design on the drafting table, verify the math, and print something you can hold in your hands. "
            "Try FolioFold live right now at foliofold dot amplify dot app. Thank you for watching."
        ),
    },
]

# Prettier display text for subtitles (avoid speaking punctuation hacks like "dot")
def clean_caption_text(t: str) -> str:
    return (
        t.replace("auth dot uid", "auth.uid()")
        .replace("foliofold dot amplify dot app", "foliofold.amplify.app")
        .replace("pdf-lib", "pdf-lib")
    )


def get_duration(path: Path) -> float:
    proc = subprocess.run(
        [FFMPEG, "-i", str(path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr)
    if not m:
        raise RuntimeError(f"Could not read duration of {path}:\n{proc.stderr[-500:]}")
    return int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def generate_soft_click(wav_path: Path, freq: float = 520.0, dur: float = 0.045):
    """Subtle organic paper-press click sound (zero copyrighted music!)."""
    sr = 44100
    n = int(sr * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    env = np.exp(-t * 95.0)
    rng = np.random.default_rng(7)
    noise = rng.normal(0, 0.14, n) * np.exp(-t * 140.0)
    sig = (0.18 * np.sin(2 * math.pi * freq * t) * env + noise) * 0.45
    pcm = np.clip(sig * 32767, -32768, 32767).astype(np.int16)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


async def synth_scene_audio(scene: dict, voice: str) -> tuple[Path, list[dict]]:
    mp3_path = AUDIO_DIR / f"{scene['id']}.mp3"
    meta_path = AUDIO_DIR / f"{scene['id']}.json"

    # Reuse already-synthesized clean audio
    if mp3_path.exists() and mp3_path.stat().st_size > 8000 and meta_path.exists():
        return mp3_path, json.loads(meta_path.read_text(encoding="utf-8"))

    last_err = None
    for attempt in range(8):
        try:
            comm = edge_tts.Communicate(scene["text"], voice=voice, rate="+2%")
            boundaries: list[dict] = []
            tmp_mp3 = mp3_path.with_suffix(".tmp.mp3")
            with open(tmp_mp3, "wb") as f:
                async for chunk in comm.stream():
                    ctype = chunk.get("type")
                    if ctype == "audio":
                        f.write(chunk["data"])
                    elif ctype in ("WordBoundary", "SentenceBoundary"):
                        boundaries.append({
                            "type": ctype,
                            "offset": chunk["offset"] / 10_000_000.0,
                            "duration": chunk["duration"] / 10_000_000.0,
                            "text": chunk["text"],
                        })
            if tmp_mp3.exists() and tmp_mp3.stat().st_size > 5000:
                tmp_mp3.replace(mp3_path)
                meta_path.write_text(json.dumps(boundaries, indent=2), encoding="utf-8")
                await asyncio.sleep(1.2)
                return mp3_path, boundaries
            tmp_mp3.unlink(missing_ok=True)
        except Exception as e:
            last_err = e
            print(f"    Retry {attempt + 1} for {scene['id']} ({voice}): {type(e).__name__}")
            await asyncio.sleep(2.0 + attempt * 1.1)

    raise RuntimeError(f"TTS failed for {scene['id']} after retries: {last_err}")


async def synthesize_all() -> tuple[str, list[dict]]:
    chosen_voice = None
    for v in VOICES:
        try:
            test_path = AUDIO_DIR / "_test.mp3"
            await edge_tts.Communicate("Testing voice.", voice=v).save(str(test_path))
            if test_path.exists() and test_path.stat().st_size > 1000:
                chosen_voice = v
                test_path.unlink(missing_ok=True)
                break
        except Exception as e:
            print(f"Voice {v} unavailable: {e}")
    if not chosen_voice:
        raise RuntimeError("No edge-tts voice available.")
    print(f"Using natural neural voice: {chosen_voice}")

    results = []
    for s in SCENES:
        mp3, bnds = await synth_scene_audio(s, chosen_voice)
        dur = get_duration(mp3)
        print(f"  Audio {s['id']}: {dur:.2f}s ({len(bnds)} boundaries)")
        results.append({**s, "audio": mp3, "duration": dur, "boundaries": bnds})
    return chosen_voice, results


def build_caption_chunks(text: str, total_dur: float, start_offset: float = 0.0) -> list[tuple[float, float, str]]:
    """Splits narration into clean 2-line broadcast subtitle chunks paced proportionally."""
    cleaned = clean_caption_text(text)
    sentences = re.split(r"(?<=[.!?—])\s+", cleaned.strip())
    chunks: list[str] = []
    for s in sentences:
        words = s.split()
        # Keep lines crisp (~10–14 words max per caption beat)
        if len(words) <= 14:
            chunks.append(s)
        else:
            buf: list[str] = []
            for w in words:
                buf.append(w)
                if len(buf) >= 11 and (w.endswith(",") or w.endswith(":") or len(buf) >= 13):
                    chunks.append(" ".join(buf))
                    buf = []
            if buf:
                if chunks and len(buf) <= 3:
                    chunks[-1] = chunks[-1] + " " + " ".join(buf)
                else:
                    chunks.append(" ".join(buf))

    weights = [max(4, len(c)) for c in chunks]
    wsum = sum(weights)
    out: list[tuple[float, float, str]] = []
    t = start_offset + 0.12
    usable = max(0.5, total_dur - 0.25)
    for c, wt in zip(chunks, weights):
        cd = usable * (wt / wsum)
        out.append((t, t + cd, c))
        t += cd
    return out


def fmt_srt_time(sec: float) -> str:
    ms = int(round(max(0.0, sec) * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def escape_ass_text(t: str) -> str:
    return t.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}")


def write_ass_and_srt(all_captions: list[tuple[float, float, str]], ass_path: Path, srt_path: Path):
    # SRT for YouTube CC upload
    srt_lines = []
    for i, (st, en, txt) in enumerate(all_captions, 1):
        srt_lines.append(f"{i}\n{fmt_srt_time(st)} --> {fmt_srt_time(en)}\n{txt}\n")
    srt_path.write_text("\n".join(srt_lines), encoding="utf-8")

    # Styled editorial ASS subtitles burned directly into 1920x1080 video
    def fmt_ass(sec: float) -> str:
        cs = int(round(max(0.0, sec) * 100))
        h, cs = divmod(cs, 360000)
        m, cs = divmod(cs, 6000)
        s, cs = divmod(cs, 100)
        return f"{h}:{m:02d}:{s:02d}.{cs:02d}"

    header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Segoe UI,31,&H00F1F8FB,&H00F1F8FB,&H22141719,&HCC141719,-1,0,0,0,100,100,0.4,0,3,10,0,2,180,180,38,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events = [
        f"Dialogue: 0,{fmt_ass(st)},{fmt_ass(en)},Default,,0,0,0,,{escape_ass_text(txt)}"
        for st, en, txt in all_captions
    ]
    ass_path.write_text(header + "\n".join(events) + "\n", encoding="utf-8")


# === ANIMATED EDITORIAL HTML CARDS (rendered via Playwright video recording for real silky CSS motion!) ===
def intro_html() -> str:
    return """<!doctype html>
<html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,500;0,6..72,700;1,6..72,500&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1920px; height: 1080px; overflow: hidden;
    background: #EFE9DC;
    background-image:
      radial-gradient(rgba(25,23,20,0.12) 1px, transparent 1px),
      linear-gradient(to right, rgba(25,23,20,0.03) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(25,23,20,0.03) 1px, transparent 1px);
    background-size: 28px 28px, 140px 140px, 140px 140px;
    color: #191714; font-family: 'IBM Plex Mono', monospace;
    display: flex; align-items: center; justify-content: center;
    position: relative;
  }
  .reg {
    position: absolute; width: 42px; height: 42px; opacity: 0;
    animation: fadeIn 0.8s ease forwards;
  }
  .r1 { top: 44px; left: 48px; }
  .r2 { top: 44px; right: 48px; }
  .r3 { bottom: 44px; left: 48px; }
  .r4 { bottom: 44px; right: 48px; }
  @keyframes fadeIn { to { opacity: 0.72; } }

  .stage {
    width: 1580px; display: grid; grid-template-columns: 1.15fr 0.85fr;
    gap: 90px; align-items: center;
  }
  .kicker {
    font-size: 18px; letter-spacing: 0.16em; text-transform: uppercase;
    color: #C94322; font-weight: 600; margin-bottom: 24px;
    opacity: 0; transform: translateY(14px);
    animation: rise 0.65s cubic-bezier(.22,1,.36,1) 0.25s forwards;
  }
  h1 {
    font-family: 'Newsreader', Georgia, serif; font-weight: 700;
    font-size: 98px; line-height: 0.96; letter-spacing: -0.025em;
    color: #191714; opacity: 0; transform: translateY(20px);
    animation: rise 0.75s cubic-bezier(.22,1,.36,1) 0.55s forwards;
  }
  h1 em { color: #C94322; font-style: italic; font-weight: 500; }
  .sub {
    margin-top: 30px; font-family: 'Newsreader', Georgia, serif; font-size: 32px;
    line-height: 1.38; color: #524C42; max-width: 720px;
    opacity: 0; transform: translateY(16px);
    animation: rise 0.75s cubic-bezier(.22,1,.36,1) 2.2s forwards;
  }
  .badge-row {
    margin-top: 44px; display: flex; gap: 16px; align-items: center;
    opacity: 0; transform: translateY(14px);
    animation: rise 0.75s cubic-bezier(.22,1,.36,1) 4.4s forwards;
  }
  .pill {
    display: inline-flex; align-items: center; gap: 10px;
    border: 2px solid #191714; background: #FBF8F1;
    padding: 12px 20px; font-size: 16px; font-weight: 600;
    letter-spacing: 0.08em; text-transform: uppercase;
  }
  .pill.brand { background: #191714; color: #FBF8F1; }
  .pill.aws { border-color: #0E6970; color: #0E6970; background: rgba(14,105,112,0.08); }
  @keyframes rise { to { opacity: 1; transform: translateY(0); } }

  /* Animated 3D folding A4 sheet visual */
  .sheet-wrap {
    perspective: 1400px; display: flex; align-items: center; justify-content: center;
    height: 620px;
  }
  .sheet-3d {
    width: 520px; height: 370px; position: relative;
    transform-style: preserve-3d;
    transform: rotateX(24deg) rotateY(-22deg);
    animation: gentleOrbit 14s ease-in-out infinite;
  }
  @keyframes gentleOrbit {
    0%   { transform: rotateX(22deg) rotateY(-24deg); }
    45%  { transform: rotateX(18deg) rotateY(-6deg); }
    100% { transform: rotateX(24deg) rotateY(-20deg); }
  }
  .grid4x2 {
    position: absolute; inset: 0; display: grid;
    grid-template-columns: repeat(4, 1fr); grid-template-rows: repeat(2, 1fr);
    background: #FBF8F1; border: 2px solid #ABA08D; padding: 14px; gap: 6px;
    box-shadow: 0 38px 70px rgba(25,23,20,0.22);
    transform-style: preserve-3d;
  }
  .cell {
    border: 1.5px solid #CFC6B5; background: #F7F3EA;
    display: flex; flex-direction: column; justify-content: space-between;
    padding: 12px; position: relative; transform-origin: center bottom;
  }
  .cell.dark { background: #191714; color: #FBF8F1; border-color: #191714; }
  .cell.red { background: #C94322; color: #FBF8F1; border-color: #C94322; }
  .cell.tint { background: rgba(201,67,34,0.12); }
  .cell.rot { transform: rotate(180deg); animation: foldFlip 3.2s cubic-bezier(.22,1,.36,1) 1.6s forwards; }
  @keyframes foldFlip {
    0% { transform: rotate(180deg); }
    100% { transform: rotate(0deg); }
  }
  .pg { font-size: 13px; font-weight: 600; opacity: 0.72; }
  .ttl { font-family: 'Newsreader', Georgia, serif; font-size: 22px; font-weight: 700; line-height: 1.05; }
  .slit {
    position: absolute; left: 26%; right: 26%; top: 50%; border-top: 3px dashed #C94322;
    transform: translateY(-50%); z-index: 10;
  }
  .slit-tag {
    position: absolute; top: -18px; left: 50%; transform: translateX(-50%);
    background: #C94322; color: #FBF8F1; font-size: 11px; font-weight: 600;
    padding: 3px 9px; letter-spacing: 0.1em;
  }
  .footer-bar {
    position: absolute; bottom: 48px; left: 110px; right: 110px;
    display: flex; justify-content: space-between; font-size: 14px;
    letter-spacing: 0.12em; color: #6E675A; text-transform: uppercase;
    opacity: 0; animation: fadeIn 0.8s ease 0.4s forwards;
  }
</style></head>
<body>
  <svg class="reg r1" viewBox="0 0 40 40"><circle cx="20" cy="20" r="10" fill="none" stroke="#191714" stroke-width="2"/><line x1="20" y1="0" x2="20" y2="40" stroke="#C94322" stroke-width="2"/><line x1="0" y1="20" x2="40" y2="20" stroke="#191714" stroke-width="2"/></svg>
  <svg class="reg r2" viewBox="0 0 40 40"><circle cx="20" cy="20" r="10" fill="none" stroke="#191714" stroke-width="2"/><line x1="20" y1="0" x2="20" y2="40" stroke="#C94322" stroke-width="2"/><line x1="0" y1="20" x2="40" y2="20" stroke="#191714" stroke-width="2"/></svg>
  <svg class="reg r3" viewBox="0 0 40 40"><circle cx="20" cy="20" r="10" fill="none" stroke="#191714" stroke-width="2"/><line x1="20" y1="0" x2="20" y2="40" stroke="#C94322" stroke-width="2"/><line x1="0" y1="20" x2="40" y2="20" stroke="#191714" stroke-width="2"/></svg>
  <svg class="reg r4" viewBox="0 0 40 40"><circle cx="20" cy="20" r="10" fill="none" stroke="#191714" stroke-width="2"/><line x1="20" y1="0" x2="20" y2="40" stroke="#C94322" stroke-width="2"/><line x1="0" y1="20" x2="40" y2="20" stroke="#191714" stroke-width="2"/></svg>

  <div class="stage">
    <div>
      <div class="kicker">AWS Amplify your Ideas Competition · #personal-expression</div>
      <h1>One sheet.<br/><em>Eight</em> folded pages.<br/>Zero staples.</h1>
      <p class="sub">Stop ruining print runs with upside-down backs and clipped margins. Meet <strong>FolioFold</strong> — live 3D folding, creep proofs, two-ink risograph plates &amp; PostgreSQL RLS.</p>
      <div class="badge-row">
        <span class="pill brand">FolioFold</span>
        <span class="pill aws">AWS Amplify Gen 3 · $0/mo</span>
      </div>
    </div>

    <div class="sheet-wrap">
      <div class="sheet-3d">
        <div class="grid4x2">
          <div class="cell rot"><span class="pg">P.05 · 180°</span><span class="ttl">The Milk</span></div>
          <div class="cell dark rot"><span class="pg">P.04 · 180°</span><span class="ttl">Patience</span></div>
          <div class="cell tint rot"><span class="pg">P.03 · 180°</span><span class="ttl">Vessel</span></div>
          <div class="cell rot"><span class="pg">P.02 · 180°</span><span class="ttl">The Blend</span></div>
          <div class="cell red"><span class="pg">P.06</span><span class="ttl">The Pour</span></div>
          <div class="cell"><span class="pg">P.07</span><span class="ttl">Fixes</span></div>
          <div class="cell tint"><span class="pg">P.08</span><span class="ttl">Colophon</span></div>
          <div class="cell dark"><span class="pg">P.01</span><span class="ttl">Cover</span></div>
          <div class="slit"><span class="slit-tag">CUT SLIT</span></div>
        </div>
      </div>
    </div>
  </div>

  <div class="footer-bar">
    <span>foliofold.amplify.app</span>
    <span>Newsreader · IBM Plex Mono · pdf-lib · Serverless PostgreSQL</span>
  </div>
</body></html>"""


def outro_html() -> str:
    return """<!doctype html>
<html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,500;0,6..72,700;1,6..72,500&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1920px; height: 1080px; overflow: hidden;
    background: #191714;
    background-image: radial-gradient(rgba(251,248,241,0.08) 1px, transparent 1px);
    background-size: 28px 28px;
    color: #FBF8F1; font-family: 'IBM Plex Mono', monospace;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    text-align: center; position: relative;
  }
  .mark {
    width: 82px; height: 82px; margin-bottom: 30px;
    opacity: 0; transform: scale(0.8);
    animation: pop 0.7s cubic-bezier(.22,1,.36,1) 0.15s forwards;
  }
  @keyframes pop { to { opacity: 1; transform: scale(1); } }
  .kicker {
    font-size: 16px; letter-spacing: 0.18em; text-transform: uppercase;
    color: #F6A48B; margin-bottom: 18px;
  }
  h1 {
    font-family: 'Newsreader', Georgia, serif; font-size: 112px; font-weight: 700;
    letter-spacing: -0.025em; line-height: 0.98;
    opacity: 0; transform: translateY(18px);
    animation: rise 0.75s cubic-bezier(.22,1,.36,1) 0.35s forwards;
  }
  .url {
    margin-top: 28px; display: inline-block;
    border: 2px solid #C94322; background: #C94322; color: #FBF8F1;
    padding: 16px 34px; font-size: 26px; font-weight: 600; letter-spacing: 0.03em;
    opacity: 0; transform: translateY(14px);
    animation: rise 0.7s cubic-bezier(.22,1,.36,1) 0.65s forwards;
  }
  .meta {
    margin-top: 38px; display: flex; gap: 36px; font-size: 17px;
    color: #CFC6B5; letter-spacing: 0.06em;
    opacity: 0; animation: fadeIn 0.8s ease 1.0s forwards;
  }
  .meta strong { color: #FBF8F1; }
  .stats {
    margin-top: 46px; display: flex; gap: 22px;
    opacity: 0; animation: fadeIn 0.8s ease 1.2s forwards;
  }
  .stat {
    border: 1px solid rgba(251,248,241,0.22); padding: 14px 24px;
    font-size: 14px; letter-spacing: 0.08em; text-transform: uppercase; color: #CFC6B5;
  }
  .stat b { display: block; font-size: 24px; color: #FBF8F1; margin-bottom: 4px; }
  @keyframes rise { to { opacity: 1; transform: translateY(0); } }
  @keyframes fadeIn { to { opacity: 1; } }
</style></head>
<body>
  <svg class="mark" viewBox="0 0 80 80">
    <circle cx="40" cy="40" r="24" fill="none" stroke="#FBF8F1" stroke-width="3.5"/>
    <line x1="40" y1="4" x2="40" y2="76" stroke="#C94322" stroke-width="3.5"/>
    <line x1="4" y1="40" x2="76" y2="40" stroke="#FBF8F1" stroke-width="3.5"/>
    <circle cx="40" cy="40" r="6" fill="#C94322"/>
  </svg>
  <div class="kicker">AWS Amplify your Ideas Competition · #personal-expression</div>
  <h1>FolioFold</h1>
  <div class="url">https://foliofold.amplify.app</div>
  <div class="meta">
    <span><strong>GitHub (MIT):</strong> github.com/Jeffreyryan2005/FolioFold</span>
    <span>·</span>
    <span><strong>#AWSAmplifyCompetition</strong></span>
  </div>
  <div class="stats">
    <div class="stat"><b>$0.00 / mo</b>Amplify Basic Plan</div>
    <div class="stat"><b>10 / 10</b>Live RLS Checks</div>
    <div class="stat"><b>6 / 6</b>Proof Unit Tests</div>
    <div class="stat"><b>Zero</b>Login Wall on /</div>
  </div>
</body></html>"""


def record_scene_video(browser, scene: dict, target_dur: float) -> Path:
    """Records a silky 1920x1080 real browser video clip matching target_dur."""
    sid = scene["id"]
    kind = scene["kind"]
    tmp_dir = RAW_VID_DIR / sid
    if tmp_dir.exists():
        shutil.rmtree(tmp_dir)
    tmp_dir.mkdir(parents=True, exist_ok=True)

    ctx = browser.new_context(
        viewport={"width": W, "height": H},
        device_scale_factor=1,
        record_video_dir=str(tmp_dir),
        record_video_size={"width": W, "height": H},
    )
    page = ctx.new_page()

    try:
        if kind == "animated_intro":
            page.set_content(intro_html(), wait_until="load")
            page.wait_for_timeout(int((target_dur + 0.5) * 1000))

        elif kind == "animated_outro":
            page.set_content(outro_html(), wait_until="load")
            page.wait_for_timeout(int((target_dur + 0.5) * 1000))

        else:
            # Load real live production FolioFold app!
            page.goto(APP_URL, wait_until="networkidle", timeout=35000)
            page.wait_for_timeout(600)

            def add_badge(text: str, accent: str = "#C94322"):
                page.evaluate(
                    """([txt, acc]) => {
                        let el = document.getElementById('__demo_pill');
                        if (!el) {
                            el = document.createElement('div');
                            el.id = '__demo_pill';
                            el.style.cssText = 'position:fixed;top:112px;left:50%;transform:translateX(-50%);z-index:9999;padding:8px 18px;font-family:\"IBM Plex Mono\",monospace;font-size:13px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#FBF8F1;border-radius:2px;box-shadow:0 10px 24px rgba(25,23,20,0.28);transition:opacity 0.3s ease;pointer-events:none;';
                            document.body.appendChild(el);
                        }
                        el.style.background = acc;
                        el.textContent = txt;
                        el.style.opacity = '1';
                    }""",
                    [text, accent],
                )

            def smooth_scrub(target_val: float, steps: int = 34, step_ms: int = 55):
                slider = page.locator('input[aria-label="Fold progress"]')
                cur = float(slider.input_value())
                for i in range(1, steps + 1):
                    v = cur + (target_val - cur) * (i / steps)
                    slider.evaluate(
                        """(el, val) => {
                            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
                            setter.call(el, String(val));
                            el.dispatchEvent(new Event('input', { bubbles: true }));
                            el.dispatchEvent(new Event('change', { bubbles: true }));
                        }""",
                        v,
                    )
                    page.wait_for_timeout(step_ms)

            if kind == "live_3d":
                add_badge("LIVE · foliofold.amplify.app · Zero Login Wall", "#191714")
                page.wait_for_timeout(3200)
                add_badge("Step 1 · Flat 4×2 Sheet (Top Row Rotated 180°)", "#0E6970")
                smooth_scrub(0.0, steps=24, step_ms=50)
                page.wait_for_timeout(3600)
                add_badge("Step 2 · Horizontal Crease Flips Panels Upright", "#C94322")
                smooth_scrub(0.52, steps=46, step_ms=70)
                page.wait_for_timeout(2000)
                add_badge("Step 3 · Center Slit Opens & Collapses Pocket Zine", "#191714")
                smooth_scrub(1.0, steps=48, step_ms=72)
                page.wait_for_timeout(2600)
                # Gentle orbit reveal
                box = page.locator('section.drafting-desk').bounding_box()
                if box:
                    cx, cy = box["x"] + box["width"] * 0.5, box["y"] + box["height"] * 0.48
                    page.mouse.move(cx, cy)
                    page.mouse.down()
                    for dx in range(0, 90, 6):
                        page.mouse.move(cx + dx, cy - dx * 0.15)
                        page.wait_for_timeout(35)
                    for dx in range(90, -70, -8):
                        page.mouse.move(cx + dx, cy + 8)
                        page.wait_for_timeout(35)
                    page.mouse.up()
                page.wait_for_timeout(max(500, int((target_dur - 15.0) * 1000)))

            elif kind == "live_flat_proof":
                add_badge("Flat Press Sheet · Zero-Overlap Metadata Strips", "#0E6970")
                page.get_by_role("button", name="Flat Press Sheet").click()
                page.wait_for_timeout(2800)
                add_badge("Click Any Slot → Exact Fold-Path Proof (WHY)", "#C94322")
                page.get_by_role("button", name="4", exact=True).click()
                page.wait_for_timeout(2800)
                page.get_by_role("button", name="2", exact=True).click()
                page.wait_for_timeout(2400)
                page.get_by_role("button", name="1", exact=True).click()
                page.wait_for_timeout(max(500, int((target_dur - 8.5) * 1000)))

            elif kind == "live_saddle_riso":
                add_badge("Night Transit Notes · 12-Page Saddle-Stitch", "#0E6970")
                page.locator("#folio-switcher").select_option("folio-night-transit")
                page.wait_for_timeout(2000)
                page.get_by_role("button", name="Next").click()
                page.wait_for_timeout(1600)
                add_badge("Flat Press Sheet · Real Shingling Creep Arrows", "#A56B12")
                page.get_by_role("button", name="Flat Press Sheet").click()
                page.wait_for_timeout(2600)
                add_badge("Risograph Separation · Master A (Slate Black)", "#191714")
                page.get_by_role("button", name="Master A").click()
                page.wait_for_timeout(1900)
                add_badge("Risograph Separation · Master B (Harbor Teal)", "#0E6970")
                page.get_by_role("button", name="Master B").click()
                page.wait_for_timeout(1900)
                add_badge("Overprint Misregistration Preview", "#C94322")
                page.get_by_role("button", name="Misreg").click()
                page.wait_for_timeout(1800)
                page.get_by_role("button", name="Combined").click()
                page.wait_for_timeout(max(500, int((target_dur - 12.2) * 1000)))

            elif kind == "live_refusal":
                page.locator("#folio-switcher").select_option("folio-night-transit")
                page.get_by_role("button", name="Flat Press Sheet").click()
                page.wait_for_timeout(1200)
                add_badge("Testing Invalid Print Job: 10 Pages on Saddle-Stitch", "#C94322")
                page.locator("#count-select").select_option("10")
                page.wait_for_timeout(3200)
                add_badge("Preflight Blocker IMP-02 · Export Physically LOCKED", "#7F1D1D")
                page.wait_for_timeout(2800)
                add_badge("One-Click Auto-Fix → Restores Valid Geometry", "#0E6970")
                page.get_by_role("button", name="Auto-Fix").click()
                page.wait_for_timeout(2600)
                add_badge("pdf-lib Exports Press-Ready PDF in Browser ($0 CPU)", "#191714")
                page.get_by_role("button", name="Export PDF").click()
                page.wait_for_timeout(max(500, int((target_dur - 10.2) * 1000)))

            elif kind == "live_cost":
                page.locator("#folio-switcher").select_option("folio-night-transit")
                page.get_by_role("button", name="Proof & Cost").click()
                add_badge("Creep Cross-Section · Itemized Ink Cost · Bijection", "#0E6970")
                page.wait_for_timeout(2800)
                scroller = page.locator("main > div.overflow-y-auto")
                if scroller.count() > 0:
                    for frac in (0.35, 0.72, 1.0):
                        scroller.evaluate("(el, f) => el.scrollTo({ top: el.scrollHeight * f, behavior: 'smooth' })", frac)
                        page.wait_for_timeout(2000)
                page.wait_for_timeout(max(500, int((target_dur - 9.2) * 1000)))

            elif kind == "live_rls":
                page.get_by_role("button", name="RLS & AWS").click()
                add_badge("PostgreSQL RLS Policy Matrix · auth.uid()", "#0E6970")
                page.wait_for_timeout(2200)
                page.get_by_role("button", name="Anonymous").click()
                add_badge("Anonymous: 4 DENY · 1 ALLOW (Public Rack Only)", "#C94322")
                page.wait_for_timeout(2200)
                page.get_by_role("button", name="Other User (JWT B)").click()
                add_badge("Other User (JWT B): Drafts Hidden · Snapshots Locked", "#A56B12")
                page.wait_for_timeout(2400)
                page.get_by_role("button", name="Owner (JWT A)").click()
                add_badge("Verified 10/10 Live RLS Checks · Snapshots Immutable (42501)", "#0E6970")
                page.wait_for_timeout(2400)
                scroller = page.locator("main > div.overflow-y-auto")
                if scroller.count() > 0:
                    scroller.evaluate("(el) => el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })")
                page.wait_for_timeout(max(500, int((target_dur - 9.6) * 1000)))
    finally:
        ctx.close()

    webm_files = list(tmp_dir.glob("*.webm"))
    if not webm_files:
        raise RuntimeError(f"No recorded webm found for {sid}")
    return webm_files[0]


def assemble_clip(raw_webm: Path, audio_mp3: Path, click_wav: Path, duration: float, out_mp4: Path):
    """Combines recorded video + neural voiceover + tiny soft press click into a crisp 1920x1080 CFR clip."""
    pad_dur = duration + 0.25
    cmd = [
        FFMPEG, "-y",
        "-i", str(raw_webm),
        "-i", str(audio_mp3),
        "-i", str(click_wav),
        "-filter_complex",
        (
            f"[0:v]scale={W}:{H}:force_original_aspect_ratio=decrease,"
            f"pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=#EFE9DC,"
            f"fps={FPS},format=yuv420p,tpad=stop_mode=clone:stop_duration=4[v];"
            f"[1:a]aresample=44100,adelay=120|120,apad=pad_dur=0.6[vo];"
            f"[2:a]aresample=44100,volume=0.35[clk];"
            f"[vo][clk]amix=inputs=2:duration=first:dropout_transition=0,"
            f"loudnorm=I=-16:TP=-1.5:LRA=11[a]"
        ),
        "-map", "[v]", "-map", "[a]",
        "-t", f"{pad_dur:.3f}",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-ar", "44100",
        str(out_mp4),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg clip error ({out_mp4.name}):\n{proc.stderr[-1200:]}")


def main():
    print("=== Step 1/4: Synthesizing natural neural voiceover ===")
    voice, scene_data = asyncio.run(synthesize_all())

    click_wav = WORK / "press_click.wav"
    generate_soft_click(click_wav)

    print("=== Step 2/4: Recording animated cards + LIVE https://foliofold.amplify.app ===")
    clip_paths: list[Path] = []
    all_captions: list[tuple[float, float, str]] = []
    cursor = 0.0

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            for sd in scene_data:
                print(f"  Recording {sd['id']} ({sd['duration']:.2f}s)...")
                raw_webm = record_scene_video(browser, sd, sd["duration"] + 0.6)
                out_clip = CLIPS_DIR / f"{sd['id']}.mp4"
                assemble_clip(raw_webm, sd["audio"], click_wav, sd["duration"], out_clip)
                clip_dur = get_duration(out_clip)
                clip_paths.append(out_clip)
                all_captions.extend(build_caption_chunks(sd["text"], sd["duration"], cursor))
                cursor += clip_dur
                print(f"    -> {out_clip.name} ({clip_dur:.2f}s)")
        finally:
            browser.close()

    print("=== Step 3/4: Writing synced captions (.srt + .ass) ===")
    ass_path = OUT_DIR / "foliofold-demo.ass"
    srt_path = OUT_DIR / "foliofold-demo.srt"
    write_ass_and_srt(all_captions, ass_path, srt_path)

    print("=== Step 4/4: Concatenating & burning editorial captions into final MP4 ===")
    concat_list = WORK / "concat.txt"
    concat_list.write_text(
        "\n".join(f"file '{c.as_posix()}'" for c in clip_paths) + "\n",
        encoding="utf-8",
    )
    joined_mp4 = WORK / "joined.mp4"
    subprocess.run(
        [FFMPEG, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_list), "-c", "copy", str(joined_mp4)],
        check=True,
        capture_output=True,
    )

    final_mp4 = OUT_DIR / "foliofold-demo.mp4"
    # Escape Windows colon/backslashes for ffmpeg subtitles filter
    ass_escaped = ass_path.as_posix().replace(":", "\\:")
    proc = subprocess.run(
        [
            FFMPEG, "-y",
            "-i", str(joined_mp4),
            "-vf", f"subtitles='{ass_escaped}'",
            "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            "-c:a", "copy",
            str(final_mp4),
        ],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Final burn-in failed:\n{proc.stderr[-1500:]}")

    final_dur = get_duration(final_mp4)
    size_mb = final_mp4.stat().st_size / (1024 * 1024)
    print(f"\nDONE!")
    print(f"  Voice:    {voice}")
    print(f"  Video:    {final_mp4}")
    print(f"  SRT:      {srt_path}")
    print(f"  Duration: {final_dur:.2f}s ({int(final_dur // 60)}:{int(final_dur % 60):02d})  [Cap: 3:00]")
    print(f"  Size:     {size_mb:.2f} MB")


if __name__ == "__main__":
    main()
