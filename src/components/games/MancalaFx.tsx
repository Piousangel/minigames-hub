/**
 * Mancala — Carved Garden Teak & River-Pebble Parlor Board Visuals,
 * WCAG 2.1 + Machado CVD Verified Palette, Symmetric Pebble Clusters,
 * Custom Vector Icons, Single-DOM Portrait/Landscape Board CSS & Modal Helpers.
 *
 * Pure module (zero storage access, zero timers, zero game-state mutation).
 */
import type { MovePreview, Player } from '@/lib/games/mancala/engine'

/** Minimum game-over overlay pointer shield duration (ms). */
export const OVERLAY_SHIELD_MS = 400

// ── Carved Garden Teak & River-Pebble Palette (WCAG 2.1 + Machado CVD 0 FAIL) ─
// Verified with Python alpha src-over + Machado (2009) Protan/Deutan/Tritan:
// - Every text pair >= 5.58:1 across Normal + Protan + Deutan + Tritan
// - Every UI/graphical pair >= 4.13:1 across Normal + Protan + Deutan + Tritan
// - You vs CPU separation: ΔE2000 >= 31.95 (pebbles >= 46.51) across ALL 4 vision modes
export const MANCALA_COLORS = {
  /** Carved teak parlor wood frame & recessed wells */
  woodOuterTop: '#6e4422',
  woodOuterBottom: '#543216',
  woodBorder: '#3a200d',
  woodShadow: '#2b1608',
  woodGrainHighlight: 'rgba(255, 232, 196, 0.03)',
  woodBevelHighlight: 'rgba(255, 236, 200, 0.25)',
  brassInlay: '#d6b26e',
  woodDeckTop: '#4a2b14',
  woodDeckBottom: '#3c220f',
  pitWell: '#261308',
  pitWellCenter: '#331c0d',
  pitWellRim: '#180b03',
  storeWell: '#211107',

  /** You / Player 1 — Sea-Glass Cerulean-Jade (dual-coded with 4-point diamond + rounded-square badge) */
  youPebble: '#38a7cc',
  youPebbleLight: '#8ee4ff',
  youPebbleRim: '#0e4c64',
  youRing: '#52c8ec',
  youBadgeBg: '#e6f6fb',
  youBadgeBorder: '#0c4f69',
  youBadgeInk: '#083c52',
  youStoreInk: '#8ee4ff',
  youWoodLabel: '#9be8ff',

  /** CPU / Player 2 — Sunlit Honey-Amber Terracotta (dual-coded with sunburst circle + pill badge) */
  cpuPebble: '#f6b946',
  cpuPebbleLight: '#ffe8a8',
  cpuPebbleRim: '#8f4b06',
  cpuRing: '#f7be54',
  cpuBadgeBg: '#fff3da',
  cpuBadgeBorder: '#8c3d0d',
  cpuBadgeInk: '#6b2806',
  cpuStoreInk: '#ffd670',
  cpuWoodLabel: '#ffe08a',

  /** Tactical feedback rings & non-text rim highlights (all >= 4.13:1 on woodDeckTop across CVD) */
  previewRing: '#93f7c6',
  previewFill: '#173d2c',
  previewOriginBg: 'rgba(255, 243, 220, 0.14)',
  captureRing: '#ffdd66',
  lastMoveRing: '#e6d3b3',
  lastOriginBg: 'rgba(230, 211, 179, 0.10)',
  lastOriginBorder: 'rgba(230, 211, 179, 0.65)',
  emptyRim: '#b09375',

  /** Unlayered 3px CSS focus-visible outlines */
  focusOnLight: '#1256a3',
  focusOnWood: '#ffe26a',

  /** Garden ink & 1-row 44px HUD pills */
  inkDeep: '#2b1a0c',
  inkSoft: '#57381d',
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',
  pillHoverBg: '#f8eedc',
  trackBg: '#f3e5cb',
  segDivider: 'rgba(91, 58, 30, 0.25)',
  activeTabBg: '#2b4f3e',
  activeTabInk: '#fffdf7',
  primaryBtnBg: '#9e3818',
  primaryBtnInk: '#fffdf7',
  primaryBtnBorder: '#6d250d',
  forestBtnBg: '#1b5e3f',
  forestBtnInk: '#fffdf7',
  forestBtnBorder: '#0f3825',
  disabledBg: '#e6dfd1',
  disabledBorder: '#736556',
  disabledInk: '#52473c',

  /** Neutral draw & status chips */
  drawBadgeBg: '#eae6dc',
  drawBadgeBorder: '#4b5563',
  drawBadgeInk: '#1f2937',
  extraBannerBg: '#fef3c7',
  extraBannerBorder: '#7c4a03',
  extraBannerInk: '#543002',

  /** Modals & cozy overlay WCAG overrides on #f3d9aa */
  overlayBackdrop: 'rgba(30, 18, 9, 0.72)',
  modalBg: '#fff8eb',
  modalBorder: '#4a2e16',
  modalShadow: '#2b1a0c',
  overlayAccentInk: '#8c2d10',
  overlaySuccessInk: '#155436',
  overlayGoalInk: '#73350b',
} as const

// ── Component-scoped CSS (0 hardcoded hex/rgba, 0 globals.css edits) ─────────

