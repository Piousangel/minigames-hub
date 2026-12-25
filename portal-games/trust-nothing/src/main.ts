import { SoundEngine } from './audio'
import { loadProgressSafe, renderDeathCardPngDataUrl, saveProgressSafe } from './card'
import { createStageState, FIXED_DT, resetCurrentStage, stepGame } from './engine'
import {
  computeRankGrade,
  COPY,
  formatDurationMs,
  formatSecondsShort,
  formatViralCardText,
} from './i18n'
import { createCameraState, renderGame } from './renderer'
import { STAGES } from './stages'
import type { ChallengeMode, GameState, InputState, Lang } from './types'

interface AppController {
  getState: () => GameState
  getActiveTouch: () => { left: boolean; right: boolean; jump: boolean }
  jumpToStage: (stageNumber: number) => void
  setLang: (lang: Lang) => void
  setMode: (mode: ChallengeMode) => void
  startGame: () => void
  showTitle: () => void
  openCardModal: () => void
  openStagesModal: () => void
  generateCardPng: () => string
}

declare global {
  interface Window {
    __TRUST_NOTHING__?: AppController
  }
}

const ICONS = {
  flag: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true">
    <path d="M5 3.5v17" stroke="#24130C" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M6.5 4.5h12l-2.6 4.5 2.6 4.5h-12V4.5Z" fill="#D93221" stroke="#24130C" stroke-width="2.2" stroke-linejoin="round"/>
  </svg>`,
  skull: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
    <path d="M12 2.8C7.4 2.8 3.8 6.1 3.8 10.2c0 2.4 1.25 4.5 3.2 5.8v2.8a1.6 1.6 0 0 0 1.6 1.6h6.8a1.6 1.6 0 0 0 1.6-1.6V16c1.95-1.3 3.2-3.4 3.2-5.8 0-4.1-3.6-7.4-8.2-7.4Z" fill="currentColor" stroke="#24130C" stroke-width="2.1" stroke-linejoin="round"/>
    <circle cx="9" cy="10.8" r="1.9" fill="#24130C"/>
    <circle cx="15" cy="10.8" r="1.9" fill="#24130C"/>
    <path d="M9.8 17v3M12 17v3M14.2 17v3" stroke="#24130C" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,
  clock: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" stroke="#24130C" stroke-width="2.4" fill="#FFF9EC"/>
    <path d="M12 7.5v4.8l3.2 2" stroke="#D93221" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  skullMini: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" aria-hidden="true">
    <path d="M12 3C7.6 3 4 6.2 4 10.2c0 2.4 1.2 4.5 3.2 5.8v2.8c0 .9.7 1.6 1.6 1.6h6.4c.9 0 1.6-.7 1.6-1.6V16c2-1.3 3.2-3.4 3.2-5.8C20 6.2 16.4 3 12 3Z" fill="currentColor"/>
    <circle cx="9.2" cy="10.8" r="1.8" fill="#FFF9EC"/>
    <circle cx="14.8" cy="10.8" r="1.8" fill="#FFF9EC"/>
  </svg>`,
  lock: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true">
    <path d="M7.5 10.5V7.8a4.5 4.5 0 1 1 9 0v2.7" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/>
    <circle cx="12" cy="15.5" r="1.6" fill="#E6D2B5"/>
  </svg>`,
  check: `<svg viewBox="0 0 16 16" width="10" height="10" fill="none" aria-hidden="true">
    <path d="M3 8.5 6.4 12 13 4.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  soundOn: `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true">
    <path d="M4 9.2h4.2L13.8 4.6v14.8l-5.6-4.6H4a1.2 1.2 0 0 1-1.2-1.2v-3.2A1.2 1.2 0 0 1 4 9.2Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M16.8 8.4a5 5 0 0 1 0 7.2M19.4 5.8a8.6 8.6 0 0 1 0 12.4" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`,
  soundOff: `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true">
    <path d="M4 9.2h4.2L13.8 4.6v14.8l-5.6-4.6H4a1.2 1.2 0 0 1-1.2-1.2v-3.2A1.2 1.2 0 0 1 4 9.2Z" fill="currentColor" opacity="0.55"/>
    <path d="m16.2 8.8 5.4 6.4m0-6.4-5.4 6.4" stroke="#D93221" stroke-width="2.9" stroke-linecap="round"/>
  </svg>`,
  map: `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true">
    <rect x="3" y="3.5" width="7.5" height="7.5" rx="2" fill="currentColor"/>
    <rect x="13.5" y="3.5" width="7.5" height="7.5" rx="2" fill="currentColor"/>
    <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" fill="currentColor"/>
    <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" fill="#D93221" stroke="currentColor" stroke-width="1.6"/>
  </svg>`,
  card: `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true">
    <rect x="4.5" y="2.8" width="15" height="18.4" rx="2.8" fill="#FFF9EC" stroke="currentColor" stroke-width="2.5"/>
    <path d="M8.2 8h7.6M8.2 12h7.6M8.2 16h4.8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`,
  retry: `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true">
    <path d="M19.8 12a7.8 7.8 0 1 1-2.3-5.5L20.2 9.2" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M20.2 4v5.5h-5.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,
  left: `<svg viewBox="0 0 24 24" width="32" height="32" fill="none" aria-hidden="true">
    <path d="M16 4.5 7 12l9 7.5V4.5Z" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
  </svg>`,
  right: `<svg viewBox="0 0 24 24" width="32" height="32" fill="none" aria-hidden="true">
    <path d="m8 4.5 9 7.5-9 7.5V4.5Z" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
  </svg>`,
  jump: `<svg viewBox="0 0 24 24" width="42" height="42" fill="none" aria-hidden="true">
    <path d="M4 16.5 12 6l8 10.5H4Z" fill="currentColor" stroke="#24130C" stroke-width="2" stroke-linejoin="round"/>
  </svg>`,
  play: `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" aria-hidden="true">
    <path d="M6.5 4.8v14.4L19.5 12 6.5 4.8Z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
  </svg>`,
}

function detectInitialLang(): Lang {
  try {
    const params = new URLSearchParams(window.location.search)
    const ql = params.get('lang')
    if (ql === 'ko' || ql === 'en') return ql
  } catch {
    // ignore
  }
  try {
    const saved = window.localStorage.getItem('trust_nothing_lang')
    if (saved === 'ko' || saved === 'en') return saved
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('ko')) {
    return 'ko'
  }
  return 'en'
}

function detectSkipTitle(): boolean {
  try {
    const params = new URLSearchParams(window.location.search)
    return params.get('play') === '1'
  } catch {
    return false
  }
}

function saveLangSafe(lang: Lang): void {
  try {
    window.localStorage.setItem('trust_nothing_lang', lang)
  } catch {
    // ignore
  }
}

function boot(): void {
  const root = document.getElementById('app')
  if (!root) return

  let lang: Lang = detectInitialLang()
  const sound = new SoundEngine()
  const progress = loadProgressSafe()
  const initialStageIdx = Math.min(progress.clearedStages.length, STAGES.length - 1)
  let currentMode: ChallengeMode = 'normal'
  let state: GameState = createStageState(initialStageIdx, progress, null, 0, [], [], false, currentMode)
  const camera = createCameraState()
  let titleMode = !detectSkipTitle()
  let unlockAll = false
  let reducedMotion = false

  try {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotion = mq.matches
    sound.reducedMotion = reducedMotion
    mq.addEventListener?.('change', (e) => {
      reducedMotion = e.matches
      sound.reducedMotion = reducedMotion
    })
  } catch {
    // ignore
  }

  root.innerHTML = `
    <div class="tn-viewport">
      <canvas class="tn-canvas" data-el="canvas"></canvas>

      <!-- v4 Cartoon-Ink 3D Physical Game HUD -->
      <div class="tn-hud ${titleMode ? 'tn-title-mode' : ''}" data-el="hud">
        <div class="tn-hud-left ${titleMode ? 'tn-title-hidden' : ''}" data-el="hud-left">
          <div class="tn-hud-pill tn-hud-stage">
            <span class="tn-stage-icon">${ICONS.flag}</span>
            <span data-el="stage-pill"></span>
          </div>
          <div class="tn-hud-pill tn-hud-deaths" data-el="deaths-pill">
            <span class="tn-skull-icon">${ICONS.skull}</span>
            <span data-el="deaths-count">0</span>
          </div>
          <div class="tn-hud-pill tn-hud-timer" data-el="timer-pill">
            <span class="tn-clock-icon">${ICONS.clock}</span>
            <span data-el="timer-text">00:00.00</span>
          </div>
        </div>
        <div class="tn-hud-right">
          <button type="button" class="tn-icon-btn tn-icon-lang" data-action="lang">KO</button>
          <button type="button" class="tn-icon-btn" data-action="mute">${ICONS.soundOn}</button>
          <button type="button" class="tn-icon-btn tn-gameplay-only" data-action="stages">${ICONS.map}</button>
          <button type="button" class="tn-icon-btn tn-icon-gold tn-gameplay-only" data-action="card">${ICONS.card}</button>
          <button type="button" class="tn-icon-btn tn-icon-retry tn-gameplay-only" data-action="restart">${ICONS.retry}</button>
        </div>
      </div>

      <!-- v4 Commercial Indie Live Title Screen Overlay -->
      <div class="tn-title-overlay ${titleMode ? '' : 'hidden'}" data-el="title-overlay">
        <div class="tn-title-stack">
          <div class="tn-title-badge" data-el="title-badge"></div>
          <h1 class="tn-title-logo" aria-label="TRUST NOTHING">
            <span class="tn-title-line tn-title-top">TRUST</span>
            <span class="tn-title-line tn-title-bottom">NOTHING</span>
          </h1>
          <p class="tn-title-sub" data-el="title-sub"></p>

          <div class="tn-mascot-cta">
            <div class="tn-mascot-cube" aria-hidden="true">
              <span class="tn-mascot-sweat"></span>
              <span class="tn-mascot-scarf"></span>
              <div class="tn-mascot-eye"><span class="tn-mascot-pupil"></span></div>
              <div class="tn-mascot-eye"><span class="tn-mascot-pupil"></span></div>
            </div>
            <button type="button" class="tn-play-btn" data-action="play">
              <span class="tn-play-icon">${ICONS.play}</span>
              <span data-el="play-label">PLAY</span>
            </button>
          </div>
          <div class="tn-title-hint" data-el="title-hint"></div>
        </div>
      </div>

      <!-- v4 Mobile 9:16 Authentic Arcade Controls (Container D-pad Thumb Glide + Independent Jump) -->
      <div class="tn-touch-layer ${titleMode ? 'hidden' : ''}" data-el="touch-pad">
        <div class="tn-touch-left-group" data-el="dpad-group">
          <button type="button" class="tn-touch-btn" data-touch="left">${ICONS.left}</button>
          <button type="button" class="tn-touch-btn" data-touch="right">${ICONS.right}</button>
        </div>
        <button type="button" class="tn-touch-btn tn-touch-jump" data-touch="jump">${ICONS.jump}</button>
      </div>

      <!-- v4 Desert Parchment & Stone Tablet 4x5 Stage Map Modal -->
      <div class="tn-modal hidden" data-el="stages-modal" role="dialog" aria-modal="true">
        <div class="tn-modal-box tn-map-box">
          <div class="tn-modal-head">
            <div>
              <h2 data-el="stages-title"></h2>
              <p class="tn-modal-sub" data-el="stages-sub"></p>
            </div>
            <div class="tn-modal-head-actions">
              <button type="button" class="tn-chip-btn tn-chip-gold" data-action="unlock-all"></button>
              <button type="button" class="tn-chip-btn tn-chip-close" data-action="close-modals"></button>
            </div>
          </div>
          <div class="tn-mode-bar">
            <button type="button" class="tn-chip-btn tn-mode-btn" data-action="toggle-mode"></button>
            <span class="tn-best-run-chip" data-el="best-run-chip"></span>
          </div>
          <div class="tn-stage-grid" data-el="stage-grid"></div>
        </div>
      </div>

      <!-- v4 Desert Parchment Viral 9:16 Speedrun Death Card Poster Modal -->
      <div class="tn-modal hidden" data-el="card-modal" role="dialog" aria-modal="true">
        <div class="tn-modal-box tn-card-box">
          <div class="tn-modal-head">
            <h2 data-el="card-title"></h2>
            <button type="button" class="tn-chip-btn tn-chip-close" data-action="close-modals"></button>
          </div>
          <p class="tn-victory-banner hidden" data-el="victory-banner"></p>
          <div class="tn-card-layout">
            <img class="tn-card-poster-img" data-el="card-poster-img" alt="" />
            <div class="tn-card-side">
              <pre class="tn-card-preview-text" data-el="card-text"></pre>
              <div class="tn-card-actions">
                <button type="button" class="tn-chip-btn tn-chip-accent" data-action="copy-card"></button>
                <button type="button" class="tn-chip-btn tn-chip-gold" data-action="download-card"></button>
                <button type="button" class="tn-chip-btn tn-chip-emerald hidden" data-action="play-again"></button>
              </div>
              <div class="tn-toast" data-el="toast"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `

  const canvas = root.querySelector<HTMLCanvasElement>('[data-el="canvas"]')!
  const ctx = canvas.getContext('2d')!
  const hud = root.querySelector<HTMLElement>('[data-el="hud"]')!
  const hudLeft = root.querySelector<HTMLElement>('[data-el="hud-left"]')!
  const stagePill = root.querySelector<HTMLElement>('[data-el="stage-pill"]')!
  const deathsPill = root.querySelector<HTMLElement>('[data-el="deaths-pill"]')!
  const deathsCountEl = root.querySelector<HTMLElement>('[data-el="deaths-count"]')!
  const timerTextEl = root.querySelector<HTMLElement>('[data-el="timer-text"]')!
  const titleOverlay = root.querySelector<HTMLElement>('[data-el="title-overlay"]')!
  const titleBadge = root.querySelector<HTMLElement>('[data-el="title-badge"]')!
  const titleSub = root.querySelector<HTMLElement>('[data-el="title-sub"]')!
  const playLabel = root.querySelector<HTMLElement>('[data-el="play-label"]')!
  const titleHint = root.querySelector<HTMLElement>('[data-el="title-hint"]')!
  const touchPad = root.querySelector<HTMLElement>('[data-el="touch-pad"]')!
  const dpadGroup = root.querySelector<HTMLElement>('[data-el="dpad-group"]')!

  const stagesModal = root.querySelector<HTMLElement>('[data-el="stages-modal"]')!
  const stagesTitle = root.querySelector<HTMLElement>('[data-el="stages-title"]')!
  const stagesSub = root.querySelector<HTMLElement>('[data-el="stages-sub"]')!
  const stageGrid = root.querySelector<HTMLElement>('[data-el="stage-grid"]')!
  const bestRunChip = root.querySelector<HTMLElement>('[data-el="best-run-chip"]')!
  const cardModal = root.querySelector<HTMLElement>('[data-el="card-modal"]')!
  const cardTitle = root.querySelector<HTMLElement>('[data-el="card-title"]')!
  const cardPosterImg = root.querySelector<HTMLImageElement>('[data-el="card-poster-img"]')!
  const cardText = root.querySelector<HTMLElement>('[data-el="card-text"]')!
  const victoryBanner = root.querySelector<HTMLElement>('[data-el="victory-banner"]')!
  const toastEl = root.querySelector<HTMLElement>('[data-el="toast"]')!

  const langBtn = root.querySelector<HTMLButtonElement>('[data-action="lang"]')!
  const muteBtn = root.querySelector<HTMLButtonElement>('[data-action="mute"]')!
  const stagesBtn = root.querySelector<HTMLButtonElement>('[data-action="stages"]')!
  const cardBtn = root.querySelector<HTMLButtonElement>('[data-action="card"]')!
  const restartBtn = root.querySelector<HTMLButtonElement>('[data-action="restart"]')!
  const playBtn = root.querySelector<HTMLButtonElement>('[data-action="play"]')!
  const unlockAllBtn = root.querySelector<HTMLButtonElement>('[data-action="unlock-all"]')!
  const toggleModeBtn = root.querySelector<HTMLButtonElement>('[data-action="toggle-mode"]')!
  const copyCardBtn = root.querySelector<HTMLButtonElement>('[data-action="copy-card"]')!
  const downloadCardBtn = root.querySelector<HTMLButtonElement>('[data-action="download-card"]')!
  const playAgainBtn = root.querySelector<HTMLButtonElement>('[data-action="play-again"]')!
  const closeBtns = root.querySelectorAll<HTMLButtonElement>('[data-action="close-modals"]')
  const touchLeftBtn = root.querySelector<HTMLButtonElement>('[data-touch="left"]')!
  const touchRightBtn = root.querySelector<HTMLButtonElement>('[data-touch="right"]')!
  const touchJumpBtn = root.querySelector<HTMLButtonElement>('[data-touch="jump"]')!

  // Dynamic HiDPI Full-Bleed Canvas Sizing
  const viewport = { viewW: window.innerWidth, viewH: window.innerHeight, dpr: 1 }
  function resizeCanvas(): void {
    const w = Math.max(1, window.innerWidth)
    const h = Math.max(1, window.innerHeight)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    viewport.viewW = w
    viewport.viewH = h
    viewport.dpr = dpr
    const targetW = Math.round(w * dpr)
    const targetH = Math.round(h * dpr)
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }
    syncStagePillText()
  }

  // Input state: keyboard + container-tracked D-pad glide + independent Jump multi-touch
  const keys = { left: false, right: false, jump: false }
  const dpadPointers = new Map<number, 'left' | 'right'>()
  const activeJumpPointers = new Set<number>()
  let queuedJumpPress = false
  let queuedSkipRespawn = false
  let victoryModalShown = false

  function isTouchLeftActive(): boolean {
    for (const dir of dpadPointers.values()) {
      if (dir === 'left') return true
    }
    return false
  }

  function isTouchRightActive(): boolean {
    for (const dir of dpadPointers.values()) {
      if (dir === 'right') return true
    }
    return false
  }

  function syncDpadClasses(): void {
    touchLeftBtn.classList.toggle('pressed', isTouchLeftActive())
    touchRightBtn.classList.toggle('pressed', isTouchRightActive())
  }

  function clearInputs(): void {
    keys.left = false
    keys.right = false
    keys.jump = false
    dpadPointers.clear()
    activeJumpPointers.clear()
    queuedJumpPress = false
    queuedSkipRespawn = false
    touchLeftBtn.classList.remove('pressed')
    touchRightBtn.classList.remove('pressed')
    touchJumpBtn.classList.remove('pressed')
  }

  function startGame(): void {
    if (!titleMode) return
    sound.unlock()
    titleMode = false
    titleOverlay.classList.add('hidden')
    hud.classList.remove('tn-title-mode')
    hudLeft.classList.remove('tn-title-hidden')
    touchPad.classList.remove('hidden')
    camera.initialized = false
  }

  function showTitle(): void {
    clearInputs()
    titleMode = true
    titleOverlay.classList.remove('hidden')
    hud.classList.add('tn-title-mode')
    hudLeft.classList.add('tn-title-hidden')
    touchPad.classList.add('hidden')
  }

  function setMode(nextMode: ChallengeMode): void {
    currentMode = nextMode
    state = createStageState(
      state.stageIndex,
      state.progress,
      state.lastDeath,
      0,
      [],
      [],
      false,
      currentMode,
      0,
      0,
    )
    camera.initialized = false
    victoryModalShown = false
    syncHud()
    if (!stagesModal.classList.contains('hidden')) renderStageGrid()
  }

  function syncStagePillText(): void {
    const c = COPY[lang]
    const prefix = viewport.viewW < 460 ? c.stageShort : c.stageLabel
    const modePrefix = currentMode === 'zero-trust' ? '⚡ ' : ''
    stagePill.textContent = `${modePrefix}${prefix} ${state.stage.id}/${STAGES.length}`
  }

  function syncModeBar(): void {
    const c = COPY[lang]
    const unlocked = state.progress.zeroTrustUnlocked || unlockAll
    toggleModeBtn.disabled = !unlocked
    if (!unlocked) {
      toggleModeBtn.textContent = `🔒 ${c.modeZeroTrustLocked}`
      toggleModeBtn.classList.remove('tn-chip-accent', 'tn-chip-gold')
    } else if (currentMode === 'zero-trust') {
      toggleModeBtn.textContent = `⚡ ${c.modeZeroTrustBtn}`
      toggleModeBtn.classList.add('tn-chip-accent')
      toggleModeBtn.classList.remove('tn-chip-gold')
    } else {
      toggleModeBtn.textContent = `★ ${c.modeNormalBtn}`
      toggleModeBtn.classList.add('tn-chip-gold')
      toggleModeBtn.classList.remove('tn-chip-accent')
    }

    const bestMs =
      currentMode === 'zero-trust'
        ? state.progress.zeroTrustBestRunMs
        : state.progress.bestRunMs
    bestRunChip.textContent =
      bestMs !== null
        ? `${c.bestRunLabel}: ${formatDurationMs(bestMs)}`
        : `${c.bestRunLabel}: --:--.--`
  }

  function syncHud(): void {
    const c = COPY[lang]
    document.documentElement.lang = lang
    syncStagePillText()
    deathsCountEl.textContent = String(state.progress.totalDeaths)
    timerTextEl.textContent = formatDurationMs(state.elapsedRunMs)
    langBtn.textContent = lang === 'en' ? 'KO' : 'EN'
    langBtn.setAttribute('aria-label', c.langAria)
    muteBtn.innerHTML = sound.muted ? ICONS.soundOff : ICONS.soundOn
    muteBtn.classList.toggle('tn-icon-muted', sound.muted)
    muteBtn.setAttribute('aria-label', c.muteAria)
    stagesBtn.setAttribute('aria-label', c.stagesAria)
    cardBtn.setAttribute('aria-label', c.cardAria)
    cardPosterImg.alt = c.cardAria
    restartBtn.setAttribute('aria-label', c.retryAria)

    titleBadge.textContent = c.titleBadge
    titleSub.textContent = c.subtitle
    playLabel.textContent = c.playBtn
    titleHint.textContent = c.titlePressHint

    touchPad.setAttribute('aria-label', c.touchControlsAria)
    touchLeftBtn.setAttribute('aria-label', c.touchLeftAria)
    touchRightBtn.setAttribute('aria-label', c.touchRightAria)
    touchJumpBtn.setAttribute('aria-label', c.touchJumpAria)

    stagesTitle.textContent = c.stageSelectTitle
    stagesSub.textContent = c.stageMapSub
    unlockAllBtn.textContent = c.unlockAllBtn
    copyCardBtn.textContent = c.copyCardBtn
    downloadCardBtn.textContent = c.downloadCardBtn
    playAgainBtn.textContent = c.playAgainBtn
    closeBtns.forEach((b) => {
      b.textContent = c.closeBtn
    })
    syncModeBar()
  }

  function renderStageGrid(): void {
    const c = COPY[lang]
    const maxUnlocked = Math.max(
      1,
      ...state.progress.clearedStages.map((n) => Math.min(STAGES.length, n + 1)),
      state.stage.id,
    )
    syncModeBar()
    stageGrid.innerHTML = STAGES.map((st, idx) => {
      const cleared = state.progress.clearedStages.includes(st.id)
      const locked = !unlockAll && st.id > maxUnlocked
      const active = idx === state.stageIndex
      const deaths = state.progress.deathsByStage[st.id] ?? 0
      const bestMs = state.progress.bestTimeByStage[st.id]
      const medal = state.progress.medalByStage[st.id] ?? (cleared ? 'bronze' : 'none')
      const meta = c.stages[st.id]
      const stampHtml =
        medal === 'gold'
          ? `<span class="tn-gold-stamp tn-stamp-crown">👑 ${c.goldMedalLabel}</span>`
          : medal === 'silver'
            ? `<span class="tn-gold-stamp tn-stamp-silver">★ ${c.silverMedalLabel}</span>`
            : cleared
              ? `<span class="tn-gold-stamp">${ICONS.check} ${c.clearedStamp}</span>`
              : ''
      return `<button type="button" class="tn-stage-cell ${cleared ? 'cleared' : ''} ${medal === 'gold' ? 'medal-gold' : ''} ${active ? 'active' : ''}" data-stage-idx="${idx}" ${locked ? 'disabled' : ''}>
        <div class="tn-stage-cell-top">
          <span class="tn-stage-num">1-${st.id}</span>
          ${stampHtml}
        </div>
        <span class="tn-stage-name">${meta?.title ?? st.slug}</span>
        <span class="tn-stage-footer">
          ${
            deaths > 0
              ? `<span class="tn-stage-death-chip">${ICONS.skullMini} ${deaths}</span>`
              : locked
                ? `<span class="tn-stage-lock-icon">${ICONS.lock}</span>`
                : '<span class="tn-stage-ready-dot"></span>'
          }
          ${bestMs !== undefined ? `<span class="tn-stage-time-chip">${formatSecondsShort(bestMs)}</span>` : ''}
        </span>
      </button>`
    }).join('')
  }

  function openStagesModal(): void {
    clearInputs()
    renderStageGrid()
    cardModal.classList.add('hidden')
    stagesModal.classList.remove('hidden')
  }

  function openCardModal(isVictory = false): void {
    clearInputs()
    const c = COPY[lang]
    const displayRunMs = state.elapsedRunMs > 0 ? state.elapsedRunMs : (state.progress.bestRunMs ?? 0)
    const rank = computeRankGrade(state.progress, displayRunMs)
    cardTitle.textContent = isVictory ? c.victoryTitle : c.cardHeadline
    if (isVictory) {
      victoryBanner.textContent = `${c.victorySub} (${c.rankLabel} ${rank} · ${formatDurationMs(displayRunMs)})`
      victoryBanner.classList.remove('hidden')
      playAgainBtn.classList.remove('hidden')
    } else {
      victoryBanner.classList.add('hidden')
      playAgainBtn.classList.add('hidden')
    }
    cardText.textContent = formatViralCardText(
      lang,
      state.progress.clearedStages.length,
      STAGES.length,
      state.progress.totalDeaths,
      state.progress.deathsByStage,
      displayRunMs,
      rank,
      currentMode,
    )
    const posterUrl = renderDeathCardPngDataUrl(lang, state.progress, displayRunMs, currentMode)
    if (posterUrl) {
      cardPosterImg.src = posterUrl
    }
    toastEl.textContent = ''
    stagesModal.classList.add('hidden')
    cardModal.classList.remove('hidden')
  }

  function closeModals(): void {
    stagesModal.classList.add('hidden')
    cardModal.classList.add('hidden')
  }

  // Button listeners
  playBtn.addEventListener('click', (ev) => {
    ev.stopPropagation()
    startGame()
  })

  titleOverlay.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement
    if (target.closest('button')) return
    startGame()
  })

  langBtn.addEventListener('click', () => {
    lang = lang === 'en' ? 'ko' : 'en'
    saveLangSafe(lang)
    syncHud()
    if (!stagesModal.classList.contains('hidden')) renderStageGrid()
    if (!cardModal.classList.contains('hidden')) {
      openCardModal(state.status === 'victory')
    }
  })

  muteBtn.addEventListener('click', () => {
    sound.setMuted(!sound.muted)
    syncHud()
  })

  stagesBtn.addEventListener('click', openStagesModal)
  cardBtn.addEventListener('click', () => openCardModal(state.status === 'victory'))

  restartBtn.addEventListener('click', () => {
    sound.unlock()
    if (titleMode) startGame()
    state = resetCurrentStage(state)
    camera.initialized = false
    syncHud()
  })

  unlockAllBtn.addEventListener('click', () => {
    unlockAll = true
    state.progress.zeroTrustUnlocked = true
    renderStageGrid()
  })

  toggleModeBtn.addEventListener('click', () => {
    if (!state.progress.zeroTrustUnlocked && !unlockAll) return
    setMode(currentMode === 'normal' ? 'zero-trust' : 'normal')
  })

  closeBtns.forEach((b) => b.addEventListener('click', closeModals))

  stageGrid.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-stage-idx]')
    if (!btn || btn.disabled) return
    const idx = Number(btn.dataset.stageIdx)
    if (!Number.isNaN(idx)) {
      if (titleMode) startGame()
      state = createStageState(
        idx,
        state.progress,
        state.lastDeath,
        state.elapsedRunMs,
        [],
        [],
        false,
        currentMode,
        0,
        state.zeroTrustStreak,
      )
      camera.initialized = false
      victoryModalShown = false
      closeModals()
      syncHud()
    }
  })

  copyCardBtn.addEventListener('click', async () => {
    const text = cardText.textContent ?? ''
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
      } catch {
        // ignore
      }
      document.body.removeChild(ta)
    }
    toastEl.textContent = COPY[lang].copiedToast
  })

  downloadCardBtn.addEventListener('click', () => {
    const displayRunMs = state.elapsedRunMs > 0 ? state.elapsedRunMs : (state.progress.bestRunMs ?? 0)
    const dataUrl = renderDeathCardPngDataUrl(lang, state.progress, displayRunMs, currentMode)
    if (!dataUrl) return
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = `trust-nothing-card-${state.progress.clearedStages.length}of20.png`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  })

  playAgainBtn.addEventListener('click', () => {
    victoryModalShown = false
    if (titleMode) startGame()
    state = createStageState(0, state.progress, state.lastDeath, 0, [], [], false, currentMode, 0, 0)
    camera.initialized = false
    closeModals()
    syncHud()
  })

  // Keyboard controls (with 0ms skip-respawn on fresh directional/jump press!)
  window.addEventListener('keydown', (e) => {
    const modalOpen =
      !stagesModal.classList.contains('hidden') || !cardModal.classList.contains('hidden')

    if (e.code === 'Escape') {
      closeModals()
      return
    }
    if (modalOpen) return

    if (titleMode) {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault()
        startGame()
        return
      }
      if (
        e.code === 'ArrowLeft' ||
        e.code === 'KeyA' ||
        e.code === 'ArrowRight' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowUp' ||
        e.code === 'KeyW'
      ) {
        startGame()
      } else {
        return
      }
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      sound.unlock()
      if (!e.repeat && !keys.left) queuedSkipRespawn = true
      keys.left = true
      e.preventDefault()
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      sound.unlock()
      if (!e.repeat && !keys.right) queuedSkipRespawn = true
      keys.right = true
      e.preventDefault()
    } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      sound.unlock()
      if (!keys.jump) {
        queuedJumpPress = true
        queuedSkipRespawn = true
      }
      keys.jump = true
      e.preventDefault()
    } else if (e.code === 'KeyR') {
      sound.unlock()
      state = resetCurrentStage(state)
      camera.initialized = false
      syncHud()
      e.preventDefault()
    }
  })

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') keys.jump = false
  })

  window.addEventListener('blur', () => {
    clearInputs()
    sound.setPaused(true)
  })
  window.addEventListener('focus', () => {
    sound.setPaused(false)
  })
  window.addEventListener('resize', resizeCanvas)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInputs()
      sound.setPaused(true)
    } else {
      sound.setPaused(false)
    }
  })

  // D-pad container pointer tracking: seamless Left <-> Right thumb slide without lifting!
  function resolveDpadDirection(clientX: number): 'left' | 'right' {
    const leftRect = touchLeftBtn.getBoundingClientRect()
    const rightRect = touchRightBtn.getBoundingClientRect()
    const splitX = (leftRect.right + rightRect.left) / 2
    return clientX < splitX ? 'left' : 'right'
  }

  dpadGroup.addEventListener('pointerdown', (ev: PointerEvent) => {
    ev.preventDefault()
    sound.unlock()
    if (dpadGroup.setPointerCapture) {
      try {
        dpadGroup.setPointerCapture(ev.pointerId)
      } catch {
        // ignore
      }
    }
    const dir = resolveDpadDirection(ev.clientX)
    dpadPointers.set(ev.pointerId, dir)
    queuedSkipRespawn = true
    syncDpadClasses()
  })

  dpadGroup.addEventListener('pointermove', (ev: PointerEvent) => {
    if (!dpadPointers.has(ev.pointerId)) return
    ev.preventDefault()
    const dir = resolveDpadDirection(ev.clientX)
    if (dpadPointers.get(ev.pointerId) !== dir) {
      dpadPointers.set(ev.pointerId, dir)
      syncDpadClasses()
    }
  })

  const releaseDpadPointer = (ev: PointerEvent): void => {
    if (!dpadPointers.has(ev.pointerId)) return
    ev.preventDefault()
    dpadPointers.delete(ev.pointerId)
    syncDpadClasses()
  }
  dpadGroup.addEventListener('pointerup', releaseDpadPointer)
  dpadGroup.addEventListener('pointercancel', releaseDpadPointer)
  dpadGroup.addEventListener('lostpointercapture', releaseDpadPointer)

  // Independent multi-touch Jump button (separate pointerId set!)
  touchJumpBtn.addEventListener('pointerdown', (ev: PointerEvent) => {
    ev.preventDefault()
    sound.unlock()
    if (touchJumpBtn.setPointerCapture) {
      try {
        touchJumpBtn.setPointerCapture(ev.pointerId)
      } catch {
        // ignore
      }
    }
    if (activeJumpPointers.size === 0) {
      queuedJumpPress = true
      queuedSkipRespawn = true
    }
    activeJumpPointers.add(ev.pointerId)
    touchJumpBtn.classList.add('pressed')
  })

  const releaseJumpPointer = (ev: PointerEvent): void => {
    ev.preventDefault()
    activeJumpPointers.delete(ev.pointerId)
    if (activeJumpPointers.size === 0) {
      touchJumpBtn.classList.remove('pressed')
    }
  }
  touchJumpBtn.addEventListener('pointerup', releaseJumpPointer)
  touchJumpBtn.addEventListener('pointercancel', releaseJumpPointer)
  touchJumpBtn.addEventListener('lostpointercapture', releaseJumpPointer)

  // Lightweight controller for automated tests & highlight capture
  window.__TRUST_NOTHING__ = {
    getState: () => state,
    getActiveTouch: () => ({
      left: isTouchLeftActive(),
      right: isTouchRightActive(),
      jump: activeJumpPointers.size > 0,
    }),
    jumpToStage: (stageNumber: number) => {
      if (titleMode) startGame()
      const idx = Math.max(0, Math.min(STAGES.length - 1, stageNumber - 1))
      state = createStageState(
        idx,
        state.progress,
        state.lastDeath,
        state.elapsedRunMs,
        [],
        [],
        false,
        currentMode,
        0,
        state.zeroTrustStreak,
      )
      camera.initialized = false
      victoryModalShown = false
      syncHud()
    },
    setLang: (next: Lang) => {
      lang = next
      saveLangSafe(lang)
      syncHud()
    },
    setMode,
    startGame,
    showTitle,
    openCardModal: () => openCardModal(state.status === 'victory'),
    openStagesModal,
    generateCardPng: () =>
      renderDeathCardPngDataUrl(lang, state.progress, state.elapsedRunMs, currentMode),
  }

  resizeCanvas()
  syncHud()

  // Fixed-timestep 60Hz game loop with 30ms visual hitstop on death
  let lastTime = performance.now()
  let accumulator = 0
  let prevDeaths = state.progress.totalDeaths
  let prevStageId = state.stage.id
  let prevClearedCount = state.progress.clearedStages.length
  let lastTimerText = ''

  function frame(now: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000))
    lastTime = now

    const modalOpen =
      !stagesModal.classList.contains('hidden') || !cardModal.classList.contains('hidden')

    if (!modalOpen && !titleMode) {
      if (!reducedMotion && state.hitstopTimer > 0) {
        state.hitstopTimer = Math.max(0, state.hitstopTimer - dt)
      } else {
        accumulator += dt
        while (accumulator >= FIXED_DT) {
          const input: InputState = {
            left: keys.left || isTouchLeftActive(),
            right: keys.right || isTouchRightActive(),
            jump: keys.jump || activeJumpPointers.size > 0,
            jumpPressed: queuedJumpPress,
            skipRespawn: queuedSkipRespawn,
          }
          queuedJumpPress = false
          queuedSkipRespawn = false
          state = stepGame(state, input, FIXED_DT)
          for (const sfx of state.pendingSounds) {
            sound.play(sfx)
          }
          accumulator -= FIXED_DT
          if (!reducedMotion && state.hitstopTimer > 0) {
            accumulator = 0
            break
          }
        }
      }
    }

    const nextTimerText = formatDurationMs(state.elapsedRunMs)
    if (nextTimerText !== lastTimerText) {
      lastTimerText = nextTimerText
      timerTextEl.textContent = nextTimerText
    }

    if (
      state.progress.totalDeaths !== prevDeaths ||
      state.stage.id !== prevStageId ||
      state.progress.clearedStages.length !== prevClearedCount
    ) {
      if (state.progress.totalDeaths > prevDeaths && !reducedMotion) {
        deathsPill.classList.remove('tn-death-pulse')
        void deathsPill.offsetWidth
        deathsPill.classList.add('tn-death-pulse')
      }
      prevDeaths = state.progress.totalDeaths
      prevStageId = state.stage.id
      prevClearedCount = state.progress.clearedStages.length
      saveProgressSafe(state.progress)
      syncHud()
    }

    if (state.status === 'victory' && !victoryModalShown) {
      victoryModalShown = true
      saveProgressSafe(state.progress)
      openCardModal(true)
    }

    renderGame(ctx, state, {
      lang,
      reducedMotion,
      titleMode,
      camera,
      viewport,
      dt,
    })
    requestAnimationFrame(frame)
  }

  requestAnimationFrame(frame)
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot)
} else {
  boot()
}
