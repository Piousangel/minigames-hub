import { describe, expect, it } from 'vitest'
import {
  COMBO_WINDOW_FRAMES,
  DEFENSE_Y,
  ENEMY_COLS,
  ENEMY_H,
  ENEMY_ROWS,
  ENEMY_TIER_SPECS,
  ENEMY_W,
  GARDEN_FIELD_H,
  GARDEN_FIELD_W,
  INVULN_FRAMES,
  MAX_COMBO_MULT,
  PLAYER_CY,
  PLAYER_W,
  PLAYER_Y,
  SPACE_COLORS,
  SPREAD_DURATION_FRAMES,
  START_LIVES,
  TOUCH_TRACK_Y,
  UFO_POINTS,
  UFO_Y,
  buildBunkers,
  buildGardenEnemies,
  clampPopupPosition,
  comboMultiplierFor,
  createGardenSpaceGame,
  enemyTierForRow,
  formationSpeed,
  overReasonCopy,
  snapPlayerToward,
  statusHintCopy,
  stepGardenSpace,
  type GardenSpaceState,
} from './garden'

function makeRng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

const NEVER_FIRE = () => 0.99

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ]
}

function toLinear(v: number): number {
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function relLum([r, g, b]: [number, number, number]): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relLum(hexToRgb(fgHex))
  const l2 = relLum(hexToRgb(bgHex))
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

describe('Star Garden Space Shooter engine', () => {
  it('initializes 4-tier unique silhouettes, 3 destructible bunkers, and touch-safe player geometry', () => {
    const s = createGardenSpaceGame()
    expect(s.enemies).toHaveLength(ENEMY_COLS * ENEMY_ROWS)
    expect(new Set(ENEMY_TIER_SPECS.map((t) => t.silhouette)).size).toBe(4)
    expect(s.bunkers).toHaveLength(36) // 3 arches × 12 cells
    expect(s.lives).toBe(START_LIVES)
    expect(TOUCH_TRACK_Y - PLAYER_Y).toBeGreaterThanOrEqual(30)
    expect(GARDEN_FIELD_H - TOUCH_TRACK_Y).toBeGreaterThanOrEqual(44)
    expect(enemyTierForRow(0).points).toBe(40)
    expect(enemyTierForRow(3).points).toBe(10)
    expect(buildGardenEnemies(2)[0].y).toBeGreaterThan(buildGardenEnemies(1)[0].y)
    expect(formationSpeed(2, 10, 28)).toBeGreaterThan(formationSpeed(1, 28, 28))
  })

  it('enforces 1.2s i-frame invulnerability with ZERO double-hits across overlapping clusters and 200 seeds', () => {
    const base = createGardenSpaceGame()
    // Place two enemy bullets directly on top of the player ship on the same frame
    const clustered: GardenSpaceState = {
      ...base,
      enemyBullets: [
        { x: base.playerX, y: PLAYER_CY - 2, vx: 0, vy: 4.1, spin: 0 },
        { x: base.playerX + 1, y: PLAYER_CY - 5, vx: 0, vy: 4.1, spin: 0 },
      ],
    }
    const afterHit = stepGardenSpace(clustered, { dt: 1 }, NEVER_FIRE)
    expect(afterHit.events.lostLife).toBe(true)
    expect(afterHit.lives).toBe(START_LIVES - 1)
    expect(afterHit.invulnFrames).toBe(INVULN_FRAMES)

    // Subsequent bullet while invulnerable causes ZERO damage
    const secondWave: GardenSpaceState = {
      ...afterHit,
      enemyBullets: [{ x: afterHit.playerX, y: PLAYER_CY - 2, vx: 0, vy: 4.1, spin: 0 }],
    }
    const duringInvuln = stepGardenSpace(secondWave, { dt: 1 }, NEVER_FIRE)
    expect(duringInvuln.events.lostLife).toBe(false)
    expect(duringInvuln.lives).toBe(START_LIVES - 1)

    // 200-seed simulation verifying zero double-hits while invulnFrames > 0
    let doubleHits = 0
    for (let seed = 1; seed <= 200; seed++) {
      const rng = makeRng(seed)
      let st = createGardenSpaceGame()
      for (let t = 0; t < 180 && !st.over; t++) {
        const wasInvuln = st.invulnFrames > 1
        // Inject frequent aimed enemy bullets to stress-test i-frames
        if (t % 8 === 0) {
          st = {
            ...st,
            enemyBullets: [
              ...st.enemyBullets,
              { x: st.playerX, y: PLAYER_CY - 4, vx: 0, vy: 4.1, spin: 0 },
            ],
          }
        }
        const next = stepGardenSpace(st, { dt: 1, moveDir: 0, fire: false }, rng)
        if (wasInvuln && next.events.lostLife) doubleHits += 1
        st = next
      }
    }
    expect(doubleHits).toBe(0)
  })

  it('erodes destructible brass bunkers from HP 2 → 1 → 0 and lets shots pass once destroyed', () => {
    const base = createGardenSpaceGame()
    const cell = buildBunkers()[0]
    const cx = cell.x + cell.w / 2
    const cy = cell.y + cell.h / 2

    const s1 = stepGardenSpace(
      { ...base, enemyBullets: [{ x: cx, y: cy - 4, vx: 0, vy: 4, spin: 0 }] },
      { dt: 1 },
      NEVER_FIRE,
    )
    expect(s1.events.bunkerHits).toHaveLength(1)
    expect(s1.bunkers[0].hp).toBe(1)
    expect(s1.enemyBullets).toHaveLength(0)

    const s2 = stepGardenSpace(
      { ...s1, enemyBullets: [{ x: cx, y: cy - 4, vx: 0, vy: 4, spin: 0 }] },
      { dt: 1 },
      NEVER_FIRE,
    )
    expect(s2.bunkers[0].hp).toBe(0)
    expect(s2.enemyBullets).toHaveLength(0)

    // Once the column cells are destroyed (hp === 0), an enemy bullet passes through cleanly
    const breachedColBunkers = s2.bunkers.map((c) =>
      c.bunkerIndex === 0 && c.col === 0 ? { ...c, hp: 0 } : c,
    )
    const s3 = stepGardenSpace(
      { ...s2, bunkers: breachedColBunkers, enemyBullets: [{ x: cx, y: cy - 4, vx: 0, vy: 4, spin: 0 }] },
      { dt: 1 },
      NEVER_FIRE,
    )
    expect(s3.events.bunkerHits).toHaveLength(0)
    expect(s3.enemyBullets).toHaveLength(1)
  })

  it('spawns Bonus Golden UFO, awards points, and guarantees a power-up drop when destroyed', () => {
    const base = createGardenSpaceGame()
    const spawned = stepGardenSpace({ ...base, ufoTimer: 0 }, { dt: 1 }, () => 0.2)
    expect(spawned.ufo.active).toBe(true)
    expect(spawned.ufo.y).toBe(UFO_Y)

    const aimed: GardenSpaceState = {
      ...spawned,
      ufo: { active: true, x: 240, y: UFO_Y, dir: 1, points: UFO_POINTS },
      bullets: [{ x: 240, y: UFO_Y + 9, vx: 0, vy: -9.8 }],
    }
    const killed = stepGardenSpace(aimed, { dt: 1 }, () => 0.2)
    expect(killed.events.ufoKilled).not.toBeNull()
    expect(killed.ufo.active).toBe(false)
    expect(killed.score).toBeGreaterThanOrEqual(UFO_POINTS)
    expect(killed.powerUps).toHaveLength(1)
  })

  it('supports Spread ×3 power-up firing and 1-hit Energy Shield damage absorption', () => {
    const base = createGardenSpaceGame()
    // Collect Spread power-up
    const withSpreadDrop: GardenSpaceState = {
      ...base,
      powerUps: [{ x: base.playerX, y: PLAYER_CY - 2, kind: 'spread' }],
    }
    const gotSpread = stepGardenSpace(withSpreadDrop, { dt: 1 }, NEVER_FIRE)
    expect(gotSpread.events.powerUpCollected?.kind).toBe('spread')
    expect(gotSpread.spreadFrames).toBe(SPREAD_DURATION_FRAMES)

    const firedSpread = stepGardenSpace(gotSpread, { dt: 1, fire: true }, NEVER_FIRE)
    expect(firedSpread.bullets).toHaveLength(3)

    // Collect Shield power-up and absorb an enemy bullet with 0 life lost
    const withShieldDrop: GardenSpaceState = {
      ...base,
      powerUps: [{ x: base.playerX, y: PLAYER_CY - 2, kind: 'shield' }],
    }
    const gotShield = stepGardenSpace(withShieldDrop, { dt: 1 }, NEVER_FIRE)
    expect(gotShield.shieldActive).toBe(true)

    const blocked = stepGardenSpace(
      { ...gotShield, enemyBullets: [{ x: gotShield.playerX, y: PLAYER_CY - 3, vx: 0, vy: 4.1, spin: 0 }] },
      { dt: 1 },
      NEVER_FIRE,
    )
    expect(blocked.events.shieldBroken).toBe(true)
    expect(blocked.events.lostLife).toBe(false)
    expect(blocked.shieldActive).toBe(false)
    expect(blocked.lives).toBe(START_LIVES)
    expect(blocked.invulnFrames).toBe(INVULN_FRAMES)
  })

  it('scales combo multiplier from ×1 to ×5 and decays after combo window', () => {
    expect(comboMultiplierFor(0)).toBe(1)
    expect(comboMultiplierFor(3)).toBe(2)
    expect(comboMultiplierFor(6)).toBe(3)
    expect(comboMultiplierFor(10)).toBe(4)
    expect(comboMultiplierFor(15)).toBe(MAX_COMBO_MULT)

    const base = createGardenSpaceGame()
    const decaying = stepGardenSpace(
      { ...base, comboCount: 6, comboTimer: 1 },
      { dt: 1 },
      NEVER_FIRE,
    )
    expect(decaying.comboCount).toBe(0)
    expect(COMBO_WINDOW_FRAMES).toBeGreaterThan(100)
  })

  it('distinguishes Defense Breached vs Ship Destroyed game-over reasons cleanly', () => {
    const base = createGardenSpaceGame()
    // Breach with full lives remaining
    const breachedEnemies = base.enemies.map((e, i) =>
      i === 0 ? { ...e, y: DEFENSE_Y - ENEMY_H / 2 + 2 } : e,
    )
    const breached = stepGardenSpace({ ...base, enemies: breachedEnemies }, { dt: 1 }, NEVER_FIRE)
    expect(breached.over).toBe(true)
    expect(breached.lives).toBe(START_LIVES)
    expect(breached.overReason).toBe('breach')
    expect(overReasonCopy(breached.overReason).badge).toBe('Defense Breached')

    // Ship Destroyed at 1 life remaining
    const destroyed = stepGardenSpace(
      {
        ...base,
        lives: 1,
        enemyBullets: [{ x: base.playerX, y: PLAYER_CY - 3, vx: 0, vy: 4.1, spin: 0 }],
      },
      { dt: 1 },
      NEVER_FIRE,
    )
    expect(destroyed.over).toBe(true)
    expect(destroyed.lives).toBe(0)
    expect(destroyed.overReason).toBe('destroyed')
    expect(overReasonCopy(destroyed.overReason).badge).toBe('Ship Destroyed')
  })

  it('clamps popups inside canvas, snaps pointer safely, and uses platform-clean copy', () => {
    const p1 = clampPopupPosition(-20, -10)
    const p2 = clampPopupPosition(GARDEN_FIELD_W + 50, GARDEN_FIELD_H + 50)
    expect(p1.x).toBeGreaterThanOrEqual(34)
    expect(p1.y).toBeGreaterThanOrEqual(20)
    expect(p2.x).toBeLessThanOrEqual(GARDEN_FIELD_W - 34)
    expect(p2.y).toBeLessThan(DEFENSE_Y)

    expect(snapPlayerToward(240, -100, 1000)).toBeGreaterThanOrEqual(PLAYER_W / 2)
    expect(snapPlayerToward(240, GARDEN_FIELD_W + 200, 1000)).toBeLessThanOrEqual(GARDEN_FIELD_W - PLAYER_W / 2)
    expect(ENEMY_W).toBeGreaterThan(0)

    expect(statusHintCopy('playing').mobile).toBe('Drag to move · Auto-fire')
    expect(statusHintCopy('paused').mobile).not.toMatch(/Press P/i)
    expect(statusHintCopy('over').desktop).not.toMatch(/New Game/i)
  })

  it('meets WCAG 2.1 AA contrast across UI and canvas tokens', () => {
    expect(contrastRatio(SPACE_COLORS.inkDeep, SPACE_COLORS.pillBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(SPACE_COLORS.inkSoft, SPACE_COLORS.pillBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(SPACE_COLORS.primaryBtnInk, SPACE_COLORS.primaryBtnBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(SPACE_COLORS.btnDisabledInk, SPACE_COLORS.btnDisabledBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(SPACE_COLORS.livesLowInk, SPACE_COLORS.livesLowBg)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(SPACE_COLORS.popupText, SPACE_COLORS.skyHorizon)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(SPACE_COLORS.playerBeam, SPACE_COLORS.skyHorizon)).toBeGreaterThanOrEqual(3.0)
    expect(contrastRatio(SPACE_COLORS.enemyShotOuter, SPACE_COLORS.skyHorizon)).toBeGreaterThanOrEqual(3.0)
    expect(contrastRatio(SPACE_COLORS.shipHull, SPACE_COLORS.skyHorizon)).toBeGreaterThanOrEqual(3.0)
  })
})
