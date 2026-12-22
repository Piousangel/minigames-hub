import { describe, expect, it } from 'vitest'
import { BALL_R, BALL_SPEED, BRICK_H, BRICK_W, FIELD_H, FIELD_W, PADDLE_W, PADDLE_Y, START_LIVES } from './engine'
import {
  ARENA_WALL_INSET,
  ARMOR_BREAK_BONUS,
  ARMOR_CHIP_POINTS,
  BREAKOUT_COLORS,
  BRICK_ROW_PALETTE,
  MAX_BALLS,
  MAX_CANVAS_POPUPS,
  MULTI_OVERFLOW_BONUS,
  OVERLAY_SHIELD_MS,
  PADDLE_STROKE_W,
  POINTER_COMPAT_CLICK_MS,
  POPUP_SAFE_MARGIN,
  POPUP_SLOT_MIN_GAP,
  POWERUP_KINDS,
  POWERUP_SPECS,
  RAIL_LABEL_CENTER_DEADZONE,
  SLOW_DURATION_TICKS,
  SLOW_SPEED_FACTOR,
  STAGE_BLUEPRINTS,
  TOUR_STAGE_COUNT,
  WIDE_DURATION_TICKS,
  WIDE_PADDLE_W,
  activePaddleWidth,
  buildStageBricks,
  clampPaddleCenterX,
  clampPopupCenterX,
  comboMultiplierFor,
  continueEndlessFromVictory,
  contrast,
  createGardenGame,
  launchGardenBall,
  launchPromptCopy,
  moveGardenPaddleBy,
  moveGardenPaddleTo,
  paddleRenderBounds,
  remainingBricks,
  resolvePopupLayout,
  shouldHideRailLabels,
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

  it('연속 프레임(rAF 지터 dt 1.0→0.95 및 4면·모서리 다수 입사각)에서 2-HP 벽돌 충돌 시 AABB 분리·외향 반사로 2중 타격/즉사/터널링 0건', () => {
    const base = createGardenGame(1)
    // 중앙 행(row 2) 2-HP 벽돌을 선택해 4면·모서리 여유 공간 확보
    const armoredIdx = base.bricks.findIndex((b) => b.maxHp === 2 && b.row === 2)
    expect(armoredIdx).toBeGreaterThanOrEqual(0)
    const target = base.bricks[armoredIdx]
    const cx = target.x + BRICK_W / 2
    const cy = target.y + BRICK_H / 2

    const scenarios: Array<{
      name: string
      ball: { x: number; y: number; vx: number; vy: number }
      expectOutward: (vx: number, vy: number) => boolean
    }> = [
      {
        name: '하면 수직 입사',
        ball: { x: cx, y: target.y + BRICK_H + BALL_R + 3, vx: 0.4, vy: -BALL_SPEED },
        expectOutward: (_vx, vy) => vy > 0,
      },
      {
        name: '하면 사선 입사',
        ball: { x: target.x + 10, y: target.y + BRICK_H + BALL_R + 4, vx: 2.2, vy: -4.7 },
        expectOutward: (_vx, vy) => vy > 0,
      },
      {
        name: '상면 사선 입사',
        ball: { x: cx - 5, y: target.y - BALL_R - 3, vx: 1.8, vy: 4.8 },
        expectOutward: (_vx, vy) => vy < 0,
      },
      {
        name: '좌면 입사',
        ball: { x: target.x - BALL_R - 3, y: cy, vx: 4.9, vy: -1.6 },
        expectOutward: (vx) => vx < 0,
      },
      {
        name: '우면 입사',
        ball: { x: target.x + BRICK_W + BALL_R + 3, y: cy, vx: -4.9, vy: 1.6 },
        expectOutward: (vx) => vx > 0,
      },
      {
        name: '좌하단 모서리 깊은 침투 입사',
        ball: { x: target.x - BALL_R - 1.5, y: target.y + BRICK_H + BALL_R + 1.5, vx: 3.7, vy: -3.7 },
        expectOutward: (vx, vy) => vx < 0 || vy > 0,
      },
      {
        name: '우상단 모서리 깊은 침투 입사',
        ball: { x: target.x + BRICK_W + BALL_R + 1.5, y: target.y - BALL_R - 1.5, vx: -3.7, vy: 3.7 },
        expectOutward: (vx, vy) => vx > 0 || vy < 0,
      },
    ]

    const jitterDts = [1.0, 0.95, 1.05, 0.92, 0.98, 1.12, 0.88, 1.0, 0.95, 1.02, 0.96, 1.0]

    for (const sc of scenarios) {
      let s: GardenBreakoutState = {
        ...base,
        launched: true,
        paddleX: FIELD_W - PADDLE_W / 2,
        bricks: base.bricks.map((b, i) => ({
          ...b,
          alive: i === armoredIdx || i === base.bricks.length - 1,
        })),
        balls: [{ ...sc.ball }],
      }

      let totalHitsOnTarget = 0
      let impactChecked = false

      for (let f = 0; f < jitterDts.length; f++) {
        s = stepGarden(s, { dt: jitterDts[f], rng: () => 0.99 })
        const b = s.bricks[armoredIdx]
        if (s.events.brickHits.length > 0) {
          totalHitsOnTarget += s.events.brickHits.length
          if (!impactChecked) {
            impactChecked = true
            const ball = s.balls[0]
            expect(ball, `${sc.name}: ball exists`).toBeDefined()
            // 충돌 직후 AABB 외부 분리 확인 (dx^2 + dy^2 > r^2)
            const nx = Math.max(b.x, Math.min(b.x + BRICK_W, ball.x))
            const ny = Math.max(b.y, Math.min(b.y + BRICK_H, ball.y))
            const distSq = (ball.x - nx) ** 2 + (ball.y - ny) ** 2
            expect(distSq, `${sc.name}: separated outside brick AABB`).toBeGreaterThan(BALL_R * BALL_R)
            // 아레나 벽 범위 클램프 확인
            expect(ball.x).toBeGreaterThanOrEqual(BALL_R)
            expect(ball.x).toBeLessThanOrEqual(FIELD_W - BALL_R)
            expect(ball.y).toBeGreaterThanOrEqual(BALL_R)
            // 외향 속도 부호 강제 확인
            expect(sc.expectOutward(ball.vx, ball.vy), `${sc.name}: outward velocity`).toBe(true)
          }
        }
      }

      // 텔레포트 없이 연속 프레임 진행해도 정확히 1회만 타격되어 hp 2 -> 1 유지 (2중 타격/즉사 0건)
      expect(totalHitsOnTarget, `${sc.name}: single hit only`).toBe(1)
      expect(s.bricks[armoredIdx].alive, `${sc.name}: brick survives first hit`).toBe(true)
      expect(s.bricks[armoredIdx].hp, `${sc.name}: hp reduced 2 -> 1`).toBe(1)
    }

    // 다수 시드(20종 입사 위치/각도) 연속 프레임 스위프에서도 2중 타격·터널링 0건
    for (let seed = 0; seed < 20; seed++) {
      const t = (seed + 0.5) / 20
      const startX = target.x - 4 + t * (BRICK_W + 8)
      const angle = ((seed % 7) - 3) * 0.16
      let s: GardenBreakoutState = {
        ...base,
        launched: true,
        paddleX: FIELD_W - PADDLE_W / 2,
        bricks: base.bricks.map((b, i) => ({
          ...b,
          alive: i === armoredIdx || i === base.bricks.length - 1,
        })),
        balls: [
          {
            x: startX,
            y: target.y + BRICK_H + BALL_R + 5,
            vx: BALL_SPEED * Math.sin(angle),
            vy: -BALL_SPEED * Math.cos(angle),
          },
        ],
      }

      let hits = 0
      for (let f = 0; f < jitterDts.length; f++) {
        s = stepGarden(s, { dt: jitterDts[f], rng: () => 0.99 })
        hits += s.events.brickHits.length
      }
      if (hits > 0) {
        expect(hits, `seed ${seed}: single hit only`).toBe(1)
        expect(s.bricks[armoredIdx].alive, `seed ${seed}: brick alive`).toBe(true)
        expect(s.bricks[armoredIdx].hp, `seed ${seed}: hp 2 -> 1`).toBe(1)
      }
    }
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

  it('좌/우 벽 끝에서 Wide 파워업 획득 직후 같은 프레임에 paddleX가 벽 내부 경계([wallInset, FIELD_W - wallInset])로 즉시 클램핑되어 0px 돌출', () => {
    const base = launchGardenBall(createGardenGame(1), () => 0.5)

    // 좌측 끝에서 Wide 획득
    const leftEdgeX = clampPaddleCenterX(0, PADDLE_W)
    const atLeftWall: GardenBreakoutState = {
      ...base,
      paddleX: leftEdgeX,
      powerUps: [{ id: 10, kind: 'wide', x: leftEdgeX, y: PADDLE_Y - 2, vy: 3 }],
    }
    const afterLeft = stepGarden(atLeftWall, { dt: 1, rng: () => 0.99 })
    expect(afterLeft.events.caughtPowerUp?.kind).toBe('wide')
    expect(afterLeft.wideTicks).toBe(WIDE_DURATION_TICKS)
    expect(afterLeft.paddleX).toBe(ARENA_WALL_INSET + WIDE_PADDLE_W / 2)
    const leftBounds = paddleRenderBounds(afterLeft.paddleX, activePaddleWidth(afterLeft))
    expect(leftBounds.outerLeft).toBeGreaterThanOrEqual(ARENA_WALL_INSET)
    expect(leftBounds.outerRight).toBeLessThanOrEqual(FIELD_W - ARENA_WALL_INSET)

    // 우측 끝에서 Wide 획득
    const rightEdgeX = clampPaddleCenterX(FIELD_W, PADDLE_W)
    const atRightWall: GardenBreakoutState = {
      ...base,
      paddleX: rightEdgeX,
      powerUps: [{ id: 11, kind: 'wide', x: rightEdgeX, y: PADDLE_Y - 2, vy: 3 }],
    }
    const afterRight = stepGarden(atRightWall, { dt: 1, rng: () => 0.99 })
    expect(afterRight.events.caughtPowerUp?.kind).toBe('wide')
    expect(afterRight.wideTicks).toBe(WIDE_DURATION_TICKS)
    expect(afterRight.paddleX).toBe(FIELD_W - ARENA_WALL_INSET - WIDE_PADDLE_W / 2)
    const rightBounds = paddleRenderBounds(afterRight.paddleX, activePaddleWidth(afterRight))
    expect(rightBounds.outerLeft).toBeGreaterThanOrEqual(ARENA_WALL_INSET)
    expect(rightBounds.outerRight).toBeLessThanOrEqual(FIELD_W - ARENA_WALL_INSET)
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

  it('패들 이동은 아레나 내측 벽 경계([wallInset, FIELD_W - wallInset])로 클램프되고, Wide 외곽선·캡 포함 0px 돌출', () => {
    const s = createGardenGame(1)
    const left = moveGardenPaddleTo(s, -500)
    expect(left.paddleX).toBe(ARENA_WALL_INSET + PADDLE_W / 2)
    expect(left.balls[0].x).toBe(left.paddleX)
    const right = moveGardenPaddleBy(s, 9999)
    expect(right.paddleX).toBe(FIELD_W - ARENA_WALL_INSET - PADDLE_W / 2)

    // Wide 상태 좌/우 극단 이동 시 물리·렌더 경계 정합 (외곽선 stroke 포함 0px 돌출)
    const wideState: GardenBreakoutState = { ...s, wideTicks: WIDE_DURATION_TICKS }
    for (const targetX of [-1000, 0, ARENA_WALL_INSET, FIELD_W / 2, FIELD_W - ARENA_WALL_INSET, FIELD_W, 1000]) {
      const moved = moveGardenPaddleTo(wideState, targetX)
      const bounds = paddleRenderBounds(moved.paddleX, activePaddleWidth(moved), FIELD_W, ARENA_WALL_INSET, PADDLE_STROKE_W)
      expect(bounds.left).toBeGreaterThanOrEqual(ARENA_WALL_INSET)
      expect(bounds.right).toBeLessThanOrEqual(FIELD_W - ARENA_WALL_INSET)
      expect(bounds.outerLeft).toBeGreaterThanOrEqual(ARENA_WALL_INSET)
      expect(bounds.outerRight).toBeLessThanOrEqual(FIELD_W - ARENA_WALL_INSET)
      expect(bounds.strokeLeft - PADDLE_STROKE_W / 2).toBeCloseTo(bounds.left, 5)
      expect(bounds.strokeRight + PADDLE_STROKE_W / 2).toBeCloseTo(bounds.right, 5)
    }
  })
})

describe('Breakout Garden — 플로팅 팝업 클램핑·수직 비겹침 & 레일 라벨 페이드', () => {
  it('팝업 X 좌표는 좌/우 극단 타격에서도 [wallInset + halfW + 6, FIELD_W - wallInset - halfW - 6] 내부로 엄격히 클램핑된다', () => {
    expect(POPUP_SAFE_MARGIN).toBe(6)
    expect(MAX_CANVAS_POPUPS).toBe(3)
    const widths = [44, 68, 96, 128]
    const rawXs = [-50, 0, ARENA_WALL_INSET, 18, FIELD_W / 2, FIELD_W - 18, FIELD_W, FIELD_W + 80]

    for (const w of widths) {
      const halfW = w / 2
      const minCenter = ARENA_WALL_INSET + halfW + POPUP_SAFE_MARGIN
      const maxCenter = FIELD_W - ARENA_WALL_INSET - halfW - POPUP_SAFE_MARGIN
      for (const rx of rawXs) {
        const cx = clampPopupCenterX(rx, halfW)
        expect(cx).toBeGreaterThanOrEqual(minCenter)
        expect(cx).toBeLessThanOrEqual(maxCenter)
        expect(cx - halfW).toBeGreaterThanOrEqual(ARENA_WALL_INSET + POPUP_SAFE_MARGIN)
        expect(cx + halfW).toBeLessThanOrEqual(FIELD_W - ARENA_WALL_INSET - POPUP_SAFE_MARGIN)
      }
    }
  })

  it('동시 3개 팝업이 동일 좌표(우측 벽·상단·하단 경계)에서 발생해도 수직 슬롯이 최소 간격 이상 분리되어 중첩 0건', () => {
    const scenarios = [
      // 우측 벽 인접 3중 동시 타격
      [
        { x: FIELD_W - 4, y: 110, width: 84, height: 19 },
        { x: FIELD_W - 2, y: 112, width: 92, height: 19 },
        { x: FIELD_W + 10, y: 112, width: 76, height: 19 },
      ],
      // 최상단 벽돌 행 3중 동시 타격 (minTopY 경계)
      [
        { x: 14, y: 40, width: 78, height: 19 },
        { x: 18, y: 42, width: 88, height: 19 },
        { x: 20, y: 44, width: 74, height: 19 },
      ],
      // 하단 패들 부근 3중 팝업 (maxBottomY 경계)
      [
        { x: 460, y: PADDLE_Y - 10, width: 96, height: 19 },
        { x: 468, y: PADDLE_Y - 8, width: 88, height: 19 },
        { x: 472, y: PADDLE_Y - 6, width: 80, height: 19 },
      ],
    ]

    for (const inputs of scenarios) {
      const rects = resolvePopupLayout(inputs, {
        arenaWidth: FIELD_W,
        wallInset: ARENA_WALL_INSET,
        safeMargin: POPUP_SAFE_MARGIN,
        minTopY: 38,
        maxBottomY: PADDLE_Y - 14,
        verticalGap: POPUP_SLOT_MIN_GAP,
      })
      expect(rects).toHaveLength(inputs.length)

      // 모든 팝업이 안전 벽 여백 및 상하 경계 내부
      for (const r of rects) {
        expect(r.left).toBeGreaterThanOrEqual(ARENA_WALL_INSET + POPUP_SAFE_MARGIN)
        expect(r.right).toBeLessThanOrEqual(FIELD_W - ARENA_WALL_INSET - POPUP_SAFE_MARGIN)
        expect(r.top).toBeGreaterThanOrEqual(38)
        expect(r.bottom).toBeLessThanOrEqual(PADDLE_Y - 14)
      }

      // 수직 슬롯 비겹침 검증 (정렬 시 모든 인접 쌍이 POPUP_SLOT_MIN_GAP 이상 이격)
      const byTop = [...rects].sort((a, b) => a.top - b.top)
      for (let i = 0; i < byTop.length - 1; i++) {
        expect(byTop[i + 1].top - byTop[i].bottom).toBeGreaterThanOrEqual(POPUP_SLOT_MIN_GAP - 0.001)
      }
    }
  })

  it('모바일 슬라이드 레일 라벨은 중앙 정지 시 표시되고, 드래그 시작 또는 중앙 이탈 시 페이드아웃한다', () => {
    expect(shouldHideRailLabels(FIELD_W / 2, false)).toBe(false)
    expect(shouldHideRailLabels(FIELD_W / 2 + RAIL_LABEL_CENTER_DEADZONE, false)).toBe(false)
    expect(shouldHideRailLabels(FIELD_W / 2, true)).toBe(true)
    expect(shouldHideRailLabels(FIELD_W / 2 + RAIL_LABEL_CENTER_DEADZONE + 1, false)).toBe(true)
    expect(shouldHideRailLabels(FIELD_W / 2 - RAIL_LABEL_CENTER_DEADZONE - 1, false)).toBe(true)
  })
})

describe('Breakout Garden — 타이밍 가드 & 모바일/데스크톱 카피 분기', () => {
  it('오버레이 쉴드는 400ms, compat click 가드는 500ms로 고정한다', () => {
    expect(OVERLAY_SHIELD_MS).toBe(400)
    expect(POINTER_COMPAT_CLICK_MS).toBe(500)
  })

  it('모바일 힌트에는 mouse/click/Space 문구가 0건이고, 데스크톱 힌트에는 Tap 문구가 0건이며 360px 1줄 길이(≤46자)를 준수한다', () => {
    const phases = ['idle', 'serve', 'playing', 'paused', 'won', 'over'] as const
    for (const p of phases) {
      const c = statusHintCopy(p)
      expect(c.mobile, `mobile ${p}`).not.toMatch(/\b(mouse|click|space|arrow)\b/i)
      expect(c.mobile.length, `mobile ${p} single-line length`).toBeLessThanOrEqual(46)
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
      ['Canvas score popup ink on popupOutline', BREAKOUT_COLORS.popupScoreInk, BREAKOUT_COLORS.popupOutline],
      ['Canvas combo popup ink on popupOutline', BREAKOUT_COLORS.popupComboInk, BREAKOUT_COLORS.popupOutline],
      ['Card inkDeep on cardSubBg', BREAKOUT_COLORS.inkDeep, BREAKOUT_COLORS.cardSubBg],
      ['Card inkSoft on cardSubBg', BREAKOUT_COLORS.inkSoft, BREAKOUT_COLORS.cardSubBg],
    ]

    for (const [label, fg, bg] of textPairs) {
      expect(contrast(fg, bg), `${label} (${fg} on ${bg})`).toBeGreaterThanOrEqual(4.5)
    }

    // 반투명 팝업 스크림(popupScrim)을 가장 밝은 벽돌(Honey #e8cf58) 위에 합성한 최악 배경에서도 ≥ 4.5:1 대비 유지
    const scrimMatch = BREAKOUT_COLORS.popupScrim.match(
      /^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([0-9.]+)\s*\)$/,
    )
    expect(scrimMatch).not.toBeNull()
    if (scrimMatch) {
      const [, sr, sg, sb, sa] = scrimMatch.map(Number)
      const blendOver = (bgHex: string) => {
        const n = parseInt(bgHex.slice(1), 16)
        const br = n >> 16
        const bg = (n >> 8) & 255
        const bb = n & 255
        const r = Math.round(sr * sa + br * (1 - sa))
        const g = Math.round(sg * sa + bg * (1 - sa))
        const b = Math.round(sb * sa + bb * (1 - sa))
        return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
      }
      const worstScrimBg = blendOver(BRICK_ROW_PALETTE[2].fill) // Honey (가장 밝은 벽돌)
      expect(contrast(BREAKOUT_COLORS.popupScoreInk, worstScrimBg), 'score popup over Honey brick').toBeGreaterThanOrEqual(4.5)
      expect(contrast(BREAKOUT_COLORS.popupComboInk, worstScrimBg), 'combo popup over Honey brick').toBeGreaterThanOrEqual(4.5)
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
