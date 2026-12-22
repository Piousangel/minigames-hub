import { describe, expect, it } from 'vitest'
import { BALL_R, BALL_SPEED, BRICK_H, FIELD_H, FIELD_W, PADDLE_W, PADDLE_Y, START_LIVES } from './engine'
import {
  ARMOR_BREAK_BONUS,
  ARMOR_CHIP_POINTS,
  BREAKOUT_COLORS,
  BRICK_ROW_PALETTE,
  MAX_BALLS,
  MULTI_OVERFLOW_BONUS,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
  POWERUP_KINDS,
  POWERUP_SPECS,
  SLOW_DURATION_TICKS,
  SLOW_SPEED_FACTOR,
  STAGE_BLUEPRINTS,
  TOUR_STAGE_COUNT,
  WIDE_DURATION_TICKS,
  WIDE_PADDLE_W,
  activePaddleWidth,
  buildStageBricks,
  comboMultiplierFor,
  continueEndlessFromVictory,
  contrast,
  createGardenGame,
  launchGardenBall,
  launchPromptCopy,
  moveGardenPaddleBy,
  moveGardenPaddleTo,
  remainingBricks,
  stageBallSpeed,
  stageBlueprintFor,
  stageClearBonus,
  statusHintCopy,
  stepGarden,
  type GardenBreakoutState,
} from './garden'

describe('Breakout Garden — 스테이지 설계도 & 2-HP 내구도', () => {
  it('최소 5종의 서로 다른 정원 테마 스테이지 설계도를 보유하고 각 스테이지에 2-HP 벽돌이 포함된다', () => {
    expect(STAGE_BLUEPRINTS.length).toBeGreaterThanOrEqual(5)
    expect(TOUR_STAGE_COUNT).toBe(5)

    const patternSignatures = new Set(STAGE_BLUEPRINTS.map((bp) => bp.rows.join('/')))
    expect(patternSignatures.size).toBe(STAGE_BLUEPRINTS.length)

    for (let stage = 1; stage <= TOUR_STAGE_COUNT; stage++) {
      const bricks = buildStageBricks(stage)
      expect(bricks.length, `stage ${stage} brick count`).toBeGreaterThanOrEqual(24)
      const armored = bricks.filter((b) => b.maxHp === 2)
      expect(armored.length, `stage ${stage} 2-HP bricks`).toBeGreaterThanOrEqual(4)
      expect(bricks.every((b) => b.hp === b.maxHp && b.alive)).toBe(true)
    }
  })

  it('Stage 6+ 무한 웨이브는 5종 패턴을 순환하며 볼 속도가 점진 상승하고 상한에 수렴한다', () => {
    expect(stageBlueprintFor(6).id).toBe(1)
    expect(stageBlueprintFor(10).id).toBe(5)
    expect(stageBallSpeed(1, false)).toBeCloseTo(BALL_SPEED, 5)
    expect(stageBallSpeed(5, false)).toBeGreaterThan(stageBallSpeed(1, false))
    expect(stageBallSpeed(8, false)).toBeGreaterThan(stageBallSpeed(5, false))
    // 상한(+45%) 수렴 확인 — 터널링 방지
    expect(stageBallSpeed(20, false)).toBeCloseTo(BALL_SPEED * 1.45, 5)
    // Slow 파워업 적용 시 정확히 감속 계수 반영
    expect(stageBallSpeed(3, true)).toBeCloseTo(stageBallSpeed(3, false) * SLOW_SPEED_FACTOR, 5)
  })

  it('2-HP 벽돌은 1타에 균열(hp=1, alive=true)이 생기고 2타에 파괴(alive=false)된다', () => {
    const base = createGardenGame(1)
    const armoredIdx = base.bricks.findIndex((b) => b.maxHp === 2)
    expect(armoredIdx).toBeGreaterThanOrEqual(0)
    const target = base.bricks[armoredIdx]

    const prepared: GardenBreakoutState = {
      ...base,
      launched: true,
      bricks: base.bricks.map((b, i) => ({ ...b, alive: i === armoredIdx || i === base.bricks.length - 1 })),
      balls: [{ x: target.x + 12, y: target.y + BRICK_H + BALL_R - 1, vx: 0, vy: -4 }],
    }

    const afterHit1 = stepGarden(prepared, { dt: 1, rng: () => 0.99 })
    expect(afterHit1.bricks[armoredIdx].alive).toBe(true)
    expect(afterHit1.bricks[armoredIdx].hp).toBe(1)
    expect(afterHit1.score).toBe(ARMOR_CHIP_POINTS)
    expect(afterHit1.events.brickHits[0]?.crackedOnly).toBe(true)

    const preparedHit2: GardenBreakoutState = {
      ...afterHit1,
      balls: [{ x: target.x + 12, y: target.y + BRICK_H + BALL_R - 1, vx: 0, vy: -4 }],
    }
    const afterHit2 = stepGarden(preparedHit2, { dt: 1, rng: () => 0.99 })
    expect(afterHit2.bricks[armoredIdx].alive).toBe(false)
    expect(afterHit2.events.brickHits[0]?.crackedOnly).toBe(false)
    // 2연속 콤보(×2)로 기본 행 점수 + ARMOR_BREAK_BONUS 반영
    expect(afterHit2.events.brickHits[0]?.multiplier).toBe(2)
    expect(afterHit2.events.brickHits[0]?.points).toBe(((6 - target.row) * 10 + ARMOR_BREAK_BONUS) * 2)
  })
})