export const MANCALA_STYLE = `
@keyframes mnc-drop {
  0%   { transform: scale(0.72); }
  55%  { transform: scale(1.1); }
  100% { transform: scale(1); }
}
@keyframes mnc-cap {
  0%, 100% { box-shadow: inset 0 4px 10px ${MANCALA_COLORS.pitWellRim}, 0 0 0 2px ${MANCALA_COLORS.captureRing}; }
  45%      { box-shadow: inset 0 4px 10px ${MANCALA_COLORS.pitWellRim}, 0 0 0 4px ${MANCALA_COLORS.captureRing}; }
}
@keyframes mnc-callout-in {
  0%   { transform: translateY(-2px) scale(0.96); opacity: 0; }
  100% { transform: translateY(0) scale(1); opacity: 1; }
}

/* Remove orphan OS emoji controls-glyph & separator dot from ObjectiveBanner cleanly (0 CLS) */
main[data-world="garden"]:has([data-mancala-root]) [data-testid="objective"] > span:last-child {
  min-height: 21px;
}
main[data-world="garden"]:has([data-mancala-root]) [data-testid="objective"] span:has(> [data-testid="controls-glyph"]) > span {
  display: none;
}

/* Horizontal-only mobile board padding tweak (0 vertical shift -> 0.0000 cold CLS) */
@media (max-width: 639px) {
  main[data-world="garden"] [data-garden-board]:has([data-mancala-root]) {
    padding-inline: 0.5rem;
  }
}

/* ── 1-Row 44px Compact HUD (hudJumpPx === 0 across all viewports & modes) ── */
[data-mancala-root] [data-testid="game-shell-header"] {
  margin-bottom: 0.375rem;
  min-height: 2.75rem;
  height: 2.75rem;
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
}
[data-mancala-root] [data-testid="game-shell-stats"] {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
  min-width: 0;
}
[data-mancala-root] [data-testid="game-shell-header"] > div:last-child {
  gap: 0.25rem;
  align-items: center;
  flex-wrap: nowrap;
  flex-shrink: 0;
}
/* Hide GameShell's default OS-emoji MuteButton; use our high-contrast custom SVG toggle instead */
[data-mancala-root] [data-testid="game-shell-header"] > div:last-child > button[title="Mute"],
[data-mancala-root] [data-testid="game-shell-header"] > div:last-child > button[title="Unmute"] {
  display: none;
}
[data-mancala-root] [data-testid="game-shell-stats"] > div:first-child {
  min-width: 56px;
  height: 2.75rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding-inline: 6px;
  padding-block: 0;
  border-radius: 0.625rem;
  border: 1.5px solid ${MANCALA_COLORS.pillBorder};
  background-color: ${MANCALA_COLORS.pillBg};
  color: ${MANCALA_COLORS.inkDeep};
  font-size: 0.8125rem;
  line-height: 1.1;
  box-shadow: none;
}
[data-mancala-root] [data-testid="game-shell-stats"] > div:first-child > span:first-child {
  font-size: 0.625rem;
  line-height: 1.1;
  font-weight: 700;
  color: ${MANCALA_COLORS.inkSoft};
}
[data-mancala-root] [data-testid="game-shell-stats"] > div:first-child > span:nth-child(2) {
  color: ${MANCALA_COLORS.inkDeep};
  font-weight: 800;
}
/* Calm outline style for New / New Game so it never visually collides with active mode tabs */
[data-mancala-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
  min-width: 52px;
  height: 2.75rem;
  min-height: 2.75rem;
  padding-inline: 10px;
  border-radius: 0.625rem;
  border: 1.5px solid ${MANCALA_COLORS.pillBorder};
  background-color: ${MANCALA_COLORS.pillBg};
  color: ${MANCALA_COLORS.inkDeep};
  font-size: 0.75rem;
  font-weight: 800;
  white-space: nowrap;
  line-height: 1;
  box-shadow: 0 2px 0 ${MANCALA_COLORS.pillBorder};
}
[data-mancala-root] [data-testid="game-shell-header"] > div:last-child > button:last-child:hover:not(:disabled) {
  background-color: ${MANCALA_COLORS.pillHoverBg};
}
[data-mancala-root] [data-testid="game-shell-header"] > div:last-child > button:last-child:disabled {
  opacity: 1;
  background-color: ${MANCALA_COLORS.disabledBg};
  border-color: ${MANCALA_COLORS.disabledBorder};
  border-style: dashed;
  color: ${MANCALA_COLORS.disabledInk};
  box-shadow: none;
  cursor: not-allowed;
}
@media (min-width: 640px) {
  [data-mancala-root] [data-testid="game-shell-header"] {
    margin-bottom: 0.5rem;
    gap: 0.5rem;
  }
  [data-mancala-root] [data-testid="game-shell-stats"] {
    gap: 0.5rem;
  }
  [data-mancala-root] [data-testid="game-shell-header"] > div:last-child {
    gap: 0.375rem;
  }
  [data-mancala-root] [data-testid="game-shell-stats"] > div:first-child {
    min-width: 72px;
    padding-inline: 10px;
    font-size: 0.875rem;
  }
  [data-mancala-root] [data-testid="game-shell-stats"] > div:first-child > span:first-child {
    font-size: 0.6875rem;
  }
  [data-mancala-root] [data-testid="game-shell-header"] > div:last-child > button:last-child {
    min-width: 84px;
    padding-inline: 12px;
    font-size: 0.8125rem;
  }
}

/* ── Tool buttons & segmented controls ── */
[data-mancala-root] .mnc-tool-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  min-width: 44px;
  min-height: 44px;
  height: 2.75rem;
  padding-inline: 8px;
  border-radius: 0.625rem;
  border: 1.5px solid ${MANCALA_COLORS.pillBorder};
  background-color: ${MANCALA_COLORS.pillBg};
  color: ${MANCALA_COLORS.inkDeep};
  font-size: 0.75rem;
  font-weight: 800;
  white-space: nowrap;
  box-shadow: 0 2px 0 ${MANCALA_COLORS.pillBorder};
  transition: background-color 120ms ease, transform 80ms ease;
}
[data-mancala-root] .mnc-tool-btn:hover:not(:disabled) {
  background-color: ${MANCALA_COLORS.pillHoverBg};
}
[data-mancala-root] .mnc-tool-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-mancala-root] .mnc-tool-btn:disabled {
  opacity: 1;
  background-color: ${MANCALA_COLORS.disabledBg};
  border-color: ${MANCALA_COLORS.disabledBorder};
  border-style: dashed;
  color: ${MANCALA_COLORS.disabledInk};
  box-shadow: none;
  transform: none;
  cursor: not-allowed;
}
[data-mancala-root] .mnc-desktop-controls {
  display: none;
  align-items: center;
  gap: 0.375rem;
}
@media (min-width: 640px) {
  [data-mancala-root] .mnc-settings-trigger {
    display: none;
  }
  [data-mancala-root] .mnc-desktop-controls {
    display: flex;
  }
}
[data-mancala-root] .mnc-seg-group {
  display: inline-flex;
  align-items: stretch;
  height: 2.75rem;
  padding: 0;
  gap: 0;
  overflow: hidden;
  border-radius: 0.625rem;
  border: 1.5px solid ${MANCALA_COLORS.pillBorder};
  background-color: ${MANCALA_COLORS.trackBg};
}
[data-mancala-root] .mnc-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  height: 100%;
  padding-inline: 10px;
  border-radius: 0;
  border: 0;
  border-right: 1px solid ${MANCALA_COLORS.segDivider};
  background-color: transparent;
  color: ${MANCALA_COLORS.inkDeep};
  font-size: 0.75rem;
  font-weight: 700;
  white-space: nowrap;
  cursor: pointer;
}
[data-mancala-root] .mnc-seg-btn:last-child {
  border-right: 0;
}
[data-mancala-root] .mnc-seg-btn:hover:not([aria-pressed="true"]) {
  background-color: ${MANCALA_COLORS.pillBg};
}
[data-mancala-root] .mnc-seg-btn[aria-pressed="true"] {
  background-color: ${MANCALA_COLORS.activeTabBg};
  color: ${MANCALA_COLORS.activeTabInk};
}

/* ── Carved Garden Teak Board Frame ── */
[data-mancala-root] .mnc-wood-board {
  background:
    repeating-linear-gradient(
      90deg,
      ${MANCALA_COLORS.woodGrainHighlight} 0px,
      ${MANCALA_COLORS.woodGrainHighlight} 2px,
      transparent 2px,
      transparent 14px
    ),
    linear-gradient(180deg, ${MANCALA_COLORS.woodOuterTop}, ${MANCALA_COLORS.woodOuterBottom});
  border: 3px solid ${MANCALA_COLORS.woodBorder};
  border-radius: 1.25rem;
  box-shadow:
    0 5px 0 ${MANCALA_COLORS.woodShadow},
    inset 0 2px 0 ${MANCALA_COLORS.woodBevelHighlight},
    inset 0 0 0 1.5px ${MANCALA_COLORS.brassInlay};
  padding: 10px;
}
[data-mancala-root] .mnc-wood-deck {
  background: linear-gradient(180deg, ${MANCALA_COLORS.woodDeckTop}, ${MANCALA_COLORS.woodDeckBottom});
  border: 1.5px solid ${MANCALA_COLORS.woodBorder};
  border-radius: 0.9375rem;
  box-shadow: inset 0 3px 10px ${MANCALA_COLORS.pitWellRim};
  padding: 8px;
}

/* ── Single-DOM Responsive Board Grid: Portrait (< 520px) -> Landscape (>= 520px) ── */
[data-mancala-root] .mnc-board-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 8px;
  align-items: stretch;
}
[data-mancala-root] .mnc-store-cpu { grid-column: 1 / -1; grid-row: 1; }
[data-mancala-root] .mnc-dir-portrait { grid-column: 1 / -1; grid-row: 2; display: flex; }
[data-mancala-root] .mnc-dir-top { display: none; }
[data-mancala-root] .mnc-dir-bottom { display: none; }

/* Portrait counterclockwise: Left col = You pits 0..5 (downward to bottom You store);
   Right col = CPU pits 12..7 (upward to top CPU store). Every row is an exact opposite pair! */
[data-mancala-root] .mnc-pit-0  { grid-column: 1; grid-row: 3; }
[data-mancala-root] .mnc-pit-1  { grid-column: 1; grid-row: 4; }
[data-mancala-root] .mnc-pit-2  { grid-column: 1; grid-row: 5; }
[data-mancala-root] .mnc-pit-3  { grid-column: 1; grid-row: 6; }
[data-mancala-root] .mnc-pit-4  { grid-column: 1; grid-row: 7; }
[data-mancala-root] .mnc-pit-5  { grid-column: 1; grid-row: 8; }
[data-mancala-root] .mnc-pit-12 { grid-column: 2; grid-row: 3; }
[data-mancala-root] .mnc-pit-11 { grid-column: 2; grid-row: 4; }
[data-mancala-root] .mnc-pit-10 { grid-column: 2; grid-row: 5; }
[data-mancala-root] .mnc-pit-9  { grid-column: 2; grid-row: 6; }
[data-mancala-root] .mnc-pit-8  { grid-column: 2; grid-row: 7; }
[data-mancala-root] .mnc-pit-7  { grid-column: 2; grid-row: 8; }
[data-mancala-root] .mnc-store-you { grid-column: 1 / -1; grid-row: 9; }

/* Portrait pit button layout: >= 46px tall, badge on outer edge beside carved pit bowl */
[data-mancala-root] .mnc-pit-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  min-height: 46px;
  padding: 2px 6px;
  border-radius: 0.75rem;
  border: 1.5px solid transparent;
  background: transparent;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 120ms ease, border-color 120ms ease, transform 80ms ease;
}
[data-mancala-root] .mnc-pit-btn[data-side="you"] {
  flex-direction: row;
}
[data-mancala-root] .mnc-pit-btn[data-side="cpu"] {
  flex-direction: row-reverse;
}
[data-mancala-root] .mnc-pit-well {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 auto;
  height: 38px;
  max-width: 100%;
  border-radius: 9999px;
  background: radial-gradient(circle at 50% 42%, ${MANCALA_COLORS.pitWellCenter} 0%, ${MANCALA_COLORS.pitWell} 78%);
  box-shadow: inset 0 4px 8px ${MANCALA_COLORS.pitWellRim};
}

/* Portrait store layout: full-width carved trough */
[data-mancala-root] .mnc-store-box {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  min-height: 48px;
  padding: 5px 14px;
  border-radius: 1rem;
  background: radial-gradient(ellipse at 50% 45%, ${MANCALA_COLORS.pitWellCenter} 0%, ${MANCALA_COLORS.storeWell} 82%);
  box-shadow: inset 0 4px 10px ${MANCALA_COLORS.pitWellRim};
}

/* Landscape (>= 640px / 40rem): classic wide parlor board with true-circle pit wells (>=44px buttons) */
@media (min-width: 640px) {
  [data-mancala-root] .mnc-wood-board {
    padding: 14px;
  }
  [data-mancala-root] .mnc-wood-deck {
    padding: 12px;
  }
  [data-mancala-root] .mnc-board-grid {
    grid-template-columns: minmax(74px, 86px) repeat(6, minmax(0, 1fr)) minmax(74px, 86px);
    grid-template-rows: auto auto auto auto;
    gap: 8px 8px;
  }
  [data-mancala-root] .mnc-store-cpu { grid-column: 1; grid-row: 1 / span 4; }
  [data-mancala-root] .mnc-store-you { grid-column: 8; grid-row: 1 / span 4; }
  [data-mancala-root] .mnc-dir-portrait { display: none; }
  [data-mancala-root] .mnc-dir-top { grid-column: 2 / span 6; grid-row: 1; display: flex; }
  [data-mancala-root] .mnc-dir-bottom { grid-column: 2 / span 6; grid-row: 4; display: flex; }

  [data-mancala-root] .mnc-pit-12 { grid-column: 2; grid-row: 2; }
  [data-mancala-root] .mnc-pit-11 { grid-column: 3; grid-row: 2; }
  [data-mancala-root] .mnc-pit-10 { grid-column: 4; grid-row: 2; }
  [data-mancala-root] .mnc-pit-9  { grid-column: 5; grid-row: 2; }
  [data-mancala-root] .mnc-pit-8  { grid-column: 6; grid-row: 2; }
  [data-mancala-root] .mnc-pit-7  { grid-column: 7; grid-row: 2; }

  [data-mancala-root] .mnc-pit-0  { grid-column: 2; grid-row: 3; }
  [data-mancala-root] .mnc-pit-1  { grid-column: 3; grid-row: 3; }
  [data-mancala-root] .mnc-pit-2  { grid-column: 4; grid-row: 3; }
  [data-mancala-root] .mnc-pit-3  { grid-column: 5; grid-row: 3; }
  [data-mancala-root] .mnc-pit-4  { grid-column: 6; grid-row: 3; }
  [data-mancala-root] .mnc-pit-5  { grid-column: 7; grid-row: 3; }

  /* Landscape pit button: badge ABOVE CPU pits, badge BELOW You pits */
  [data-mancala-root] .mnc-pit-btn {
    flex-direction: column;
    justify-content: center;
    gap: 6px;
    min-height: 110px;
    padding: 5px 3px;
  }
  [data-mancala-root] .mnc-pit-btn[data-side="cpu"] {
    flex-direction: column;
  }
  [data-mancala-root] .mnc-pit-btn[data-side="you"] {
    flex-direction: column-reverse;
  }
  [data-mancala-root] .mnc-pit-well {
    flex: 0 0 auto;
    width: 100%;
    max-width: 62px;
    height: auto;
    aspect-ratio: 1 / 1;
    border-radius: 9999px;
  }
  [data-mancala-root] .mnc-store-box {
    flex-direction: column;
    justify-content: space-between;
    min-height: 100%;
    padding: 12px 6px;
    border-radius: 1.5rem;
  }
}

/* ── Unlayered 3px CSS :focus-visible Outlines (zero inline boxShadow collision) ── */
[data-mancala-root] .mnc-focus:focus-visible,
[data-mancala-root] [data-testid="game-shell-header"] button:focus-visible,
[data-mancala-root] [role="dialog"] button:focus-visible,
[data-mancala-root] [role="alertdialog"] button:focus-visible,
[data-mancala-root] [role="alertdialog"] a:focus-visible {
  outline: 3px solid ${MANCALA_COLORS.focusOnLight};
  outline-offset: 2px;
  z-index: 20;
}
[data-mancala-root] [data-testid="mancala-board"] .mnc-pit-btn:focus-visible {
  outline: 3px solid ${MANCALA_COLORS.focusOnWood};
  outline-offset: 2px;
  z-index: 20;
}

/* ── Action Buttons ── */
[data-mancala-root] .mnc-primary-btn {
  background-color: ${MANCALA_COLORS.primaryBtnBg};
  color: ${MANCALA_COLORS.primaryBtnInk};
  border: 2px solid ${MANCALA_COLORS.primaryBtnBorder};
  box-shadow: 0 2px 0 ${MANCALA_COLORS.primaryBtnBorder};
}
[data-mancala-root] .mnc-primary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-mancala-root] .mnc-forest-btn {
  background-color: ${MANCALA_COLORS.forestBtnBg};
  color: ${MANCALA_COLORS.forestBtnInk};
  border: 2px solid ${MANCALA_COLORS.forestBtnBorder};
  box-shadow: 0 2px 0 ${MANCALA_COLORS.forestBtnBorder};
}
[data-mancala-root] .mnc-forest-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}
[data-mancala-root] .mnc-secondary-btn {
  background-color: ${MANCALA_COLORS.pillBg};
  color: ${MANCALA_COLORS.inkDeep};
  border: 1.5px solid ${MANCALA_COLORS.pillBorder};
  box-shadow: 0 2px 0 ${MANCALA_COLORS.pillBorder};
}
[data-mancala-root] .mnc-secondary-btn:hover:not(:disabled) {
  background-color: ${MANCALA_COLORS.pillHoverBg};
}
[data-mancala-root] .mnc-secondary-btn:active:not(:disabled) {
  box-shadow: none;
  transform: translateY(1.5px);
}

/* ── Cozy GameOverlay Overrides (#f3d9aa WCAG AA + 400ms Shield + Compact 0-Jump Fit) ── */
[data-mancala-root] [role="alertdialog"] {
  z-index: 25;
  background: ${MANCALA_COLORS.overlayBackdrop};
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-radius: 1.25rem;
  padding: 0.5rem;
  overflow: hidden;
}
[data-mancala-root][data-overlay-guard="true"] [role="alertdialog"] {
  pointer-events: none;
}
[data-mancala-root] [data-overlay-panel] {
  position: relative;
  isolation: isolate;
  width: 100%;
  max-width: 24rem;
  max-height: 100%;
  overflow-x: hidden;
  overflow-y: auto;
  margin-inline: 0;
  gap: 0.375rem;
  padding: 0.75rem 1rem;
}
[data-mancala-root] [data-overlay-panel] > p:first-child {
  font-size: 1.3rem;
  line-height: 1.15;
}
[data-mancala-root] [data-overlay-panel] > div {
  gap: 0.375rem;
  width: 100%;
}
[data-mancala-root] [data-overlay-panel] a:hover,
[data-mancala-root] [data-testid="overlay-rank"],
[data-mancala-root] [data-testid="overlay-submit-rename"]:hover,
[data-mancala-root] [data-overlay-panel] .text-garden-danger-text {
  color: ${MANCALA_COLORS.overlayAccentInk};
}
[data-mancala-root] [data-testid="overlay-submit-done"] {
  color: ${MANCALA_COLORS.overlaySuccessInk};
}
[data-mancala-root] [data-testid="overlay-goal-hint"],
[data-mancala-root] [data-testid="overlay-run"] {
  color: ${MANCALA_COLORS.overlayGoalInk};
  font-size: 0.75rem;
  line-height: 1.2;
}
[data-mancala-root] [data-testid="overlay-submit"] {
  opacity: 1 !important;
  background-color: ${MANCALA_COLORS.pillBg};
  border-color: ${MANCALA_COLORS.pillBorder};
  color: ${MANCALA_COLORS.inkDeep};
}
[data-mancala-root] [data-testid="overlay-submit"]:disabled {
  opacity: 1 !important;
  background-color: ${MANCALA_COLORS.disabledBg};
  border-color: ${MANCALA_COLORS.disabledBorder};
  color: ${MANCALA_COLORS.disabledInk};
}
[data-mancala-root] [data-testid="overlay-next-game"],
[data-mancala-root] [data-testid="overlay-leaderboard"],
[data-mancala-root] [data-testid="overlay-support"] {
  min-height: 44px;
  padding-inline: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

/* ── Reduced-Motion Safety (no stuck floats, no spinning confetti canvas, no keyframe jitter) ── */
@media (prefers-reduced-motion: reduce) {
  [data-mancala-root] *,
  [data-mancala-root] .anim-board-in,
  [data-mancala-root] .anim-overlay-in,
  [data-mancala-root] .anim-backdrop-in {
    animation: none !important;
    transition: none !important;
  }
  [data-mancala-root] .mnc-tool-btn:active,
  [data-mancala-root] .mnc-primary-btn:active,
  [data-mancala-root] .mnc-forest-btn:active,
  [data-mancala-root] .mnc-secondary-btn:active {
    transform: none !important;
  }
  [data-mancala-root] [role="alertdialog"] > canvas {
    display: none !important;
  }
}
`

