import { describe, expect, it } from 'vitest'
import {
  createEmptyProgress,
  createStageState,
  evaluateStageMedal,
  FIXED_DT,
  HITSTOP_DURATION,
  RESPAWN_DELAY,
  stepGame,
} from './engine'
import {
  computeRankGrade,
  COPY,
  formatDeathLog,
  formatDurationMs,
  formatViralCardText,
} from './i18n'
import { STAGES } from './stages'
import type { ChallengeMode, GameState, InputState } from './types'

type InputFn = (state: GameState, tick: number) => Partial<InputState>

function simulateStage(
  stageNumber: number,
  inputFn: InputFn,
  maxTicks = 1000,
  mode: ChallengeMode = 'normal',
): { state: GameState; ticks: number; cleared: boolean } {
  let state = createStageState(stageNumber - 1, createEmptyProgress(), null, 0, [], [], false, mode)
  let prevJump = false

  for (let tick = 0; tick < maxTicks; tick++) {
    const partial = inputFn(state, tick)
    const jump = Boolean(partial.jump)
    const jumpPressed =
      partial.jumpPressed !== undefined ? partial.jumpPressed : jump && !prevJump
    prevJump = jump

    state = stepGame(
      state,
      {
        left: Boolean(partial.left),
        right: Boolean(partial.right),
        jump,
        jumpPressed,
        skipRespawn: Boolean(partial.skipRespawn),
      },
      FIXED_DT,
    )

    if (state.status === 'stage-clear' || state.status === 'victory') {
      return { state, ticks: tick + 1, cleared: true }
    }
  }
  return { state, ticks: maxTicks, cleared: false }
}