describe('Breakout Garden — 콤보 배율·1,680점 천장 해체·스테이지 전환', () => {
  it('연속 타격에 따라 ×1 → ×2 → ×3 → ×4로 상승하고 패들 복귀 시 ×1로 리셋된다', () => {
    expect(comboMultiplierFor(0)).toBe(1)
    expect(comboMultiplierFor(1)).toBe(1)
    expect(comboMultiplierFor(2)).toBe(2)
    expect(comboMultiplierFor(3)).toBe(2)
    expect(comboMultiplierFor(4)).toBe(3)
    expect(comboMultiplierFor(6)).toBe(3)
    expect(comboMultiplierFor(7)).toBe(4)
    expect(comboMultiplierFor(20)).toBe(4)

    const base = createGardenGame(1)
    const fallingToPaddle: GardenBreakoutState = {
      ...base,
      launched: true,
      comboCount: 5,
      maxCombo: 3,
      paddleX: FIELD_W / 2,
      balls: [{ x: FIELD_W / 2, y: PADDLE_Y - BALL_R - 1, vx: 0, vy: 5 }],
    }
    const bounced = stepGarden(fallingToPaddle, { dt: 1, rng: () => 0.99 })
    expect(bounced.events.paddleHit).toBe(true)
    expect(bounced.comboCount).toBe(0)
    expect(bounced.maxCombo).toBe(3)
  })

  it('Stage 1 클리어 시 보너스 점수를 더하고 Stage 2 발사 대기 상태로 자동 전환된다', () => {
    const base = createGardenGame(1)
    const lastIdx = base.bricks.findIndex((b) => b.hp === 1)
    const target = base.bricks[lastIdx]
    const almostCleared: GardenBreakoutState = {
      ...base,
      launched: true,
      score: 1200,
      lives: START_LIVES,
      bricks: base.bricks.map((b, i) => ({ ...b, alive: i === lastIdx })),
      balls: [{ x: target.x + 12, y: target.y + BRICK_H + BALL_R - 1, vx: 0, vy: -4 }],
    }

    const next = stepGarden(almostCleared, { dt: 1, rng: () => 0.99 })
    expect(next.stage).toBe(2)
    expect(next.won).toBe(false)
    expect(next.launched).toBe(false)
    expect(next.events.stageCleared).toEqual({
      stage: 1,
      bonus: stageClearBonus(1, START_LIVES),
      tourCompleted: false,
    })
    expect(next.score).toBeGreaterThan(1200 + stageClearBonus(1, START_LIVES))
    expect(remainingBricks(next.bricks)).toBe(buildStageBricks(2).length)
  })

  it('Stage 5 클리어 시 tourCompleted=true·won=true가 되며 Endless Wave 6으로 이어갈 수 있다', () => {
    const base = createGardenGame(5)
    const lastIdx = base.bricks.findIndex((b) => b.hp === 1)
    const target = base.bricks[lastIdx]
    const almostWon: GardenBreakoutState = {
      ...base,
      launched: true,
      score: 6400,
      lives: 2,
      bricks: base.bricks.map((b, i) => ({ ...b, alive: i === lastIdx })),
      balls: [{ x: target.x + 12, y: target.y + BRICK_H + BALL_R - 1, vx: 0, vy: -4 }],
    }

    const wonState = stepGarden(almostWon, { dt: 1, rng: () => 0.99 })
    expect(wonState.won).toBe(true)
    expect(wonState.events.stageCleared?.tourCompleted).toBe(true)
    // 5스테이지 완주 점수는 기존 1,680점 천장을 압도적으로 초과한다
    expect(wonState.score).toBeGreaterThan(1680)

    const wave6 = continueEndlessFromVictory(wonState)
    expect(wave6.won).toBe(false)
    expect(wave6.endlessMode).toBe(true)
    expect(wave6.stage).toBe(6)
    expect(wave6.launched).toBe(false)
    expect(wave6.score).toBe(wonState.score)
  })

  it('5개 스테이지 기본 벽돌 점수 + 클리어 보너스 합산이 기존 1,680점 천장을 크게 상회한다', () => {
    let minTourTotal = 0
    for (let st = 1; st <= TOUR_STAGE_COUNT; st++) {
      const bricks = buildStageBricks(st)
      for (const b of bricks) {
        minTourTotal += (6 - b.row) * 10
        if (b.maxHp === 2) minTourTotal += ARMOR_CHIP_POINTS + ARMOR_BREAK_BONUS
      }
      minTourTotal += stageClearBonus(st, START_LIVES)
    }
    expect(minTourTotal).toBeGreaterThan(8000)
  })
})

