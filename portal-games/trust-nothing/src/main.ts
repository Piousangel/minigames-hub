import { SoundEngine } from './audio'
import { loadProgressSafe, renderDeathCardPngDataUrl, saveProgressSafe } from './card'
import { createStageState, FIXED_DT, resetCurrentStage, stepGame } from './engine'
import { COPY, formatDeathLog, formatViralCardText } from './i18n'
import { renderGame } from './renderer'
import { STAGES, WORLD_H, WORLD_W } from './stages'
import type { GameState, InputState, Lang } from './types'

interface AppController {
  getState: () => GameState
  jumpToStage: (stageNumber: number) => void
  setLang: (lang: Lang) => void
  openCardModal: () => void
  generateCardPng: () => string
}

declare global {
  interface Window {
    __TRUST_NOTHING__?: AppController
  }
}

function detectInitialLang(): Lang {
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
  let state: GameState = createStageState(initialStageIdx, progress)
  let unlockAll = false
  let reducedMotion = false

  try {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    reducedMotion = mq.matches
    mq.addEventListener?.('change', (e) => {
      reducedMotion = e.matches
    })
  } catch {
    // ignore
  }

  root.innerHTML = `
    <div class="tn-shell">
      <header class="tn-topbar">
        <div class="tn-brand">
          <span class="tn-logo" aria-hidden="true">▪</span>
          <span class="tn-title" data-el="title"></span>
          <span class="tn-pill" data-el="stage-pill"></span>
          <span class="tn-pill tn-pill-deaths" data-el="deaths-pill"></span>
        </div>
        <div class="tn-actions">
          <button type="button" class="tn-btn" data-action="lang">KO</button>
          <button type="button" class="tn-btn" data-action="mute"></button>
          <button type="button" class="tn-btn" data-action="stages"></button>
          <button type="button" class="tn-btn tn-btn-accent" data-action="card"></button>
          <button type="button" class="tn-btn" data-action="restart"></button>
        </div>
      </header>

      <div class="tn-death-ticker" data-el="death-ticker" aria-live="polite"></div>

      <main class="tn-stage-wrap">
        <div class="tn-canvas-frame">
          <canvas data-el="canvas" width="${WORLD_W}" height="${WORLD_H}"></canvas>
        </div>
      </main>

      <footer class="tn-controls-bar">
        <div class="tn-kbd-hint" data-el="kbd-hint"></div>
        <div class="tn-touch-pad" aria-label="Touch Controls">
          <div class="tn-touch-left-group">
            <button type="button" class="tn-touch-btn" data-touch="left" aria-label="Move Left">◀</button>
            <button type="button" class="tn-touch-btn" data-touch="right" aria-label="Move Right">▶</button>
          </div>
          <button type="button" class="tn-touch-btn tn-touch-jump" data-touch="jump" aria-label="Jump">▲</button>
        </div>
      </footer>

      <div class="tn-modal hidden" data-el="stages-modal" role="dialog" aria-modal="true">
        <div class="tn-modal-box">
          <div class="tn-modal-head">
            <h2 data-el="stages-title"></h2>
            <div class="tn-modal-head-actions">
              <button type="button" class="tn-btn" data-action="unlock-all"></button>
              <button type="button" class="tn-btn" data-action="close-modals"></button>
            </div>
          </div>
          <div class="tn-stage-grid" data-el="stage-grid"></div>
        </div>
      </div>

      <div class="tn-modal hidden" data-el="card-modal" role="dialog" aria-modal="true">
        <div class="tn-modal-box tn-card-box">
          <div class="tn-modal-head">
            <h2 data-el="card-title"></h2>
            <button type="button" class="tn-btn" data-action="close-modals"></button>
          </div>
          <p class="tn-victory-banner hidden" data-el="victory-banner"></p>
          <pre class="tn-card-preview-text" data-el="card-text"></pre>
          <div class="tn-card-actions">
            <button type="button" class="tn-btn tn-btn-accent" data-action="copy-card"></button>
            <button type="button" class="tn-btn" data-action="download-card"></button>
            <button type="button" class="tn-btn hidden" data-action="play-again"></button>
          </div>
          <div class="tn-toast" data-el="toast"></div>
        </div>
      </div>
    </div>
  `

  const canvas = root.querySelector<HTMLCanvasElement>('[data-el="canvas"]')!
  const ctx = canvas.getContext('2d')!
  const titleEl = root.querySelector<HTMLElement>('[data-el="title"]')!
  const stagePill = root.querySelector<HTMLElement>('[data-el="stage-pill"]')!
  const deathsPill = root.querySelector<HTMLElement>('[data-el="deaths-pill"]')!
  const deathTicker = root.querySelector<HTMLElement>('[data-el="death-ticker"]')!
  const kbdHint = root.querySelector<HTMLElement>('[data-el="kbd-hint"]')!
  const stagesModal = root.querySelector<HTMLElement>('[data-el="stages-modal"]')!
  const stagesTitle = root.querySelector<HTMLElement>('[data-el="stages-title"]')!
  const stageGrid = root.querySelector<HTMLElement>('[data-el="stage-grid"]')!
  const cardModal = root.querySelector<HTMLElement>('[data-el="card-modal"]')!
  const cardTitle = root.querySelector<HTMLElement>('[data-el="card-title"]')!
  const cardText = root.querySelector<HTMLElement>('[data-el="card-text"]')!
  const victoryBanner = root.querySelector<HTMLElement>('[data-el="victory-banner"]')!
  const toastEl = root.querySelector<HTMLElement>('[data-el="toast"]')!

  const langBtn = root.querySelector<HTMLButtonElement>('[data-action="lang"]')!
  const muteBtn = root.querySelector<HTMLButtonElement>('[data-action="mute"]')!
  const stagesBtn = root.querySelector<HTMLButtonElement>('[data-action="stages"]')!
  const cardBtn = root.querySelector<HTMLButtonElement>('[data-action="card"]')!
  const restartBtn = root.querySelector<HTMLButtonElement>('[data-action="restart"]')!
  const unlockAllBtn = root.querySelector<HTMLButtonElement>('[data-action="unlock-all"]')!
  const copyCardBtn = root.querySelector<HTMLButtonElement>('[data-action="copy-card"]')!
  const downloadCardBtn = root.querySelector<HTMLButtonElement>('[data-action="download-card"]')!
  const playAgainBtn = root.querySelector<HTMLButtonElement>('[data-action="play-again"]')!
  const closeBtns = root.querySelectorAll<HTMLButtonElement>('[data-action="close-modals"]')
  const touchPad = root.querySelector<HTMLElement>('.tn-touch-pad')!
  const touchLeftBtn = root.querySelector<HTMLButtonElement>('[data-touch="left"]')!
  const touchRightBtn = root.querySelector<HTMLButtonElement>('[data-touch="right"]')!
  const touchJumpBtn = root.querySelector<HTMLButtonElement>('[data-touch="jump"]')!

  // Input state
  const keys = { left: false, right: false, jump: false }
  const touch = { left: false, right: false, jump: false }
  let queuedJumpPress = false
  let victoryModalShown = false

  function clearInputs(): void {
    keys.left = false
    keys.right = false
    keys.jump = false
    touch.left = false
    touch.right = false
    touch.jump = false
    queuedJumpPress = false
    touchLeftBtn.classList.remove('pressed')
    touchRightBtn.classList.remove('pressed')
    touchJumpBtn.classList.remove('pressed')
  }

  function isCompactViewport(): boolean {
    try {
      return window.matchMedia('(max-width: 820px), (pointer: coarse)').matches
    } catch {
      return false
    }
  }

  function syncHud(): void {
    const c = COPY[lang]
    titleEl.textContent = c.gameTitle
    stagePill.textContent = `${c.stageLabel} ${state.stage.id}/${STAGES.length}`
    deathsPill.textContent = `💀 ${state.progress.totalDeaths}`
    langBtn.textContent = lang === 'en' ? 'KO' : 'EN'
    muteBtn.textContent = sound.muted ? c.unmuteBtn : c.muteBtn
    stagesBtn.textContent = c.stagesBtn
    cardBtn.textContent = c.cardBtn
    restartBtn.textContent = isCompactViewport() ? c.restartBtnMobile : c.restartBtn
    kbdHint.textContent = c.controlsHint
    touchPad.setAttribute('aria-label', c.touchControlsAria)
    touchLeftBtn.setAttribute('aria-label', c.touchLeftAria)
    touchRightBtn.setAttribute('aria-label', c.touchRightAria)
    touchJumpBtn.setAttribute('aria-label', c.touchJumpAria)
    stagesTitle.textContent = c.stageSelectTitle
    unlockAllBtn.textContent = c.unlockAllBtn
    copyCardBtn.textContent = c.copyCardBtn
    downloadCardBtn.textContent = c.downloadCardBtn
    playAgainBtn.textContent = c.playAgainBtn
    closeBtns.forEach((b) => {
      b.textContent = c.closeBtn
    })

    if (state.lastDeath) {
      deathTicker.textContent = formatDeathLog(
        lang,
        state.lastDeath.stageId,
        state.lastDeath.reasonKey,
        state.lastDeath.deathsTotal,
      )
      deathTicker.classList.add('has-death')
    } else {
      deathTicker.textContent = c.subtitle
      deathTicker.classList.remove('has-death')
    }
  }

  function renderStageGrid(): void {
    const c = COPY[lang]
    const maxUnlocked = Math.max(
      1,
      ...state.progress.clearedStages.map((n) => Math.min(STAGES.length, n + 1)),
      state.stage.id,
    )
    stageGrid.innerHTML = STAGES.map((st, idx) => {
      const cleared = state.progress.clearedStages.includes(st.id)
      const locked = !unlockAll && st.id > maxUnlocked
      const active = idx === state.stageIndex
      const meta = c.stages[st.id]
      return `<button type="button" class="tn-stage-cell ${cleared ? 'cleared' : ''} ${active ? 'active' : ''}" data-stage-idx="${idx}" ${locked ? 'disabled' : ''}>
        <span class="tn-stage-num">${st.id}</span>
        <span class="tn-stage-name">${meta?.title ?? st.slug}</span>
      </button>`
    }).join('')
  }

  function openCardModal(isVictory = false): void {
    const c = COPY[lang]
    cardTitle.textContent = isVictory ? c.victoryTitle : c.cardHeadline
    if (isVictory) {
      victoryBanner.textContent = c.victorySub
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
    )
    toastEl.textContent = ''
    stagesModal.classList.add('hidden')
    cardModal.classList.remove('hidden')
  }

  function closeModals(): void {
    stagesModal.classList.add('hidden')
    cardModal.classList.add('hidden')
  }

  // Button listeners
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
    sound.muted = !sound.muted
    if (!sound.muted) sound.unlock()
    syncHud()
  })

  stagesBtn.addEventListener('click', () => {
    renderStageGrid()
    cardModal.classList.add('hidden')
    stagesModal.classList.remove('hidden')
  })

  cardBtn.addEventListener('click', () => {
    openCardModal(state.status === 'victory')
  })

  restartBtn.addEventListener('click', () => {
    sound.unlock()
    state = resetCurrentStage(state)
    syncHud()
  })

  unlockAllBtn.addEventListener('click', () => {
    unlockAll = true
    renderStageGrid()
  })

  closeBtns.forEach((b) => b.addEventListener('click', closeModals))

  stageGrid.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-stage-idx]')
    if (!btn || btn.disabled) return
    const idx = Number(btn.dataset.stageIdx)
    if (!Number.isNaN(idx)) {
      state = createStageState(idx, state.progress, state.lastDeath, state.elapsedRunMs)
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
      // Fallback for restricted iframe/headless clipboard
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
    const dataUrl = renderDeathCardPngDataUrl(lang, state.progress)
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
    state = createStageState(0, state.progress, state.lastDeath, 0)
    closeModals()
    syncHud()
  })

  // Keyboard controls
  window.addEventListener('keydown', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      sound.unlock()
      keys.left = true
      e.preventDefault()
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      sound.unlock()
      keys.right = true
      e.preventDefault()
    } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      sound.unlock()
      if (!keys.jump) queuedJumpPress = true
      keys.jump = true
      e.preventDefault()
    } else if (e.code === 'KeyR') {
      const modalOpen =
        !stagesModal.classList.contains('hidden') || !cardModal.classList.contains('hidden')
      if (!modalOpen) {
        sound.unlock()
        state = resetCurrentStage(state)
        syncHud()
        e.preventDefault()
      }
    } else if (e.code === 'Escape') {
      closeModals()
    }
  })

  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') keys.jump = false
  })

  window.addEventListener('blur', clearInputs)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInputs()
  })

  // Multi-touch / Pointer mobile controls
  const bindTouch = (selector: string, field: keyof typeof touch): void => {
    const btn = root.querySelector<HTMLButtonElement>(selector)
    if (!btn) return
    const down = (ev: Event) => {
      ev.preventDefault()
      sound.unlock()
      if (field === 'jump' && !touch.jump) queuedJumpPress = true
      touch[field] = true
      btn.classList.add('pressed')
    }
    const up = (ev: Event) => {
      ev.preventDefault()
      touch[field] = false
      btn.classList.remove('pressed')
    }
    btn.addEventListener('pointerdown', down)
    btn.addEventListener('pointerup', up)
    btn.addEventListener('pointercancel', up)
    btn.addEventListener('pointerleave', up)
  }
  bindTouch('[data-touch="left"]', 'left')
  bindTouch('[data-touch="right"]', 'right')
  bindTouch('[data-touch="jump"]', 'jump')

  // Expose lightweight controller for automated testing
  window.__TRUST_NOTHING__ = {
    getState: () => state,
    jumpToStage: (stageNumber: number) => {
      const idx = Math.max(0, Math.min(STAGES.length - 1, stageNumber - 1))
      state = createStageState(idx, state.progress, state.lastDeath, state.elapsedRunMs)
      victoryModalShown = false
      syncHud()
    },
    setLang: (next: Lang) => {
      lang = next
      saveLangSafe(lang)
      syncHud()
    },
    openCardModal: () => openCardModal(state.status === 'victory'),
    generateCardPng: () => renderDeathCardPngDataUrl(lang, state.progress),
  }

  syncHud()

  // Fixed-timestep 60Hz game loop
  let lastTime = performance.now()
  let accumulator = 0
  let prevDeaths = state.progress.totalDeaths
  let prevStageId = state.stage.id
  let prevClearedCount = state.progress.clearedStages.length

  function frame(now: number): void {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000))
    lastTime = now

    const modalOpen =
      !stagesModal.classList.contains('hidden') || !cardModal.classList.contains('hidden')

    if (!modalOpen) {
      accumulator += dt
      while (accumulator >= FIXED_DT) {
        const input: InputState = {
          left: keys.left || touch.left,
          right: keys.right || touch.right,
          jump: keys.jump || touch.jump,
          jumpPressed: queuedJumpPress,
        }
        queuedJumpPress = false
        state = stepGame(state, input, FIXED_DT)
        for (const sfx of state.pendingSounds) {
          sound.play(sfx)
        }
        accumulator -= FIXED_DT
      }
    }

    if (
      state.progress.totalDeaths !== prevDeaths ||
      state.stage.id !== prevStageId ||
      state.progress.clearedStages.length !== prevClearedCount
    ) {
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

    renderGame(ctx, state, lang, reducedMotion)
    requestAnimationFrame(frame)
  }

  requestAnimationFrame(frame)
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot)
} else {
  boot()
}