describe('Trust Nothing v4 — Core, Spoiler-Free Copy & Speedrun Medals', () => {
  it('defines 20 unique stages with innocent spoiler-free EN and KO copy + par times', () => {
    expect(STAGES).toHaveLength(20)
    const ids = new Set(STAGES.map((s) => s.id))
    expect(ids.size).toBe(20)
    const bannedSpoilers = ['Floor Lies', 'Runaway Door', 'Ceiling Betrayal', 'Fake Victory', 'Too Big For Door']
    for (const st of STAGES) {
      const enTitle = COPY.en.stages[st.id]?.title ?? ''
      const koTitle = COPY.ko.stages[st.id]?.title ?? ''
      expect(enTitle).toBeTruthy()
      expect(koTitle).toBeTruthy()
      expect(COPY.en.stages[st.id]?.hint).toBeTruthy()
      expect(COPY.ko.stages[st.id]?.hint).toBeTruthy()
      expect(st.parTimeSec).toBeGreaterThan(2)
      for (const spoiler of bannedSpoilers) {
        expect(enTitle).not.toContain(spoiler)
      }
    }
  })

  it('respawns in 0.32s automatically AND supports 0ms skip-respawn on fresh input', () => {
    // 1) Auto-respawn in ~0.32s
    let state = createStageState(0, createEmptyProgress())
    let died = false
    for (let i = 0; i < 300; i++) {
      state = stepGame(state, { left: false, right: true, jump: false, jumpPressed: false })
      if (state.status === 'respawning') {
        died = true
        break
      }
    }
    expect(died).toBe(true)
    expect(state.respawnTimer).toBeCloseTo(RESPAWN_DELAY, 2)
    expect(state.progress.totalDeaths).toBe(1)
    expect(state.lastDeath?.stageId).toBe(1)

    for (let i = 0; i < 21; i++) {
      state = stepGame(state, { left: false, right: false, jump: false, jumpPressed: false })
    }
    expect(state.status).toBe('playing')
    expect(state.player.alive).toBe(true)
    expect(state.roastPopups.length).toBeGreaterThanOrEqual(1)

    // 2) Instant skip-respawn after 80ms impact beat
    let state2 = createStageState(0, createEmptyProgress())
    for (let i = 0; i < 300; i++) {
      state2 = stepGame(state2, { left: false, right: true, jump: false, jumpPressed: false })
      if (state2.status === 'respawning') break
    }
    // Step 5 ticks (~83ms) then press skipRespawn -> immediately back to playing!
    for (let i = 0; i < 5; i++) {
      state2 = stepGame(state2, { left: false, right: false, jump: false, jumpPressed: false })
    }
    state2 = stepGame(state2, {
      left: false,
      right: true,
      jump: false,
      jumpPressed: false,
      skipRespawn: true,
    })
    expect(state2.status).toBe('playing')
    expect(state2.player.alive).toBe(true)
  })

  it('spawns 18 cube shards, 30ms hitstop, and EN/KO comic roast popups on every death reason', () => {
    for (const reasonKey of Object.keys(COPY.en.deathReasons)) {
      expect(COPY.en.deathRoasts[reasonKey]).toBeTruthy()
      expect(COPY.ko.deathRoasts[reasonKey]).toBeTruthy()
    }

    let state = createStageState(0, createEmptyProgress())
    for (let i = 0; i < 300; i++) {
      state = stepGame(state, { left: false, right: true, jump: false, jumpPressed: false })
      if (state.status === 'respawning') break
    }
    expect(state.hitstopTimer).toBeCloseTo(HITSTOP_DURATION, 3)
    const shards = state.particles.filter((pt) => pt.shape === 'shard')
    expect(shards).toHaveLength(18)
    expect(state.deathGhost).not.toBeNull()
    expect(state.roastPopups).toHaveLength(1)
    expect(state.roastPopups[0].reasonKey).toBe('pit')
  })

  it('computes speedrun duration, Gold/Silver/Bronze medals, Rank S/A/B/C, and viral card copy', () => {
    expect(formatDurationMs(65430)).toBe('01:05.43')
    expect(evaluateStageMedal(3.2, 0, 4.5, 0)).toBe('gold')
    expect(evaluateStageMedal(3.2, 1, 4.5, 0)).toBe('silver')
    expect(evaluateStageMedal(12.0, 4, 4.5, 0)).toBe('bronze')

    const prog = createEmptyProgress()
    prog.clearedStages = Array.from({ length: 20 }, (_, i) => i + 1)
    prog.totalDeaths = 3
    expect(computeRankGrade(prog, 75000)).toBe('S')

    const logEn = formatDeathLog('en', 4, 'fake-banner', 7)
    expect(logEn).toContain('Stage 4')
    expect(logEn).toContain('STAGE CLEAR!')

    const cardEn = formatViralCardText('en', 20, 20, 4, { 4: 3, 1: 1 }, 82340, 'S')
    expect(cardEn).toContain('Rank S')
    expect(cardEn).toContain('01:22.34')
    expect(cardEn).toContain('20/20')
    expect(cardEn).toContain('4 Deaths')

    const cardKo = formatViralCardText('ko', 20, 20, 4, { 4: 3 }, 82340, 'S')
    expect(cardKo).toContain('랭크 S')
    expect(cardKo).toContain('01:22.34')
    expect(cardKo).toContain('사망 4회')
  })

  it('implements asymmetric fall gravity (faster fall than rise) and variable jump height', () => {
    // Full jump vs short tap jump
    let full = createStageState(1, createEmptyProgress())
    let short = createStageState(1, createEmptyProgress())
    // Land first
    for (let i = 0; i < 20; i++) {
      full = stepGame(full, { left: false, right: false, jump: false, jumpPressed: false })
      short = stepGame(short, { left: false, right: false, jump: false, jumpPressed: false })
    }
    let fullMinY = full.player.y
    let shortMinY = short.player.y
    for (let i = 0; i < 35; i++) {
      full = stepGame(full, { left: false, right: false, jump: true, jumpPressed: i === 0 })
      short = stepGame(short, { left: false, right: false, jump: i < 3, jumpPressed: i === 0 })
      fullMinY = Math.min(fullMinY, full.player.y)
      shortMinY = Math.min(shortMinY, short.player.y)
    }
    // Full jump climbs significantly higher (smaller Y) than short-hop
    expect(fullMinY).toBeLessThan(shortMinY - 25)
  })
})