describe('Breakout Garden — 3종 파워업(Wide · Slow · Multi-ball)', () => {
  it('Wide 캡슐 획득 시 패들이 124px로 확장되고 타이머가 설정된다', () => {
    const base = launchGardenBall(createGardenGame(1), () => 0.5)
    const withWide: GardenBreakoutState = {
      ...base,
      powerUps: [{ id: 1, kind: 'wide', x: base.paddleX, y: PADDLE_Y - 2, vy: 3 }],
    }
    const next = stepGarden(withWide, { dt: 1, rng: () => 0.99 })
    expect(next.events.caughtPowerUp?.kind).toBe('wide')
    expect(next.wideTicks).toBe(WIDE_DURATION_TICKS)
    expect(activePaddleWidth(next)).toBe(WIDE_PADDLE_W)
    expect(WIDE_PADDLE_W).toBeGreaterThan(PADDLE_W)
  })

  it('Slow 캡슐 획득 시 활성 볼 속도가 감속되고 타이머가 설정된다', () => {
    const base = launchGardenBall(createGardenGame(1), () => 0.5)
    const withSlow: GardenBreakoutState = {
      ...base,
      powerUps: [{ id: 2, kind: 'slow', x: base.paddleX, y: PADDLE_Y - 2, vy: 3 }],
    }
    const next = stepGarden(withSlow, { dt: 1, rng: () => 0.99 })
    expect(next.events.caughtPowerUp?.kind).toBe('slow')
    expect(next.slowTicks).toBe(SLOW_DURATION_TICKS)
    const speed = Math.hypot(next.balls[0].vx, next.balls[0].vy)
    expect(speed).toBeCloseTo(stageBallSpeed(1, true), 4)
  })

  it('Multi 캡슐 획득 시 볼이 최대 3개로 분열되며, 이미 3개면 +250 보너스 점수를 지급한다', () => {
    const base = launchGardenBall(createGardenGame(1), () => 0.5)
    const withMulti: GardenBreakoutState = {
      ...base,
      powerUps: [{ id: 3, kind: 'multi', x: base.paddleX, y: PADDLE_Y - 2, vy: 3 }],
    }
    const split = stepGarden(withMulti, { dt: 1, rng: () => 0.99 })
    expect(split.balls.length).toBe(MAX_BALLS)

    // 이미 3개일 때 Multi를 또 획득하면 +250 보너스
    const withOverflow: GardenBreakoutState = {
      ...split,
      powerUps: [{ id: 4, kind: 'multi', x: split.paddleX, y: PADDLE_Y - 2, vy: 3 }],
    }
    const bonus = stepGarden(withOverflow, { dt: 1, rng: () => 0.99 })
    expect(bonus.balls.length).toBe(MAX_BALLS)
    expect(bonus.events.caughtPowerUp?.bonusPoints).toBe(MULTI_OVERFLOW_BONUS)
    expect(bonus.score).toBe(split.score + MULTI_OVERFLOW_BONUS)
  })

  it('멀티볼 중 1개만 낙하하면 생명을 잃지 않고, 마지막 볼이 낙하할 때만 생명이 줄어든다', () => {
    const base = launchGardenBall(createGardenGame(1), () => 0.5)
    const twoBalls: GardenBreakoutState = {
      ...base,
      balls: [
        { x: 240, y: 200, vx: 2, vy: -4 },
        { x: 100, y: FIELD_H + BALL_R + 2, vx: 1, vy: 5 },
      ],
    }
    const afterOneDrop = stepGarden(twoBalls, { dt: 1, rng: () => 0.99 })
    expect(afterOneDrop.lives).toBe(START_LIVES)
    expect(afterOneDrop.balls.length).toBe(1)
    expect(afterOneDrop.events.lostLife).toBe(false)

    const lastBallDrop: GardenBreakoutState = {
      ...afterOneDrop,
      balls: [{ x: 100, y: FIELD_H + BALL_R + 2, vx: 1, vy: 5 }],
    }
    const afterAllDrop = stepGarden(lastBallDrop, { dt: 1, rng: () => 0.99 })
    expect(afterAllDrop.lives).toBe(START_LIVES - 1)
    expect(afterAllDrop.launched).toBe(false)
    expect(afterAllDrop.events.lostLife).toBe(true)
  })

  it('패들 이동은 필드 경계로 클램프되고 발사 전에는 볼이 패들을 따라온다', () => {
    const s = createGardenGame(1)
    const left = moveGardenPaddleTo(s, -500)
    expect(left.paddleX).toBe(PADDLE_W / 2)
    expect(left.balls[0].x).toBe(left.paddleX)
    const right = moveGardenPaddleBy(s, 9999)
    expect(right.paddleX).toBe(FIELD_W - PADDLE_W / 2)
  })
})