// ── Symmetric River-Pebble Coordinates (1..12 stones, ZERO 3+1 T-shape!) ─────

const PEBBLE_LAYOUTS: Readonly<Record<number, readonly [number, number][]>> = {
  1: [[50, 50]],
  2: [
    [35, 50],
    [65, 50],
  ],
  3: [
    [50, 32],
    [33, 62],
    [67, 62],
  ],
  // Exact symmetric 2x2 square for 4 stones
  4: [
    [34, 34],
    [66, 34],
    [34, 66],
    [66, 66],
  ],
  // Quincunx (dice-5)
  5: [
    [30, 30],
    [70, 30],
    [50, 50],
    [30, 70],
    [70, 70],
  ],
  // Symmetric 3x2 cluster
  6: [
    [27, 35],
    [50, 35],
    [73, 35],
    [27, 65],
    [50, 65],
    [73, 65],
  ],
  7: [
    [50, 50],
    [50, 24],
    [72, 37],
    [72, 63],
    [50, 76],
    [28, 63],
    [28, 37],
  ],
  8: [
    [36, 26],
    [64, 26],
    [24, 50],
    [50, 44],
    [76, 50],
    [36, 74],
    [64, 74],
    [50, 62],
  ],
  9: [
    [27, 27],
    [50, 25],
    [73, 27],
    [25, 50],
    [50, 50],
    [75, 50],
    [27, 73],
    [50, 75],
    [73, 73],
  ],
  10: [
    [35, 22],
    [65, 22],
    [22, 42],
    [50, 38],
    [78, 42],
    [22, 62],
    [50, 58],
    [78, 62],
    [36, 78],
    [64, 78],
  ],
  11: [
    [34, 22],
    [66, 22],
    [20, 40],
    [44, 38],
    [66, 40],
    [82, 46],
    [22, 62],
    [46, 58],
    [70, 62],
    [36, 78],
    [64, 78],
  ],
  12: [
    [32, 22],
    [52, 20],
    [72, 24],
    [20, 42],
    [42, 40],
    [64, 40],
    [82, 44],
    [22, 62],
    [44, 60],
    [66, 62],
    [34, 78],
    [60, 78],
  ],
}