describe('Trust Nothing v4 — Betrayal Traps & Anti-Softlock Regressions', () => {
  it('Stage 2 door sprouts legs and runs away when approached', () => {
    let state = createStageState(1)
    for (let i = 0; i < 160; i++) {
      state = stepGame(state, { left: false, right: true, jump: false, jumpPressed: false })
    }
    expect(state.door.runTriggered).toBe(true)
    expect(state.door.x).toBeLessThan(300)
  })

  it('Stage 3 kills player if they jump, while walking through decoy spike is safe', () => {
    let state = createStageState(2)
    let died = false
    for (let i = 0; i < 120; i++) {
      state = stepGame(state, {
        left: false,
        right: true,
        jump: i === 30 || i === 31,
        jumpPressed: i === 30,
      })
      if (state.status === 'respawning') {
        died = true
        break
      }
    }
    expect(died).toBe(true)
    expect(state.lastDeath?.reasonKey).toBe('ceiling-drop')
  })

  it('Stage 5 greedy coin inverts controls', () => {
    let state = createStageState(4)
    for (let i = 0; i < 90; i++) {
      state = stepGame(state, { left: false, right: true, jump: false, jumpPressed: false })
    }
    expect(state.player.invertControls).toBe(true)
  })

  it('Stage 13 holding right alone FAILS (pop-up spike kills careless hold-right players)', () => {
    let state = createStageState(12, createEmptyProgress())
    let died = false
    for (let i = 0; i < 600; i++) {
      state = stepGame(state, { left: false, right: true, jump: false, jumpPressed: false })
      if (state.status === 'respawning') {
        died = true
        break
      }
    }
    expect(died).toBe(true)
    expect(state.stageFlags.teleported).toBe(true)
    expect(state.lastDeath?.reasonKey).toBe('spike-up')
  })

  it('Stage 17 enlarged state has ZERO softlock — Path A: bonk door 3x smashes doorframe open and clears', () => {
    // Deliberately walk into mushroom to become scale=2, then keep ramming door until smashed!
    const res = simulateStage(17, () => ({ right: true }), 600)
    expect(res.cleared).toBe(true)
    expect(res.state.player.scale).toBe(2)
    expect(res.state.door.smashed).toBe(true)
    expect(res.state.progress.totalDeaths).toBe(0)
  })

  it('Stage 17 enlarged state has ZERO softlock — Path B: bonk spawns Shrink Potion to shrink & clear', () => {
    const res = simulateStage(
      17,
      (s) => {
        if (s.player.scale === 2 && s.stageFlags.shrinkSpawned) {
          // Walk left to grab the spawned blue Shrink Potion at x=260!
          return { left: true }
        }
        return { right: true }
      },
      700,
    )
    expect(res.cleared).toBe(true)
    expect(res.state.player.scale).toBe(1)
    expect(res.state.stageFlags.shrinkSpawned).toBe(true)
    expect(res.state.progress.totalDeaths).toBe(0)
  })

  it('Stage 19 closing walls genuinely crush an idle player', () => {
    let state = createStageState(18)
    let crushed = false
    for (let i = 0; i < 600; i++) {
      state = stepGame(state, { left: false, right: false, jump: false, jumpPressed: false })
      if (state.status === 'respawning' && state.lastDeath?.reasonKey === 'crush') {
        crushed = true
        break
      }
    }
    expect(crushed).toBe(true)
  })
})

