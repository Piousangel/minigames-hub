export type Lang = 'en' | 'ko'

export type MedalTier = 'none' | 'bronze' | 'silver' | 'gold'

export type RankGrade = 'S' | 'A' | 'B' | 'C'

export type ChallengeMode = 'normal' | 'zero-trust'

export type CalloutKey =
  | 'calloutInverted'
  | 'calloutTooBig'
  | 'calloutSkip'
  | 'calloutCrown'
  | 'calloutUnlock'
  | 'calloutAgain'
  | 'calloutNotYet'
  | 'calloutShrink'
  | 'calloutSmash'
  | 'calloutFakeJump'
  | 'calloutRetryBanter'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export type PlatformKind =
  | 'solid'
  | 'collapse'
  | 'vanish'
  | 'invisible'
  | 'ice'
  | 'sticky'
  | 'spring'
  | 'ui-badge'
  | 'closing-left'
  | 'closing-right'

export interface Platform extends Rect {
  id: string
  kind: PlatformKind
  /** Trigger X threshold */
  triggerX?: number
  /** Current state for collapsing/vanishing/moving platforms */
  triggered?: boolean
  gone?: boolean
  timer?: number
  vy?: number
  /** Original rect for reset */
  ox: number
  oy: number
  /** Target X for sliding vanish step */
  slideToX?: number
  slideSpeed?: number
  /** Visible alpha for invisible bridge */
  alpha?: number
}

export type HazardKind =
  | 'spike-up'
  | 'spike-down'
  | 'spike-ceiling-drop'
  | 'fake-banner'
  | 'anvil'
  | 'saw'
  | 'fake-door-trap'
  | 'decoy-spike'

export interface Hazard extends Rect {
  id: string
  kind: HazardKind
  active: boolean
  triggered: boolean
  ox: number
  oy: number
  vx: number
  vy: number
  /** Optional trigger X threshold for multi-twist falling traps */
  triggerX?: number
  /** Optional label key for falling banner variants */
  labelKey?: 'calloutFakeClear' | 'calloutNotYet'
  /** When true, the hazard becomes a solid platform once landed (e.g. anvil!) */
  solidWhenLanded?: boolean
  landed?: boolean
  landY?: number
  /** For saw patrol bounds */
  minX?: number
  maxX?: number
  /** Death reason key */
  deathKey: string
}

export interface Collectible extends Rect {
  id: string
  kind: 'coin' | 'mushroom' | 'crown' | 'shrink'
  collected: boolean
  ox: number
  oy: number
  vx?: number
  minX?: number
  maxX?: number
}

export interface SwitchEntity extends Rect {
  id: string
  pressed: boolean
}

export interface DoorEntity extends Rect {
  ox: number
  oy: number
  locked: boolean
  visible: boolean
  hasLegs: boolean
  legPhase: number
  targetX?: number
  speed?: number
  runTriggered?: boolean
  isFake?: boolean
  /** Stage 9: secret exit on left wall */
  secretLeftExit?: boolean
  /** Stage 20: door runs away to reveal crown instead of clearing */
  revealsCrown?: boolean
  /** Stage 17: number of times giant player rammed the tiny door */
  bonkCount?: number
  /** Stage 17: doorframe shattered open */
  smashed?: boolean
}

export interface MirrorShadow extends Rect {
  active: boolean
  ox: number
  oy: number
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  life: number
  maxLife: number
  shape?: 'shard' | 'dust' | 'spark' | 'ring'
  rot?: number
  vrot?: number
  gravity?: number
}

export interface FloatingCallout {
  key: CalloutKey
  x: number
  y: number
  life: number
  maxLife: number
  color: string
}

export interface RoastPopup {
  reasonKey: string
  x: number
  y: number
  life: number
  maxLife: number
}

export interface DeathGhost {
  x: number
  y: number
  w: number
  h: number
  facing: -1 | 1
  timer: number
}

