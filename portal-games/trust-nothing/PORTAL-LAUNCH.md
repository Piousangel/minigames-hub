# Trust Nothing v4 — Poki 5-Year Web Exclusive Launch Checklist

> **Genre:** 20-Stage Betrayal Troll Platformer (*Level Devil × There Is No Game*)  
> **Target Distribution:** Poki 5-Year Web Exclusive (Strictly Unpublished Elsewhere)  
> **Bundle Location (local artifact, not committed):** `/Users/hyunseok/projects/sandlab-game/media/trust-nothing/trust-nothing-portal.zip`

## 1. Portal Compliance Checklist

| Requirement | Status | Details |
| --- | --- | --- |
| Standalone self-contained IIFE inline bundle (`file://` + HTTP) | PASS | `portal-games/trust-nothing/build.mjs` compiles an IIFE inline `dist/index.html` (zero `<script type="module">`, zero CORS errors when unzipped and opened directly via `file://`) |
| Bundle size target (`< 20 MB`, ultra-light goal `~40–80 KB`) | PASS | `131.13 KB` uncompressed (`134,281 B`) / `37.08 KB` zipped (`37,971 B`) — instant cold load on mobile 4G |
| Zero external network requests / CDN / fonts / trackers / ads | PASS | System font stack, Canvas 2D procedural art, WebAudio procedural desert BGM + noise SFX, 0 external URLs |
| Zero outbound links (`target="_blank"` / external nav) | PASS | No outbound links anywhere in HTML/JS |
| Incognito / sandboxed iframe `localStorage` safety | PASS | All `localStorage` access wrapped in `try/catch` (`src/card.ts`, `src/main.ts`) |
| 16:9 (`1280×720`) + 9:16 (`390×844`) + 1:1 (`600×600`) responsive | PASS | Full-bleed `100vw × 100dvh` canvas (`overflowX === 0`), mobile dynamic follow camera, container-level D-pad left↔right thumb glide + independent multi-touch jump, all interactive controls `>= 44×44px` |
| Procedural desert BGM + comedy SFX + `prefers-reduced-motion` | PASS | Upbeat 136 BPM desert marimba/chiptune BGM loop + pitch-jittered comedy noise SFX (sad trombone, anvil slam, spring boing, shatter), mute toggle, hidden-tab auto-pause & `AudioContext` suspended guard |
| EN / KO one-tap localization & spoiler-free UX | PASS | Instant EN/KO toggle across title, 20 innocent spoiler-free stage plaques (witty clue ribbon reveals only after 1+ deaths), stage map medals, and 9:16 speedrun death card poster |

## 2. How to Build & Package

```bash
node portal-games/trust-nothing/build.mjs
cd portal-games/trust-nothing/dist && zip -9 -r /Users/hyunseok/projects/sandlab-game/media/trust-nothing/trust-nothing-portal.zip .
```

## 3. How to Run Verification Tests

```bash
pnpm --dir portal-games/trust-nothing test
# or from repo root:
pnpm vitest run --config portal-games/trust-nothing/vitest.config.ts
```

Covers *Celeste*-grade asymmetric fall gravity (`1.35×`), apex hang-time relief, variable jump height, corner nudge, `0.32s` auto-respawn + `0ms` skip-respawn on fresh press, `30ms` hitstop, 18-shard bursts, speedrun timer + Gold Crown / Silver / Clear medals + Rank `S/A/B/C`, Zero-Trust `1.2×` Challenge Mode, Stage 13 hold-right prevention, Stage 17 enlarged anti-softlock regression (both Shrink Potion & 3-bonk doorframe smash paths), and a **deterministic 60 Hz input-script solver proving all 20/20 stages are clearable** (**33 tests total**).

## 4. 20 Spoiler-Free Stages & Replay Loop

Every stage presents an innocent, deadpan title (`1-1 Easy Walk` through `1-20 The Grand Finale`) with zero first-attempt spoilers. Witty roast/clue ribbons appear only after 1+ deaths on a room. Many stages feature **Double-Twist** surprises (two collapsing pits on `1-1`, return-trip pit on `1-2`, cardboard decoy spike on `1-3`, twin falling banners on `1-4`, pop-up spikes during the collapsing chase on `1-13`, non-softlock giant door smash / shrink potion on `1-17`, and a 4-beat finale on `1-20`). Clearing all 20 rooms unlocks **Zero-Trust `1.2×` Challenge Mode** with speedrun timer, per-stage Gold Crowns, and a shareable 9:16 Speedrun Betrayal Receipt (`Rank S/A/B/C`).

1. **1-1 Easy Walk**
2. **1-2 Open Door**
3. **1-3 Low Ceiling**
4. **1-4 You Win!**
5. **1-5 Free Gold**
6. **1-6 Stepping Stones**
7. **1-7 Helpful Button**
8. **1-8 Round Trip**
9. **1-9 Dead End?**
10. **1-10 Red Light**
11. **1-11 Light Feet**
12. **1-12 Leap of Faith**
13. **1-13 Just Hold Right**
14. **1-14 Twin Room**
15. **1-15 High Exit**
16. **1-16 Smooth Floor**
17. **1-17 Power-Up!**
18. **1-18 Trampoline**
19. **1-19 Cozy Hallway**
20. **1-20 The Grand Finale**
