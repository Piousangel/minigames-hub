# Trust Nothing — Portal Launch Checklist (CrazyGames · Poki · itch.io · Short-Form)

> **Genre:** 15-Second Betrayal Troll Platformer (*Level Devil × The Password Game*)  
> **Target Portals:** CrazyGames Basic Launch, Poki, itch.io HTML5 Embed, TikTok/YouTube Shorts Viral Link  
> **Bundle Location (local artifact, not committed):** `/Users/hyunseok/projects/sandlab-game/media/trust-nothing/trust-nothing-portal.zip`

## 1. Portal Compliance Checklist

| Requirement | Status | Details |
| --- | --- | --- |
| Standalone static bundle (`index.html` + relative JS/CSS) | PASS | `portal-games/trust-nothing/build.mjs` outputs self-contained `index.html`, `style.css`, `app.js` with relative `./` paths |
| Bundle size target (`≤ 500 KB`) | PASS | `114.01 KB` uncompressed (`116,746 B`) / `31.87 KB` zipped (`32,639 B`) — instant cold load on mobile 4G |
| Zero external network requests / fonts / ads / logins | PASS | System font stack, Canvas 2D procedural art, WebAudio procedural SFX, 0 external URLs |
| Zero outbound links (`target="_blank"` / external nav) | PASS | No outbound links anywhere in HTML/JS |
| Incognito / sandboxed iframe `localStorage` safety | PASS | All `localStorage` access wrapped in `try/catch` (`src/card.ts`, `src/main.ts`) |
| 16:9 desktop (`1280×720`) + 9:16 mobile (`390×844`) responsive | PASS | 100% full-bleed `100vw × 100dvh` canvas (`overflowX === 0`) with mobile 9:16 `~1.85×` dynamic follow camera + `>= 72×72px` chunky 3D cartoon-ink arcade controls |
| Audio mute toggle + `prefers-reduced-motion` | PASS | One-tap chunky 3D cartoon-ink SFX mute button (`>= 44×44px`) in corner HUD; disables screen shake/hitstop & trims particles under reduced motion |
| EN / KO one-tap localization | PASS | Instant corner HUD toggle covering title, all 20 stage plaques & ribbons, comic roast popups, parchment 4×5 stage map, and 9:16 viral death card poster |

## 2. How to Build & Package

```bash
node portal-games/trust-nothing/build.mjs
cd portal-games/trust-nothing/dist && zip -r /Users/hyunseok/projects/sandlab-game/media/trust-nothing/trust-nothing-portal.zip .
```

## 3. How to Run Verification Tests

```bash
pnpm --dir portal-games/trust-nothing test
# or from repo root:
pnpm vitest run --config portal-games/trust-nothing/vitest.config.ts
```

Covers core physics, 0.20s respawn timing, 30ms hitstop, 18-shard burst & EN/KO comic roast popups, viral card text, betrayal trap triggers (including Stage 19 closing-walls crush), and a **deterministic 60 Hz input-script solver proving all 20/20 stages are clearable** (28 tests total).

## 4. 20 Handcrafted Betrayal Stages

1. **The Floor Lies** — Collapsing floor right before the door
2. **Runaway Door** — Door sprouts legs and runs to the opposite side
3. **Ceiling Betrayal** — Jumping drops ceiling spikes; walking calmly is safe
4. **Fake Victory** — Falling `"STAGE CLEAR!"` banner tries to crush you
5. **Greedy Coin** — Collecting the shiny coin inverts left/right controls
6. **Vanishing Steps** — Stepping stones vanish on a timer; the last one slides left
7. **The Skip Button** — Pressing `"SKIP STAGE"` drops a 10T anvil (use it as a step!)
8. **Delayed Spikes** — Safe going right; door teleports back and spikes erupt on return
9. **Backwards Exit** — Right door is a trap; walk through the left wall to clear
10. **Stop-To-Live** — Sawblade accelerates when you move and retracts when you freeze
11. **Gravity Flip** — Every jump flips gravity between floor and ceiling
12. **Invisible Bridge** — Platforms only appear while you are airborne
13. **Moving Goalpost** — Teleports you back to start + collapsing floor chase
14. **Mirror Shadow** — Reverse-moving shadow clone must press the switch to unlock the door
15. **UI Platform** — The `"STAGE 15"` HUD badge is a solid physical platform
16. **Slick & Stick** — Slippery ice transitions abruptly into sticky tar before spikes
17. **Too Big For Door** — Eating the mushroom makes you too big to enter the tiny doorway
18. **Bounce Trap** — Landing pad springs you toward ceiling spikes (air-steer right!)
19. **Closing Walls** — Wall-jump between closing walls to reach the ceiling door
20. **The Final Troll** — Collapsing floor + falling `"STAGE CLEAR!"` + runaway door revealing the Golden Crown