describe('Trust Nothing v4 — Deterministic 60Hz 20-Stage Solver (All 20/20 Clearable)', () => {
  it('Stage 1: Easy Walk (Double-Twist 2 collapsing pits)', () => {
    const res = simulateStage(1, (s) => {
      const x = s.player.x
      const j = (x > 468 && x < 512) || (x > 648 && x < 692)
      return { right: true, jump: j, jumpPressed: j && s.player.onGround }
    })
    expect(res.cleared).toBe(true)
    expect(res.state.progress.medalByStage[1]).toBe('gold')
  })

  it('Stage 2: Open Door (Double-Twist return collapsing pit)', () => {
    const res = simulateStage(2, (s) => {
      if (!s.door.runTriggered) return { right: true }
      const j = s.player.x < 465 && s.player.x > 420
      return { left: true, jump: j, jumpPressed: j && s.player.onGround }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 3: Low Ceiling (Walk calmly through cardboard decoy spike)', () => {
    const res = simulateStage(3, () => ({ right: true }))
    expect(res.cleared).toBe(true)
    expect(res.state.stageFlags.decoyTriggered).toBe(true)
  })

  it('Stage 4: You Win! (Double-Twist 2 falling banners)', () => {
    const res = simulateStage(4, (s) => {
      const b1 = s.hazards[0]
      const b2 = s.hazards[1]
      if (!b1.triggered) return { right: true }
      if (!b1.landed) return { left: s.player.x > 370 }
      if (s.player.x < 640) {
        const j = s.player.x > 380 && s.player.x < 455
        return { right: true, jump: j, jumpPressed: j && s.player.onGround }
      }
      if (!b2.triggered) return { right: true }
      if (!b2.landed) return { left: s.player.x > 650 }
      const j2 = s.player.x > 655 && s.player.x < 720
      return { right: true, jump: j2, jumpPressed: j2 && s.player.onGround }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 5: Free Gold', () => {
    const res = simulateStage(5, (s) => ({
      right: true,
      jump:
        (s.player.x > 275 && s.player.x < 335) ||
        (s.player.x > 515 && s.player.x < 570),
    }))
    expect(res.cleared).toBe(true)
  })

  it('Stage 6: Stepping Stones', () => {
    const res = simulateStage(6, (s) => {
      const x = s.player.x
      const startJump =
        (x > 135 && x < 175) ||
        (x > 305 && x < 350) ||
        (x > 475 && x < 525) ||
        (x > 645 && x < 690) ||
        (x > 760 && x < 810)
      return {
        right: true,
        jump: startJump,
        jumpPressed: startJump && s.player.onGround,
      }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 7: Helpful Button', () => {
    const res = simulateStage(7, (s) => {
      const anvil = s.hazards[0]
      if (!s.stageFlags.skipPressed) return { right: true }
      if (!anvil.landed) return { left: s.player.x > 380 }
      if (s.player.y > 335 && s.player.x < 515) {
        const j = s.player.x > 425
        return { right: true, jump: j, jumpPressed: j && s.player.onGround }
      }
      if (s.player.x < 635) {
        const j = s.player.x > 520
        return { right: true, jump: j, jumpPressed: j && s.player.onGround }
      }
      return { right: true }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 8: Round Trip (Double-Twist 3 return spikes)', () => {
    const res = simulateStage(8, (s) => {
      if (!s.stageFlags.returnPhase) return { right: true }
      const x = s.player.x
      const j =
        (x < 635 && x > 590) ||
        (x < 435 && x > 390) ||
        (x < 245 && x > 205)
      return {
        left: true,
        jump: j,
        jumpPressed: j && s.player.onGround,
      }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 9: Dead End?', () => {
    const res = simulateStage(9, () => ({ left: true }))
    expect(res.cleared).toBe(true)
  })

  it('Stage 10: Red Light', () => {
    const res = simulateStage(10, (s) => {
      const saw = s.hazards[0]
      const dist = saw.x - s.player.x
      if (dist > -30 && dist < 115) {
        return { right: false, left: false, jump: false }
      }
      return { right: true }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 11: Light Feet', () => {
    const res = simulateStage(11, (s) => {
      const p = s.player
      let flip = false
      if (p.onGround && p.gravityDir === 1 && p.x > 250 && p.x < 300) flip = true
      if (p.onGround && p.gravityDir === -1 && p.x > 425 && p.x < 465) flip = true
      if (p.onGround && p.gravityDir === 1 && p.x > 580 && p.x < 625) flip = true
      return { right: true, jump: flip, jumpPressed: flip }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 12: Leap of Faith', () => {
    const res = simulateStage(12, (s) => ({
      right: true,
      jump:
        (s.player.x > 150 && s.player.x < 195) ||
        (s.player.x > 325 && s.player.x < 370) ||
        (s.player.x > 498 && s.player.x < 545) ||
        (s.player.x > 670 && s.player.x < 715),
    }))
    expect(res.cleared).toBe(true)
  })

  it('Stage 13: Just Hold Right (Jump both pop-up spikes during collapsing chase)', () => {
    const res = simulateStage(13, (s) => {
      if (!s.stageFlags.teleported) return { right: true }
      const x = s.player.x
      const j = (x > 292 && x < 342) || (x > 538 && x < 588)
      return {
        right: true,
        jump: j,
        jumpPressed: j && s.player.onGround,
      }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 14: Twin Room', () => {
    const res = simulateStage(14, (s) => {
      if (s.door.locked) return { left: true }
      return { right: true }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 15: High Exit', () => {
    const res = simulateStage(15, (s) => {
      const p = s.player
      if (p.x < 225) {
        const j = p.x > 140
        return { right: true, jump: j, jumpPressed: j && p.onGround }
      }
      if (p.x < 375) {
        const j = p.x > 265
        return { right: true, jump: j, jumpPressed: j && p.onGround }
      }
      if (p.x < 680) {
        const j = p.x > 555
        return { right: true, jump: j, jumpPressed: j && p.onGround }
      }
      return { right: true }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 16: Smooth Floor', () => {
    const res = simulateStage(16, (s) => ({
      right: true,
      jump: s.player.x > 555 && s.player.x < 595,
    }))
    expect(res.cleared).toBe(true)
  })

  it('Stage 17: Power-Up! (Clean jump-over-mushroom clear)', () => {
    const res = simulateStage(17, (s) => {
      const shroom = s.collectibles[0]
      const dist = shroom.x - s.player.x
      const j = dist > -40 && dist < 85
      return { right: true, jump: j, jumpPressed: j && s.player.onGround }
    })
    expect(res.cleared).toBe(true)
    expect(res.state.player.scale).toBe(1)
  })

  it('Stage 18: Trampoline', () => {
    const res = simulateStage(18, (s) => {
      const p = s.player
      if (p.x < 425) {
        const j = p.x > 265
        return { right: true, jump: j, jumpPressed: j && p.onGround }
      }
      return { right: true, jump: false }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 19: Cozy Hallway', () => {
    let dir: -1 | 1 = -1
    const res = simulateStage(
      19,
      (s) => {
        const p = s.player
        if (p.y < 165) {
          return {
            left: p.x > 470,
            right: p.x < 462,
            jump: false,
          }
        }
        if (p.onWall === -1) {
          dir = 1
          return { right: true, jump: true, jumpPressed: true }
        }
        if (p.onWall === 1) {
          dir = -1
          return { left: true, jump: true, jumpPressed: true }
        }
        if (p.onGround && s.elapsedStageSec > 1.8) {
          return { left: dir === -1, right: dir === 1, jump: true, jumpPressed: true }
        }
        return { left: dir === -1, right: dir === 1, jump: true, jumpPressed: false }
      },
      900,
    )
    expect(res.cleared).toBe(true)
  })

  it('Stage 20: The Grand Finale (4-Beat Combo + Golden Crown Victory + Zero-Trust Unlock)', () => {
    const res = simulateStage(20, (s) => {
      const p = s.player
      const banner = s.hazards[0]
      if (p.x < 325) {
        const j = p.x > 175
        return { right: true, jump: j, jumpPressed: j && p.onGround }
      }
      if (!banner.triggered) {
        return { right: true }
      }
      if (!banner.landed) {
        return { left: p.x > 395 }
      }
      if (p.x < 500) {
        const j = p.x > 405
        return { right: true, jump: j, jumpPressed: j && p.onGround }
      }
      // After door runs away, short-hop over the surprise crown spike at x=778..820 right into the Crown!
      if (s.stageFlags.doorRevealedCrown && p.x > 700 && p.x < 785) {
        return { right: true, jump: true, jumpPressed: p.onGround }
      }
      if (s.stageFlags.doorRevealedCrown && p.x > 910) {
        return { left: true }
      }
      return { right: true }
    })
    expect(res.cleared).toBe(true)
    expect(res.state.status).toBe('victory')
    expect(res.state.progress.bestRunMs).toBeGreaterThan(0)
  })

  it('Zero-Trust Challenge Mode (1.2x trap speed) is also clearable and tracks streak', () => {
    const res = simulateStage(
      1,
      (s) => {
        const x = s.player.x
        const j = (x > 468 && x < 512) || (x > 648 && x < 692)
        return { right: true, jump: j, jumpPressed: j && s.player.onGround }
      },
      900,
      'zero-trust',
    )
    expect(res.cleared).toBe(true)
    expect(res.state.zeroTrustStreak).toBe(1)
    expect(res.state.progress.zeroTrustBestStreak).toBe(1)
  })
})
