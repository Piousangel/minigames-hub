import type { StageDefinition } from './types'

export const WORLD_W = 960
export const WORLD_H = 540
export const FLOOR_Y = 420

export const STAGES: StageDefinition[] = [
  // 1. The Floor Lies
  {
    id: 1,
    slug: 'floor-lies',
    mechanic: 'floor-lies',
    spawn: { x: 90, y: 380 },
    door: { x: 820, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: 630, h: 120 },
      { id: 'trap1', kind: 'collapse', x: 630, y: FLOOR_Y, w: 120, h: 120, triggerX: 590 },
      { id: 'f2', kind: 'solid', x: 750, y: FLOOR_Y, w: 210, h: 120 },
    ],
    hazards: [],
  },

  // 2. Runaway Door
  {
    id: 2,
    slug: 'runaway-door',
    mechanic: 'runaway-door',
    spawn: { x: 100, y: 380 },
    door: {
      x: 780,
      y: 360,
      w: 44,
      h: 60,
      locked: false,
      visible: true,
      hasLegs: false,
      targetX: 95,
      speed: 560,
    },
    platforms: [{ id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 }],
    hazards: [],
  },

  // 3. Ceiling Betrayal
  {
    id: 3,
    slug: 'ceiling-betrayal',
    mechanic: 'ceiling-betrayal',
    spawn: { x: 80, y: 380 },
    door: { x: 820, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 },
      { id: 'ceil', kind: 'solid', x: 0, y: 180, w: WORLD_W, h: 46 },
    ],
    hazards: [
      {
        id: 'ceil-spikes',
        kind: 'spike-ceiling-drop',
        x: 150,
        y: 226,
        w: 620,
        h: 32,
        active: true,
        triggered: false,
        vx: 0,
        vy: 0,
        deathKey: 'ceiling-drop',
      },
    ],
  },

  // 4. Fake Victory
  {
    id: 4,
    slug: 'fake-victory',
    mechanic: 'fake-victory',
    spawn: { x: 90, y: 380 },
    door: { x: 830, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [{ id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 }],
    hazards: [
      {
        id: 'fake-banner',
        kind: 'fake-banner',
        x: 500,
        y: -90,
        w: 220,
        h: 72,
        active: true,
        triggered: false,
        vx: 0,
        vy: 0,
        solidWhenLanded: true,
        landed: false,
        landY: FLOOR_Y - 72,
        deathKey: 'fake-banner',
      },
    ],
  },

  // 5. Greedy Coin
  {
    id: 5,
    slug: 'greedy-coin',
    mechanic: 'greedy-coin',
    spawn: { x: 90, y: 380 },
    door: { x: 820, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: 560, h: 120 },
      { id: 'f2', kind: 'solid', x: 650, y: FLOOR_Y, w: 310, h: 120 },
    ],
    hazards: [
      {
        id: 's1',
        kind: 'spike-up',
        x: 560,
        y: FLOOR_Y + 8,
        w: 90,
        h: 24,
        active: true,
        triggered: true,
        vx: 0,
        vy: 0,
        deathKey: 'spike-up',
      },
    ],
    collectibles: [{ id: 'coin1', kind: 'coin', x: 340, y: 384, w: 28, h: 28, collected: false }],
  },

  // 6. Vanishing Steps
  {
    id: 6,
    slug: 'vanishing-steps',
    mechanic: 'vanishing-steps',
    spawn: { x: 75, y: 380 },
    door: { x: 840, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'start', kind: 'solid', x: 0, y: FLOOR_Y, w: 175, h: 120 },
      { id: 'v1', kind: 'vanish', x: 235, y: FLOOR_Y, w: 112, h: 26, timer: 0.45 },
      { id: 'v2', kind: 'vanish', x: 405, y: FLOOR_Y, w: 112, h: 26, timer: 0.45 },
      { id: 'v3', kind: 'vanish', x: 575, y: FLOOR_Y, w: 112, h: 26, timer: 0.45 },
      {
        id: 'v4',
        kind: 'vanish',
        x: 735,
        y: FLOOR_Y,
        w: 108,
        h: 26,
        timer: 0.5,
        slideToX: 695,
        slideSpeed: 180,
      },
      { id: 'end', kind: 'solid', x: 830, y: FLOOR_Y, w: 130, h: 120 },
    ],
    hazards: [],
  },

  // 7. The Skip Button
  {
    id: 7,
    slug: 'skip-button',
    mechanic: 'skip-button',
    spawn: { x: 90, y: 380 },
    door: { x: 820, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 },
      { id: 'wall', kind: 'solid', x: 630, y: 284, w: 56, h: 136 },
    ],
    switches: [{ id: 'skip-btn', x: 460, y: FLOOR_Y - 14, w: 116, h: 14, pressed: false }],
    hazards: [
      {
        id: 'anvil',
        kind: 'anvil',
        x: 512,
        y: -80,
        w: 64,
        h: 64,
        active: true,
        triggered: false,
        vx: 0,
        vy: 0,
        solidWhenLanded: true,
        landed: false,
        landY: FLOOR_Y - 64,
        deathKey: 'anvil',
      },
    ],
  },

  // 8. Delayed Spikes
  {
    id: 8,
    slug: 'delayed-spikes',
    mechanic: 'delayed-spikes',
    spawn: { x: 90, y: 380 },
    door: { x: 800, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [{ id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 }],
    hazards: [
      {
        id: 'ds1',
        kind: 'spike-up',
        x: 340,
        y: FLOOR_Y - 22,
        w: 68,
        h: 22,
        active: false,
        triggered: false,
        vx: 0,
        vy: 0,
        deathKey: 'spike-up',
      },
      {
        id: 'ds2',
        kind: 'spike-up',
        x: 540,
        y: FLOOR_Y - 22,
        w: 68,
        h: 22,
        active: false,
        triggered: false,
        vx: 0,
        vy: 0,
        deathKey: 'spike-up',
      },
    ],
  },

  // 9. Backwards Exit
  {
    id: 9,
    slug: 'backwards-exit',
    mechanic: 'backwards-exit',
    spawn: { x: 160, y: 380 },
    door: {
      x: 790,
      y: 360,
      w: 44,
      h: 60,
      locked: false,
      visible: true,
      hasLegs: false,
      isFake: true,
      secretLeftExit: true,
    },
    platforms: [{ id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 }],
    hazards: [
      {
        id: 'fake-door-trap',
        kind: 'fake-door-trap',
        x: 775,
        y: 350,
        w: 74,
        h: 70,
        active: false,
        triggered: false,
        vx: 0,
        vy: 0,
        deathKey: 'fake-door',
      },
    ],
  },

  // 10. Stop-To-Live
  {
    id: 10,
    slug: 'stop-to-live',
    mechanic: 'stop-to-live',
    spawn: { x: 80, y: 380 },
    door: { x: 830, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [{ id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 }],
    hazards: [
      {
        id: 'saw1',
        kind: 'saw',
        x: 520,
        y: FLOOR_Y - 40,
        w: 40,
        h: 40,
        active: true,
        triggered: true,
        vx: -120,
        vy: 0,
        minX: 210,
        maxX: 730,
        deathKey: 'saw',
      },
    ],
  },

  // 11. Gravity Flip
  {
    id: 11,
    slug: 'gravity-flip',
    mechanic: 'gravity-flip',
    spawn: { x: 90, y: 380 },
    door: { x: 820, y: 92, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'floor', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 },
      { id: 'ceil', kind: 'solid', x: 0, y: 52, w: WORLD_W, h: 40 },
    ],
    hazards: [
      {
        id: 'gf1',
        kind: 'spike-up',
        x: 310,
        y: FLOOR_Y - 22,
        w: 110,
        h: 22,
        active: true,
        triggered: true,
        vx: 0,
        vy: 0,
        deathKey: 'spike-up',
      },
      {
        id: 'gf2',
        kind: 'spike-down',
        x: 470,
        y: 92,
        w: 110,
        h: 22,
        active: true,
        triggered: true,
        vx: 0,
        vy: 0,
        deathKey: 'spike-down',
      },
      {
        id: 'gf3',
        kind: 'spike-up',
        x: 630,
        y: FLOOR_Y - 22,
        w: 110,
        h: 22,
        active: true,
        triggered: true,
        vx: 0,
        vy: 0,
        deathKey: 'spike-up',
      },
    ],
  },

  // 12. Invisible Bridge
  {
    id: 12,
    slug: 'invisible-bridge',
    mechanic: 'invisible-bridge',
    spawn: { x: 80, y: 380 },
    door: { x: 830, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'start', kind: 'solid', x: 0, y: FLOOR_Y, w: 190, h: 120 },
      { id: 'inv1', kind: 'invisible', x: 255, y: FLOOR_Y, w: 108, h: 24, alpha: 0 },
      { id: 'inv2', kind: 'invisible', x: 428, y: FLOOR_Y, w: 108, h: 24, alpha: 0 },
      { id: 'inv3', kind: 'invisible', x: 600, y: FLOOR_Y, w: 108, h: 24, alpha: 0 },
      { id: 'end', kind: 'solid', x: 770, y: FLOOR_Y, w: 190, h: 120 },
    ],
    hazards: [],
  },

  // 13. Moving Goalpost
  {
    id: 13,
    slug: 'moving-goalpost',
    mechanic: 'moving-goalpost',
    spawn: { x: 70, y: 380 },
    door: { x: 830, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'start', kind: 'solid', x: 0, y: FLOOR_Y, w: 160, h: 120 },
      { id: 'c1', kind: 'collapse', x: 160, y: FLOOR_Y, w: 75, h: 120 },
      { id: 'c2', kind: 'collapse', x: 235, y: FLOOR_Y, w: 75, h: 120 },
      { id: 'c3', kind: 'collapse', x: 310, y: FLOOR_Y, w: 75, h: 120 },
      { id: 'c4', kind: 'collapse', x: 385, y: FLOOR_Y, w: 75, h: 120 },
      { id: 'c5', kind: 'collapse', x: 460, y: FLOOR_Y, w: 75, h: 120 },
      { id: 'c6', kind: 'collapse', x: 535, y: FLOOR_Y, w: 75, h: 120 },
      { id: 'c7', kind: 'collapse', x: 610, y: FLOOR_Y, w: 75, h: 120 },
      { id: 'c8', kind: 'collapse', x: 685, y: FLOOR_Y, w: 75, h: 120 },
      { id: 'end', kind: 'solid', x: 760, y: FLOOR_Y, w: 200, h: 120 },
    ],
    hazards: [],
  },

  // 14. Mirror Shadow (walk LEFT first so your reverse shadow presses the switch on the far right!)
  {
    id: 14,
    slug: 'mirror-shadow',
    mechanic: 'mirror-shadow',
    spawn: { x: 200, y: 380 },
    door: { x: 760, y: 360, w: 44, h: 60, locked: true, visible: true, hasLegs: false },
    platforms: [{ id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 }],
    switches: [{ id: 'mirror-sw', x: 845, y: FLOOR_Y - 14, w: 74, h: 14, pressed: false }],
    mirrorShadow: { x: 732, y: 392 },
    hazards: [],
  },

  // 15. UI Platform
  {
    id: 15,
    slug: 'ui-platform',
    mechanic: 'ui-platform',
    spawn: { x: 80, y: 380 },
    door: { x: 820, y: 170, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'start', kind: 'solid', x: 0, y: FLOOR_Y, w: 320, h: 120 },
      { id: 'step', kind: 'solid', x: 225, y: 340, w: 95, h: 80 },
      { id: 'ui-hud', kind: 'ui-badge', x: 370, y: 262, w: 220, h: 36 },
      { id: 'high-end', kind: 'solid', x: 675, y: 230, w: 285, h: 310 },
    ],
    hazards: [],
  },

  // 16. Slick & Stick
  {
    id: 16,
    slug: 'slick-and-stick',
    mechanic: 'slick-and-stick',
    spawn: { x: 70, y: 380 },
    door: { x: 820, y: 360, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'start', kind: 'solid', x: 0, y: FLOOR_Y, w: 180, h: 120 },
      { id: 'ice', kind: 'ice', x: 180, y: FLOOR_Y, w: 280, h: 120 },
      { id: 'sticky', kind: 'sticky', x: 460, y: FLOOR_Y, w: 135, h: 120 },
      { id: 'end', kind: 'solid', x: 690, y: FLOOR_Y, w: 270, h: 120 },
    ],
    hazards: [
      {
        id: 'pit-spikes',
        kind: 'spike-up',
        x: 595,
        y: FLOOR_Y + 8,
        w: 95,
        h: 24,
        active: true,
        triggered: true,
        vx: 0,
        vy: 0,
        deathKey: 'spike-up',
      },
    ],
  },

  // 17. Too Big For Door
  {
    id: 17,
    slug: 'too-big',
    mechanic: 'too-big',
    spawn: { x: 80, y: 380 },
    door: { x: 820, y: 380, w: 38, h: 40, locked: false, visible: true, hasLegs: false },
    platforms: [{ id: 'f1', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 }],
    hazards: [],
    collectibles: [
      {
        id: 'shroom',
        kind: 'mushroom',
        x: 420,
        y: FLOOR_Y - 30,
        w: 30,
        h: 30,
        collected: false,
        vx: 65,
        minX: 330,
        maxX: 540,
      },
    ],
  },

  // 18. Bounce Trap
  {
    id: 18,
    slug: 'bounce-trap',
    mechanic: 'bounce-trap',
    spawn: { x: 90, y: 380 },
    door: { x: 820, y: 200, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'start', kind: 'solid', x: 0, y: FLOOR_Y, w: 310, h: 120 },
      { id: 'spring1', kind: 'spring', x: 425, y: FLOOR_Y, w: 120, h: 28 },
      { id: 'end', kind: 'solid', x: 635, y: 260, w: 325, h: 280 },
    ],
    hazards: [
      {
        id: 'ceil-s',
        kind: 'spike-down',
        x: 410,
        y: 145,
        w: 150,
        h: 26,
        active: true,
        triggered: true,
        vx: 0,
        vy: 0,
        deathKey: 'spike-down',
      },
    ],
  },

  // 19. Closing Walls
  {
    id: 19,
    slug: 'closing-walls',
    mechanic: 'closing-walls',
    spawn: { x: 466, y: 380 },
    door: { x: 458, y: 110, w: 44, h: 60, locked: false, visible: true, hasLegs: false },
    platforms: [
      { id: 'floor', kind: 'solid', x: 0, y: FLOOR_Y, w: WORLD_W, h: 120 },
      { id: 'wl', kind: 'closing-left', x: 240, y: 60, w: 110, h: 360 },
      { id: 'wr', kind: 'closing-right', x: 610, y: 60, w: 110, h: 360 },
    ],
    hazards: [],
  },

  // 20. The Final Troll
  {
    id: 20,
    slug: 'final-troll',
    mechanic: 'final-troll',
    spawn: { x: 70, y: 380 },
    door: {
      x: 745,
      y: 360,
      w: 44,
      h: 60,
      locked: false,
      visible: true,
      hasLegs: false,
      targetX: 250,
      speed: 580,
      revealsCrown: true,
    },
    platforms: [
      { id: 'start', kind: 'solid', x: 0, y: FLOOR_Y, w: 220, h: 120 },
      { id: 'trap20', kind: 'collapse', x: 220, y: FLOOR_Y, w: 105, h: 120, triggerX: 195 },
      { id: 'main', kind: 'solid', x: 325, y: FLOOR_Y, w: 635, h: 120 },
    ],
    hazards: [
      {
        id: 'banner20',
        kind: 'fake-banner',
        x: 470,
        y: -90,
        w: 190,
        h: 72,
        active: true,
        triggered: false,
        vx: 0,
        vy: 0,
        solidWhenLanded: true,
        landed: false,
        landY: FLOOR_Y - 72,
        deathKey: 'fake-banner',
      },
    ],
    collectibles: [
      {
        id: 'crown',
        kind: 'crown',
        x: 845,
        y: 374,
        w: 38,
        h: 38,
        collected: false,
      },
    ],
  },
]
