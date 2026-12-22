import { describe, expect, it } from 'vitest'
import {
  BALL_R,
  BASE_BALL_SPEED,
  COURT_DESKTOP_W,
  COURT_H,
  COURT_LINE_INSET_Y,
  COURT_LINE_WIDTH,
  COURT_MOBILE_W,
  COURT_PAD_Y,
  DIFFICULTY_CONFIGS,
  GARDEN_DIFFICULTIES,
  MACHADO_CVD_MATRICES,
  MAX_BALL_SPEED,
  MAX_DT_FRAMES,
  PADDLE_H,
  PADDLE_MARGIN_X,
  PADDLE_MAX_Y,
  PADDLE_MIN_Y,
  PADDLE_W,
  PONG_COLORS,
  SERVE_HOLD_MS,
  SPIN_VISUAL_THRESHOLD,
  WIN_SCORE,
  clampPaddleY,
  computeAiTargetY,
  computeCourtWidth,
  contrastRatio,
  createGardenPong,
  drawGardenPong,
  nextDifficultyTier,
  predictInterceptY,
  resizeGardenPong,
  statusHintCopy,
  stepGardenPong,
  type GardenPongState,
} from './garden'

const CVD_MODES = Object.keys(MACHADO_CVD_MATRICES) as (keyof typeof MACHADO_CVD_MATRICES)[]

function makeActiveState(overrides: Partial<GardenPongState> = {}): GardenPongState {
  return {
    ...createGardenPong(COURT_DESKTOP_W, () => 0.5),
    serveHoldMs: 0,
    ball: { x: COURT_DESKTOP_W / 2, y: COURT_H / 2, vx: -BASE_BALL_SPEED, vy: 0, spin: 0 },
    ...overrides,
  }
}