export interface InputState {
  left: boolean
  right: boolean
  jump: boolean
  /** Edge-triggered jump press for this tick */
  jumpPressed: boolean
  /** Optional fresh input edge to 0ms-skip remaining respawn delay */
  skipRespawn?: boolean
}

export interface PlayerState extends Rect {
  vx: number
  vy: number
  onGround: boolean
  onWall: -1 | 0 | 1
  facing: -1 | 1
  scale: number
  gravityDir: 1 | -1
  invertControls: boolean
  coyoteTimer: number
  jumpBufferTimer: number
  surprisedTimer: number
  squashX: number
  squashY: number
  alive: boolean
}

export interface StageDefinition {
  id: number
  slug: string
  parTimeSec: number
  parDeaths: number
  spawn: { x: number; y: number }
  door: Omit<DoorEntity, 'ox' | 'oy' | 'legPhase' | 'runTriggered' | 'bonkCount' | 'smashed'>
  platforms: Array<Omit<Platform, 'ox' | 'oy'>>
  hazards: Array<Omit<Hazard, 'ox' | 'oy'>>
  collectibles?: Array<Omit<Collectible, 'ox' | 'oy'>>
  switches?: SwitchEntity[]
  mirrorShadow?: { x: number; y: number }
  /** Special stage rule tag */
  mechanic:
    | 'floor-lies'
    | 'runaway-door'
    | 'ceiling-betrayal'
    | 'fake-victory'
    | 'greedy-coin'
    | 'vanishing-steps'
    | 'skip-button'
    | 'delayed-spikes'
    | 'backwards-exit'
    | 'stop-to-live'
    | 'gravity-flip'
    | 'invisible-bridge'
    | 'moving-goalpost'
    | 'mirror-shadow'
    | 'ui-platform'
    | 'slick-and-stick'
    | 'too-big'
    | 'bounce-trap'
    | 'closing-walls'
    | 'final-troll'
}

export interface DeathLogEntry {
  stageId: number
  reasonKey: string
  deathsTotal: number
}

export interface GameProgress {
  clearedStages: number[]
  totalDeaths: number
  deathsByStage: Record<number, number>
  bestTimeByStage: Record<number, number>
  medalByStage: Record<number, MedalTier>
  bestRunMs: number | null
  bestRunDeaths: number | null
  zeroTrustUnlocked: boolean
  zeroTrustBestStreak: number
  zeroTrustBestRunMs: number | null
}

export type SoundEvent =
  | 'jump'
  | 'land'
  | 'trap'
  | 'fake-victory'
  | 'slam'
  | 'death'
  | 'clear'
  | 'victory'
  | 'coin'
  | 'spring'
  | 'switch'
  | 'shrink'
  | 'smash'

export interface GameState {
  stageIndex: number // 0..19
  stage: StageDefinition
  mode: ChallengeMode
  player: PlayerState
  platforms: Platform[]
  hazards: Hazard[]
  collectibles: Collectible[]
  switches: SwitchEntity[]
  door: DoorEntity
  shadow: MirrorShadow | null
  particles: Particle[]
  callouts: FloatingCallout[]
  roastPopups: RoastPopup[]
  deathGhost: DeathGhost | null
  elapsedStageSec: number
  elapsedRunMs: number
  stageAttemptDeaths: number
  zeroTrustStreak: number
  respawnTimer: number
  respawnPopTimer: number
  clearTimer: number
  hitstopTimer: number
  screenShake: number
  status: 'playing' | 'respawning' | 'stage-clear' | 'victory'
  stageFlags: {
    skipPressed: boolean
    returnPhase: boolean
    teleported: boolean
    chaseTimer: number
    doorRevealedCrown: boolean
    returnCollapseTriggered: boolean
    decoyTriggered: boolean
    shrinkSpawned: boolean
    crownSpikeTriggered: boolean
    thirdSpikeTriggered: boolean
  }
  lastDeath: DeathLogEntry | null
  progress: GameProgress
  pendingSounds: SoundEvent[]
}