describe('Breakout Garden — 타이밍 가드 & 모바일/데스크톱 카피 분기', () => {
  it('오버레이 쉴드는 400ms, compat click 가드는 500ms로 고정한다', () => {
    expect(OVERLAY_SHIELD_MS).toBe(400)
    expect(POINTER_COMPAT_CLICK_MS).toBe(500)
  })

  it('모바일 힌트에는 mouse/click/Space 문구가 0건이고, 데스크톱 힌트에는 Tap 문구가 0건이다', () => {
    const phases = ['idle', 'serve', 'playing', 'paused', 'won', 'over'] as const
    for (const p of phases) {
      const c = statusHintCopy(p)
      expect(c.mobile, `mobile ${p}`).not.toMatch(/\b(mouse|click|space|arrow)\b/i)
      expect(c.desktop, `desktop ${p}`).not.toMatch(/\btap\b/i)
    }
    expect(launchPromptCopy(true, 1).cue).toBe('Tap to launch')
    expect(launchPromptCopy(false, 1).cue).toBe('Space or click to launch')
  })
})

describe('Breakout Garden — WCAG 2.1 대비 수학 검증', () => {
  it('모든 DOM 텍스트 조합은 WCAG AA 일반 텍스트 기준(≥ 4.5:1)을 충족한다', () => {
    const textPairs: Array<[string, string, string]> = [
      ['HUD inkDeep on pillBg', BREAKOUT_COLORS.inkDeep, BREAKOUT_COLORS.pillBg],
      ['HUD inkSoft on pillBg', BREAKOUT_COLORS.inkSoft, BREAKOUT_COLORS.pillBg],
      ['HUD inkDeep on paperBg', BREAKOUT_COLORS.inkDeep, BREAKOUT_COLORS.paperBg],
      ['HUD inkSoft on paperBg', BREAKOUT_COLORS.inkSoft, BREAKOUT_COLORS.paperBg],
      ['HUD inkDeep on paperTop', BREAKOUT_COLORS.inkDeep, BREAKOUT_COLORS.paperTop],
      ['HUD inkDeep on boardFrameBg', BREAKOUT_COLORS.inkDeep, BREAKOUT_COLORS.boardFrameBg],
      ['Lives heart on pillBg', BREAKOUT_COLORS.livesHeart, BREAKOUT_COLORS.pillBg],
      ['Low lives text on livesLowBg', BREAKOUT_COLORS.livesLowInk, BREAKOUT_COLORS.livesLowBg],
      ['Primary CTA text on primaryBtnBg', BREAKOUT_COLORS.primaryBtnInk, BREAKOUT_COLORS.primaryBtnBg],
      ['Secondary button ink on btnBg', BREAKOUT_COLORS.btnInk, BREAKOUT_COLORS.btnBg],
      ['Active button ink on btnActiveBg', BREAKOUT_COLORS.btnActiveInk, BREAKOUT_COLORS.btnActiveBg],
      ['Disabled button ink on btnDisabledBg', BREAKOUT_COLORS.btnDisabledInk, BREAKOUT_COLORS.btnDisabledBg],
      ['Confirm danger ink on confirmDangerBg', BREAKOUT_COLORS.confirmDangerInk, BREAKOUT_COLORS.confirmDangerBg],
      ['Badge win ink on badgeWinBg', BREAKOUT_COLORS.badgeWinInk, BREAKOUT_COLORS.badgeWinBg],
      ['Badge best ink on badgeBestBg', BREAKOUT_COLORS.badgeBestInk, BREAKOUT_COLORS.badgeBestBg],
      ['Combo active ink on comboBadgeBg', BREAKOUT_COLORS.comboBadgeInk, BREAKOUT_COLORS.comboBadgeBg],
      ['Combo idle ink on comboIdleBg', BREAKOUT_COLORS.comboIdleInk, BREAKOUT_COLORS.comboIdleBg],
      ['Overlay goal ink on cozyPanelTop', BREAKOUT_COLORS.overlayGoalInk, BREAKOUT_COLORS.cozyPanelTop],
      ['Overlay goal ink on cozyPanelBottom', BREAKOUT_COLORS.overlayGoalInk, BREAKOUT_COLORS.cozyPanelBottom],
      ['Modal inkDeep on modalBg', BREAKOUT_COLORS.inkDeep, BREAKOUT_COLORS.modalBg],
      ['Rail hint ink on railTrackBg', BREAKOUT_COLORS.railHintInk, BREAKOUT_COLORS.railTrackBg],
      ['Rail thumb ink on railThumbBg', BREAKOUT_COLORS.railThumbInk, BREAKOUT_COLORS.railThumbBg],
      ['Canvas prompt ink on canvasPromptBg', BREAKOUT_COLORS.canvasPromptInk, BREAKOUT_COLORS.canvasPromptBg],
      ['Canvas score popup ink on popupBg', BREAKOUT_COLORS.popupScoreInk, BREAKOUT_COLORS.popupBg],
      ['Canvas combo popup ink on popupBg', BREAKOUT_COLORS.popupComboInk, BREAKOUT_COLORS.popupBg],
      ['Card inkDeep on cardSubBg', BREAKOUT_COLORS.inkDeep, BREAKOUT_COLORS.cardSubBg],
      ['Card inkSoft on cardSubBg', BREAKOUT_COLORS.inkSoft, BREAKOUT_COLORS.cardSubBg],
    ]

    for (const [label, fg, bg] of textPairs) {
      expect(contrast(fg, bg), `${label} (${fg} on ${bg})`).toBeGreaterThanOrEqual(4.5)
    }

    for (const kind of POWERUP_KINDS) {
      const spec = POWERUP_SPECS[kind]
      expect(contrast(spec.pillInk, spec.pillBg), `powerup ${kind} pill text`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(spec.chipInk, spec.chipBg), `powerup ${kind} chip text`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('모든 비텍스트 UI(3면 벽·벽돌 6행·패들·볼·조준선·포커스 링·테두리)는 WCAG ≥ 3.0:1을 충족한다', () => {
    const uiPairs: Array<[string, string, string]> = [
      ['3-sided arena wall vs arenaTop', BREAKOUT_COLORS.arenaWall, BREAKOUT_COLORS.arenaTop],
      ['3-sided arena wall vs arenaBottom', BREAKOUT_COLORS.arenaWall, BREAKOUT_COLORS.arenaBottom],
      ['Danger line vs arenaBottom', BREAKOUT_COLORS.arenaDangerLine, BREAKOUT_COLORS.arenaBottom],
      ['Ball vs arenaTop', BREAKOUT_COLORS.ballFill, BREAKOUT_COLORS.arenaTop],
      ['Ball vs arenaBottom', BREAKOUT_COLORS.ballFill, BREAKOUT_COLORS.arenaBottom],
      ['Aim line vs arenaTop', BREAKOUT_COLORS.aimLine, BREAKOUT_COLORS.arenaTop],
      ['Paddle top vs arenaBottom', BREAKOUT_COLORS.paddleTop, BREAKOUT_COLORS.arenaBottom],
      ['Paddle bottom vs arenaBottom', BREAKOUT_COLORS.paddleBottom, BREAKOUT_COLORS.arenaBottom],
      ['Wide paddle top vs arenaBottom', BREAKOUT_COLORS.paddleWideTop, BREAKOUT_COLORS.arenaBottom],
      ['Wide paddle bottom vs arenaBottom', BREAKOUT_COLORS.paddleWideBottom, BREAKOUT_COLORS.arenaBottom],
      ['Board outer border vs paperBg', BREAKOUT_COLORS.boardOuterBorder, BREAKOUT_COLORS.paperBg],
      ['Pill border vs paperBg', BREAKOUT_COLORS.pillBorder, BREAKOUT_COLORS.paperBg],
      ['Focus ring vs paperBg', BREAKOUT_COLORS.focusRing, BREAKOUT_COLORS.paperBg],
      ['Focus ring vs boardFrameBg', BREAKOUT_COLORS.focusRing, BREAKOUT_COLORS.boardFrameBg],
      ['Focus ring vs pillBg', BREAKOUT_COLORS.focusRing, BREAKOUT_COLORS.pillBg],
      ['Progress fill vs progressTrack', BREAKOUT_COLORS.progressFill, BREAKOUT_COLORS.progressTrack],
      ['Rail thumb vs railTrackBg', BREAKOUT_COLORS.railThumbBg, BREAKOUT_COLORS.railTrackBg],
    ]

    for (const [label, fg, bg] of uiPairs) {
      expect(contrast(fg, bg), `${label} (${fg} on ${bg})`).toBeGreaterThanOrEqual(3.0)
    }

    // 6개 벽돌 행 모두 아레나 대비 ≥ 3.5:1 & 색각 패턴 잉크 ≥ 3.0:1 & 패턴 유일성
    const patterns = new Set(BRICK_ROW_PALETTE.map((r) => r.pattern))
    expect(patterns.size).toBe(BRICK_ROW_PALETTE.length)
    for (const row of BRICK_ROW_PALETTE) {
      expect(contrast(row.fill, BREAKOUT_COLORS.arenaTop), `brick ${row.name} vs arenaTop`).toBeGreaterThanOrEqual(3.5)
      expect(contrast(row.fill, BREAKOUT_COLORS.arenaBottom), `brick ${row.name} vs arenaBottom`).toBeGreaterThanOrEqual(3.5)
      expect(contrast(row.patternInk, row.fill), `brick ${row.name} pattern ink`).toBeGreaterThanOrEqual(3.0)
    }
  })
})