export const MAX_VISUAL_PEBBLES = 12

/** Exported for unit-test layout verification (e.g. 4 stones === exact 2x2 square). */
export function getPebblePositions(count: number): readonly [number, number][] {
  if (count <= 0) return []
  const clamped = Math.min(count, MAX_VISUAL_PEBBLES)
  return PEBBLE_LAYOUTS[clamped] ?? PEBBLE_LAYOUTS[MAX_VISUAL_PEBBLES]
}

/** Tactile river-pebble cluster rendered inside a carved pit well (SVG, crisp at any DPR). */
export function PebbleCluster({ count, tone }: { count: number; tone: 'you' | 'cpu' }) {
  if (count <= 0) {
    return (
      <span
        data-empty-pit-mark
        aria-hidden="true"
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: MANCALA_COLORS.woodDeckTop, border: `1px solid ${MANCALA_COLORS.emptyRim}` }}
      />
    )
  }
  const positions = getPebblePositions(count)
  const fill = tone === 'you' ? MANCALA_COLORS.youPebble : MANCALA_COLORS.cpuPebble
  const light = tone === 'you' ? MANCALA_COLORS.youPebbleLight : MANCALA_COLORS.cpuPebbleLight
  const rim = tone === 'you' ? MANCALA_COLORS.youPebbleRim : MANCALA_COLORS.cpuPebbleRim
  const r = count <= 4 ? 12.5 : count <= 6 ? 10.5 : 8.5

  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      data-stone-cluster
      className="h-full w-full max-h-[60px] max-w-[60px] overflow-visible"
    >
      {positions.map(([cx, cy], idx) => (
        <g key={idx} data-stone>
          {/* Soft drop shadow inside carved wooden well */}
          <ellipse cx={cx + 1.5} cy={cy + 2.5} rx={r} ry={r * 0.88} fill={MANCALA_COLORS.pitWellRim} opacity="0.65" />
          {/* Pebble body */}
          <circle cx={cx} cy={cy} r={r} fill={fill} stroke={rim} strokeWidth="2.2" />
          {/* Glossy river-stone specular crescent */}
          <ellipse cx={cx - r * 0.28} cy={cy - r * 0.3} rx={r * 0.42} ry={r * 0.24} fill={light} opacity="0.82" />
          {/* Dual-coded micro-inlay so pebbles remain distinct in grayscale: diamond glint (You) vs ring dot (CPU) */}
          {tone === 'you' ? (
            <polygon
              points={`${cx},${cy - r * 0.28} ${cx + r * 0.28},${cy} ${cx},${cy + r * 0.28} ${cx - r * 0.28},${cy}`}
              fill={rim}
              opacity="0.45"
            />
          ) : (
            <circle cx={cx} cy={cy + r * 0.1} r={r * 0.22} fill="none" stroke={rim} strokeWidth="1.4" opacity="0.5" />
          )}
        </g>
      ))}
    </svg>
  )
}

