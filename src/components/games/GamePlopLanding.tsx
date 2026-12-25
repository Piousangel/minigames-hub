'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ShareButtons } from '@/components/ShareButtons'
import { sendHit } from '@/lib/hit'
import {
  STAR_BONUS,
  CANCEL_DRAG_PX,
  cancelCharge,
  dailySeedFor,
  drainEvents,
  ensureIslands,
  flightPos,
  inputLocked,
  newGame,
  pingOf,
  powerAt,
  press,
  previewFracOf,
  previewPoints,
  rangeMax,
  release,
  tintOf,
  type EndReason,
  type Island,
  type PlopEvent,
  type PlopState,
} from '@/lib/games/plop/engine'
import { Fx as Particles } from '@/lib/games/slime/fx'
import {
  CHAR_S,
  FAIL_SHAKE,
  FeelClock,
  READY_X,
  RING_R,
  SEA_SHAKE,
  SEA_Y,
  SURF_Y,
  VH,
  VW,
  boardWidthCss,
  charScreenX,
  failFall,
  flagPoleOffset,
  flagSize,
  landFeel,
  missLabel,
  popScale,
  punchAt,
  scheduleResult,
  shakeAt,
  splashDrops,
  stepFrame,
  wobbleAt,
} from './plopFeel'
import {
  MILESTONE_CHIME,
  bannerAt,
  chimeDue,
  dustPuffs,
  islandsWord,
  landShadow,
  milestoneCrossed,
  milestoneLine,
  pushTrail,
  skyDriftX,
  skyLayerAlpha,
  skyTierOf,
  trailDot,
  type TrailPt,
} from './plopProgress'
import {
  PLOP_BOARD,
  PLOP_BTN,
  PLOP_BUTTONS,
  PLOP_HINT_POS,
  PLOP_HUD,
  PLOP_HUD_COUNT,
  PLOP_HUD_SMALL,
  PLOP_HUD_STYLE,
  PLOP_HUD_TINT,
  PLOP_MODE_BTN,
  PLOP_MODE_GROUP,
  PLOP_PILL,
  PLOP_PILLS,
  PLOP_ROOT,
  PLOP_TOP_BTN,
  PLOP_TOP_ROW,
  PlopHandIcon,
  PlopIslandIcon,
  PlopPoster,
  PlopRestartIcon,
  PlopSoundIcon,
} from './PlopPoster'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useGameSound } from '@/lib/sound/useGameSound'
import { usePlopAudio } from '@/lib/sound/usePlopAudio'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { todayUTC } from '@/lib/dailyDate'
import { GameOverlay } from '@/components/game-shell'
import { OverlayScoreSubmit } from '@/components/game-shell/OverlayScoreSubmit'
import { DailyResultSheet } from '@/components/daily/DailyResultSheet'
import { recordDoneInBrowser, type DailyResult } from '@/lib/daily/result'
import { hasLeaderboard } from '@/lib/leaderboard'
import { roundFont } from '@/app/roundFont'
import { siteConfig } from '@/lib/siteConfig'

type Mode = 'daily' | 'practice'
type Sprite = 'star' | 'plop-bg' | 'plop-island-wide' | 'plop-island-small' | 'plop-flower' | 'plop-flag' | 'mallang-idle' | 'mallang-happy' | 'mallang-dizzy'
const SPRITES: Sprite[] = ['star', 'plop-bg', 'plop-island-wide', 'plop-island-small', 'plop-flower', 'plop-flag', 'mallang-idle', 'mallang-happy', 'mallang-dizzy']

// 논리 해상도(VW×VH)·섬 윗면(SURF_Y)·캐릭터 화면 x 등 구도 상수는 plopFeel.ts(카드 759 구도 계산과 테스트가 같은 값을 쓴다).
const TOP_FRAC = { wide: 0.15, small: 0.13 }
const PETALS = ['#ff8fb1', '#ffc2d4', '#fff4f8', '#ffd23f'] as const
const END_TEXT: Record<Exclude<EndReason, null>, string> = {
  short: 'Splash! Too short',
  long: 'Splash! Too far',
  sunk: 'The island sank',
}
const TINT_FILL = ['', '#d4e2ff', '#7a78b4'] as const // 0 노을(없음) 1 새벽 2 밤
const TINT_NAME = ['Sunset', 'Dawn', 'Night'] as const

