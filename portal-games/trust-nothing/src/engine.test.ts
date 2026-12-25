import { describe, expect, it } from 'vitest'
import {
  createEmptyProgress,
  createStageState,
  FIXED_DT,
  HITSTOP_DURATION,
  RESPAWN_DELAY,
  stepGame,
} from './engine'
import { COPY, formatDeathLog, formatViralCardText } from './i18n'
import { STAGES } from './stages'
import type { GameState, InputState } from './types'

type InputFn = (state: GameState, tick: number) => Partial<InputState>

function simulateStage(
  stageNumber: number,
  inputFn: InputFn,
  maxTicks = 900,
): { state: GameState; ticks: number; cleared: boolean } {
  let state = createStageState(stageNumber - 1, createEmptyProgress())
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
      },
      FIXED_DT,
    )

    if (state.status === 'stage-clear' || state.status === 'victory') {
      return { state, ticks: tick + 1, cleared: true }
    }
  }
  return { state, ticks: maxTicks, cleared: false }
}

describe('Trust Nothing — Core & Localization', () => {
  it('defines 20 unique stages with EN and KO copy', () => {
    expect(STAGES).toHaveLength(20)
    const ids = new Set(STAGES.map((s) => s.id))
    expect(ids.size).toBe(20)
    for (let id = 1; id <= 20; id++) {
      expect(COPY.en.stages[id]?.title).toBeTruthy()
      expect(COPY.ko.stages[id]?.title).toBeTruthy()
    }
  })

  it('respawns in 0.20s after death and logs witty death + viral card text', () => {
    // Stage 1: walk straight into collapsing floor pit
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

    const logEn = formatDeathLog('en', 4, 'fake-banner', 7)
    expect(logEn).toContain('Stage 4')
    expect(logEn).toContain('STAGE CLEAR!')
    expect(logEn).toContain('7')

    const cardEn = formatViralCardText('en', 12, 20, 23, { 4: 9, 1: 2 })
    expect(cardEn).toContain('12/20')
    expect(cardEn).toContain('23 Deaths')
    expect(cardEn).toContain('Stage 4')

    const cardKo = formatViralCardText('ko', 12, 20, 23, { 4: 9 })
    expect(cardKo).toContain('12/20')
    expect(cardKo).toContain('사망 23회')

    // Advance 0.22s -> automatically respawned and playing again, while roast popup lingers!
    for (let i = 0; i < 15; i++) {
      state = stepGame(state, { left: false, right: false, jump: false, jumpPressed: false })
    }
    expect(state.status).toBe('playing')
    expect(state.player.alive).toBe(true)
    expect(state.roastPopups.length).toBeGreaterThanOrEqual(1)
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
})

describe('Trust Nothing — Betrayal Trap Verification', () => {
  it('Stage 2 door sprouts legs and runs away when approached', () => {
    let state = createStageState(1)
    for (let i = 0; i < 160; i++) {
      state = stepGame(state, { left: false, right: true, jump: false, jumpPressed: false })
    }
    expect(state.door.runTriggered).toBe(true)
    expect(state.door.x).toBeLessThan(300)
  })

  it('Stage 3 kills player if they jump', () => {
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

  it('Stage 17 mushroom enlarges player so they cannot fit in tiny door', () => {
    let state = createStageState(16)
    for (let i = 0; i < 240; i++) {
      state = stepGame(state, { left: false, right: true, jump: false, jumpPressed: false })
    }
    expect(state.player.scale).toBe(2)
    expect(state.status).toBe('playing')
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

describe('Trust Nothing — Deterministic 20-Stage Solver (All 20 Clearable)', () => {
  it('Stage 1: The Floor Lies', () => {
    const res = simulateStage(1, (s) => ({
      right: true,
      jump: s.player.x > 580 && s.player.x < 640,
    }))
    expect(res.cleared).toBe(true)
  })

  it('Stage 2: Runaway Door', () => {
    const res = simulateStage(2, (s) => {
      if (!s.door.runTriggered) return { right: true }
      return { left: true }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 3: Ceiling Betrayal', () => {
    const res = simulateStage(3, () => ({ right: true }))
    expect(res.cleared).toBe(true)
  })

  it('Stage 4: Fake Victory', () => {
    const res = simulateStage(4, (s) => {
      const banner = s.hazards[0]
      if (!banner.triggered) return { right: true }
      if (!banner.landed) return { left: s.player.x > 420 }
      return { right: true, jump: s.player.x > 430 && s.player.x < 520 }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 5: Greedy Coin', () => {
    // Jump over the coin to avoid inversion, then jump over the spike pit
    const res = simulateStage(5, (s) => ({
      right: true,
      jump:
        (s.player.x > 275 && s.player.x < 335) ||
        (s.player.x > 515 && s.player.x < 570),
    }))
    expect(res.cleared).toBe(true)
  })

  it('Stage 6: Vanishing Steps', () => {
    const res = simulateStage(6, (s) => {
      const x = s.player.x
      // Short hop across each 60px gap so we land squarely on every stepping stone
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

  it('Stage 7: The Skip Button', () => {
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

  it('Stage 8: Delayed Spikes', () => {
    const res = simulateStage(8, (s) => {
      if (!s.stageFlags.returnPhase) return { right: true }
      return {
        left: true,
        jump:
          (s.player.x < 635 && s.player.x > 595) ||
          (s.player.x < 435 && s.player.x > 395),
      }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 9: Backwards Exit', () => {
    const res = simulateStage(9, () => ({ left: true }))
    expect(res.cleared).toBe(true)
  })

  it('Stage 10: Stop-To-Live', () => {
    const res = simulateStage(10, (s) => {
      const saw = s.hazards[0]
      const dist = saw.x - s.player.x
      // Pause when saw is dangerously close in front; sprint when clear!
      if (dist > -30 && dist < 115) {
        return { right: false, left: false, jump: false }
      }
      return { right: true }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 11: Gravity Flip', () => {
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

  it('Stage 12: Invisible Bridge', () => {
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

  it('Stage 13: Moving Goalpost', () => {
    const res = simulateStage(13, () => ({ right: true }))
    expect(res.cleared).toBe(true)
  })

  it('Stage 14: Mirror Shadow', () => {
    // Must walk LEFT first so mirror shadow walks RIGHT onto the switch at x=845..919 to unlock the door!
    const res = simulateStage(14, (s) => {
      if (s.door.locked) return { left: true }
      return { right: true }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 15: UI Platform', () => {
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

  it('Stage 16: Slick & Stick', () => {
    const res = simulateStage(16, (s) => ({
      right: true,
      jump: s.player.x > 555 && s.player.x < 595,
    }))
    expect(res.cleared).toBe(true)
  })

  it('Stage 17: Too Big For Door', () => {
    const res = simulateStage(17, (s) => {
      const shroom = s.collectibles[0]
      const dist = shroom.x - s.player.x
      const j = dist > -40 && dist < 85
      return { right: true, jump: j, jumpPressed: j && s.player.onGround }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 18: Bounce Trap', () => {
    const res = simulateStage(18, (s) => {
      const p = s.player
      if (p.x < 425) {
        const j = p.x > 265
        return { right: true, jump: j, jumpPressed: j && p.onGround }
      }
      // After bouncing on spring, steer hard right to clear ceiling spikes & land on exit ledge!
      return { right: true, jump: false }
    })
    expect(res.cleared).toBe(true)
  })

  it('Stage 19: Closing Walls', () => {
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

  it('Stage 20: The Final Troll (Golden Crown Victory)', () => {
    const res = simulateStage(20, (s) => {
      const p = s.player
      const banner = s.hazards[0]
      // Combo 1: jump over collapsing floor at x=220..325
      if (p.x < 325) {
        const j = p.x > 175
        return { right: true, jump: j, jumpPressed: j && p.onGround }
      }
      // Combo 2: bait fake banner at x=445, step back until landed, then jump over it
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
      // Combo 3: door runs away revealing golden crown at x=845 -> sprint right to claim crown!
      return { right: true }
    })
    expect(res.cleared).toBe(true)
    expect(res.state.status).toBe('victory')
  })
})