/** Decorative miniature collected pebbles inside each player's carved store trough. */
export function StorePebbles({ count, tone }: { count: number; tone: 'you' | 'cpu' }) {
  const shown = Math.min(count, 10)
  if (shown === 0) return null
  const fill = tone === 'you' ? MANCALA_COLORS.youPebble : MANCALA_COLORS.cpuPebble
  const rim = tone === 'you' ? MANCALA_COLORS.youPebbleRim : MANCALA_COLORS.cpuPebbleRim
  const light = tone === 'you' ? MANCALA_COLORS.youPebbleLight : MANCALA_COLORS.cpuPebbleLight
  return (
    <span aria-hidden="true" className="flex flex-wrap items-center justify-center gap-1 max-w-[78px]">
      {Array.from({ length: shown }, (_, i) => (
        <span
          key={i}
          className="h-2.5 w-2.5 rounded-full"
          style={{
            background: `radial-gradient(circle at 35% 30%, ${light}, ${fill} 65%)`,
            border: `1.2px solid ${rim}`,
          }}
        />
      ))}
    </span>
  )
}

// ── Custom High-Contrast Vector Icons (ZERO OS Emojis!) ──────────────────────

/** Dual-coded ownership glyph: 4-point botanical diamond (You/P1) vs sunburst ring (CPU/P2). */
export function OwnerGlyph({ who, size = 14 }: { who: Player; size?: number }) {
  if (who === 0) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
        <path
          d="M8 1.5L13.5 8L8 14.5L2.5 8L8 1.5Z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="8" cy="8" r="5.5" stroke="currentColor" strokeWidth="2.1" />
      <circle cx="8" cy="8" r="2.2" fill="currentColor" />
    </svg>
  )
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M11 5L6 9H3V15H6L11 19V5Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={muted ? 'none' : 'currentColor'}
        fillOpacity={muted ? 0 : 0.16}
      />
      {muted ? (
        <path
          d="M16 9L22 15M22 9L16 15"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      ) : (
        <>
          <path d="M15.5 8.5C16.8 9.8 16.8 14.2 15.5 15.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M18.8 5.8C21.4 8.4 21.4 15.6 18.8 18.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
    </svg>
  )
}