/** 스프라이트에 갈색 외곽선을 둘러 섬과 같은 톤으로 맞춘 캔버스(한 번만 만든다). */
const outlineCache = new Map<HTMLImageElement, { cv: HTMLCanvasElement; pad: number }>()
function outlined(img: HTMLImageElement): { cv: HTMLCanvasElement; pad: number } | null {
  if (!img.complete || !img.naturalWidth) return null
  const hit = outlineCache.get(img)
  if (hit) return hit
  const pad = 14
  const w = img.naturalWidth
  const h = img.naturalHeight
  const sil = document.createElement('canvas')
  sil.width = w
  sil.height = h
  const sc = sil.getContext('2d')
  const out = document.createElement('canvas')
  out.width = w + pad * 2
  out.height = h + pad * 2
  const oc = out.getContext('2d')
  if (!sc || !oc) return null
  sc.drawImage(img, 0, 0)
  sc.globalCompositeOperation = 'source-in'
  sc.fillStyle = '#5b3a1e'
  sc.fillRect(0, 0, w, h)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    oc.drawImage(sil, pad + Math.cos(a) * 11, pad + Math.sin(a) * 11)
  }
  oc.drawImage(img, pad, pad)
  const res = { cv: out, pad }
  outlineCache.set(img, res)
  return res
}
/** 비행 잔상용 작은 사본(한 번만 만든다) — 큰 스프라이트를 프레임마다 여러 번 줄여 그리지 않게 */
const ghostCache = new Map<HTMLImageElement, HTMLCanvasElement>()
function ghost(img: HTMLImageElement): CanvasImageSource {
  const hit = ghostCache.get(img)
  if (hit) return hit
  const cv = document.createElement('canvas')
  cv.width = 96
  cv.height = 96
  const c = cv.getContext('2d')
  if (!c) return img
  c.drawImage(img, 0, 0, 96, 96)
  ghostCache.set(img, cv)
  return cv
}
const seedForDay = (iso: string) => dailySeedFor(Number(iso.replace(/-/g, '')))
const freshSeed = () => (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0
/** 일일 번호(2026-11-18 = #1). */
const dailyNumber = (iso: string) => Math.max(1, Math.floor((Date.parse(iso + 'T00:00:00Z') - Date.UTC(2026, 10, 17)) / 86_400_000))

function loadNum(key: string): number {
  try {
    const n = Number(localStorage.getItem(key) ?? 0)
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0
  } catch {
    return 0
  }
}
function saveNum(key: string, v: number) {
  try {
    localStorage.setItem(key, String(v))
  } catch {
    // ignore
  }
}

/** 이 게임만의 연출 조각(물결·섬광·꽃잎·떠오르는 글자). 반짝이·물방울·별은 Slime의 Fx(Particles)를 쓴다. 시간은 화면 시계(ms). */
interface Bit {
  kind: 'ripple' | 'flash' | 'petal' | 'pop' | 'dust'
  x: number // 세계 x
  y: number // 세계 y(위가 +)
  vx: number
  vy: number
  born: number
  life: number
  text?: string
  color?: string
  /** pop: 글자 px, ripple: 퍼지는 반지름, petal: 꽃잎 반지름, dust: 처음 반지름 */
  size?: number
  rot?: number
  vr?: number
}

/** 그리기용 화면 상태(판마다 새로 만든다). 시각은 모두 화면 시계(FeelClock) 기준. */
const freshVis = (cam: number) => ({
  cam,
  landAt: -1e9,
  happyUntil: 0,
  overAt: -1e9,
  sinkTotal: 0,
  lastTickP: 0,
  /** 착지 손맛: 펀치 세기·중심, 섬 출렁임 폭, 착지 찌그러짐 */
  punch: 0,
  punchX: 0,
  wobble: 0,
  squash: 0.28,
  /** 흔들림 */
  shakeAt: -1e9,
  shake: 0,
  shakeDur: 0,
  /** 실패: 물에 닿아 물보라를 냈는가 */
  seaSplash: false,
  /** 처음 바람 말풍선: 대상 섬 번호와 뜬 시각 */
  windTipFor: -1,
  windTipAt: -1e9,
  /** 2차 진행감: 마지막으로 본 착지 수, 10섬 배너(뜬 시각·수), 효과음(시작 시각·울린 음 수), 하늘 레이어(단계·열린 시각) */
  landedSeen: 0,
  bannerAt: -1e9,
  bannerM: 0,
  chimeAt: -1e9,
  chimeN: MILESTONE_CHIME.length as number,
  skyTier: 0,
  skyAt: -1e9,
  /** 비행 잔상(세계 좌표) */
  trail: [] as TrailPt[],
})

function buzz(ms: number) {
  try {
    if (ms > 0 && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(ms)
  } catch {
    // ignore
  }
}

interface Ui {
  phase: PlopState['phase']
  score: number
  landed: number
  perfects: number
  streak: number
  reason: EndReason
}
const uiOf = (s: PlopState): Ui => ({ phase: s.phase, score: s.score, landed: s.landed, perfects: s.perfects, streak: s.streak, reason: s.endReason })

export function GamePlopLanding({ storageKey }: { storageKey: string }) {
  const [ui, setUi] = useState<Ui | null>(null)
  const [mode, setMode] = useState<Mode>('practice')
  const [firstDone, setFirstDone] = useState(true)
  const [best, setBest] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const [armed, setArmed] = useState(true)
  const [ready, setReady] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [showShare, setShowShare] = useState(false)
  // Daily 판의 결과 시트(R5). 연습 판은 예전 오버레이 그대로.
  const [daily, setDaily] = useState<DailyResult | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  // 실패 장면을 다 보여 준 뒤에야 결과 창(연습 오버레이·데일리 시트)을 띄운다(카드 759 P1)
  const [resultShown, setResultShown] = useState(false)
  // 판 윗변의 문서 y — 1366×768에서 판 아래끝이 첫 화면에 들도록 판 폭을 남은 세로 공간에 맞춘다(P4)
  const [boardTop, setBoardTop] = useState<number | null>(null)
  const { muted, toggleMuted } = useGameSound()
  const { play, unlock, startBgm, warm } = usePlopAudio(muted)
  // 첫 누름의 unlock이 AudioContext를 만들며 그 프레임을 멈췄다(카드 759). 판을 여는 동안 쉬는 틈에 미리 만들고(소리·BGM 없음), 누를 때 unlock이 깨운다
  useIdleWarm(warm, !muted)
  const { reduced, reducedRef } = useReducedMotion()

  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stRef = useRef<PlopState | null>(null)
  const modeRef = useRef<Mode>('practice')
  const dayRef = useRef('')
  const imgs = useRef<Partial<Record<Sprite, HTMLImageElement>>>({})
  const fx = useRef<Bit[]>([])
  const vis = useRef(freshVis(-charScreenX('ready')))
  const input = useRef({ id: -1, downY: 0, cancel: false, keyDown: false })
  const bestRef = useRef(0)
  const doneRef = useRef(false)
  const playedRef = useRef(false)
  const lastScore = useRef(0)
  const mutedRef = useRef(muted)
  const readyRef = useRef(false)
  const overRef = useRef(false)
  const resultShownRef = useRef(false)
  const armedRef = useRef(true)
  const sheetOpenRef = useRef(false)
  /** 판 번호: 예약된 결과 창이 다른(새) 판 위로 뜨지 않게 */
  const genRef = useRef(0)
  /** 처음 바람 말풍선은 이 페이지에서 한 번만(메모리만, 저장 안 함) */
  const windTipDone = useRef(false)
  // 화면 시계(hit-stop)·입자는 판이 바뀌어도 같은 객체를 쓴다
  const [clock] = useState(() => new FeelClock())
  const [parts] = useState(() => new Particles())

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  const deal = useCallback((m: Mode) => {
    modeRef.current = m
    dayRef.current = todayUTC()
    const seed = m === 'daily' ? seedForDay(dayRef.current) : freshSeed()
    const st = newGame(seed)
    ensureIslands(st, 6)
    stRef.current = st
    startBgm(tintOf(seed)) // 첫 입력(unlock) 전이면 틴트만 기억한다
    fx.current = []
    parts.clear()
    vis.current = freshVis(-charScreenX('ready'))
    input.current = { id: -1, downY: 0, cancel: false, keyDown: false }
    doneRef.current = false
    genRef.current += 1
    lastScore.current = 0
    setArmed(true)
    setResultShown(false)
    setNewBest(false)
    setShowShare(false)
    setDaily(null)
    setSheetOpen(false)
    setAnnounce('')
    setUi(uiOf(st))
  }, [startBgm, parts])

  // 스프라이트 로드 + 첫 판(처음 방문이면 연습 고정, 데일리는 첫 판 뒤에 열린다)
  useEffect(() => {
    let alive = true
    let left = SPRITES.length
    for (const n of SPRITES) {
      const im = new Image()
      im.onload = im.onerror = () => {
        if (--left === 0 && alive) setReady(true)
      }
      im.src = `/art/${n}.webp`
      imgs.current[n] = im
    }
    const b = loadNum(storageKey)
    bestRef.current = b
    setBest(b)
    let played = false
    try {
      played = localStorage.getItem('plop:played') === '1'
    } catch {
      // ignore
    }
    playedRef.current = played
    setFirstDone(played)
    const m: Mode = played ? 'daily' : 'practice'
    setMode(m)
    deal(m)
    return () => {
      alive = false
    }
  }, [storageKey, deal])

  /** 이벤트 → 소리·연출. now는 화면 시계(ms) — hit-stop 동안 멈춘다. 엔진 상태는 읽기만 한다. */
  const handle = useCallback(
    (events: PlopEvent[], s: PlopState, now: number) => {
      const v = vis.current
      const f = s.flight
      const reducedNow = reducedRef.current
      parts.calm = reducedNow
      // 같은 틱 착지 문장의 덧붙임(바람 안내·10섬 알림) — 별 섬 문장이 뒤에 와도 잃지 않게 이어 붙인다(카드 759)
      let landedExtra = ''
      for (const e of events) {
        if (e === 'cancel') play('cancel')
        else if (e === 'launch') {
          play('launch')
          if (f?.starTry) sendHit('plop-landing', 'star_try')
        }
        else if (e === 'warn') play('warn')
        else if (e === 'sunk') {
          play('sunk')
          v.overAt = now
          v.shakeAt = now
          v.shake = reducedNow ? 0 : FAIL_SHAKE.amp * 0.7
          v.shakeDur = FAIL_SHAKE.dur
          const isl = s.islands[s.cur]
          splashDrops(parts, isl.cx - isl.halfW * 0.6, SURF_Y + 6, 7)
          splashDrops(parts, isl.cx + isl.halfW * 0.6, SURF_Y + 6, 7)
          setAnnounce(END_TEXT.sunk)
        } else if (e === 'perfect' || e === 'good') {
          const perfect = e === 'perfect'
          const feel = landFeel(e, s.streak, reducedNow)
          if (perfect) play('perfect', s.streak)
          else play('good')
          v.landAt = now
          v.happyUntil = perfect ? now + 650 : 0
          v.sinkTotal = s.sinkLeftMs
          // 착지 손맛(P2): 화면만 잠깐 멈추고(엔진 tick은 실제 dt 그대로) 카메라 펀치·섬 출렁임·꽃잎·진동
          clock.stop(feel.stopMs)
          v.punch = feel.punch
          v.wobble = feel.wobble
          v.squash = perfect ? 0.28 : 0.18
          v.trail.length = 0
          if (!mutedRef.current) buzz(feel.vibrateMs)
          if (f) {
            v.punchX = f.landX
            // 착지 먼지(2차): 발밑에서 양옆으로(움직임 줄이기면 1/3)
            for (const d of dustPuffs(e, reducedNow)) fx.current.push({ kind: 'dust', x: f.landX + d.dx, y: 3, vx: d.vx, vy: d.vy, born: now, life: d.life, size: d.r })
            if (!reducedNow) {
              fx.current.push({ kind: 'ripple', x: f.landX, y: -6, vx: 0, vy: 0, born: now, life: 650, size: perfect ? 78 : 56 })
              fx.current.push({ kind: 'flash', x: f.landX, y: -4, vx: 0, vy: 0, born: now, life: perfect ? 200 : 140, size: perfect ? 1 : 0.6 })
            }
            parts.sparks(f.landX, SURF_Y - 30, feel.sparks, perfect ? '#ffd95a' : '#fff3dc', perfect ? 260 : 150, perfect ? 0.6 : 0.4)
            if (perfect) parts.ring(f.landX, SURF_Y - 34, '#fff3dc', 66, 0.32)
            // 꽃잎: 캐릭터 둘레에서 위쪽 부채꼴로 터져 둥실 떠올랐다가 흔들리며 떨어진다(Perfect만, 콤보가 길수록 많게)
            const n = reducedNow ? Math.ceil(feel.petals / 3) : feel.petals
            for (let i = 0; i < n; i++) {
              const a = Math.PI * (0.08 + 0.84 * ((i + Math.random() * 0.8) / n))
              const sp = 200 + Math.random() * 180
              fx.current.push({
                kind: 'petal',
                x: f.landX + Math.cos(a) * 18,
                y: 40 + Math.sin(a) * 18,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp,
                born: now,
                life: 1000 + Math.random() * 400,
                color: PETALS[i % PETALS.length],
                size: 5 + Math.random() * 2.5,
                rot: Math.random() * 6,
                vr: (Math.random() - 0.5) * 12,
              })
            }
            fx.current.push({ kind: 'pop', x: f.landX, y: 122, vx: 0, vy: 40, born: now, life: 950, text: perfect ? `Perfect +${s.score - (lastScore.current) - (f?.starBonus ?? 0)}` : '+1', color: perfect ? '#ffc933' : '#fff3dc', size: feel.textPx })
          }
          const head = perfect ? `Perfect, ${s.score} points` : `Landed, ${s.score} points`
          let extra = ''
          // 처음 바람이 부는 섬 앞: 한 번만 말풍선(P5). 저장하지 않는다(이 페이지 메모리만).
          const nx = s.islands[s.cur + 1]
          if (!windTipDone.current && nx && nx.wind !== 0) {
            windTipDone.current = true
            v.windTipFor = s.cur + 1
            v.windTipAt = now
            extra += `. ${windTipText(nx.wind)}`
          }
          // 10섬마다(2차): 배너·효과음·하늘 레이어 하나 더. 착지 수만 본다(시드·tintOf·점수 그대로).
          const m = milestoneCrossed(v.landedSeen, s.landed)
          v.landedSeen = s.landed
          if (m) {
            v.bannerAt = now
            v.bannerM = m
            v.chimeAt = now
            v.chimeN = 0
            const tier = skyTierOf(s.landed)
            if (tier !== v.skyTier) {
              v.skyTier = tier
              v.skyAt = now
            }
            const line = milestoneLine(m)
            extra += `. ${line.title} ${line.sub}`
          }
          landedExtra = extra
          setAnnounce(head + extra)
          lastScore.current = s.score
        } else if (e === 'star') {
          play('star')
          sendHit('plop-landing', 'star_hit')
          if (f) {
            fx.current.push({ kind: 'pop', x: f.landX, y: 172, vx: 0, vy: 40, born: now, life: 1100, text: `⭐ Star +${STAR_BONUS}` })
            parts.stars(f.landX, SURF_Y - 40, 9)
          }
          setAnnounce(`Star island! Plus ${STAR_BONUS}, ${s.score} points${landedExtra}`)
        } else if (e === 'miss') {
          // 실패 장면(P1): t=0ms엔 짧은 미끄럼음('slip'), 실제 수면 충돌(~260ms) 시점에 'splash'를 재생해 시청각 싱크를 맞춘다
          play('slip')
          v.overAt = now
          v.shakeAt = now
          v.shake = reducedNow ? 0 : FAIL_SHAKE.amp
          v.shakeDur = FAIL_SHAKE.dur
          v.seaSplash = false
          if (f) parts.ring(f.landX, SURF_Y + 22, '#ff6b57', 38, 0.35) // ✕ 자리에 붉은 고리
          const reason = s.endReason
          setAnnounce(`${reason ? END_TEXT[reason] : 'Run over'}${f ? `. ${missLabel(f.dx, f.wind)}` : ''}`)
        }
      }
      setUi(uiOf(s))
    },
    [play, reducedRef, clock, parts],
  )

  // ── 그리기 ──
  /** real = rAF 시각(충전 게이지처럼 입력 시각과 비교하는 값), now = 화면 시계(연출), vdt = 이번 프레임 화면 dt */
  const draw = useCallback(
    (real: number, now: number, vdt: number) => {
      const cv = canvasRef.current
      const st = stRef.current
      if (!cv || !st) return
      const ctx = cv.getContext('2d')
      if (!ctx) return
      const k = cv.width / VW
      ctx.setTransform(k, 0, 0, k, 0, 0)
      const v = vis.current
      const im = imgs.current
      const f = st.flight
      const reducedNow = reducedRef.current
      const font = getComputedStyle(cv).fontFamily
      const tOver = now - v.overAt

      // 캐릭터 위치(세계 좌표)
      const cur = st.islands[st.cur]
      let cx = cur.cx
      let cy = 0
      let fly = false
      let fall: ReturnType<typeof failFall> | null = null
      const sinkDip = st.phase === 'over' && st.endReason === 'sunk' ? 220 * (Math.max(0, tOver) / 1000) ** 2 : 0
      if (st.phase === 'flying' && f) {
        const p = flightPos(f.fromX, f.p, f.wind, f.tMs)
        cx = p.x
        cy = p.y
        fly = true
      } else if (st.phase === 'over' && f) {
        if (st.endReason === 'sunk') {
          cx = cur.cx
          cy = -sinkDip // 가라앉는 섬에 실려 내려간다
        } else {
          fall = failFall(tOver, reducedNow)
          cx = f.landX
          cy = -fall.dy
        }
      }
      // 카메라(P3): 대기 중엔 링까지 판 안에 드는 x(READY_X), 비행 FLY_X, 실패 장면 OVER_X(plopFeel.charScreenX). 화면 시계로 따라가 hit-stop 동안은 함께 멈춘다.
      const target = cx - charScreenX(st.phase)
      v.cam += (target - v.cam) * (1 - Math.exp(-vdt / 180))
      const cam = v.cam
      const sx = (x: number) => x - cam
      const sy = (y: number) => SURF_Y - y

      // 배경 + 시간대 틴트(흔들림·펀치 밖 — 하늘은 가만히 있다)
      const bg = im['plop-bg']
      if (bg?.complete && bg.naturalWidth) ctx.drawImage(bg, 0, 0, VW, VH)
      else {
        ctx.fillStyle = '#ff9d7a'
        ctx.fillRect(0, 0, VW, VH)
      }
      // 첫 3초(섬 0~9)부터 살아 있는 원경 구름 + 10섬마다 열리는 하늘 레이어(구름·무지개는 틴트 아래, 별·오로라·수면 파동은 틴트 위)
      drawAmbientUnder(ctx, now, cam, reducedNow)
      if (v.skyTier > 0) drawSky(ctx, 'under', v.skyTier, now - v.skyAt, now, cam, reducedNow)
      const tint = tintOf(st.seed)
      if (tint > 0) {
        ctx.save()
        ctx.globalCompositeOperation = 'multiply'
        ctx.fillStyle = TINT_FILL[tint]
        ctx.fillRect(0, 0, VW, VH)
        ctx.restore()
      }
      drawAmbientOver(ctx, now, tint, reducedNow)
      if (v.skyTier > 2) drawSky(ctx, 'over', v.skyTier, now - v.skyAt, now, cam, reducedNow)

      // 실패하면 물에 닿는 순간 물보라·첨벙 소리·물결·작은 흔들림(한 번, 시청각 0ms 싱크)
      if (fall?.under && f && !v.seaSplash) {
        v.seaSplash = true
        play('splash')
        parts.calm = reducedNow
        splashDrops(parts, f.landX, SEA_Y, 22)
        if (!reducedNow) {
          fx.current.push({ kind: 'flash', x: f.landX, y: SURF_Y - SEA_Y - 2, vx: 0, vy: 0, born: now, life: 280, size: 1.1 })
          fx.current.push({ kind: 'ripple', x: f.landX, y: SURF_Y - SEA_Y - 4, vx: 0, vy: 0, born: now, life: 700, size: 64 })
          fx.current.push({ kind: 'ripple', x: f.landX, y: SURF_Y - SEA_Y - 4, vx: 0, vy: 0, born: now + 140, life: 700, size: 96 })
          v.shakeAt = now
          v.shake = SEA_SHAKE.amp
          v.shakeDur = SEA_SHAKE.dur
        }
      }

      // 세계: 흔들림 + 착지 펀치(움직임 줄이기면 둘 다 0)
      ctx.save()
      const sh = shakeAt(now - v.shakeAt, v.shake, v.shakeDur)
      if (sh.x || sh.y) ctx.translate(sh.x, sh.y)
      const pu = punchAt(now - v.landAt, v.punch)
      if (pu) {
        const px = sx(v.punchX)
        const py = SURF_Y - 30
        ctx.translate(px, py)
        ctx.scale(1 + pu, 1 + pu)
        ctx.translate(-px, -py)
      }

      // 섬
      const standing = st.phase === 'ready' || st.phase === 'charging'
      const landDip = standing ? wobbleAt(now - v.landAt, v.wobble) : 0
      for (let i = Math.max(0, st.cur - 1); i <= st.cur + 4 && i < st.islands.length; i++) {
        const isl = st.islands[i]
        const x = sx(isl.cx)
        if (x < -260 || x > VW + 260) continue
        const dip = i === st.cur ? sinkDip + landDip : 0
        drawIsland(ctx, im, isl, x, SURF_Y + dip)
        // 바람 깃발(P5): 좌/우 판정은 카메라와 무관한 대기 기준 화면 좌표(standingX)로 고정해 비행 중 스냅을 막고, 꽃보다 먼저(뒤에) 그려 목표를 가리지 않는다
        if (i === st.cur + 1 && isl.wind !== 0 && st.phase !== 'over') {
          const standingX = READY_X + (isl.cx - cur.cx)
          const poleOffset = flagPoleOffset(standingX, isl.halfW, isl.wind, READY_X + cur.halfW)
          drawFlag(ctx, im, isl, x + poleOffset, SURF_Y, now, reducedNow)
        }
        if (isl.star && i > st.cur) {
          // 별 섬 표시: 섬 위에 떠서 살짝 오르내리는 별(건너뛰기 보너스 +4)
          const sp = im['star']
          const sz = 38
          const bob = reducedNow ? 0 : Math.sin(now / 380 + i) * 3
          if (sp?.complete && sp.naturalWidth) ctx.drawImage(sp, x - sz / 2, SURF_Y - 112 + bob, sz, sz)
          else {
            // 이미지가 아직/끝내 안 왔어도 별 표시는 사라지지 않게 글자로 대체
            ctx.font = `${sz}px sans-serif`
            ctx.textAlign = 'center'
            ctx.fillText('⭐', x, SURF_Y - 80 + bob)
          }
        }
        if (i >= 1) {
          const fl = im['plop-flower']
          if (fl?.complete && fl.naturalWidth) {
            const h = 56
            const w = (fl.naturalWidth / fl.naturalHeight) * h
            if (i === st.cur + 1 && st.phase !== 'over') {
              // 다음 섬의 꽃: 노란 후광이 숨 쉬듯 번져 '여기가 목표'임을 알려 준다
              const pulse = reducedNow ? 0.5 : 0.5 + 0.5 * Math.sin(now / 420)
              const gr = ctx.createRadialGradient(x, SURF_Y + dip - h * 0.55, 4, x, SURF_Y + dip - h * 0.55, 46 + 8 * pulse)
              gr.addColorStop(0, 'rgba(255,236,150,0.85)')
              gr.addColorStop(1, 'rgba(255,236,150,0)')
              ctx.fillStyle = gr
              ctx.fillRect(x - 70, SURF_Y + dip - h - 40, 140, h + 80)
            }
            const sway = reducedNow ? 0 : Math.sin(now / 500 + i) * 0.05
            ctx.save()
            ctx.translate(x, SURF_Y + dip + 3)
            ctx.rotate(sway)
            ctx.drawImage(fl, -w / 2, -h, w, h)
            ctx.restore()
          }
        }
      }
      const nxt = st.islands[st.cur + 1]

      // 착지 예정 그림자(2차): 착지할 자리(빗나가면 물 위)에 내려올수록 진하고 좁게. 정보라 움직임 줄이기에서도 그린다.
      if (fly && f) {
        const shd = landShadow(f.tMs / f.durMs, f.kind)
        ctx.save()
        ctx.beginPath()
        ctx.ellipse(sx(f.landX), shd.y, shd.rx, shd.ry, 0, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(58,36,16,${shd.alpha})`
        ctx.fill()
        ctx.lineWidth = 2
        ctx.strokeStyle = `rgba(255,243,220,${shd.alpha})`
        ctx.stroke()
        ctx.restore()
      }

      // 처음 바람이 부는 섬: 말풍선 한 번(그 섬으로 뛰기 전까지)
      if (nxt && v.windTipFor === st.cur + 1 && standing) drawWindTip(ctx, sx(nxt.cx), nxt.wind, now - v.windTipAt, font, reducedNow)

      // 가라앉는 섬 링
      if (st.cur >= 1 && st.sinkLeftMs > 0 && standing) {
        const total = Math.max(1, v.sinkTotal || st.sinkLeftMs)
        const ratio = Math.min(1, st.sinkLeftMs / total)
        const urgent = st.sinkLeftMs <= 1000
        const x = sx(cur.cx)
        ctx.save()
        ctx.lineWidth = 5
        ctx.lineCap = 'round'
        ctx.strokeStyle = 'rgba(40,20,60,0.35)'
        ctx.beginPath()
        ctx.ellipse(x, SURF_Y + 4 + landDip, cur.halfW + 14, 15, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.strokeStyle = urgent ? (Math.floor(now / 160) % 2 ? '#ff5a4a' : '#ffb0a0') : '#fff3dc'
        ctx.beginPath()
        ctx.ellipse(x, SURF_Y + 4 + landDip, cur.halfW + 14, 15, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio)
        ctx.stroke()
        ctx.restore()
      }

      // 첫 화면 안내: 다음 섬 꽃까지 이어지는 점선이 반짝이며 '목표 지점'을 보여 준다(첫 점프 전까지)
      if (st.phase === 'ready' && st.holds.length === 0 && st.landed === 0 && nxt && !reducedNow) {
        const pStar = Math.min(1, (nxt.cx - cur.cx) / rangeMax(nxt.wind))
        const pts = previewPoints(cur.cx, pStar, nxt.wind, 1, 22)
        pts.forEach((pt, i) => {
          if (i === 0 || i === pts.length - 1) return
          const wave = 0.35 + 0.65 * Math.max(0, Math.sin(now / 260 - i * 0.55))
          ctx.globalAlpha = 0.95 * wave
          ctx.fillStyle = '#fff3dc'
          ctx.strokeStyle = '#5b3a1e'
          ctx.lineWidth = 2.5
          ctx.beginPath()
          ctx.arc(sx(pt.x), sy(pt.y + 30), 5.4, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
        })
        ctx.globalAlpha = 1
      }

      // 점선 미리보기(충전 중: 바람 반영 궤적의 앞 40%)
      const holding = st.phase === 'charging'
      // 게이지는 입력 시각(event.timeStamp)과 같은 실제 시계로 잰다(화면 시계 아님)
      const pNow = holding ? powerAt(real - st.chargeStartMs, pingOf(st.cur + 1)) : 0
      if (holding && nxt && !input.current.cancel && pNow > 0.05) {
        const pts = previewPoints(cur.cx, pNow, nxt.wind, previewFracOf(st.cur + 1), 10)
        pts.forEach((pt, i) => {
          if (i === 0) return
          const wave = reducedNow ? 1 : 0.6 + 0.4 * Math.sin(now / 120 - i * 0.9)
          ctx.globalAlpha = Math.max(0.35, 1 - i / 16) * wave
          ctx.lineWidth = 3
          ctx.strokeStyle = '#5b3a1e'
          ctx.fillStyle = '#fff3dc'
          ctx.beginPath()
          ctx.arc(sx(pt.x), sy(pt.y + 30), 6.2 - i * 0.14, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
        })
        ctx.globalAlpha = 1
        if (pNow - v.lastTickP > 0.2 || pNow < v.lastTickP) {
          v.lastTickP = pNow
          play('charge', pNow)
        }
      }

      // 캐릭터
      let sprite: Sprite = 'mallang-idle'
      let sqx = 1
      let sqy = 1
      let rot = 0
      if (st.phase === 'over') sprite = 'mallang-dizzy'
      else if (now < v.happyUntil) sprite = 'mallang-happy'
      if (holding) {
        const sq = input.current.cancel ? 0 : pNow
        sqy = 1 - 0.38 * sq
        sqx = 1 + 0.26 * sq
      } else if (fly && f) {
        const t = f.tMs / f.durMs
        sqy = t < 0.5 ? 1.1 : 0.96
        sqx = t < 0.5 ? 0.93 : 1.04
        rot = (t - 0.5) * 0.5
      } else if (fall && f) {
        // 떨어지는 동안 늘어났다가 물에 닿으면 납작해진다
        rot = fall.rot * (f.dx < 0 ? -1 : 1)
        sqy = fall.under ? 0.94 : 1.1
        sqx = fall.under ? 1.06 : 0.92
      } else if (st.phase === 'ready' && !reducedNow) {
        const tl = now - v.landAt
        if (tl < 600) {
          // 착지 찌그러짐: 닿는 순간이 가장 납작하다(hit-stop 동안 이 장면에서 멈춘다)
          const a = Math.exp(-tl / 140) * Math.cos(tl / 38) * v.squash
          sqy = 1 - a
          sqx = 1 + a
        } else {
          const b = Math.sin(now / 420) * 0.025
          sqy = 1 + b
          sqx = 1 - b
        }
      }
      const spr = im[sprite]
      // 비행 잔상(2차): 지나온 자리에 흐린 말랑(오래될수록 작고 흐림). 움직임 줄이기면 남기지 않는다.
      if (fly) pushTrail(v.trail, cx, cy, now, reducedNow)
      else v.trail.length = 0
      if (v.trail.length && spr?.complete && spr.naturalWidth) {
        const g = ghost(spr)
        ctx.save()
        v.trail.forEach((pt, i) => {
          const d = trailDot(i, v.trail.length)
          const s = CHAR_S * d.scale
          ctx.globalAlpha = d.alpha
          ctx.drawImage(g, sx(pt.x) - s / 2, sy(pt.y) + 4 - s * 0.96, s, s)
        })
        ctx.restore()
      }
      // 입자(Slime Fx — x는 세계 x, y는 화면 y로 넣었으니 카메라만큼만 옮긴다). 캐릭터 뒤에서 퍼진다.
      ctx.save()
      ctx.translate(-cam, 0)
      parts.draw(ctx)
      ctx.restore()

      if (spr?.complete && spr.naturalWidth) {
        ctx.save()
        if (fall?.under) {
          // 물속: 수면(SEA_Y) 아래는 가려 가라앉는 것처럼 보인다
          ctx.beginPath()
          ctx.rect(-40, -40, VW + 80, SEA_Y + 46)
          ctx.clip()
          ctx.globalAlpha = fall.alpha
        }
        ctx.translate(sx(cx), sy(cy) + 4 + (standing ? landDip : 0))
        ctx.rotate(rot)
        ctx.scale(sqx, sqy)
        const o = outlined(spr)
        if (o) {
          const sc = CHAR_S / spr.naturalWidth
          const padPx = o.pad * sc
          ctx.drawImage(o.cv, -CHAR_S / 2 - padPx, -CHAR_S * 0.96 - padPx, o.cv.width * sc, o.cv.height * sc)
        } else ctx.drawImage(spr, -CHAR_S / 2, -CHAR_S * 0.96, CHAR_S, CHAR_S)
        ctx.restore()
      }

      // 이 게임 연출 조각
      const keep: Bit[] = []
      for (const e of fx.current) {
        const t = now - e.born
        if (t > e.life) continue
        keep.push(e)
        if (t < 0) continue // 늦게 시작하는 두 번째 물결
        const ts = t / 1000
        const a = e.kind === 'pop' ? (t / e.life < 0.6 ? 1 : 1 - (t / e.life - 0.6) / 0.4) : 1 - t / e.life
        ctx.save()
        ctx.globalAlpha = Math.max(0, a)
        if (e.kind === 'ripple') {
          ctx.strokeStyle = '#fff3dc'
          ctx.lineWidth = 3
          ctx.beginPath()
          const r = 10 + (1 - a) * (e.size ?? 70)
          ctx.ellipse(sx(e.x), sy(e.y), r, r * 0.28, 0, 0, Math.PI * 2)
          ctx.stroke()
        } else if (e.kind === 'flash') {
          const s = e.size ?? 1
          ctx.globalAlpha = Math.max(0, a) * 0.85
          ctx.fillStyle = '#fffbe8'
          ctx.beginPath()
          ctx.ellipse(sx(e.x), sy(e.y), (34 + 26 * (1 - a)) * s, (10 + 5 * (1 - a)) * s, 0, 0, Math.PI * 2)
          ctx.fill()
        } else if (e.kind === 'petal') {
          // 위로 터졌다가 천천히 흔들리며 떨어진다
          const damp = (1 - Math.exp(-2.2 * ts)) / 2.2 // 공기 저항: 처음엔 빠르게 퍼지고 곧 둥실
          const px = sx(e.x + e.vx * damp + Math.sin(ts * 7 + (e.rot ?? 0)) * 5 * Math.min(1, ts * 3))
          const py = sy(e.y + e.vy * damp - 80 * ts * ts)
          ctx.globalAlpha = Math.min(1, Math.max(0, a) * 2)
          ctx.translate(px, py)
          ctx.rotate((e.rot ?? 0) + (e.vr ?? 0) * ts)
          const r = e.size ?? 5
          ctx.fillStyle = e.color ?? '#ffc2d4'
          ctx.strokeStyle = 'rgba(91,58,30,0.55)'
          ctx.lineWidth = 1.2
          ctx.beginPath()
          ctx.ellipse(0, 0, r, r * 0.55, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
        } else if (e.kind === 'dust') {
          // 착지 먼지: 외곽선 없는 부드러운 크림 반투명 구름 퍼프로 퍼지며 사라진다
          const damp = (1 - Math.exp(-4.5 * ts)) / 4.5
          const r = (e.size ?? 6) * (1 + 1.15 * (t / e.life))
          const px = sx(e.x + e.vx * damp)
          const py = sy(e.y + e.vy * damp)
          const alpha = Math.max(0, a) * 0.72
          const g = ctx.createRadialGradient(px, py, r * 0.12, px, py, r)
          g.addColorStop(0, `rgba(255,246,228,${alpha.toFixed(3)})`)
          g.addColorStop(0.62, `rgba(255,246,228,${(alpha * 0.65).toFixed(3)})`)
          g.addColorStop(1, 'rgba(255,246,228,0)')
          ctx.globalAlpha = 1
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(px, py, r, 0, Math.PI * 2)
          ctx.fill()
        } else if (e.kind === 'pop' && e.text) {
          ctx.font = `700 ${Math.round(e.size ?? 25)}px ${font}`
          const half = ctx.measureText(e.text).width / 2 + 10 // 큰 콤보 글자도 판 밖으로 잘리지 않게
          const x = Math.min(VW - half, Math.max(half, sx(e.x + e.vx * ts)))
          const y = sy(e.y + e.vy * ts)
          const s = popScale(t, reducedNow)
          ctx.translate(x, y)
          ctx.scale(s, s)
          ctx.textAlign = 'center'
          ctx.lineWidth = 6
          ctx.lineJoin = 'round'
          ctx.strokeStyle = '#7a3b24'
          ctx.fillStyle = e.color ?? '#fff3dc'
          ctx.strokeText(e.text, 0, 0)
          ctx.fillText(e.text, 0, 0)
        }
        ctx.restore()
      }
      fx.current = keep

      // 실패 표시: 떨어진 자리 ✕ + "62% too short"(정보라 움직임 줄이기에서도 그대로, 등장 튕김만 끈다)
      if (st.phase === 'over' && f && f.kind === 'miss') {
        const label = missLabel(f.dx, f.wind)
        const s = popScale(tOver, reducedNow)
        ctx.save()
        ctx.font = `700 17px ${font}`
        const w = ctx.measureText(label).width + 24
        const gx = Math.min(VW - w / 2 - 8, Math.max(w / 2 + 8, sx(f.landX)))
        ctx.translate(gx, SURF_Y + 22)
        ctx.scale(s, s)
        ctx.lineCap = 'round'
        for (const [lw, col] of [[10, '#5b3a1e'], [5.5, '#ff6b57']] as const) {
          ctx.lineWidth = lw
          ctx.strokeStyle = col
          ctx.beginPath()
          ctx.moveTo(-11, -11)
          ctx.lineTo(11, 11)
          ctx.moveTo(11, -11)
          ctx.lineTo(-11, 11)
          ctx.stroke()
        }
        // 실패 알약은 ✕ 위쪽(SURF_Y - 34 중심)에 두어 SEA_Y 물보라와 가라앉는 말랑이 실루엣을 100% 가리지 않는다
        pillPath(ctx, -w / 2, -71, w, 30)
        ctx.fillStyle = '#fff3dc'
        ctx.fill()
        ctx.lineWidth = 3
        ctx.strokeStyle = '#5b3a1e'
        ctx.stroke()
        ctx.textAlign = 'center'
        ctx.fillStyle = '#5b3a1e'
        ctx.fillText(label, 0, -50)
        ctx.restore()
      }

      // 충전 게이지: 젤리 둘레에 링으로 표시해 시선이 한곳에 머문다. 취소 구역이면 회색.
      if (standing) {
        const gx = sx(cur.cx)
        const gy = SURF_Y - 40 + landDip
        const cancel = input.current.cancel
        ctx.save()
        ctx.lineCap = 'round'
        if (holding) {
          ctx.lineWidth = 12
          ctx.strokeStyle = 'rgba(91,58,30,0.85)'
          ctx.beginPath()
          ctx.arc(gx, gy, RING_R, 0, Math.PI * 2)
          ctx.stroke()
          ctx.lineWidth = 7
          ctx.strokeStyle = cancel ? '#b8b0c0' : pNow > 0.92 ? '#fff27a' : '#ffd23f'
          ctx.beginPath()
          ctx.arc(gx, gy, RING_R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, pNow))
          ctx.stroke()
          if (cancel) {
            ctx.font = `700 26px ${font}`
            ctx.textAlign = 'center'
            ctx.fillStyle = '#fff3dc'
            ctx.fillText('✕', gx, gy - RING_R + 2)
          }
        } else if (!reducedNow) {
          ctx.strokeStyle = `rgba(255,243,220,${0.4 + 0.35 * Math.sin(now / 380)})`
          ctx.lineWidth = 3
          ctx.beginPath()
          ctx.arc(gx, gy, RING_R, 0, Math.PI * 2)
          ctx.stroke()
        }
        ctx.restore()
      }
      ctx.restore() // 흔들림·펀치

      // 10섬 배너(2차): 흔들림·펀치 밖, 판 위쪽. 움직임 줄이기면 내려오기·튕김 없이 나타났다 사라지기만.
      const bp = bannerAt(now - v.bannerAt, reducedNow)
      if (bp && v.bannerM) drawBanner(ctx, milestoneLine(v.bannerM), bp, font)
      // 10섬 효과음: 전용 마림바/벨 화음('milestone') 네 단계(화면 시계 기준, 새 판이면 vis와 함께 사라진다)
      if (v.chimeN < MILESTONE_CHIME.length) {
        const due = chimeDue(now - v.chimeAt)
        while (v.chimeN < due) play('milestone', v.chimeN++)
      }
    },
    [play, reducedRef, parts],
  )

  // 프레임 루프
  useEffect(() => {
    if (!ready) return
    let raf = 0
    let last: number | null = null
    const frame = (ts: number) => {
      if (last === null) last = ts
      const dt = Math.min(ts - last, 100)
      last = ts
      const st = stRef.current
      if (st) {
        // 엔진은 실제 dt로만 진행한다(hit-stop은 화면 시계만 멈춘다 — 판정·비행·가라앉기 시간 그대로)
        const { events, vdt } = stepFrame(st, dt, clock)
        if (events.length) handle(events, st, clock.t)
        parts.update(vdt / 1000)
        draw(ts, clock.t, vdt)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const onHide = () => {
      const st = stRef.current
      if (document.hidden && st && st.phase === 'charging') {
        cancelCharge(st)
        drainEvents(st)
        input.current.cancel = false
      }
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('blur', onHide)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('blur', onHide)
    }
  }, [ready, handle, draw, clock, parts])

  // 캔버스 크기(DPR)
  useEffect(() => {
    const cv = canvasRef.current
    if (!cv || !ready) return
    const fit = () => {
      const r = cv.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      cv.width = Math.round(r.width * dpr)
      cv.height = Math.round((r.width * VH * dpr) / VW)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(cv)
    return () => ro.disconnect()
  }, [ready])

  // 판 폭(P4): 판 윗변의 문서 y를 재서 남은 세로 공간에 맞춘다. 위쪽 줄(제목·버튼)은 판 폭과 무관해 되먹임이 없다.
  // 로딩 중 첫 판 그림(PlopPoster)도 같은 ref라 그때부터 재고, 실제 판이 뜨면(ready) 다시 잰다.
  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const measure = () => {
      const top = el.getBoundingClientRect().top + window.scrollY
      setBoardTop((p) => (p !== null && Math.abs(p - top) < 1 ? p : top))
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [ready, firstDone])

  // 끝났을 때 1회: 기록
  const over = ui?.phase === 'over'
  useEffect(() => {
    readyRef.current = ready
    overRef.current = over
    resultShownRef.current = resultShown
    armedRef.current = armed
    sheetOpenRef.current = sheetOpen
  }, [ready, over, resultShown, armed, sheetOpen])
  useEffect(() => {
    const s = stRef.current
    if (!s || s.phase !== 'over' || doneRef.current) return
    doneRef.current = true
    setArmed(false)
    setResultShown(false)
    recordFinish(storageKey.replace(/^best:/, ''))
    if (!playedRef.current) {
      playedRef.current = true
      setFirstDone(true)
      try {
        localStorage.setItem('plop:played', '1')
      } catch {
        // ignore
      }
    }
    if (s.score > bestRef.current) {
      bestRef.current = s.score
      saveNum(storageKey, s.score)
      setBest(s.score)
      setNewBest(true)
    }
    // Daily 한 판이 끝남 = 오늘의 정원 완료(R5). 날짜 = 그 판을 받은 UTC 날짜. 기록은 지금, 창은 실패 장면 뒤에.
    const isDaily = modeRef.current === 'daily' && !!dayRef.current
    if (isDaily) {
      setDaily(recordDoneInBrowser({ slug: 'plop-landing', day: dayRef.current, primary: { label: 'points', value: s.score }, secondary: { label: 'islands', value: String(s.landed) } }))
    }
    // 결과 창(연습 오버레이·데일리 시트)은 RESULT_DELAY_MS 동안 실패 장면(떨어지기·물보라·✕·%)을 보여 준 뒤 띄운다.
    // 그 사이 다시 시작·모드 전환·R 키로 새 판이 되면 cleanup이 예약을 버리고, 판 번호가 다르면 늦게 온 콜백도 무시한다.
    const gen = genRef.current
    return scheduleResult(
      () => {
        if (genRef.current !== gen) return
        setResultShown(true)
        if (isDaily) setSheetOpen(true)
      },
      () => {
        if (genRef.current === gen) setArmed(true)
      },
    )
  }, [over, storageKey])

  // ── 입력 ──
  const startCharge = useCallback(
    (ts: number) => {
      const s = stRef.current
      if (!s || inputLocked(s)) return false
      unlock(tintOf(s.seed)) // 첫 사용자 입력에서 오디오 시작(자동재생 정책)
      return press(s, ts)
    },
    [unlock],
  )
  const endCharge = useCallback((ts: number, cancel: boolean) => {
    const s = stRef.current
    if (!s || s.phase !== 'charging') return
    if (cancel) cancelCharge(s)
    else release(s, ts)
    input.current.cancel = false
  }, [])

  // 전역 키보드(window 레벨): 캔버스 포커스 전에도 Space/Enter 충전·발사(페이지 스크롤 방지), Game Over Space/Enter 즉시 재시작, M 음소거, R 재시작
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!readyRef.current) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (isTypingTarget(e.target) || (e.target instanceof HTMLElement && e.target.isContentEditable)) return
      if (sheetOpenRef.current || document.querySelector('[role="dialog"][aria-modal="true"]')) return
      if (e.key === ' ' || e.key === 'Enter') {
        const t = e.target
        if (t instanceof Element && t !== wrapRef.current && t.closest('button, a, input, select, textarea, [role="button"]')) return
        e.preventDefault()
        if (overRef.current) {
          if (!e.repeat && resultShownRef.current && armedRef.current) deal(modeRef.current)
          return
        }
        if (!e.repeat && !input.current.keyDown && startCharge(e.timeStamp)) input.current.keyDown = true
      } else if (e.key === 'Escape') {
        if (input.current.keyDown || stRef.current?.phase === 'charging') {
          endCharge(e.timeStamp, true)
          input.current.keyDown = false
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (!e.repeat) {
          e.preventDefault()
          deal(modeRef.current)
        }
      } else if (e.key === 'm' || e.key === 'M') {
        if (!e.repeat) {
          e.preventDefault()
          toggleMuted()
        }
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && input.current.keyDown) {
        input.current.keyDown = false
        endCharge(e.timeStamp, false)
      }
    }
    const onBlur = () => {
      if (input.current.keyDown) {
        input.current.keyDown = false
        endCharge(performance.now(), true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [startCharge, endCharge, deal, toggleMuted])

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if (input.current.id !== -1 || !e.isPrimary) return
      wrapRef.current?.focus({ preventScroll: true })
      if (startCharge(e.timeStamp)) {
        input.current = { id: e.pointerId, downY: e.clientY, cancel: false, keyDown: false }
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // ignore
        }
      }
    },
    [startCharge],
  )
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== input.current.id) return
    const r = wrapRef.current?.getBoundingClientRect()
    const scale = r ? r.width / VW : 1
    input.current.cancel = input.current.downY - e.clientY >= CANCEL_DRAG_PX * scale
  }, [])
  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== input.current.id) return
      const cancel = input.current.cancel
      input.current.id = -1
      endCharge(e.timeStamp, cancel)
    },
    [endCharge],
  )
  const onPointerCancel = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== input.current.id) return
      input.current.id = -1
      endCharge(e.timeStamp, true) // 시스템이 가져간 제스처는 발사가 아니라 취소
    },
    [endCharge],
  )

  // 결과 문구(링크 제외) — 채널 줄과 시스템 공유가 같은 문구를 쓴다
  const resultText = useCallback(() => {
    const s = stRef.current
    if (!s) return ''
    const daily = modeRef.current === 'daily'
    const head = daily ? `Plop Landing #${dailyNumber(dayRef.current)}` : 'Plop Landing'
    return `${head} ✅${s.landed} 🌸${s.perfects}`
  }, [])
  const share = useCallback(async () => {
    const text = resultText()
    if (!text) return
    // 터치 기기는 시스템 공유창(카카오톡·인스타그램 등 설치된 앱이 뜬다). 마우스 환경(데스크톱)의 공유창엔
    // 보통 Threads·Facebook·카카오톡이 없어서 채널 줄을 펼친다.
    const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
    if (touch && typeof navigator.share === 'function') {
      sendHit('plop-landing', 'share_native') // 채널 줄과 같은 계측 체계(share_<채널>)
      try {
        await navigator.share({ text: `${text}\n${siteConfig.url}/plop-landing?ref=share-native` })
        return
      } catch (e) {
        // 공유창을 닫은 경우(AbortError)만 조용히 끝낸다. 그 밖의 실패(인앱 브라우저 등)는 채널 줄로 넘긴다.
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    setShowShare((v) => !v)
  }, [resultText])

  // 스프라이트가 오는 동안: 빈 상자 대신 서버 HTML과 같은 첫 판 그림(2차). 판 윗변을 재서 실제 판과 같은 폭.
  if (!ui || !ready) return <PlopPoster boardRef={wrapRef} top={boardTop} />

  const st = stRef.current!
  const playing = ui.phase === 'charging' || ui.phase === 'flying'
  // 위 줄·판·HUD 클래스는 로딩 중 첫 판 그림(PlopPoster)과 같은 상수 — 바뀌는 순간 자리가 그대로다
  const pill = PLOP_PILL
  const btn = PLOP_BTN
  const combo = Math.min(3, 1 + 0.25 * Math.max(0, ui.streak - 1))
  const tint = tintOf(st.seed)

  return (
    <div className={`${roundFont.className} ${PLOP_ROOT}`}>
      {/* 컨테이너가 400px 미만(폰)이면 Score·Best를 세로로 쌓고 버튼 묶음 여백을 줄여(리눅스 글꼴 360에서도 여유 ≥12px), 310 미만(320 폰 — 컨테이너 288)은 어차피 줄이 바뀌니 알약을 다시 가로로 둔다(두 줄 높이 최소).
          이 줄이 넘치면 문서 폭이 뷰포트를 넘어 모바일이 축소 표시 → 헤더와 결과 시트 폭이 어긋나 보인다(11-22 오너 제보, e2e mobile-width). */}
      <div className={PLOP_TOP_ROW} onMouseDown={preventPointerFocus} onClick={blurAfterPointerClick}>
        <div className={`${PLOP_PILLS} ${playing ? 'opacity-25' : ''}`}>
          <span className={pill}>
            Score <b data-testid="score">{ui.score}</b>
          </span>
          <span aria-hidden="true" className="hidden h-3 w-px bg-[#5b3a1e]/25 md:inline-block" />
          <span className={pill}>
            Best <b data-testid="best">{best}</b>
          </span>
        </div>
        <div className={PLOP_BUTTONS}>
          {firstDone && (
            <div className={`${PLOP_MODE_GROUP} ${playing ? 'opacity-25' : ''}`}>
              {(['daily', 'practice'] as Mode[]).map((x) => (
                <button
                  key={x}
                  onClick={() => {
                    setMode(x)
                    deal(x)
                  }}
                  aria-pressed={mode === x}
                  className={`${PLOP_MODE_BTN} ${mode === x ? 'bg-[#ffc933] text-[#5b3a1e]' : 'bg-[#fff3dc] text-[#8a6a44]'}`}
                >
                  {x}
                </button>
              ))}
            </div>
          )}
          <button onClick={toggleMuted} aria-label={muted ? 'Unmute sound' : 'Mute sound'} aria-pressed={muted} className={`${PLOP_TOP_BTN} bg-[#fff3dc] text-[#5b3a1e]`}>
            <PlopSoundIcon muted={muted} />
          </button>
          <button onClick={() => deal(modeRef.current)} aria-label={over ? 'Play again' : 'Restart'} className={`${PLOP_TOP_BTN} bg-[#ffc933] text-[#5b3a1e] transition-opacity duration-300 ${playing ? 'opacity-25' : ''}`}>
            <PlopRestartIcon />
          </button>
        </div>
      </div>

      <div
        ref={wrapRef}
        data-testid="plop-board"
        role="group"
        aria-label="Plop Landing islands. Press and hold to charge, release to jump."
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
        className={PLOP_BOARD}
        // 컨테이너는 touch-action을 제한하지 않는다: 가운데 게임 구역만 none(조작 전용), 위·아래 가장자리 띠는 pan-y라 손가락을 얹고 세로로 밀면 페이지가 스크롤된다.
        // (touch-action은 조상과의 교집합이라 자식이 부모의 none을 풀 수 없어 구조를 이렇게 나눴다. 스크롤이 시작되면 브라우저가 pointercancel을 보내 충전은 취소 처리된다.)
        // 폭: 판 윗변 아래 남은 세로 공간에 맞춘다(1366×768에서 판 아래끝이 첫 화면 안, 폰은 예전처럼 가로 100%). plopFeel.boardWidthCss
        style={{ aspectRatio: `${VW} / ${VH}`, width: boardWidthCss(boardTop), marginInline: 'auto' }}
      >
        <canvas ref={canvasRef} className="block h-full w-full" style={{ touchAction: 'pan-y' }} aria-hidden="true" />
        {/* 게임 조작 구역(가운데): 여기서는 스크롤을 막고 누르기·끌기를 게임이 받는다. 위 14%·아래 16%는 비워 둬 스크롤 띠가 된다. */}
        <div className="absolute inset-x-0 z-[3]" style={{ top: '14%', bottom: '16%', touchAction: 'none' }} aria-hidden="true" data-testid="plop-play-zone" />

        {/* 단순 HUD: 착지 수, 콤보, 시간대. 작은 글자 14px(2차, 예전 12px), 1이면 단수 */}
        <div className={PLOP_HUD} style={PLOP_HUD_STYLE}>
          <span className={PLOP_HUD_COUNT} data-testid="plop-landed" aria-label={`${ui.landed} ${islandsWord(ui.landed)}`}>
            <PlopIslandIcon />
            <span>{ui.landed}</span>
            <span className={PLOP_HUD_SMALL}>{islandsWord(ui.landed)}</span>
          </span>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-sm font-bold tabular-nums transition-colors ${combo > 1 ? 'bg-[#ffc933] text-[#5b3a1e]' : 'text-[#8a6a44]'}`}
            aria-label={`Combo ${combo}`}
          >
            ×{combo.toFixed(2).replace(/\.?0+$/, '')}
          </span>
          <span className={PLOP_HUD_TINT}>{TINT_NAME[tint]}</span>
        </div>

        {/* 첫 화면 조작 안내: 글자 + 손가락 SVG(첫 누름 뒤 사라진다). gap-1.5로 바운스 시 테두리 침범 방지 */}
        {ui.phase === 'ready' && ui.landed === 0 && st.holds.length === 0 && (
          <div className="pointer-events-none absolute z-[5] -translate-x-1/2" style={PLOP_HINT_POS} aria-hidden="true">
            <div className="flex flex-col items-center gap-1.5">
              <span className="whitespace-nowrap rounded-full border-2 border-[#5b3a1e] bg-[#fff3dc] px-2.5 py-0.5 text-xs font-bold text-[#5b3a1e]">Hold, then let go</span>
              <span className={`inline-flex ${reduced ? '' : 'animate-bounce'}`} style={{ filter: 'drop-shadow(0 2px 0 #3a2410)' }}>
                <PlopHandIcon />
              </span>
            </div>
          </div>
        )}

        <p aria-live="polite" className="sr-only">
          {announce}
        </p>

        <div style={{ pointerEvents: armed ? 'auto' : 'none' }}>
          <GameOverlay show={over && resultShown && mode !== 'daily'} variant="lose" title={ui.reason ? END_TEXT[ui.reason] : 'Run over'} testId="game-over" tone="cozy">
            <div className="flex flex-col items-center gap-1">
              <p className="text-6xl font-bold leading-none tabular-nums" style={{ color: '#e8643f', textShadow: '0 3px 0 #fff3dc, 0 5px 0 rgba(91,58,30,0.25)' }}>
                {ui.landed}
                <span className="ml-1 text-2xl" style={{ color: '#5b3a1e', textShadow: 'none' }}>
                  {islandsWord(ui.landed)}
                </span>
              </p>
              <p className="text-base font-semibold tabular-nums">🌸 {ui.perfects} perfect</p>
              {newBest ? (
                <p>
                  <span className="rounded-full border-2 border-[#5b3a1e] bg-[#ffc933] px-2.5 py-0.5 text-sm font-bold text-[#5b3a1e]">NEW BEST · {ui.score} pts</span>
                </p>
              ) : (
                <p className="text-sm font-bold text-[#5b3a1e]">Score {ui.score}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => deal(modeRef.current)} className={`${btn} bg-[#ffc933] text-[#5b3a1e]`}>
                Play again
              </button>
              <button
                onClick={share}
                className={`${btn} bg-[#fff3dc] text-[#5b3a1e]`}
                data-testid="plop-share"
                aria-expanded={showShare}
              >
                {showShare ? 'Hide share' : 'Share'}
              </button>
            </div>
            {showShare && <ShareButtons compact slug="plop-landing" title="Plop Landing" text={resultText()} />}
          </GameOverlay>
        </div>
      </div>
      {over && daily && resultShown && (
        <div className="mt-3 flex items-center justify-center gap-2" data-testid="plop-daily-done">
          <button onClick={() => setSheetOpen(true)} className={`${btn} bg-[#fff3dc] px-4 text-[#5b3a1e]`} data-testid="open-result-sheet">
            Today’s result
          </button>
          <button onClick={() => deal('daily')} className={`${btn} bg-[#fff3dc] px-4 text-[#5b3a1e]`}>
            Play again
          </button>
        </div>
      )}
      {daily && (
        <DailyResultSheet open={sheetOpen} onClose={() => setSheetOpen(false)} slug="plop-landing" gameTitle="Plop Landing" result={daily} shareText={resultText()} leaderboard={hasLeaderboard('plop-landing')}>
          {newBest && <p className="rounded-full border-2 border-[#5b3a1e] bg-[#fff3dc] px-2.5 py-0.5 text-sm font-bold text-[#5b3a1e]">NEW BEST · {ui.score} pts</p>}
          {hasLeaderboard('plop-landing') && <OverlayScoreSubmit slug="plop-landing" show={sheetOpen} tone="garden" />}
        </DailyResultSheet>
      )}
      <p className="sr-only">Press and hold anywhere to charge the gauge, then release to hop to the next island. Drag up before releasing to cancel. Space also works. Aim for the flower in the middle of each island.</p>
    </div>
  )
}

function drawIsland(ctx: CanvasRenderingContext2D, im: Partial<Record<Sprite, HTMLImageElement>>, isl: Island, x: number, surfY: number) {
  const small = isl.halfW < 70
  const spr = im[small ? 'plop-island-small' : 'plop-island-wide']
  if (!spr?.complete || !spr.naturalWidth) {
    ctx.fillStyle = '#7cc26a'
    ctx.fillRect(x - isl.halfW, surfY - 6, isl.halfW * 2, 30)
    return
  }
  const topW = small ? 0.86 : 0.93
  const w = (isl.halfW * 2) / topW
  const h = (spr.naturalHeight / spr.naturalWidth) * w
  const top = (small ? TOP_FRAC.small : TOP_FRAC.wide) * h
  ctx.drawImage(spr, x - w / 2, surfY - top, w, h)
}

/**
 * 바람 깃발(카드 759 P5). x = 깃대의 화면 x(대기 기준 오프셋을 실시간 섬 중심 x에 더한 값 — 비행 중 카메라가 전진해도 좌/우가 바뀌지 않는다).
 * 꽃보다 먼저(뒤에) 그려 목표 꽃을 덮지 않는다. 작은 섬은 깃발도 줄인다.
 */
function drawFlag(ctx: CanvasRenderingContext2D, im: Partial<Record<Sprite, HTMLImageElement>>, isl: Island, x: number, surfY: number, now: number, reduced: boolean) {
  const spr = im['plop-flag']
  if (!spr?.complete || !spr.naturalWidth) return
  const strength = Math.min(1, Math.abs(isl.wind) / 0.15)
  const size = flagSize(isl.wind, isl.halfW)
  const dir = isl.wind > 0 ? 1 : -1 // 순풍(+)이면 오른쪽으로 펄럭
  const sway = reduced ? 0 : Math.sin(now / (260 - 120 * strength)) * (0.06 + 0.08 * strength)
  ctx.save()
  ctx.translate(x, surfY + 2)
  ctx.scale(dir, 1)
  ctx.rotate(sway)
  const o = outlined(spr)
  if (o) {
    const sc = size / spr.naturalWidth
    const padPx = o.pad * sc
    ctx.drawImage(o.cv, -size * 0.18 - padPx, -size - padPx, o.cv.width * sc, o.cv.height * sc)
  } else ctx.drawImage(spr, -size * 0.18, -size, size, size)
  ctx.restore()
  // 바람 줄(세기 1~3)
  ctx.save()
  ctx.strokeStyle = '#fff3dc'
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  const n = strength > 0.66 ? 3 : strength > 0.33 ? 2 : 1
  for (let i = 0; i < n; i++) {
    const yy = surfY - 70 - i * 10
    const off = reduced ? 0 : ((now / 6 + i * 20) % 30) - 15
    ctx.beginPath()
    ctx.moveTo(x - dir * 4 + off * dir, yy)
    ctx.lineTo(x - dir * 4 + off * dir + dir * 22, yy)
    ctx.stroke()
  }
  ctx.restore()
}

/** 둥근 알약 경로(roundRect가 없는 옛 브라우저도 그리게 직접 만든다) */
function pillPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = h / 2
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2)
  ctx.lineTo(x + r, y + h)
  ctx.arc(x + r, y + r, r, Math.PI / 2, (Math.PI * 3) / 2)
  ctx.closePath()
}

function windTipText(wind: number): string {
  return wind > 0 ? 'Tailwind: you fly farther' : 'Headwind: you fall shorter'
}

/** 처음 바람이 부는 섬 위 말풍선(한 번). x = 그 섬 중심의 화면 x, t = 뜬 뒤 ms */
function drawWindTip(ctx: CanvasRenderingContext2D, x: number, wind: number, t: number, font: string, reduced: boolean) {
  const text = windTipText(wind)
  ctx.save()
  ctx.globalAlpha = Math.min(1, Math.max(0, t) / 220)
  ctx.font = `700 14px ${font}`
  const w = ctx.measureText(text).width + 26
  const h = 30
  const bx = Math.min(VW - w / 2 - 8, Math.max(w / 2 + 8, x))
  const by = SURF_Y - 152 + (reduced ? 0 : Math.sin(t / 320) * 2)
  pillPath(ctx, bx - w / 2, by - h / 2, w, h)
  ctx.fillStyle = '#fff3dc'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#5b3a1e'
  ctx.stroke()
  // 꼬리: 섬 쪽을 가리킨다
  const tx = Math.min(bx + w / 2 - 18, Math.max(bx - w / 2 + 18, x))
  ctx.beginPath()
  ctx.moveTo(tx - 8, by + h / 2 - 1)
  ctx.lineTo(tx, by + h / 2 + 10)
  ctx.lineTo(tx + 8, by + h / 2 - 1)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(tx - 8, by + h / 2)
  ctx.lineTo(tx, by + h / 2 + 10)
  ctx.lineTo(tx + 8, by + h / 2)
  ctx.stroke()
  ctx.fillStyle = '#5b3a1e'
  ctx.textAlign = 'center'
  ctx.fillText(text, bx, by + 5)
  ctx.restore()
}

// ── 하늘 레이어·원경 생동감·10섬 배너(카드 759) ──
const SKY_CLOUDS = [
  [70, 116, 1],
  [250, 176, 0.8],
  [420, 136, 1.1],
] as const
const AMBIENT_CLOUDS = [
  [112, 132, 0.72],
  [310, 184, 0.58],
] as const
const AMBIENT_MOTES = [
  [48, 128, 1.6, 0.9],
  [136, 98, 1.9, 2.1],
  [224, 152, 1.5, 3.4],
  [318, 114, 1.8, 0.5],
  [84, 218, 1.4, 4.2],
  [272, 224, 1.7, 1.6],
  [352, 190, 1.5, 5.1],
] as const
const NIGHT_STARS = [
  [28, 76, 1.3], [82, 108, 1.7], [134, 82, 1.2], [188, 96, 1.6],
  [244, 74, 1.4], [296, 104, 1.8], [348, 86, 1.3], [372, 136, 1.2],
  [54, 168, 1.4], [118, 184, 1.2], [216, 158, 1.5], [322, 164, 1.4],
  [164, 212, 1.1], [274, 206, 1.3],
] as const
const CLOUD_PUFFS = [
  [-26, 6, 15],
  [-8, -6, 20],
  [14, -2, 17],
  [30, 7, 12],
] as const
const CLOUD_CW = 104
const CLOUD_CH = 58
const CLOUD_DPR = 2
let cachedCloudSprite: HTMLCanvasElement | null | undefined

/** 단일 union 구름 스프라이트(Retina 2× 오프스크린 캔버스에 alpha=1로 1회 합성 → DPR 2 선명도 유지·원 겹침 이음새 0%). */
function getCloudSprite(): HTMLCanvasElement | null {
  if (cachedCloudSprite !== undefined) return cachedCloudSprite
  if (typeof document === 'undefined') return (cachedCloudSprite = null)
  const cv = document.createElement('canvas')
  cv.width = CLOUD_CW * CLOUD_DPR
  cv.height = CLOUD_CH * CLOUD_DPR
  const c = cv.getContext('2d')
  if (!c) return (cachedCloudSprite = null)
  c.scale(CLOUD_DPR, CLOUD_DPR)
  const ox = CLOUD_CW / 2
  const oy = CLOUD_CH / 2 + 4
  // 1) 바깥 테두리 실루엣(alpha=1 불투명 — 겹침 경계 없음)
  c.fillStyle = '#c59272'
  for (const [dx, dy, r] of CLOUD_PUFFS) {
    c.beginPath()
    c.arc(ox + dx, oy + dy, r + 2.2, 0, Math.PI * 2)
    c.fill()
  }
  pillPath(c, ox - 28, oy + 4, 58, 19)
  c.fill()
  // 2) 안쪽 크림 몸통을 alpha=1로 덮어 내부 원 선을 완전히 제거
  c.fillStyle = '#fff4de'
  for (const [dx, dy, r] of CLOUD_PUFFS) {
    c.beginPath()
    c.arc(ox + dx, oy + dy, r, 0, Math.PI * 2)
    c.fill()
  }
  c.fillRect(ox - 26, oy + 4, 54, 16)
  // 3) 위쪽 은은한 빛 하이라이트
  c.fillStyle = '#fffaf0'
  c.beginPath()
  c.ellipse(ox - 5, oy - 8, 16, 8, -0.1, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.ellipse(ox + 14, oy - 5, 11, 6, 0.1, 0, Math.PI * 2)
  c.fill()
  cachedCloudSprite = cv
  return cv
}

function stampCloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, alpha: number) {
  const sp = getCloudSprite()
  ctx.save()
  ctx.globalAlpha = alpha
  if (sp) {
    const w = CLOUD_CW * s
    const h = CLOUD_CH * s
    ctx.drawImage(sp, x - w / 2, y - h / 2 - 4 * s, w, h)
  } else {
    ctx.fillStyle = '#fff4de'
    ctx.beginPath()
    ctx.ellipse(x, y, 36 * s, 18 * s, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** 섬 0~9에서도 하늘이 살아 숨 쉬도록 은은한 원경 구름(틴트 아래). */
function drawAmbientUnder(ctx: CanvasRenderingContext2D, now: number, cam: number, reduced: boolean) {
  for (const [bx, by, s] of AMBIENT_CLOUDS) {
    const x = skyDriftX(bx, now * 0.55, cam * 0.5, reduced)
    stampCloud(ctx, x, by, s, 0.34)
  }
}

/** 첫 3초 살아 있는 수평선 반짝임·수면 파동·대기 빛입자 + Night(tint===2) 원경 별빛(틴트 위). */
function drawAmbientOver(ctx: CanvasRenderingContext2D, now: number, tint: 0 | 1 | 2, reduced: boolean) {
  ctx.save()
  const t = reduced ? 0 : now / 1000
  // Night 틴트: 은은한 원경 별빛을 기본 배치해 탁한 갈자색 완화
  if (tint === 2) {
    ctx.fillStyle = '#fff8e2'
    for (let i = 0; i < NIGHT_STARS.length; i++) {
      const [sx0, sy0, r] = NIGHT_STARS[i]
      const tw = reduced ? 0.65 : 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.9 + i * 1.7))
      ctx.globalAlpha = tw
      ctx.beginPath()
      ctx.arc(sx0, sy0, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  // 대기 빛입자(잔잔한 햇빛/별빛 가루)
  ctx.fillStyle = tint === 2 ? '#e6ecff' : '#fff8e4'
  for (const [mx, my, r, ph] of AMBIENT_MOTES) {
    const dx = Math.sin(t * 0.65 + ph) * 8
    const dy = Math.cos(t * 0.5 + ph * 1.3) * 5
    const a = reduced ? 0.24 : 0.16 + 0.22 * (0.5 + 0.5 * Math.sin(t * 1.4 + ph))
    ctx.globalAlpha = a
    ctx.beginPath()
    ctx.arc(mx + dx, my + dy, r, 0, Math.PI * 2)
    ctx.fill()
  }
  // 수평선 은은한 반짝임
  const gleam = reduced ? 0.22 : 0.18 + 0.08 * Math.sin(t * 1.6)
  ctx.globalAlpha = gleam
  ctx.fillStyle = tint === 2 ? '#dce6ff' : '#fff6dc'
  ctx.beginPath()
  ctx.ellipse(200, 444, 72 + (reduced ? 0 : Math.sin(t * 1.1) * 8), 5.5, 0, 0, Math.PI * 2)
  ctx.fill()
  // SEA_Y 부근 4개 부드러운 사인 수면 하이라이트 파동 라인
  ctx.lineCap = 'round'
  ctx.strokeStyle = tint === 2 ? '#d8e3ff' : '#fff7e6'
  const waves = [
    { y: 468, amp: 2.2, len: 68, speed: 0.9, x0: 26, x1: 364, w: 2.2, a: 0.28 },
    { y: 496, amp: 2.6, len: 82, speed: -0.75, x0: 14, x1: 376, w: 2.4, a: 0.24 },
    { y: 526, amp: 2.8, len: 74, speed: 0.65, x0: 22, x1: 368, w: 2.2, a: 0.22 },
    { y: 556, amp: 2.4, len: 88, speed: -0.55, x0: 36, x1: 354, w: 2.0, a: 0.18 },
  ]
  for (let i = 0; i < waves.length; i++) {
    const wv = waves[i]
    ctx.globalAlpha = wv.a
    ctx.lineWidth = wv.w
    ctx.beginPath()
    for (let x = wv.x0; x <= wv.x1; x += 12) {
      const yy = wv.y + Math.sin((x / wv.len) * Math.PI * 2 + t * wv.speed + i * 1.4) * wv.amp
      if (x === wv.x0) ctx.moveTo(x, yy)
      else ctx.lineTo(x, yy)
    }
    ctx.stroke()
  }
  ctx.restore()
}
const SKY_STARS = [
  [34, 92], [96, 150], [150, 84], [210, 128], [268, 78], [330, 110], [372, 170],
  [58, 228], [122, 262], [186, 206], [246, 244], [304, 214], [356, 268], [20, 300],
] as const
const RAINBOW = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa'] as const

/**
 * 하늘 레이어. pass 'under' = 구름·무지개(시간대 틴트 아래), 'over' = 별·오로라(틴트 위, 스스로 빛남).
 * tier = 열린 레이어 수, since = 마지막 레이어가 열린 뒤 화면 ms(그동안 서서히 나타난다). 섬·캐릭터 뒤, 흔들림·펀치 밖.
 * 위치는 고정 상수(시드와 무관). 움직임 줄이기면 구름이 흐르지 않고 별·오로라가 반짝이거나 일렁이지 않는다(보이는 것은 같다).
 */
function drawSky(ctx: CanvasRenderingContext2D, pass: 'under' | 'over', tier: number, since: number, now: number, cam: number, reduced: boolean) {
  ctx.save()
  if (pass === 'under') drawSkyUnder(ctx, tier, since, now, cam, reduced)
  else drawSkyOver(ctx, tier, since, now, reduced)
  ctx.restore()
}

function drawSkyOver(ctx: CanvasRenderingContext2D, tier: number, since: number, now: number, reduced: boolean) {
  // 4 오로라(가장 멀리, 위쪽)
  const a4 = skyLayerAlpha(4, tier, since)
  if (a4 > 0) {
    const ph = reduced ? 0 : now / 1800
    for (const [b, col] of [[0, 'rgba(120,255,200,0.26)'], [1, 'rgba(255,150,225,0.2)']] as const) {
      ctx.globalAlpha = a4
      ctx.fillStyle = col
      ctx.beginPath()
      for (let x = -20; x <= VW + 20; x += 20) {
        const y = 84 + b * 34 + Math.sin(x / 70 + ph + b * 1.7) * 14
        if (x === -20) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      for (let x = VW + 20; x >= -20; x -= 20) ctx.lineTo(x, 84 + b * 34 + 26 + Math.sin(x / 70 + ph + b * 1.7 + 0.6) * 10)
      ctx.closePath()
      ctx.fill()
    }
  }
  // 3 별
  const a3 = skyLayerAlpha(3, tier, since)
  if (a3 > 0) {
    ctx.fillStyle = '#fff8dc'
    SKY_STARS.forEach(([x, y], i) => {
      const tw = reduced ? 0.8 : 0.45 + 0.55 * Math.abs(Math.sin(now / 600 + i * 1.3))
      const r = 3 + (i % 3)
      ctx.globalAlpha = a3 * tw
      ctx.beginPath()
      ctx.moveTo(x, y - r)
      ctx.quadraticCurveTo(x, y, x + r, y)
      ctx.quadraticCurveTo(x, y, x, y + r)
      ctx.quadraticCurveTo(x, y, x - r, y)
      ctx.quadraticCurveTo(x, y, x, y - r)
      ctx.fill()
    })
  }
}

function drawSkyUnder(ctx: CanvasRenderingContext2D, tier: number, since: number, now: number, cam: number, reduced: boolean) {
  // 2 무지개(수평선에서 솟는 큰 호)
  const a2 = skyLayerAlpha(2, tier, since)
  if (a2 > 0) {
    ctx.globalAlpha = a2 * 0.34
    ctx.lineWidth = 6
    RAINBOW.forEach((c, i) => {
      ctx.strokeStyle = c
      ctx.beginPath()
      ctx.arc(VW / 2, 470, 232 - i * 6, Math.PI, Math.PI * 2)
      ctx.stroke()
    })
  }
  // 1 구름(가장 가까이): 단일 union 오프스크린 스프라이트를 1회 블렌딩(원 겹침 이음새 0%)
  const a1 = skyLayerAlpha(1, tier, since)
  if (a1 > 0) {
    for (const [bx, by, s] of SKY_CLOUDS) {
      const x = skyDriftX(bx, now, cam, reduced)
      stampCloud(ctx, x, by, s, a1 * 0.92)
    }
  }
}

/** 10섬 배너: 크림 알약 + 리본 꼬리, 큰 "10 islands!"와 새 하늘 이름. 판 위쪽 가운데(HUD 아래). */
function drawBanner(ctx: CanvasRenderingContext2D, line: { title: string; sub: string }, pose: { alpha: number; dy: number; scale: number }, font: string) {
  ctx.save()
  ctx.globalAlpha = pose.alpha
  ctx.translate(VW / 2, 124 + pose.dy)
  ctx.scale(pose.scale, pose.scale)
  ctx.font = `700 30px ${font}`
  const tw = ctx.measureText(line.title).width
  ctx.font = `700 15px ${font}`
  const sw = ctx.measureText(line.sub).width
  const w = Math.max(tw, sw) + 52
  const h = 68
  ctx.lineJoin = 'round'
  ctx.lineWidth = 3
  ctx.strokeStyle = '#5b3a1e'
  ctx.fillStyle = '#e8643f'
  for (const dir of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(dir * (w / 2 - 8), -h / 2 + 16)
    ctx.lineTo(dir * (w / 2 + 24), -h / 2 + 20)
    ctx.lineTo(dir * (w / 2 + 12), 6)
    ctx.lineTo(dir * (w / 2 + 24), h / 2 - 2)
    ctx.lineTo(dir * (w / 2 - 8), h / 2 - 8)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  pillPath(ctx, -w / 2, -h / 2 + 4, w, h) // 아래 그림자(다른 알약들과 같은 0 4px 갈색)
  ctx.fillStyle = '#3a2410'
  ctx.fill()
  pillPath(ctx, -w / 2, -h / 2, w, h)
  ctx.fillStyle = '#fff3dc'
  ctx.fill()
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.font = `700 30px ${font}`
  ctx.lineWidth = 6
  ctx.strokeStyle = '#7a3b24'
  ctx.fillStyle = '#ffc933'
  ctx.strokeText(line.title, 0, 3)
  ctx.fillText(line.title, 0, 3)
  ctx.font = `700 15px ${font}`
  ctx.fillStyle = '#5b3a1e'
  ctx.fillText(line.sub, 0, 24)
  ctx.restore()
}

function preventPointerFocus(e: React.MouseEvent<HTMLDivElement>) {
  const b = e.target instanceof Element ? e.target.closest('button') : null
  if (e.button === 0 && b instanceof HTMLElement && e.currentTarget.contains(b)) e.preventDefault()
}
function blurAfterPointerClick(e: React.MouseEvent<HTMLDivElement>) {
  if (e.detail > 0) {
    const b = e.target instanceof Element ? e.target.closest('button') : null
    if (b instanceof HTMLElement) b.blur()
  }
}
