import { describe, expect, it } from 'vitest'
import {
  CEILING_Y,
  FLAPPY_COLORS,
  GARDEN_DESKTOP_W,
  GARDEN_GAP_MARGIN,
  GARDEN_HITBOX_R,
  GARDEN_MOBILE_W,
  GARDEN_PIPE_W,
  GROUND_Y,
  MACHADO_CVD_MATRICES,
  MAX_DT_FRAMES,
  MAX_GAP_DELTA,
  MEDAL_TIERS,
  TIME_THEMES,
  birdXForWidth,
  blendHex,
  contrastRatio,
  createGardenFlappy,
  difficultyForScore,
  medalForScore,
  nextMedalForScore,
  pickGardenGapY,
  resizeGardenField,
  spawnGardenPipe,
  statusHintCopy,
  stepGardenFlappy,
  timeThemeForScore,
} from './garden'

const CVD_MODES = Object.keys(MACHADO_CVD_MATRICES) as (keyof typeof MACHADO_CVD_MATRICES)[]

describe('Flappy 정원 팔레트 — WCAG 2.1 + Machado CVD 전수 대비 검증', () => {
  it('DOM HUD · 버튼 · 배지 · 모달 텍스트 대비가 정상 및 3종 색각 이상에서 모두 ≥ 4.5:1이다', () => {
    const textPairs: [string, string, string][] = [
      ['inkDeep on pillBg', FLAPPY_COLORS.inkDeep, FLAPPY_COLORS.pillBg],
      ['inkSoft on pillBg', FLAPPY_COLORS.inkSoft, FLAPPY_COLORS.pillBg],
      ['inkSoft on paperBg', FLAPPY_COLORS.inkSoft, FLAPPY_COLORS.paperBg],
      ['primaryBtnInk on primaryBtnBg', FLAPPY_COLORS.primaryBtnInk, FLAPPY_COLORS.primaryBtnBg],
      ['btnDisabledInk on btnDisabledBg', FLAPPY_COLORS.btnDisabledInk, FLAPPY_COLORS.btnDisabledBg],
      ['badgeBestInk on badgeBestBg', FLAPPY_COLORS.badgeBestInk, FLAPPY_COLORS.badgeBestBg],
      ['readyPillInk on readyPillBg', FLAPPY_COLORS.readyPillInk, FLAPPY_COLORS.readyPillBg],
      ['readyPillSubInk on readyPillBg', FLAPPY_COLORS.readyPillSubInk, FLAPPY_COLORS.readyPillBg],
      ['inkDeep on modalBg', FLAPPY_COLORS.inkDeep, FLAPPY_COLORS.modalBg],
      ['inkSoft on modalBg', FLAPPY_COLORS.inkSoft, FLAPPY_COLORS.modalBg],
      ['inkDeep on cardSubBg', FLAPPY_COLORS.inkDeep, FLAPPY_COLORS.cardSubBg],
      ['medalNoneInk on medalNoneBg', FLAPPY_COLORS.medalNoneInk, FLAPPY_COLORS.medalNoneBg],
      ...MEDAL_TIERS.map((m): [string, string, string] => [`medal ${m.tier}`, m.ink, m.bg]),
    ]

    for (const [label, fg, bg] of textPairs) {
      expect(contrastRatio(fg, bg), `${label} normal`).toBeGreaterThanOrEqual(4.5)
      for (const cvd of CVD_MODES) {
        expect(contrastRatio(fg, bg, cvd), `${label} ${cvd}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('포커스 링·보드 경계 및 5종 메달 아이콘 대비가 정상 및 3종 CVD에서 모두 기준을 통과한다', () => {
    const uiPairs: [string, string, string][] = [
      ['focusRing on pillBg', FLAPPY_COLORS.focusRing, FLAPPY_COLORS.pillBg],
      ['boardOuterBorder on paperBg', FLAPPY_COLORS.boardOuterBorder, FLAPPY_COLORS.paperBg],
      ['pillBorder on pillBg', FLAPPY_COLORS.pillBorder, FLAPPY_COLORS.pillBg],
    ]
    for (const [label, fg, bg] of uiPairs) {
      expect(contrastRatio(fg, bg), `${label} normal`).toBeGreaterThanOrEqual(3.0)
      for (const cvd of CVD_MODES) {
        expect(contrastRatio(fg, bg, cvd), `${label} ${cvd}`).toBeGreaterThanOrEqual(3.0)
      }
    }

    // M2 + 사후 블라인드 회귀 방지: 4종 메달 아이콘은 pillBg 대비 ≥ 5.0:1, 5종 메달 아이콘 모두 자체 배지 배경 대비 ≥ 3.5:1 (Normal + P/D/T)
    const medalIcons: [string, string, string, number][] = [
      ['none', FLAPPY_COLORS.medalNoneIcon, FLAPPY_COLORS.medalNoneBg, 3.5],
      ...MEDAL_TIERS.map((m): [string, string, string, number] => [m.tier, m.icon, m.bg, 5.0]),
    ]
    for (const [tier, iconHex, badgeBg, pillMin] of medalIcons) {
      expect(contrastRatio(iconHex, FLAPPY_COLORS.pillBg), `medal ${tier} icon on pillBg`).toBeGreaterThanOrEqual(pillMin)
      for (const cvd of CVD_MODES) {
        expect(
          contrastRatio(iconHex, FLAPPY_COLORS.pillBg, cvd),
          `medal ${tier} icon on pillBg (${cvd})`,
        ).toBeGreaterThanOrEqual(pillMin)
      }
      expect(contrastRatio(iconHex, badgeBg), `medal ${tier} icon on badgeBg`).toBeGreaterThanOrEqual(3.5)
      for (const cvd of CVD_MODES) {
        expect(
          contrastRatio(iconHex, badgeBg, cvd),
          `medal ${tier} icon on badgeBg (${cvd})`,
        ).toBeGreaterThanOrEqual(3.5)
      }
    }

    // 게임오버 축하 꽃잎·별빛 장식 대비 (modalBg 대비 ≥ 3.0:1, Normal + P/D/T)
    for (const [name, hex] of [
      ['celebrationCoral', FLAPPY_COLORS.celebrationCoral],
      ['celebrationGold', FLAPPY_COLORS.celebrationGold],
      ['celebrationLeaf', FLAPPY_COLORS.celebrationLeaf],
      ['celebrationSky', FLAPPY_COLORS.celebrationSky],
    ] as const) {
      expect(contrastRatio(hex, FLAPPY_COLORS.modalBg), `${name} on modalBg`).toBeGreaterThanOrEqual(3.0)
      for (const cvd of CVD_MODES) {
        expect(contrastRatio(hex, FLAPPY_COLORS.modalBg, cvd), `${name} on modalBg (${cvd})`).toBeGreaterThanOrEqual(3.0)
      }
    }
  })

  it('4시간대 전체 배경(skyTop/skyMid/skyBot/hillFar/hillMid)에서 점수·새·기둥·지면·천장·crashRing·이중 포커스 링이 정상+CVD 전수 통과한다', () => {
    expect(TIME_THEMES).toHaveLength(4)
    for (const theme of TIME_THEMES) {
      const allBgs = [
        ['skyTop', theme.skyTop],
        ['skyMid', theme.skyMid],
        ['skyBot', theme.skyBot],
        ['hillFar', theme.hillFar],
        ['hillMid', theme.hillMid],
      ] as const

      // 상단 중앙 점수 카운터 (skyTop, skyMid 기준 ≥ 4.5:1 + 소프트 필 백드롭 합성 시 하늘·기둥 전 구간 ≥ 7.0:1)
      for (const [stopName, skyHex] of allBgs.slice(0, 2)) {
        expect(contrastRatio(theme.scoreInk, skyHex), `${theme.id} score on ${stopName}`).toBeGreaterThanOrEqual(4.5)
        for (const cvd of CVD_MODES) {
          expect(
            contrastRatio(theme.scoreInk, skyHex, cvd),
            `${theme.id} score on ${stopName} (${cvd})`,
          ).toBeGreaterThanOrEqual(4.5)
        }
      }
      const behindScoreBgs = [
        ...allBgs,
        ['pipeBody', theme.pipeBody],
        ['pipeHighlight', theme.pipeHighlight],
        ['pipeShade', theme.pipeShade],
        ['pipeCap', theme.pipeCap],
        ['pipeCapHighlight', theme.pipeCapHighlight],
      ] as const
      for (const [bgName, bgHex] of behindScoreBgs) {
        const compositedPill = blendHex(theme.scorePillBg, bgHex, 0.92)
        expect(
          contrastRatio(theme.scoreInk, compositedPill),
          `${theme.id} score on scorePill over ${bgName}`,
        ).toBeGreaterThanOrEqual(7.0)
        for (const cvd of CVD_MODES) {
          expect(
            contrastRatio(theme.scoreInk, compositedPill, cvd),
            `${theme.id} score on scorePill over ${bgName} (${cvd})`,
          ).toBeGreaterThanOrEqual(7.0)
        }
      }
      expect(
        contrastRatio(theme.scorePillBorder, theme.scorePillBg),
        `${theme.id} scorePillBorder on scorePillBg`,
      ).toBeGreaterThanOrEqual(3.0)

      // M3 + L2 + 사후 블라인드 회귀 방지: 새·기둥·지면·crashRing·스파클(+1/별빛) vs 하늘+언덕 전 구간 (≥ 3.0:1)
      for (const [stopName, bgHex] of allBgs) {
        for (const [objName, fgHex] of [
          ['birdBody', theme.birdBody],
          ['birdHighlight', theme.birdHighlight],
          ['pipeBody', theme.pipeBody],
          ['pipeShade', theme.pipeShade],
          ['pipeCap', theme.pipeCap],
          ['groundGrass', theme.groundGrass],
          ['crashRing', theme.crashRing],
          ['sparkleColor', theme.sparkleColor],
          ['sparkleAccent', theme.sparkleAccent],
        ] as const) {
          expect(
            contrastRatio(fgHex, bgHex),
            `${theme.id} ${objName} on ${stopName}`,
          ).toBeGreaterThanOrEqual(3.0)
          for (const cvd of CVD_MODES) {
            expect(
              contrastRatio(fgHex, bgHex, cvd),
              `${theme.id} ${objName} on ${stopName} (${cvd})`,
            ).toBeGreaterThanOrEqual(3.0)
          }
        }

        // M1 이중 inset 포커스 링(밝은 링 + 어두운 링) 중 최소 하나는 모든 하늘/언덕 구간에서 ≥ 3.0:1
        const lightMin = Math.min(
          contrastRatio(FLAPPY_COLORS.focusRingLight, bgHex),
          ...CVD_MODES.map((cvd) => contrastRatio(FLAPPY_COLORS.focusRingLight, bgHex, cvd)),
        )
        const darkMin = Math.min(
          contrastRatio(FLAPPY_COLORS.focusRingDark, bgHex),
          ...CVD_MODES.map((cvd) => contrastRatio(FLAPPY_COLORS.focusRingDark, bgHex, cvd)),
        )
        expect(Math.max(lightMin, darkMin), `${theme.id} dual focus halo on ${stopName}`).toBeGreaterThanOrEqual(3.0)
      }

      // 상단 천장 빔 vs 상단 하늘 (≥ 3.0:1)
      expect(contrastRatio(theme.ceilingFill, theme.skyTop), `${theme.id} ceiling`).toBeGreaterThanOrEqual(3.0)
      for (const cvd of CVD_MODES) {
        expect(contrastRatio(theme.ceilingFill, theme.skyTop, cvd), `${theme.id} ceiling ${cvd}`).toBeGreaterThanOrEqual(3.0)
      }
    }
  })
})

describe('4시간대 테마 전환 · 메달 티어 · 점진적 난이도 곡선', () => {
  it('점수 구간(0–9, 10–19, 20–29, 30+)에 따라 4시간대 정원 하늘이 정확히 전환된다', () => {
    expect(timeThemeForScore(0).id).toBe('morning')
    expect(timeThemeForScore(9).id).toBe('morning')
    expect(timeThemeForScore(10).id).toBe('golden')
    expect(timeThemeForScore(19).id).toBe('golden')
    expect(timeThemeForScore(20).id).toBe('twilight')
    expect(timeThemeForScore(29).id).toBe('twilight')
    expect(timeThemeForScore(30).id).toBe('night')
    expect(timeThemeForScore(120).id).toBe('night')
  })

  it('메달 티어(Bronze 5 · Silver 15 · Gold 30 · Platinum 50)와 다음 메달 남은 점수를 정확히 계산한다', () => {
    expect(medalForScore(0)).toBeNull()
    expect(medalForScore(4)).toBeNull()
    expect(nextMedalForScore(0)).toEqual({ spec: MEDAL_TIERS[0], remaining: 5 })
    expect(nextMedalForScore(3)).toEqual({ spec: MEDAL_TIERS[0], remaining: 2 })

    expect(MEDAL_TIERS.map((m) => m.shortLabel)).toEqual(['BRZ', 'SLV', 'GLD', 'PLT'])

    expect(medalForScore(5)?.tier).toBe('bronze')
    expect(medalForScore(14)?.tier).toBe('bronze')
    expect(nextMedalForScore(5)?.spec.tier).toBe('silver')
    expect(nextMedalForScore(5)?.remaining).toBe(10)

    expect(medalForScore(15)?.tier).toBe('silver')
    expect(nextMedalForScore(15)?.spec.tier).toBe('gold')

    expect(medalForScore(30)?.tier).toBe('gold')
    expect(nextMedalForScore(30)?.spec.tier).toBe('platinum')

    expect(medalForScore(50)?.tier).toBe('platinum')
    expect(medalForScore(999)?.tier).toBe('platinum')
    expect(nextMedalForScore(50)).toBeNull()
  })

  it('난이도 곡선은 초반 0–4점 넉넉하고, 점수에 따라 완만 상승하며 공정한 상한에 수렴한다', () => {
    const d0 = difficultyForScore(0)
    const d4 = difficultyForScore(4)
    const d10 = difficultyForScore(10)
    const d20 = difficultyForScore(20)
    const d50 = difficultyForScore(50)
    const d200 = difficultyForScore(200)

    expect(d0).toEqual(d4)
    expect(d0.gap).toBe(138)
    expect(d0.oscAmp).toBe(0)

    expect(d10.gap).toBeLessThan(d0.gap)
    expect(d10.speed).toBeGreaterThan(d0.speed)
    expect(d10.oscAmp).toBe(0)

    expect(d20.gap).toBeLessThan(d10.gap)
    expect(d20.oscAmp).toBeGreaterThan(0)

    // 상한 캡: 50점 이후 200점에서도 동일한 공정 상한 유지
    expect(d50).toEqual(d200)
    expect(d50.gap).toBeGreaterThanOrEqual(106)
    expect(d50.speed).toBeLessThanOrEqual(3.65)
    expect(d50.oscAmp).toBeLessThanOrEqual(22)
  })
})

describe('정원 Flappy 물리 · 파이프 · 충돌 · 파티클 · 반응형 뷰', () => {
  it('데스크톱 520px에서는 전방 2.5~3개 기둥이 보이고, 모바일 360px에서는 안전 범위로 수납된다', () => {
    const desk = createGardenFlappy(GARDEN_DESKTOP_W)
    const mob = createGardenFlappy(GARDEN_MOBILE_W)
    expect(desk.birdX).toBe(birdXForWidth(GARDEN_DESKTOP_W))
    expect(mob.birdX).toBe(birdXForWidth(GARDEN_MOBILE_W))

    // 몇 스텝 진행 후 데스크톱 뷰에 2개 이상 기둥이 동시에 존재
    let s = desk
    for (let i = 0; i < 120; i++) {
      s = stepGardenFlappy(s, { dt: 1, flap: i % 22 === 0 }, () => 0.5)
      if (s.over) break
    }
    expect(s.pipes.length).toBeGreaterThanOrEqual(2)
  })

  it('연속 파이프 갭은 안전 여백과 최대 수직 편차(MAX_GAP_DELTA) 이내로만 생성된다', () => {
    const prev = 180
    for (const r of [() => 0, () => 0.5, () => 0.999999]) {
      const y = pickGardenGapY(120, 16, prev, r)
      expect(y).toBeGreaterThanOrEqual(CEILING_Y + GARDEN_GAP_MARGIN + 16)
      expect(y + 120 + 16).toBeLessThanOrEqual(GROUND_Y - GARDEN_GAP_MARGIN)
      expect(Math.abs(y - prev)).toBeLessThanOrEqual(MAX_GAP_DELTA + 0.001)
    }

    const osc1 = spawnGardenPipe(400, 20, 1, 160, () => 0.5)
    const steady2 = spawnGardenPipe(400, 20, 2, 160, () => 0.5)
    const osc3 = spawnGardenPipe(400, 20, 3, 160, () => 0.5)
    expect(osc1.oscAmp).toBeGreaterThan(0)
    expect(osc1.oscPhase).toBe(0)
    expect(steady2.oscAmp).toBe(0)
    expect(osc3.oscAmp).toBeGreaterThan(0)
    expect(osc3.oscPhase).toBe(Math.PI)
  })

  it('L1 회귀 방지: 점수 획득과 파이프 좌측 퇴장 시차가 있어도 nextPipeIndex 진동 패리티가 드리프트하지 않는다', () => {
    // 점수 20 구간에서 파이프가 birdX를 막 통과(scored=true)했지만 아직 좌측 퇴장 전인 상태에서 새 파이프 스폰
    let state = {
      ...createGardenFlappy(GARDEN_DESKTOP_W),
      score: 20,
      nextPipeIndex: 1,
      pipes: [
        {
          x: 60, // birdX(118) 통과 직전, 좌측 퇴장(-66)까지는 한참 남음
          baseGapY: 140,
          gapY: 140,
          gap: 118,
          scored: false,
          oscAmp: 0,
          oscPhase: 0,
          oscSpeed: 0,
        },
        {
          x: 260,
          baseGapY: 140,
          gapY: 140,
          gap: 118,
          scored: false,
          oscAmp: 0,
          oscPhase: 0,
          oscSpeed: 0,
        },
      ],
    }

    const spawnedFlags: boolean[] = []
    let prevNextIndex = state.nextPipeIndex
    for (let i = 0; i < 360; i++) {
      // 새가 갭 중앙에 안전히 머물도록 유도해 6개 이상 연속 스폰 관찰
      const targetPipe = state.pipes.find((p) => p.x + GARDEN_PIPE_W >= state.birdX - 10) ?? state.pipes[0]
      const targetY = targetPipe ? targetPipe.gapY + targetPipe.gap / 2 : 185
      const shouldFlap = state.y > targetY + 8
      state = stepGardenFlappy(state, { dt: 1, flap: shouldFlap }, () => 0.5)
      if (state.nextPipeIndex > prevNextIndex) {
        const addedCount = state.nextPipeIndex - prevNextIndex
        const newlyAdded = state.pipes.slice(-addedCount)
        for (const p of newlyAdded) spawnedFlags.push(p.oscAmp > 0)
        prevNextIndex = state.nextPipeIndex
      }
      if (state.over || spawnedFlags.length >= 6) break
    }

    expect(spawnedFlags.length).toBeGreaterThanOrEqual(6)
    // 단조 증가 nextPipeIndex(1,2,3,4,5,6) → 반드시 true, false, true, false, true, false 엄격 교차!
    expect(spawnedFlags.slice(0, 6)).toEqual([true, false, true, false, true, false])
  })

  it('dt 클램프(MAX_DT_FRAMES)로 탭 전환·프레임 드롭 시 순간이동을 방지한다', () => {
    const base = createGardenFlappy(GARDEN_DESKTOP_W)
    const clamped = stepGardenFlappy(base, { dt: 99, flap: false }, () => 0.5)
    const exactMax = stepGardenFlappy(base, { dt: MAX_DT_FRAMES, flap: false }, () => 0.5)
    expect(clamped.y).toBeCloseTo(exactMax.y, 5)
    expect(clamped.scroll).toBeCloseTo(exactMax.scroll, 5)
  })

  it('파이프 통과 시 점수 증가와 스파클 링이 발생하고, reducedMotion에서는 파티클·링 0개다', () => {
    const base = createGardenFlappy(GARDEN_DESKTOP_W)
    const state = {
      ...base,
      pipes: [
        {
          x: base.birdX - GARDEN_PIPE_W + 1,
          baseGapY: base.y - 70,
          gapY: base.y - 70,
          gap: 140,
          scored: false,
          oscAmp: 0,
          oscPhase: 0,
          oscSpeed: 0,
        },
      ],
    }

    const normal = stepGardenFlappy(state, { dt: 1, flap: true, reducedMotion: false }, () => 0.5)
    expect(normal.score).toBe(1)
    expect(normal.events.scored).toBe(true)
    expect(normal.rings.length).toBeGreaterThan(0)
    expect(normal.particles.length).toBeGreaterThan(0)
    expect(normal.particles.some((pt) => pt.kind === 'sparkle')).toBe(true)

    const reduced = stepGardenFlappy(state, { dt: 1, flap: true, reducedMotion: true }, () => 0.5)
    expect(reduced.score).toBe(1)
    expect(reduced.rings.length).toBe(0)
    expect(reduced.particles.length).toBe(0)
  })

  it('지면·천장·기둥 충돌을 정확히 감지하고 종료 후 상태를 불변으로 유지한다', () => {
    const base = createGardenFlappy(GARDEN_DESKTOP_W)

    const hitGround = stepGardenFlappy({ ...base, y: GROUND_Y - GARDEN_HITBOX_R + 1, vy: 5 }, { dt: 1, flap: false }, () => 0.5)
    expect(hitGround.over).toBe(true)
    expect(hitGround.events.crashed).toBe(true)
    expect(stepGardenFlappy(hitGround, { dt: 1, flap: true }, () => 0.5)).toBe(hitGround)

    const hitCeiling = stepGardenFlappy({ ...base, y: CEILING_Y + GARDEN_HITBOX_R, vy: -8 }, { dt: 1, flap: true }, () => 0.5)
    expect(hitCeiling.over).toBe(true)

    const hitPipe = stepGardenFlappy(
      {
        ...base,
        y: 60,
        pipes: [
          {
            x: base.birdX - 10,
            baseGapY: 200,
            gapY: 200,
            gap: 120,
            scored: false,
            oscAmp: 0,
            oscPhase: 0,
            oscSpeed: 0,
          },
        ],
      },
      { dt: 1, flap: false },
      () => 0.5,
    )
    expect(hitPipe.over).toBe(true)
  })

  it('resizeGardenField는 ready 시 미리보기 기둥을 우측 시야에 유지하고, 비행 중엔 파이프 상대 거리를 보존한다', () => {
    const desk = createGardenFlappy(GARDEN_DESKTOP_W)
    const readyResized = resizeGardenField(desk, GARDEN_MOBILE_W)
    expect(readyResized.fieldW).toBe(GARDEN_MOBILE_W)
    expect(readyResized.pipes[0].x).toBe(GARDEN_MOBILE_W - 72)

    const flying = stepGardenFlappy(desk, { dt: 1, flap: true }, () => 0.5)
    const distBefore = flying.pipes[0].x - flying.birdX
    const resized = resizeGardenField(flying, GARDEN_MOBILE_W)
    expect(resized.fieldW).toBe(GARDEN_MOBILE_W)
    expect(resized.pipes[0].x - resized.birdX).toBe(distBefore)

    for (const phase of ['ready', 'playing', 'paused', 'over'] as const) {
      const copy = statusHintCopy(phase)
      expect(copy.mobile).not.toMatch(/Space|P pauses|New Game/i)
      expect(copy.desktop).not.toMatch(/Press New Game/i)
    }
    // 모바일 초기 화면에서 캔버스 배지('Tap anywhere to fly')와 중복되는 'Tap anywhere to flap' 문구가 나오지 않는다
    expect(statusHintCopy('ready').mobile).not.toMatch(/Tap anywhere to (fly|flap)/i)
  })
})