export function UndoIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M9 14L4 9L9 4"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 9H14.5C17.8 9 20.5 11.7 20.5 15C20.5 18.3 17.8 21 14.5 21H11"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function RulesIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2.1" />
      <path
        d="M9.5 9.2C9.5 7.7 10.7 6.8 12.1 6.8C13.6 6.8 14.7 7.7 14.7 9C14.7 10.1 13.9 10.7 12.9 11.3C12.2 11.7 12 12.2 12 13"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="16.5" r="1.3" fill="currentColor" />
    </svg>
  )
}

export function SettingsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M4 7H14M18 7H20M4 17H8M12 17H20" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="16" cy="7" r="2.3" stroke="currentColor" strokeWidth="2.1" />
      <circle cx="10" cy="17" r="2.3" stroke="currentColor" strokeWidth="2.1" />
    </svg>
  )
}

export function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path
        d="M2.5 12C4.6 7.8 8 5.5 12 5.5C16 5.5 19.4 7.8 21.5 12C19.4 16.2 16 18.5 12 18.5C8 18.5 4.6 16.2 2.5 12Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="2.1" />
    </svg>
  )
}

export function CloseIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M6 6L18 18M18 6L6 18" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  )
}

export function ResultEmblemSvg({ variant }: { variant: 'win' | 'lose' | 'draw' }) {
  if (variant === 'win') {
    return (
      <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
        <circle cx="18" cy="18" r="16" fill={MANCALA_COLORS.youBadgeBg} stroke={MANCALA_COLORS.youBadgeBorder} strokeWidth="2.2" />
        <path
          d="M11 11H25V16C25 19.9 21.9 23 18 23C14.1 23 11 19.9 11 16V11Z"
          fill={MANCALA_COLORS.cpuPebble}
          stroke={MANCALA_COLORS.inkDeep}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M18 23V27M13.5 27H22.5" stroke={MANCALA_COLORS.inkDeep} strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    )
  }
  if (variant === 'draw') {
    return (
      <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
        <circle cx="18" cy="18" r="16" fill={MANCALA_COLORS.drawBadgeBg} stroke={MANCALA_COLORS.drawBadgeBorder} strokeWidth="2.2" />
        <circle cx="13" cy="18" r="4.5" fill={MANCALA_COLORS.youPebble} stroke={MANCALA_COLORS.inkDeep} strokeWidth="1.8" />
        <circle cx="23" cy="18" r="4.5" fill={MANCALA_COLORS.cpuPebble} stroke={MANCALA_COLORS.inkDeep} strokeWidth="1.8" />
      </svg>
    )
  }
  return (
    <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
      <circle cx="18" cy="18" r="16" fill={MANCALA_COLORS.cpuBadgeBg} stroke={MANCALA_COLORS.cpuBadgeBorder} strokeWidth="2.2" />
      <circle cx="18" cy="18" r="7" fill={MANCALA_COLORS.cpuPebble} stroke={MANCALA_COLORS.inkDeep} strokeWidth="2" />
      <circle cx="18" cy="18" r="2.6" fill={MANCALA_COLORS.inkDeep} />
    </svg>
  )
}

/** Mini SVG diagrams for the single-page Rules Modal (4 classic Kalah rules). */
export function RuleDiagramSvg({ kind }: { kind: 'sow' | 'extra' | 'capture' | 'sweep' }) {
  if (kind === 'sow') {
    return (
      <svg width="44" height="32" viewBox="0 0 44 32" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="1.5" y="1.5" width="41" height="29" rx="7" fill={MANCALA_COLORS.woodDeckTop} stroke={MANCALA_COLORS.woodBorder} strokeWidth="1.5" />
        <circle cx="11" cy="21" r="4" fill={MANCALA_COLORS.pitWell} stroke={MANCALA_COLORS.youRing} strokeWidth="1.4" />
        <circle cx="22" cy="21" r="4" fill={MANCALA_COLORS.pitWell} stroke={MANCALA_COLORS.youRing} strokeWidth="1.4" />
        <circle cx="33" cy="16" r="4.5" fill={MANCALA_COLORS.storeWell} stroke={MANCALA_COLORS.youRing} strokeWidth="1.5" />
        <path d="M11 13C15 7 25 7 30 11" stroke={MANCALA_COLORS.previewRing} strokeWidth="1.8" strokeLinecap="round" />
        <path d="M27.5 11.5L31 11.5L30 8" stroke={MANCALA_COLORS.previewRing} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (kind === 'extra') {
    return (
      <svg width="44" height="32" viewBox="0 0 44 32" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="1.5" y="1.5" width="41" height="29" rx="7" fill={MANCALA_COLORS.woodDeckTop} stroke={MANCALA_COLORS.woodBorder} strokeWidth="1.5" />
        <rect x="28" y="5" width="11" height="22" rx="5" fill={MANCALA_COLORS.storeWell} stroke={MANCALA_COLORS.captureRing} strokeWidth="1.8" />
        <circle cx="33.5" cy="16" r="3" fill={MANCALA_COLORS.youPebble} />
        <path d="M8 16H24M21 12.5L24.5 16L21 19.5" stroke={MANCALA_COLORS.captureRing} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (kind === 'capture') {
    return (
      <svg width="44" height="32" viewBox="0 0 44 32" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="1.5" y="1.5" width="41" height="29" rx="7" fill={MANCALA_COLORS.woodDeckTop} stroke={MANCALA_COLORS.woodBorder} strokeWidth="1.5" />
        <circle cx="15" cy="10" r="4.5" fill={MANCALA_COLORS.pitWell} stroke={MANCALA_COLORS.cpuRing} strokeWidth="1.5" />
        <circle cx="15" cy="10" r="2" fill={MANCALA_COLORS.cpuPebble} />
        <circle cx="15" cy="22" r="4.5" fill={MANCALA_COLORS.pitWell} stroke={MANCALA_COLORS.captureRing} strokeWidth="1.6" />
        <path d="M21 10L31 15M21 22L31 17" stroke={MANCALA_COLORS.captureRing} strokeWidth="1.7" strokeLinecap="round" />
        <rect x="32" y="6" width="8" height="20" rx="4" fill={MANCALA_COLORS.storeWell} stroke={MANCALA_COLORS.youRing} strokeWidth="1.5" />
      </svg>
    )
  }
  return (
    <svg width="44" height="32" viewBox="0 0 44 32" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="1.5" y="1.5" width="41" height="29" rx="7" fill={MANCALA_COLORS.woodDeckTop} stroke={MANCALA_COLORS.woodBorder} strokeWidth="1.5" />
      <circle cx="11" cy="21" r="3.5" fill={MANCALA_COLORS.pitWell} stroke={MANCALA_COLORS.emptyRim} strokeWidth="1.3" strokeDasharray="2 1.5" />
      <circle cx="20" cy="21" r="3.5" fill={MANCALA_COLORS.pitWell} stroke={MANCALA_COLORS.emptyRim} strokeWidth="1.3" strokeDasharray="2 1.5" />
      <circle cx="29" cy="21" r="3.5" fill={MANCALA_COLORS.pitWell} stroke={MANCALA_COLORS.emptyRim} strokeWidth="1.3" strokeDasharray="2 1.5" />
      <path d="M12 10H32M29 7L32.5 10L29 13" stroke={MANCALA_COLORS.cpuRing} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// ── Accessibility & Focus Trap Helpers ───────────────────────────────────────

const FOCUSABLE_SELECTOR =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

/** Returns genuinely visible, focusable elements inside `boundary` (skips hidden ancestors). */
export function getVisibleFocusables(boundary: HTMLElement): HTMLElement[] {
  const nodes = Array.from(boundary.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
  const boundaryHasRect = typeof boundary.getClientRects === 'function' && boundary.getClientRects().length > 0
  return nodes.filter((el) => {
    if (el.closest('[hidden], [aria-hidden="true"]')) return false
    let cur: HTMLElement | null = el
    while (cur) {
      const style = window.getComputedStyle(cur)
      if (style.display === 'none' || style.visibility === 'hidden') return false
      if (cur === boundary) break
      cur = cur.parentElement
    }
    if (boundaryHasRect && typeof el.getClientRects === 'function') {
      return el.getClientRects().length > 0
    }
    return true
  })
}

/** Unique, descriptive accessible label for every one of the 12 small pits. */
export function formatPitAriaLabel(opts: {
  ownerName: string
  pitNumber: number
  count: number
  canPick: boolean
  preview: MovePreview | null
}): string {
  const { ownerName, pitNumber, count, canPick, preview } = opts
  const stones = count === 1 ? '1 stone' : `${count} stones`
  const base = `${ownerName} pit ${pitNumber}, ${stones}`
  if (!canPick) {
    return count === 0 ? `${base} — empty` : base
  }
  if (preview?.extraTurn) {
    return `${base} — ends in your store for extra turn`
  }
  if (preview?.capture) {
    return `${base} — captures ${preview.capture.gained} stones`
  }
  return `${base} — press to sow`
}