describe('Garden Table-Tennis Palette — WCAG 2.1 + Machado CVD full matrix', () => {
  it('DOM text, HUD pills, buttons, modals, and court scoreboards pass >= 4.5:1 across Normal + P/D/T', () => {
    const textPairs: [string, string, string][] = [
      ['inkDeep on paperBg', PONG_COLORS.inkDeep, PONG_COLORS.paperBg],
      ['inkSoft on paperBg', PONG_COLORS.inkSoft, PONG_COLORS.paperBg],
      ['inkDeep on pillBg', PONG_COLORS.inkDeep, PONG_COLORS.pillBg],
      ['inkSoft on pillBg', PONG_COLORS.inkSoft, PONG_COLORS.pillBg],
      ['inkDeep on panelBg', PONG_COLORS.inkDeep, PONG_COLORS.panelBg],
      ['inkSoft on panelBg', PONG_COLORS.inkSoft, PONG_COLORS.panelBg],
      ['p1PillInk on p1PillBg', PONG_COLORS.p1PillInk, PONG_COLORS.p1PillBg],
      ['p2PillInk on p2PillBg', PONG_COLORS.p2PillInk, PONG_COLORS.p2PillBg],
      ['btnInk on btnBg', PONG_COLORS.btnInk, PONG_COLORS.btnBg],
      ['btnActiveInk on btnActiveBg', PONG_COLORS.btnActiveInk, PONG_COLORS.btnActiveBg],
      ['btnDisabledInk on btnDisabledBg', PONG_COLORS.btnDisabledInk, PONG_COLORS.btnDisabledBg],
      ['primaryBtnInk on primaryBtnBg', PONG_COLORS.primaryBtnInk, PONG_COLORS.primaryBtnBg],
      ['tealBtnInk on tealBtnBg', PONG_COLORS.tealBtnInk, PONG_COLORS.tealBtnBg],
      ['readyPillInk on readyPillBg', PONG_COLORS.readyPillInk, PONG_COLORS.readyPillBg],
      ['readyPillSubInk on readyPillBg', PONG_COLORS.readyPillSubInk, PONG_COLORS.readyPillBg],
      ['inkDeep on modalBg', PONG_COLORS.inkDeep, PONG_COLORS.modalBg],
      ['inkSoft on modalBg', PONG_COLORS.inkSoft, PONG_COLORS.modalBg],
      ['inkDeep on statBoxBg', PONG_COLORS.inkDeep, PONG_COLORS.statBoxBg],
      ['inkSoft on statBoxBg', PONG_COLORS.inkSoft, PONG_COLORS.statBoxBg],
      ['overlayGoalInk on modalBg', PONG_COLORS.overlayGoalInk, PONG_COLORS.modalBg],
      ['courtRallyInk on courtRallyBg', PONG_COLORS.courtRallyInk, PONG_COLORS.courtRallyBg],
      ['rallyWarmInk on rallyWarmBg', PONG_COLORS.rallyWarmInk, PONG_COLORS.rallyWarmBg],
      ['matchPointInk on matchPointBg', PONG_COLORS.matchPointInk, PONG_COLORS.matchPointBg],
      ['p2PaddleMark on p2PaddleBadgeBg', PONG_COLORS.p2PaddleMark, PONG_COLORS.p2PaddleBadgeBg],
      ['courtScoreInk on courtBgTop', PONG_COLORS.courtScoreInk, PONG_COLORS.courtBgTop],
      ['courtScoreInk on courtBgBot', PONG_COLORS.courtScoreInk, PONG_COLORS.courtBgBot],
      ['courtScoreInk on courtStripe', PONG_COLORS.courtScoreInk, PONG_COLORS.courtStripe],
    ]

    for (const [label, fg, bg] of textPairs) {
      expect(contrastRatio(fg, bg), `${label} normal`).toBeGreaterThanOrEqual(4.5)
      for (const cvd of CVD_MODES) {
        expect(contrastRatio(fg, bg, cvd), `${label} ${cvd}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('Court lines, net, paddles, ball, serve arrow, sparks, borders, and inset dual focus ring pass >= 3.0:1 across Normal + P/D/T', () => {
    const uiPairs: [string, string, string][] = [
      ['boardOuterBorder on paperBg', PONG_COLORS.boardOuterBorder, PONG_COLORS.paperBg],
      ['pillBorder on pillBg', PONG_COLORS.pillBorder, PONG_COLORS.pillBg],
      ['p1PillBorder on p1PillBg', PONG_COLORS.p1PillBorder, PONG_COLORS.p1PillBg],
      ['p2PillBorder on p2PillBg', PONG_COLORS.p2PillBorder, PONG_COLORS.p2PillBg],
      ['focusRing on pillBg', PONG_COLORS.focusRing, PONG_COLORS.pillBg],
      ['focusRing on paperBg', PONG_COLORS.focusRing, PONG_COLORS.paperBg],
      ['p1PaddleMark on p1PaddleFill', PONG_COLORS.p1PaddleMark, PONG_COLORS.p1PaddleFill],
      ['p2PaddleMark on p2PaddleFill', PONG_COLORS.p2PaddleMark, PONG_COLORS.p2PaddleFill],
      ['p2PaddleMark on p2PaddleBadgeBg', PONG_COLORS.p2PaddleMark, PONG_COLORS.p2PaddleBadgeBg],
      ['p2PaddleStripe on p2PaddleFill', PONG_COLORS.p2PaddleStripe, PONG_COLORS.p2PaddleFill],
      ['rallyWarmBorder on rallyWarmBg', PONG_COLORS.rallyWarmBorder, PONG_COLORS.rallyWarmBg],
      ['matchPointBorder on matchPointBg', PONG_COLORS.matchPointBorder, PONG_COLORS.matchPointBg],
      ['ballOutline on ballFill', PONG_COLORS.ballOutline, PONG_COLORS.ballFill],
    ]

    const courtBgs = [
      ['courtBgTop', PONG_COLORS.courtBgTop],
      ['courtBgBot', PONG_COLORS.courtBgBot],
      ['courtStripe', PONG_COLORS.courtStripe],
    ] as const
    const courtElements = [
      ['courtLine', PONG_COLORS.courtLine],
      ['courtNet', PONG_COLORS.courtNet],
      ['courtNetPost', PONG_COLORS.courtNetPost],
      ['p1PaddleFill', PONG_COLORS.p1PaddleFill],
      ['p2PaddleFill', PONG_COLORS.p2PaddleFill],
      ['ballFill', PONG_COLORS.ballFill],
      ['spinAura', PONG_COLORS.spinAura],
      ['matchPointRail', PONG_COLORS.matchPointRail],
      ['serveArrow', PONG_COLORS.serveArrow],
      ['sparkP1', PONG_COLORS.sparkP1],
      ['sparkP2', PONG_COLORS.sparkP2],
      ['sparkWall', PONG_COLORS.sparkWall],
      ['focusRingLight', PONG_COLORS.focusRingLight],
    ] as const

    for (const [bgName, bg] of courtBgs) {
      for (const [fgName, fg] of courtElements) {
        uiPairs.push([`${fgName} on ${bgName}`, fg, bg])
      }
    }

    for (const [label, fg, bg] of uiPairs) {
      expect(contrastRatio(fg, bg), `${label} normal`).toBeGreaterThanOrEqual(3.0)
      for (const cvd of CVD_MODES) {
        expect(contrastRatio(fg, bg, cvd), `${label} ${cvd}`).toBeGreaterThanOrEqual(3.0)
      }
    }
  })
})

describe('Fixed-substep physics — 0 paddle tunneling, spin, rally, serve & scoring', () => {
  it('guarantees 0 tunneling at MAX_BALL_SPEED and dt=2.5 (and dt=5 clamped) on both paddles', () => {
    const leftFront = PADDLE_MARGIN_X + PADDLE_W
    const rightFront = COURT_DESKTOP_W - PADDLE_MARGIN_X - PADDLE_W

    // Before remaster: 11 * 2.5 = 27.5px > 24px paddle zone → tunneled right through!
    for (const dt of [1, 2.5, 5]) {
      const towardLeft = makeActiveState({
        playerY: COURT_H / 2,
        ball: { x: leftFront + BALL_R + 10, y: COURT_H / 2, vx: -MAX_BALL_SPEED, vy: 0, spin: 0 },
      })
      const afterLeft = stepGardenPong(towardLeft, { dt, playerTargetY: COURT_H / 2 })
      expect(afterLeft.events.paddleHit, `left paddle dt=${dt}`).toBe('player')
      expect(afterLeft.ball.vx, `left bounce vx dt=${dt}`).toBeGreaterThan(0)
      expect(afterLeft.cpuScore, `no tunnel score dt=${dt}`).toBe(0)

      const towardRight = makeActiveState({
        cpuY: COURT_H / 2,
        ball: { x: rightFront - BALL_R - 10, y: COURT_H / 2, vx: MAX_BALL_SPEED, vy: 0, spin: 0 },
      })
      const afterRight = stepGardenPong(towardRight, { dt, mode: '2p', p2TargetY: COURT_H / 2 })
      expect(afterRight.events.paddleHit, `right paddle dt=${dt}`).toBe('cpu')
      expect(afterRight.ball.vx, `right bounce vx dt=${dt}`).toBeLessThan(0)
      expect(afterRight.playerScore, `no tunnel score dt=${dt}`).toBe(0)
    }
  })

  it('imparts paddle-velocity English spin that curves the ball in flight', () => {
    const leftFront = PADDLE_MARGIN_X + PADDLE_W
    // Paddle moving fast downward during impact imparts positive spin
    const preHit = makeActiveState({
      playerY: COURT_H / 2 - 20,
      ball: { x: leftFront + BALL_R + 3, y: COURT_H / 2, vx: -BASE_BALL_SPEED, vy: 0, spin: 0 },
    })
    const hit = stepGardenPong(preHit, { dt: 1, playerTargetY: COURT_H / 2 + 40 })
    expect(hit.events.paddleHit).toBe('player')
    expect(hit.ball.spin).toBeGreaterThan(0.5)

    // Subsequent flight frames curve vy in direction of spin (Magnus acceleration)
    const vyAfterHit = hit.ball.vy
    let s = hit
    for (let i = 0; i < 8; i++) {
      s = stepGardenPong(s, { dt: 1, playerTargetY: s.playerY })
    }
    expect(s.ball.vy).toBeGreaterThan(vyAfterHit)
  })

  it('tracks rally acceleration, bestRally, totalHits, and resets rally on score', () => {
    const leftFront = PADDLE_MARGIN_X + PADDLE_W
    const s0 = makeActiveState({
      playerY: COURT_H / 2,
      ball: { x: leftFront + BALL_R + 2, y: COURT_H / 2, vx: -BASE_BALL_SPEED, vy: 0, spin: 0 },
    })
    const s1 = stepGardenPong(s0, { dt: 1, playerTargetY: COURT_H / 2 })
    expect(s1.rally).toBe(1)
    expect(s1.bestRally).toBe(1)
    expect(s1.totalHits).toBe(1)
    expect(Math.hypot(s1.ball.vx, s1.ball.vy)).toBeGreaterThan(BASE_BALL_SPEED)

    // Score resets current rally to 0 while keeping bestRally and totalHits
    const scored = stepGardenPong(
      { ...s1, ball: { x: COURT_DESKTOP_W - 1, y: 80, vx: 10, vy: 0, spin: 0 }, cpuY: COURT_H - 60 },
      { dt: 1, mode: '2p', p2TargetY: COURT_H - 60 },
    )
    expect(scored.events.scored).toBe('player')
    expect(scored.playerScore).toBe(1)
    expect(scored.rally).toBe(0)
    expect(scored.bestRally).toBe(1)
    expect(scored.totalHits).toBe(1)
    expect(scored.serveHoldMs).toBe(SERVE_HOLD_MS)
  })

  it('holds ball at center during serve countdown while allowing free paddle movement', () => {
    const start = createGardenPong(COURT_DESKTOP_W, () => 0.25)
    expect(start.serveHoldMs).toBe(SERVE_HOLD_MS)
    const bx = start.ball.x
    const by = start.ball.y

    const held = stepGardenPong(start, { dt: 1, playerTargetY: 120 })
    expect(held.ball.x).toBe(bx)
    expect(held.ball.y).toBe(by)
    expect(held.playerY).toBeLessThan(COURT_H / 2)
    expect(held.serveHoldMs).toBeLessThan(SERVE_HOLD_MS)

    // Advance until serve launches
    let s = start
    let launched = false
    for (let i = 0; i < 80; i++) {
      s = stepGardenPong(s, { dt: 1, playerTargetY: COURT_H / 2 })
      if (s.events.serveLaunched) {
        launched = true
        break
      }
    }
    expect(launched).toBe(true)
    expect(s.serveHoldMs).toBe(0)
  })

  it('clamps huge dt frames and suppresses particles/trail when reducedMotion is true', () => {
    const base = makeActiveState({
      ball: { x: 250, y: COURT_H / 2, vx: 6, vy: 0, spin: 0 },
    })
    const huge = stepGardenPong(base, { dt: 40, reducedMotion: true })
    const max = stepGardenPong(base, { dt: MAX_DT_FRAMES, reducedMotion: true })
    expect(huge.ball.x).toBeCloseTo(max.ball.x, 5)
    expect(huge.trail).toHaveLength(0)

    const leftFront = PADDLE_MARGIN_X + PADDLE_W
    const hitReduced = stepGardenPong(
      makeActiveState({
        playerY: COURT_H / 2,
        ball: { x: leftFront + BALL_R + 2, y: COURT_H / 2, vx: -BASE_BALL_SPEED, vy: 0, spin: 0 },
      }),
      { dt: 1, playerTargetY: COURT_H / 2, reducedMotion: true },
    )
    expect(hitReduced.sparks).toHaveLength(0)
    expect(hitReduced.rings).toHaveLength(0)
  })

  it('ends match at WIN_SCORE (7) and keeps state immutable after over', () => {
    const matchPoint = makeActiveState({
      playerScore: WIN_SCORE - 1,
      ball: { x: COURT_DESKTOP_W - 1, y: 100, vx: 10, vy: 0, spin: 0 },
      cpuY: COURT_H - 60,
    })
    const won = stepGardenPong(matchPoint, { dt: 1, mode: '2p', p2TargetY: COURT_H - 60 })
    expect(won.over).toBe(true)
    expect(won.winner).toBe('player')
    expect(won.playerScore).toBe(WIN_SCORE)
    expect(won.petals.length).toBeGreaterThan(0)
    expect(stepGardenPong(won, { dt: 1 })).toBe(won)
  })

  it('clamps paddles strictly inside white chalk court inner line (>= 3px clearance) and emits wall sparks + score callouts', () => {
    const topInnerChalk = COURT_LINE_INSET_Y + COURT_LINE_WIDTH / 2
    const botInnerChalk = COURT_H - COURT_LINE_INSET_Y - COURT_LINE_WIDTH / 2
    const paddleTopAtMin = clampPaddleY(-999) - PADDLE_H / 2 - 0.9
    const paddleBotAtMax = clampPaddleY(999) + PADDLE_H / 2 + 0.9
    expect(PADDLE_MIN_Y).toBe(clampPaddleY(-999))
    expect(PADDLE_MAX_Y).toBe(clampPaddleY(999))
    expect(paddleTopAtMin - topInnerChalk).toBeGreaterThanOrEqual(3)
    expect(botInnerChalk - paddleBotAtMax).toBeGreaterThanOrEqual(3)

    // Wall bounce spawns spark particles & ring (suppressed under reducedMotion)
    const wallHitState = makeActiveState({
      ball: { x: 240, y: COURT_PAD_Y + BALL_R + 1, vx: 5, vy: -8, spin: 0.8 },
    })
    const bounced = stepGardenPong(wallHitState, { dt: 1 })
    expect(bounced.events.wallHit).toBe(true)
    expect(bounced.sparks.length).toBeGreaterThan(0)
    expect(bounced.rings.length).toBeGreaterThan(0)
    expect(bounced.trail.at(-1)?.spin).toBeDefined()

    const bouncedReduced = stepGardenPong(wallHitState, { dt: 1, reducedMotion: true })
    expect(bouncedReduced.events.wallHit).toBe(true)
    expect(bouncedReduced.sparks).toHaveLength(0)
    expect(bouncedReduced.rings).toHaveLength(0)

    // Scoring emits endline flash & +1 callout; reducedMotion omits endline flash
    const scoreState = makeActiveState({
      ball: { x: COURT_DESKTOP_W - 1, y: 120, vx: 10, vy: 0, spin: 0 },
      cpuY: COURT_H - 60,
    })
    const scored = stepGardenPong(scoreState, { dt: 1, mode: '2p', p2TargetY: COURT_H - 60 })
    expect(scored.scoreFlash).toEqual({ side: 'player', life: 1 })
    expect(scored.scoreCallout).toEqual({ side: 'player', life: 1 })

    const scoredReduced = stepGardenPong(scoreState, { dt: 1, mode: '2p', p2TargetY: COURT_H - 60, reducedMotion: true })
    expect(scoredReduced.scoreFlash).toBeNull()
    expect(scoredReduced.scoreCallout).toEqual({ side: 'player', life: 1 })

    // Renderer exercises CPU center medallion, spin aura, Match Point rail, and +1 callout cleanly
    const calls: string[] = []
    const mockCtx = {
      createLinearGradient: () => ({ addColorStop: () => {} }),
      fillRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      arcTo: () => {},
      arc: () => {},
      ellipse: () => {},
      closePath: () => {},
      clip: () => {},
      fill: () => {},
      stroke: () => {},
      setLineDash: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      fillText: (text: string) => calls.push(text),
      measureText: (t: string) => ({ width: t.length * 8 }),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      globalAlpha: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    } as unknown as CanvasRenderingContext2D

    drawGardenPong(
      mockCtx,
      {
        ...scored,
        playerScore: WIN_SCORE - 1,
        serveHoldMs: 0,
        ball: { x: 300, y: 200, vx: 8, vy: 2, spin: SPIN_VISUAL_THRESHOLD + 0.5 },
        trail: [
          { x: 280, y: 196, spin: 0.9, speed: 9 },
          { x: 290, y: 198, spin: 0.9, speed: 9 },
        ],
      },
      { reduced: false, readyMode: false, mode: 'cpu' },
    )
    expect(calls).toContain('+1 YOU')
  })
})

describe('3-tier AI (Easy / Normal / Hard Pro predictive), 2P & responsive helpers', () => {
  it('Hard predicts top/bottom wall rebound intercept accurately and moves faster than Normal > Easy', () => {
    expect(GARDEN_DIFFICULTIES).toEqual(['easy', 'normal', 'hard'])
    expect(DIFFICULTY_CONFIGS.hard.speed).toBeGreaterThan(DIFFICULTY_CONFIGS.normal.speed)
    expect(DIFFICULTY_CONFIGS.normal.speed).toBeGreaterThan(DIFFICULTY_CONFIGS.easy.speed)
    expect(DIFFICULTY_CONFIGS.hard.predict).toBe(true)
    expect(DIFFICULTY_CONFIGS.normal.predict).toBe(false)

    // Ball heading up-right near top wall will bounce downward before reaching right paddle
    const bouncingBall = { x: 240, y: COURT_PAD_Y + 35, vx: 8, vy: -7, spin: 0 }
    const rightX = COURT_DESKTOP_W - PADDLE_MARGIN_X - PADDLE_W - BALL_R
    const predictedY = predictInterceptY(bouncingBall, rightX)
    expect(predictedY).toBeGreaterThan(COURT_H / 2)

    const s = makeActiveState({ ball: bouncingBall, cpuY: 120 })
    const easyTarget = computeAiTargetY(s, 'easy')
    const hardTarget = computeAiTargetY(s, 'hard')
    // Easy chases current high y; Hard anticipates downward rebound
    expect(hardTarget).toBeGreaterThan(easyTarget + 80)

    const stepEasy = stepGardenPong(s, { dt: 1, difficulty: 'easy' })
    const stepNormal = stepGardenPong(s, { dt: 1, difficulty: 'normal' })
    const stepHard = stepGardenPong(s, { dt: 1, difficulty: 'hard' })
    expect(stepHard.cpuY - 120).toBeGreaterThan(stepNormal.cpuY - 120)
    expect(Math.abs(stepNormal.cpuY - 120)).toBeGreaterThanOrEqual(0)
    expect(stepEasy.cpuY).toBeLessThan(stepHard.cpuY)
  })

  it('promotion tiers step Easy → Normal → Hard → null', () => {
    expect(nextDifficultyTier('easy')).toBe('normal')
    expect(nextDifficultyTier('normal')).toBe('hard')
    expect(nextDifficultyTier('hard')).toBeNull()
  })

  it('resizeGardenPong scales court cleanly and statusHintCopy keeps desktop keys off mobile', () => {
    expect(computeCourtWidth(640, 400)).toBe(COURT_DESKTOP_W)
    expect(computeCourtWidth(328, 312)).toBe(421)
    expect(computeCourtWidth(312, 312)).toBe(400)
    expect(clampPaddleY(-100)).toBeGreaterThan(COURT_PAD_Y)
    expect(clampPaddleY(999)).toBeLessThan(COURT_H - COURT_PAD_Y)

    const desk = createGardenPong(COURT_DESKTOP_W, () => 0.5)
    const mob = resizeGardenPong(desk, COURT_MOBILE_W)
    expect(mob.fieldW).toBe(COURT_MOBILE_W)
    expect(mob.ball.x).toBeCloseTo(COURT_MOBILE_W / 2, 1)

    for (const phase of ['ready', 'running', 'paused', 'countdown', 'over'] as const) {
      for (const mode of ['cpu', '2p'] as const) {
        const copy = statusHintCopy(phase, mode)
        expect(copy.mobile).not.toMatch(/↑|↓|W \/ S|mouse|press P|Press New Game|First to 7/i)
        expect(copy.desktop).not.toMatch(/Press New Game|First to 7/i)
      }
    }
  })
})
