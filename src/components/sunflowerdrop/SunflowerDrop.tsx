'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DROP_BOARDS } from '@/lib/games/sunflowerdrop/boards'
import { dragShot } from '@/lib/games/sunflowerdrop/drag'
import { DROP_SLUG, FRESH, resetEvents, shotEvents, type AttemptMark } from '@/lib/games/sunflowerdrop/events'
import {
  A_MAX,
  A_MIN,
  fire,
  H,
  LAUNCH_X,
  LAUNCH_Y,
  ledgeMin,
  newGame,
  P_MAX,
  P_MIN,
  preview,
  S,
  SHOTS_PER_BOARD,
  W,
  type Body,
  type Game,
  type Pt,
  type Shot,
  type ShotResult,
} from '@/lib/games/dusksling/engine'
import { sendHit } from '@/lib/hit'
import { useDropAudio } from '@/lib/sound/useDropAudio'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { FX_CSS, Particles, SettleFx, type SettleFxProps } from './DropFx'
import { burst, cheerText, dustColor, fellIds, hitMat, missWord, movedIds, REDUCED_TIMING, shotCues, type Cue, type Particle } from './juice'
import { BOARD_MAX_W, CROP_TOP, VIEW_BOX } from './layout'
import { C } from './theme'

/**
 * Sunflower Drop — 공개판(#655, D-1212-03). 엔진·판 모양은 사람 테스트 중인 /tools 시제품(#421·#654)과 같고, 화면만 공개용이다:
 * 영어 문구, 디버그 UI 0(숫자 입력·기록 표·복사 버튼 없음), 저장 키 0, 크림 종이 셸(정원 틀 paper 판) 안에 노을 하늘 판.
 * 판 아래 띠를 눌러 당겼다 놓으면 말랑이가 스스로 튀어 올라(발사 장치 없음) 꽃잎·흙·토분 탑을 민다. 해바라기를 빛나는 화분 칸에
 * 떨어뜨리면 핀다 — 부수기가 아니라 꽃을 정한 자리로 '배달'하는 게 목표(원작 차별 핵심 메커닉, PR 본문).
 * 키보드: 띠에 초점을 두고 ←→ 각도, ↑↓ 세기, Enter·Space 점프. 분석 이벤트는 events.ts(시작·끝·재시도)만 보낸다.
 * 손맛(카드 761): 맞은 블록 번쩍임·찌그러짐·먼지·판 흔들림, 밀림은 가속·감속, 떨어짐은 가속 뒤 착지 반동, 피면 화분 번쩍임·튀며 커지는
 * 해바라기·꽃잎·빛 링·말랑 통통·큰 글자, 시들면 천천히 숙임·잎 떨어짐, 빗나가면 판 위 짧은 말, 조준은 고무줄·화살표·세기 틱,
 * 소리·진동(useDropAudio, 음소거는 공용 minigames:muted). 전부 표시만 — 엔진 결과(frames)·점수·저장 키는 그대로다.
 */

const TICK_MS = 1000 / 60
const STEP_MS = 300
const PREVIEW_TICKS = 14
const GHOSTS = 3
const KEY_AIM: Shot = { a: 80, p: 9 }
// 터치 끌기: 손가락이 화면 맨 끝 몇 px까지는 잘 안 닿으니 그만큼 덜 끌어도 세기 15. 1세기 하한은 아주 좁은 자리에서 손떨림이 세기를 흔들지 않게.
const PULL_EDGE_PX = 8
const MIN_UNIT_PX = 2
// 맞은 뒤 말랑이가 튕겨 나와 사라지는 시간, 맞은 블록이 흔들리는 시간(ms)
const REBOUND_MS = 360
const HIT_FX_MS = 320
const NO_PARTICLES: readonly Particle[] = []

type Anim = { r: ShotResult; t0: number; flightMs: number }
type Squash = { sx: number; sy: number; ox: number; oy: number; flash: number }
type Drawn = { b: Body; cells: [number, number][]; alpha: number; fx?: Squash }

const sx = (x: number) => x / S
const sy = (y: number) => H - y / S
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
// 밀림(f0→f1): 가속했다가 감속해 툭 멈춘다. 떨어짐(f1→f2): 중력처럼 점점 빨라진다(착지 반동은 멈춘 뒤 CSS).
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const easeIn = (t: number) => t * t
const clampShot = (s: Shot): Shot => ({ a: Math.min(A_MAX, Math.max(A_MIN, s.a)), p: Math.min(P_MAX, Math.max(P_MIN, s.p)) })
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

function mixHex(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16))
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`
}

function blend(from: Body[], to: Body[], t: number, ease: (t: number) => number): Drawn[] {
  const next = new Map(to.map((b) => [b.id, b]))
  return from.map((b) => {
    const n = next.get(b.id)
    if (!n) return { b, cells: b.cells.map((c) => [c[0], c[1]] as [number, number]), alpha: 1 - t }
    const e = ease(t)
    return { b: n, cells: b.cells.map((c, i) => [lerp(c[0], n.cells[i][0], e), lerp(c[1], n.cells[i][1], e)] as [number, number]), alpha: 1 }
  })
}

/** 몸의 화면 상자(판 SVG 좌표) */
function boxOf(cells: readonly (readonly [number, number])[]) {
  const xs = cells.map((c) => c[0])
  const ys = cells.map((c) => c[1])
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs) + 1
  const y0 = Math.min(...ys)
  const y1 = Math.max(...ys) + 1
  return { x0, x1, top: H - y1, bottom: H - y0 }
}

function BodyShape({ b, cells, alpha, verdict, fx, cls }: { b: Body; cells: [number, number][]; alpha: number; verdict: 'bloom' | 'wilt' | null; fx?: Squash; cls?: string }) {
  const squash = fx ? `translate(${fx.ox} ${fx.oy}) scale(${fx.sx} ${fx.sy}) translate(${-fx.ox} ${-fx.oy})` : undefined
  if (b.kind === 'sun') {
    const [x, y] = cells[0]
    const cx = x + 0.5
    const bloom = verdict === 'bloom'
    const wilted = verdict === 'wilt'
    // 핀 꽃은 줄기·잎이 보이게 반 칸 올려 그리고 머리도 키운다(표시만 — 엔진 칸은 그대로)
    const cy = H - y - 0.5 - (bloom ? 0.32 : 0)
    const r = bloom ? 0.6 : 0.47
    const petals = Array.from({ length: 10 }, (_, i) => (i * Math.PI) / 5)
    const petal = (a: number, k: number, fill: string, key: string, className?: string) => {
      const px = cx + Math.cos(a) * r * 0.62 * k
      const py = cy + Math.sin(a) * r * 0.62 * k
      return <ellipse key={key} className={className} cx={px} cy={py} rx={r * 0.36 * k} ry={r * 0.19 * k} transform={`rotate(${(a * 180) / Math.PI} ${px} ${py})`} fill={fill} />
    }
    // 시듦: 줄인 움직임이면 예전처럼 바로 숙인 모습, 아니면 CSS(dfx-wilt)가 천천히 숙인다
    const tilt = wilted && !cls ? `rotate(35 ${cx} ${cy})` : undefined
    return (
      <g opacity={alpha} transform={squash ?? tilt} className={cls} data-kind="sun" data-verdict={verdict ?? undefined}>
        {bloom && (
          <g>
            {/* 줄기는 제 칸 바닥(화분 테두리 또는 아래 블록 윗면)까지만 */}
            <path d={`M${cx} ${cy + r * 0.3} L${cx} ${H - y - 0.02}`} stroke={C.stem} strokeWidth={0.11} strokeLinecap="round" />
            <ellipse cx={cx - 0.19} cy={H - y - 0.2} rx={0.2} ry={0.08} transform={`rotate(-28 ${cx - 0.19} ${H - y - 0.2})`} fill={C.leaf} />
            <ellipse cx={cx + 0.19} cy={H - y - 0.27} rx={0.2} ry={0.08} transform={`rotate(28 ${cx + 0.19} ${H - y - 0.27})`} fill={C.leaf} />
          </g>
        )}
        {!wilted && petals.map((a, i) => petal(a + Math.PI / 10, 0.92, C.sunPetalDeep, `b${i}`))}
        {petals.map((a, i) => petal(a, 1, wilted ? C.wilt : C.sunPetal, `f${i}`, 'dfx-petal'))}
        <circle cx={cx} cy={cy} r={r * 0.36} fill={C.sunCore} />
        <circle cx={cx - r * 0.1} cy={cy - r * 0.08} r={r * 0.06} fill={C.sunSeed} />
        <circle cx={cx + r * 0.11} cy={cy + r * 0.04} r={r * 0.06} fill={C.sunSeed} />
        <circle cx={cx - r * 0.02} cy={cy + r * 0.14} r={r * 0.05} fill={C.sunSeed} />
      </g>
    )
  }
  const { x0, x1, top, bottom } = boxOf(cells)
  const fill = b.mat === 'petal' ? C.petal : b.mat === 'earth' ? C.earth : C.clay
  const edge = b.mat === 'petal' ? C.petalEdge : b.mat === 'earth' ? C.earthEdge : C.clayEdge
  const isPillar = b.kind === 'pillar' || b.kind === 'lying'
  return (
    <g opacity={alpha} transform={squash} className={cls} data-kind={b.kind}>
      <rect x={x0 + 0.06} y={top + 0.06} width={x1 - x0 - 0.12} height={bottom - top - 0.12} rx={b.mat === 'petal' ? 0.28 : 0.12} fill={fill} stroke={edge} strokeWidth={0.06} />
      {b.mat === 'petal' && !isPillar && <path d={`M${x0 + 0.5} ${bottom - 0.78} q0.22 0.28 0 0.56 q-0.22 -0.28 0 -0.56`} fill={C.shine} opacity={0.7} />}
      {b.mat === 'earth' && cells.map((c, i) => <circle key={i} cx={c[0] + 0.32} cy={H - c[1] - 0.4} r={0.07} fill={edge} />)}
      {b.mat === 'clay' && <line x1={x0 + 0.1} x2={x1 - 0.1} y1={top + 0.3} y2={top + 0.3} stroke={edge} strokeWidth={0.07} />}
      {fx && fx.flash > 0 && (
        <rect x={x0 + 0.06} y={top + 0.06} width={x1 - x0 - 0.12} height={bottom - top - 0.12} rx={b.mat === 'petal' ? 0.28 : 0.12} fill={C.shine} opacity={fx.flash * 0.85} />
      )}
    </g>
  )
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12" />}
    </svg>
  )
}

export function SunflowerDrop() {
  const [bi, setBi] = useState(0)
  const board = DROP_BOARDS[bi]
  const [game, setGame] = useState<Game>(() => newGame(DROP_BOARDS[0]))
  const [shown, setShown] = useState<Game>(game)
  const [anim, setAnim] = useState<Anim | null>(null)
  const [now, setNow] = useState(0)
  const [aim, setAim] = useState<Shot | null>(null)
  const [ghosts, setGhosts] = useState<Pt[][]>([])
  // 같은 정원을 다시 열 때마다 +1 — 판정 연출(CSS)을 처음부터 다시 돌리는 key
  const [run, setRun] = useState(0)
  const mark = useRef<AttemptMark>(FRESH)
  const drag = useRef<{ x: number; y: number; id: number; unit: number } | null>(null)
  // 마지막 키보드 조준 — 점프·blur 뒤에도 남아 '각도 1~2°만 고쳐 다시'가 키보드로도 된다(리뷰 #665 ④)
  const keyAim = useRef<Shot>(KEY_AIM)
  const svgRef = useRef<SVGSVGElement>(null)
  const padRef = useRef<HTMLDivElement>(null)
  const { reduced, reducedRef } = useReducedMotion()
  const { muted, toggleMuted } = useGameSound()
  const { unlock, play, buzz } = useDropAudio(muted)
  const cueTimers = useRef<number[]>([])
  // 마지막으로 소리 낸 세기(0 = 조준 없음) — 세기가 바뀔 때만 틱
  const tickP = useRef(0)

  const clearCues = useCallback(() => {
    for (const id of cueTimers.current) window.clearTimeout(id)
    cueTimers.current = []
  }, [])
  const runCues = useCallback(
    (cues: Cue[]) => {
      clearCues()
      for (const c of cues) {
        const go = () => {
          play(c.sfx, { mat: c.mat })
          if (c.buzz) buzz(c.buzz)
        }
        if (c.at <= 0) go()
        else cueTimers.current.push(window.setTimeout(go, c.at))
      }
    },
    [buzz, clearCues, play],
  )
  useEffect(() => clearCues, [clearCues])

  const aimSound = (s: Shot | null) => {
    if (!s) {
      tickP.current = 0
      return
    }
    if (s.p === tickP.current) return
    play(tickP.current === 0 ? 'pull' : 'tick', { power: s.p })
    tickP.current = s.p
  }

  const reset = useCallback(
    (i: number) => {
      const same = i === bi
      for (const e of resetEvents(mark.current, same)) sendHit(DROP_SLUG, e)
      mark.current = FRESH
      const g = newGame(DROP_BOARDS[i])
      // 같은 정원 다시: 지난 궤적을 남겨 조준을 고치게 한다(실패가 정보가 되는 루프). 다른 정원으로 가면 지운다.
      if (!same) setGhosts([])
      clearCues()
      setRun((n) => n + 1)
      setBi(i)
      setGame(g)
      setShown(g)
      setAnim(null)
      setAim(null)
    },
    [bi, clearCues],
  )

  useEffect(() => {
    if (!anim) return
    let raf = 0
    const loop = (t: number) => {
      setNow(t)
      if (t - anim.t0 >= anim.flightMs + 2 * STEP_MS) {
        setShown(game)
        setAnim(null)
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [anim, game])

  const jump = useCallback(
    (shot: Shot) => {
      if (anim || game.status !== 'aim') return
      const next = fire(game, shot)
      const r = next.shots[next.shots.length - 1]
      const cut = r.hit ? r.hit.t : r.trace.length - 1
      const ev = shotEvents(mark.current, next.status)
      mark.current = ev.mark
      for (const e of ev.events) sendHit(DROP_SLUG, e)
      setGame(next)
      setGhosts((g) => [r.trace.slice(0, cut + 1), ...g].slice(0, GHOSTS))
      const flightMs = Math.min(cut, 240) * TICK_MS
      const t0 = performance.now()
      if (reducedRef.current) setShown(next)
      else setAnim({ r, t0, flightMs })
      runCues(shotCues(r, reducedRef.current ? REDUCED_TIMING : { flightMs, stepMs: STEP_MS }, next.status !== 'aim'))
    },
    [anim, game, reducedRef, runCues],
  )

  // 1세기 = 칸 크기 비례(26px 칸에서 10px) — 시제품과 같은 손맛. 끌기마다 누를 때 한 번 정해 끝까지 쓴다(미리보기 = 실제 점프).
  // 터치·펜은 화면 끝 밖으로 못 나가는데 띠가 첫 화면 맨 아래에 있어, 가운데를 누르면 아래로 46~109px밖에 못 당겼다(최대 세기 7~12, 리뷰 #665 ②).
  // 그래서 누른 곳에서 화면 아래 끝까지 남은 거리가 세기 15에 닿도록 1세기를 줄인다(자리가 넉넉하면 원래 값 그대로). 마우스는 창 밖까지 끌리니 원래 값.
  // 바꾸는 건 끌기 거리 → 세기 환산뿐 — 같은 각도·세기는 엔진에서 늘 같은 결과다. 취소 문턱은 1세기와 떼어 픽셀 고정(drag.ts, #678 ②).
  // 판 폭은 여전히 15칸이라(위쪽 빈 줄만 덜었다, 카드 761) 칸 크기 = 판 폭 ÷ W 그대로다.
  const unitFor = (e: React.PointerEvent) => {
    const w = svgRef.current?.getBoundingClientRect().width ?? 390
    const base = (10 * (w / W)) / 26
    if (e.pointerType === 'mouse') return base
    const vv = window.visualViewport // 핀치 확대·주소창이 있어도 '보이는' 아래 끝
    const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight
    const room = bottom - e.clientY - PULL_EDGE_PX
    return Math.min(base, Math.max(MIN_UNIT_PX, room / P_MAX))
  }
  useEffect(() => {
    const el = padRef.current
    if (!el) return
    const stop = (e: TouchEvent) => e.cancelable && e.preventDefault()
    el.addEventListener('touchstart', stop, { passive: false })
    el.addEventListener('touchmove', stop, { passive: false })
    return () => {
      el.removeEventListener('touchstart', stop)
      el.removeEventListener('touchmove', stop)
    }
  }, [])
  const ready = !anim && game.status === 'aim'
  const onDown = (e: React.PointerEvent) => {
    // 끄는 중에 다른 손가락·포인터가 눌려도 첫 끌기를 가로채지 않는다
    if (!ready || drag.current) return
    unlock() // 첫 사용자 입력에서 오디오 시작(자동재생 정책)
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, unit: unitFor(e) }
    tickP.current = 0
    setAim(null)
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const s = dragShot(e.clientX - d.x, e.clientY - d.y, d.unit)
    aimSound(s)
    setAim(s)
  }
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    // 터치는 pointerdown이 사용자 활성화가 아니라(pointerup·touchend만) 누를 때 만든 오디오가 멈춰 있을 수 있다 — 놓을 때 다시 깨운다
    unlock()
    const s = dragShot(e.clientX - d.x, e.clientY - d.y, d.unit)
    tickP.current = 0
    setAim(null)
    if (s) jump(s)
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (!ready) return
    unlock()
    const base = aim ?? keyAim.current
    const step = e.shiftKey ? 5 : 1
    let next: Shot | null = null
    if (e.key === 'ArrowLeft') next = { a: base.a + step, p: base.p }
    else if (e.key === 'ArrowRight') next = { a: base.a - step, p: base.p }
    else if (e.key === 'ArrowUp') next = { a: base.a, p: base.p + 1 }
    else if (e.key === 'ArrowDown') next = { a: base.a, p: base.p - 1 }
    else if (e.key === 'Escape') {
      tickP.current = 0
      setAim(null)
      return
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      // 누르고 있으면 키 반복이 와도 점프는 한 번(세 번을 한꺼번에 쓰지 않게)
      if (e.repeat) return
      keyAim.current = base
      tickP.current = 0
      setAim(null)
      jump(base)
      return
    }
    if (next) {
      e.preventDefault()
      const c = clampShot(next)
      keyAim.current = c
      aimSound(c)
      setAim(c)
    }
  }

  // 점프 한 번의 화면 전용 계산(맞은 재질·떨어진 몸·먼지) — 점프마다 한 번만
  const animFx = useMemo(() => {
    if (!anim) return null
    const r = anim.r
    const cut = r.hit ? r.hit.t : r.trace.length - 1
    const at = r.trace[cut]
    const mat = hitMat(r)
    const moved = new Set(movedIds(r.frames[0], r.frames[1]))
    const dust = mat ? burst('dust', sx(at.x), sy(at.y), { color: dustColor(mat) }) : NO_PARTICLES
    const big = mat === 'clay' || (r.hit?.type === 'body' && r.hit.impact >= 14)
    return { cut, at, mat, moved, dust, big }
  }, [anim])

  const drawBodies = useMemo((): Drawn[] => {
    if (!anim || !animFx) return shown.bodies.map((b) => ({ b, cells: b.cells.map((c) => [c[0], c[1]] as [number, number]), alpha: 1 }))
    const t = now - anim.t0 - anim.flightMs
    const [f0, f1, f2] = anim.r.frames
    let out: Drawn[]
    if (t < 0) out = blend(f0, f0, 0, easeInOut)
    else if (t < STEP_MS) out = blend(f0, f1, t / STEP_MS, easeInOut)
    else out = blend(f1, f2, Math.min(1, (t - STEP_MS) / STEP_MS), easeIn)
    const h = anim.r.hit
    if (t < 0) return out
    return out.map((d) => {
      const { x0, x1, top, bottom } = boxOf(d.cells)
      // 맞은 블록: 번쩍이고 맞은 쪽으로 찌그러졌다 출렁이며 돌아온다
      if (h && h.type === 'body' && d.b.id === h.id && t < HIT_FX_MS) {
        const amt = 0.2 * Math.exp(-t / 80) * Math.cos(t / 40)
        const side = h.face === 'side'
        return { ...d, fx: { sx: side ? 1 - amt : 1 + amt * 0.5, sy: side ? 1 + amt * 0.5 : 1 - amt, ox: (x0 + x1) / 2, oy: bottom, flash: clamp01(1 - t / 160) } }
      }
      // 밀린 몸: 감속해 멈추는 순간 툭(가로로 살짝 눌림)
      if (animFx.moved.has(d.b.id) && t >= STEP_MS && t < STEP_MS + 140) {
        const amt = 0.09 * Math.exp(-(t - STEP_MS) / 45)
        return { ...d, fx: { sx: 1 - amt, sy: 1 + amt * 0.6, ox: (x0 + x1) / 2, oy: (top + bottom) / 2, flash: 0 } }
      }
      return d
    })
  }, [anim, animFx, now, shown.bodies])

  const flyer = useMemo(() => {
    if (!anim || !animFx) return null
    const i = Math.floor((now - anim.t0) / TICK_MS)
    if (i > animFx.cut) return null
    return anim.r.trace[Math.max(0, i)]
  }, [anim, animFx, now])

  // 맞은 뒤: 말랑이가 맞은 자리에서 뒤로 튕겨 나오며 사라지고, 집 자리에 다시 나타난다(예전엔 그냥 사라졌다)
  const rebound = useMemo(() => {
    if (!anim || !animFx || flyer || !anim.r.hit) return null
    const since = now - anim.t0 - animFx.cut * TICK_MS
    if (since < 0 || since >= REBOUND_MS) return null
    const p = since / REBOUND_MS
    const h = anim.r.hit
    const back = h.vx > 0 ? -1 : 1
    const vert = h.face === 'vert'
    // 옆면·윗면(떨어지며 맞음, 엔진 vy < 0)은 위로 튕겼다 떨어지고, 아랫면(오르며 맞음)은 아래로 떨어진다
    const up = !vert || h.vy < 0
    const x = sx(animFx.at.x) + back * (vert ? 0.3 : 0.9) * p
    const y = sy(animFx.at.y) + (up ? -0.9 : 0.4) * p + 2.2 * p * p
    const sq = 0.3 * (1 - p) ** 3
    return { x, y, alpha: 1 - p, sx: 1 - sq * (vert ? -0.6 : 1), sy: 1 + sq * (vert ? -1 : 0.6) }
  }, [anim, animFx, flyer, now])
  const homeAlpha = !anim || !animFx ? 1 : clamp01((now - anim.t0 - animFx.cut * TICK_MS - 160) / 240)

  // 판 흔들림: 맞는 순간 짧게(세게 맞거나 토분이면 더). 줄인 움직임에서는 애니메이션 자체가 없다.
  const shake = useMemo(() => {
    if (!anim || !animFx || !animFx.mat) return null
    const t = now - anim.t0 - anim.flightMs
    if (t < 0 || t > 240) return null
    const amp = (animFx.big ? 0.14 : 0.06) * Math.exp(-t / 70)
    return `translate(${(Math.sin(t / 14) * amp).toFixed(3)} ${(Math.cos(t / 19) * amp * 0.6).toFixed(3)})`
  }, [anim, animFx, now])
  const dustOn = !!anim && !!animFx && now - anim.t0 >= anim.flightMs

  const previewPts = useMemo(() => (aim ? preview(board, shown.bodies, aim, PREVIEW_TICKS) : []), [aim, board, shown.bodies])
  const settled = !anim
  const last = shown.shots[shown.shots.length - 1]
  const verdict = settled && last ? (last.verdict === 'bloom' ? 'bloom' : last.verdict === 'wilt' ? 'wilt' : null) : null
  const left = SHOTS_PER_BOARD - shown.shots.length
  const band = ledgeMin(board)
  const done = settled && shown.status !== 'aim'
  const mallang = done ? (shown.status === 'bloom' ? 'happy' : 'dizzy') : 'idle'
  // 당기는 동안 말랑이가 반대쪽으로 눌려 찌그러진다(스스로 튀어 오르는 젤리 — 발사 장치 그림 없음).
  const squish = aim ? Math.min(0.28, aim.p * 0.018) : 0
  const pull = aim ? { dx: -Math.cos((aim.a * Math.PI) / 180) * aim.p * 0.03, dy: Math.sin((aim.a * Math.PI) / 180) * aim.p * 0.03 } : { dx: 0, dy: 0 }
  const lastGarden = bi === DROP_BOARDS.length - 1
  const runKey = `${run}:${shown.shots.length}`

  // 판이 멈춘 뒤 판정 연출 — 점프마다 한 번 계산(조준으로 다시 그려도 그대로)
  const settleFx = useMemo((): { key: string; landed: Set<number>; props: SettleFxProps } | null => {
    if (!settled || !last) return null
    const final = shown.status !== 'aim'
    const sun = shown.bodies.find((b) => b.kind === 'sun')
    const sunPt = sun ? { x: sun.cells[0][0] + 0.5, y: H - sun.cells[0][1] - 0.5 } : { x: sx(LAUNCH_X), y: H - 4 }
    const landed = new Set(fellIds(last.frames[1], last.frames[2]))
    const parts: Particle[] = []
    if (!reduced) {
      for (const b of shown.bodies) {
        if (!landed.has(b.id)) continue
        const { x0, x1, bottom } = boxOf(b.cells)
        const color = b.mat ? dustColor(b.mat) : C.sunPetal
        parts.push(...burst('dust', x0 + 0.15, bottom, { color }), ...burst('dust', x1 - 0.15, bottom, { color }))
      }
      if (last.verdict === 'bloom') parts.push(...burst('bloom', sunPt.x, sunPt.y - 0.3))
      if (last.verdict === 'wilt') parts.push(...burst('wilt', sunPt.x, sunPt.y))
    }
    const word = missWord(last, final)
    const cut = last.hit ? last.hit.t : last.trace.length - 1
    const tip = last.trace[cut]
    const wordAt = last.verdict === 'wilt' || last.verdict === 'lost' ? { x: sunPt.x, y: sunPt.y - 1.4 } : { x: sx(tip.x), y: sy(tip.y) - 1 }
    const potTop = H - band
    const pot = last.verdict === 'bloom' && sun ? { x: sun.cells[0][0], top: potTop, cx: sunPt.x, cy: sunPt.y - 0.3 } : null
    return {
      key: runKey,
      landed,
      props: { verdict: last.verdict, cheer: last.verdict === 'bloom' ? cheerText(shown.shots.length) : null, word, wordAt, pot, particles: parts, reduced, top: CROP_TOP },
    }
  }, [band, last, reduced, runKey, settled, shown])

  // 조준 고무줄·화살표(카드 761 D5): 말랑이에서 손가락 쪽으로 늘어나는 고무줄, 발사 방향 화살표는 세기만큼 길고 붉어진다
  const sling = useMemo(() => {
    if (!aim) return null
    const rad = (aim.a * Math.PI) / 180
    const ux = Math.cos(rad)
    const uy = -Math.sin(rad)
    const cx = sx(LAUNCH_X) + pull.dx
    const cy = sy(LAUNCH_Y) - 0.15 + pull.dy
    const k = (aim.p - P_MIN) / (P_MAX - P_MIN)
    let len = 0.55 + aim.p * 0.075
    if (uy < 0) len = Math.min(len, (H - 0.12 - cy) / -uy) // 땅 아래로 나가지 않게
    const kx = cx - ux * len
    const ky = cy - uy * len
    const px = -uy * 0.34
    const py = ux * 0.34
    const a0 = 0.62
    const a1 = a0 + 0.55 + k * 0.85
    const tipX = cx + ux * a1
    const tipY = cy + uy * a1
    const head = 0.26
    return {
      bands: [
        [cx + px, cy + py],
        [cx - px, cy - py],
      ] as const,
      knob: [kx, ky] as const,
      bandW: 0.17 - k * 0.08,
      shaft: [cx + ux * a0, cy + uy * a0, tipX - ux * head * 0.6, tipY - uy * head * 0.6] as const,
      head: `${tipX},${tipY} ${tipX - ux * head + px * 0.55},${tipY - uy * head + py * 0.55} ${tipX - ux * head - px * 0.55},${tipY - uy * head - py * 0.55}`,
      color: mixHex(C.arrowLow, C.arrowHigh, k),
    }
  }, [aim, pull.dx, pull.dy])

  const status =
    shown.status === 'bloom' && settled
      ? `Planted in ${shown.shots.length} ${shown.shots.length === 1 ? 'jump' : 'jumps'}! The sunflower is blooming.`
      : shown.status === 'fail' && settled
        ? last?.verdict === 'wilt'
          ? 'It landed beside the pot and wilted. Try this garden again.'
          : last?.verdict === 'lost'
            ? 'The sunflower fell out of the garden. Try again.'
            : `Out of jumps — the sunflower is still up on the ledge.`
        : aim
          ? `Angle ${aim.a}° · Power ${aim.p}`
          : 'Press here, pull back and let go to make Mallang jump.'

  const homeY = sy(LAUNCH_Y) + 0.45
  const hop = !reduced && settled && shown.status === 'bloom'
  const offTop = flyer && sy(flyer.y) < CROP_TOP + 0.1 ? sx(flyer.x) : null

  return (
    // 폭 상한 = 화면 높이에서 판 위 틀(제목·목표 ≈250px)과 당김 띠를 뺀 만큼(layout.ts) — 390·1366 첫 화면에 판·띠가 다 들어온다(#655 기준 3).
    // 하한 180px: 260px이던 때는 높이 682px 미만(360×640·390×664)에서 하한이 이겨 띠가 첫 화면 밖으로 밀렸다 — 띠 가운데 아래 자리가 모자라 최대 세기 11(리뷰 #665).
    // 높이 = --drop-vh: svh(주소창이 보이는 첫 화면 높이)를 지원하면 100svh, 아니면 100vh. 100vh는 주소창이 숨은 높이라 실제 폰 첫 화면에서 띠가 밀렸다(리뷰 #665 ①).
    // 카드 761: 위쪽 빈 하늘 4줄을 덜어(15:14) 같은 높이에 판이 1.29배 넓어진다 — 1366 판 307 → 426px, 390은 폭이 먼저 차서 판이 96px 낮아져 정원 번호 줄까지 첫 화면에 든다.
    <div className="mx-auto w-full [--drop-vh:100vh] supports-[height:100svh]:[--drop-vh:100svh] text-fg" style={{ maxWidth: BOARD_MAX_W }} data-testid="drop-root">
      <style>{FX_CSS}</style>
      <div className="mb-1 flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 truncate font-semibold" data-testid="drop-label">
          Garden {bi + 1} of {DROP_BOARDS.length} · {board.name}
        </span>
        <span role="img" aria-label={`${left} of ${SHOTS_PER_BOARD} jumps left`} className="flex shrink-0 gap-1" data-testid="drop-jumps">
          {Array.from({ length: SHOTS_PER_BOARD }, (_, i) => (
            <span key={i} aria-hidden="true" className={`block h-2.5 w-2.5 rounded-full border-2 border-fg ${i < left ? 'bg-fg' : 'bg-transparent'}`} />
          ))}
        </span>
      </div>
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={VIEW_BOX}
          role="img"
          aria-label={`Garden ${bi + 1}, ${board.name}: a sunflower on a block tower above a glowing pot`}
          data-testid="drop-board"
          className="drop-board mx-auto block w-full select-none rounded-lg"
          style={{ aspectRatio: `${W} / ${H - CROP_TOP}` }}
        >
          <defs>
            <linearGradient id="drop-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={C.skyTop} />
              <stop offset="0.55" stopColor={C.skyMid} />
              <stop offset="1" stopColor={C.skyLow} />
            </linearGradient>
            <linearGradient id="drop-glow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={C.potGlow} stopOpacity={0.2} />
              <stop offset="1" stopColor={C.potGlow} stopOpacity={1} />
            </linearGradient>
          </defs>
          {/* 흔들려도 가장자리가 비지 않게 하늘은 판보다 조금 넓게 */}
          <rect x={-1} y={CROP_TOP - 1} width={W + 2} height={H - CROP_TOP + 2} fill="url(#drop-sky)" />
          <g transform={shake ?? undefined}>
            <rect x={-1} y={H - band} width={W + 2} height={band - 1} fill={C.band} />
            {board.pots.map((px) => (
              <rect key={px} data-pot={px} x={px + 0.1} y={H - band} width={0.8} height={band - 1} fill="url(#drop-glow)" />
            ))}
            <rect x={-1} y={H - 1} width={W + 2} height={1.5} fill={C.soil} />
            <rect x={-1} y={H - 1} width={W + 2} height={0.12} fill={C.grass} />
            {board.pots.map((px) => (
              <path key={`p${px}`} d={`M${px + 0.08} ${H - 1.02} h0.84 l-0.12 0.9 h-0.6 z`} fill={C.pot} stroke={C.potRim} strokeWidth={0.06} />
            ))}
            {board.fixed.map(([x, y]) => (
              <g key={`${x},${y}`}>
                <rect x={x} y={H - y - 1 + 0.25} width={1} height={0.6} rx={0.3} fill={C.ledgeShade} />
                <rect x={x} y={H - y - 1 + 0.15} width={1} height={0.55} rx={0.28} fill={C.ledge} />
              </g>
            ))}
            {ghosts.map((g, gi) => (
              <polyline key={gi} points={g.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')} fill="none" stroke={C.ghost} strokeWidth={0.06} strokeDasharray="0.15 0.2" />
            ))}
            {drawBodies.map(({ b, cells, alpha, fx }) => {
              const v = b.kind === 'sun' ? verdict : null
              // 멈춘 뒤 CSS 연출: 해바라기는 핌(튀며 커지기)·시듦(천천히 숙임), 떨어진 몸은 착지 반동. key를 바꿔 점프마다 처음부터.
              const cls =
                !settled || reduced
                  ? undefined
                  : v === 'bloom'
                    ? 'dfx-pop'
                    : v === 'wilt'
                      ? 'dfx-wilt'
                      : settleFx?.landed.has(b.id)
                        ? 'dfx-land'
                        : undefined
              return <BodyShape key={cls ? `${b.id}:${runKey}` : b.id} b={b} cells={cells} alpha={alpha} verdict={v} fx={fx} cls={cls} />
            })}
            {settleFx && <SettleFx key={settleFx.key} {...settleFx.props} />}
            <Particles list={dustOn && animFx ? animFx.dust : NO_PARTICLES} />
          </g>
          {previewPts.map((p, i) => (i % 2 === 0 ? <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={0.09} fill={C.trail} /> : null))}
          {sling && (
            <g aria-hidden="true" data-testid="drop-sling">
              {sling.bands.map(([bx, by], i) => (
                <line key={i} x1={bx} y1={by} x2={sling.knob[0]} y2={sling.knob[1]} stroke={C.rubber} strokeWidth={sling.bandW} strokeLinecap="round" />
              ))}
              <circle cx={sling.knob[0]} cy={sling.knob[1]} r={0.15} fill={C.shine} stroke={C.rubber} strokeWidth={0.06} />
            </g>
          )}
          {!flyer && (
            <g opacity={homeAlpha < 1 ? homeAlpha : undefined} transform={`translate(${sx(LAUNCH_X) + pull.dx} ${homeY + pull.dy}) scale(${1 + squish} ${1 - squish})`}>
              <g key={hop ? `hop:${runKey}` : 'still'} className={hop ? 'dfx-hop' : undefined}>
                <image href={`/art/mallang-${mallang}.webp`} x={-0.6} y={-1.2} width={1.2} height={1.2} />
              </g>
            </g>
          )}
          {sling && (
            <g aria-hidden="true">
              <line x1={sling.shaft[0]} y1={sling.shaft[1]} x2={sling.shaft[2]} y2={sling.shaft[3]} stroke={sling.color} strokeWidth={0.14} strokeLinecap="round" />
              <polygon points={sling.head} fill={sling.color} />
            </g>
          )}
          {flyer && <image href="/art/mallang-idle.webp" x={sx(flyer.x) - 0.45} y={sy(flyer.y) - 0.45} width={0.9} height={0.9} />}
          {rebound && (
            <g opacity={rebound.alpha} transform={`translate(${rebound.x} ${rebound.y}) scale(${rebound.sx} ${rebound.sy})`}>
              <image href="/art/mallang-dizzy.webp" x={-0.45} y={-0.45} width={0.9} height={0.9} />
            </g>
          )}
          {/* 아주 센 수직 점프가 덜어 낸 위쪽 줄로 나가면 판 위 끝에 작은 화살표 */}
          {offTop !== null && <path d={`M${offTop} ${CROP_TOP + 0.12} l0.22 0.32 h-0.44 z`} fill={C.trail} />}
        </svg>
        {/* 음소거: 공용 minigames:muted(다른 게임과 같은 키 — 새 저장 키 0). 판 오른쪽 위 하늘 칸에 띄워 줄 높이를 늘리지 않는다. */}
        <button
          type="button"
          onClick={toggleMuted}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          aria-pressed={muted}
          className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center rounded-full text-white/85 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          data-testid="drop-mute"
        >
          <SpeakerIcon muted={muted} />
        </button>
      </div>
      {/* 핀·시듦 뒤 Try again·Next garden은 당김 띠 안 아래쪽에 겹쳐 띄운다 — 띠 아래 줄에 두면 412×800·390×764에서
          버튼이 첫 화면 밖으로 35px 밀렸다(#678 ①). 겹친 줄은 띠의 형제라 띠의 touchstart preventDefault가 버튼 탭을 막지 않는다.
          lg도 같은 겹친 줄이다(카드 761) — 띠 아래 줄 48px을 판 크기에 돌려 1366 판이 307 → 426px. */}
      <div className="relative mt-2">
        <div
          ref={padRef}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            drag.current = null
            tickP.current = 0
            setAim(null)
          }}
          onKeyDown={onKey}
          onBlur={() => setAim(null)}
          tabIndex={0}
          role="application"
          aria-label="Pull pad. Drag back and let go to jump. Keyboard: arrow keys aim, Enter jumps."
          aria-describedby="drop-status"
          data-testid="drop-pad"
          className={`flex h-24 touch-none select-none justify-center rounded-lg border-2 border-dashed border-border bg-surface px-3 text-center text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${done ? 'items-start pt-1 text-xs leading-4' : 'items-center text-sm'}`}
        >
          <p id="drop-status" aria-live="polite" data-testid="drop-status">
            {status}
          </p>
        </div>
        {/* 버튼은 줄지도 접히지도 않는다(shrink-0·whitespace-nowrap) — 결과 줄에 flex-wrap이 없어 옆 글·좁은 줄이 'Try / again' 두 줄로 접었다(리뷰 #689 ②).
            360×640 띄운 줄 폭 209px < 두 버튼 213px(px-4)이라 lg 미만은 px-3(197px). */}
        {done && (
          <div className="absolute inset-x-2 bottom-1.5 flex items-center justify-center gap-2 text-sm" data-testid="drop-result">
            <button type="button" className="min-h-11 shrink-0 whitespace-nowrap rounded-md border-2 border-border bg-surface px-3 font-semibold lg:px-4" onClick={() => reset(bi)}>
              Try again
            </button>
            {shown.status === 'bloom' && !lastGarden && (
              <button type="button" className="min-h-11 shrink-0 whitespace-nowrap rounded-md bg-accent px-3 font-semibold text-bg lg:px-4" onClick={() => reset(bi + 1)}>
                Next garden
              </button>
            )}
          </div>
        )}
      </div>
      {/* 마지막 정원 안내는 띠 아래 제 줄 — 띠 안 버튼 옆에 두면 Try again을 70~94px로 줄여 두 줄로 접었고, 좁은 폰에선 글이 4줄로 늘어 상태 글과 겹친다(리뷰 #689 ②) */}
      {done && shown.status === 'bloom' && lastGarden && (
        <p className="mt-1 text-center text-xs leading-4 text-fg-muted lg:text-sm" data-testid="drop-last">
          That was the last garden. Replay any garden below.
        </p>
      )}
      <p className="mt-1 text-center text-sm text-fg-muted" data-testid="drop-hint">
        {board.hint}
      </p>
      {/* 판 폭이 252px보다 좁으면(360×640·390×664) 번호 버튼이 줄어 38.6·42.6px이 됐다(#678 ③) — 줄지 않게 하고 줄을 판 가운데에 맞춰 판 폭 밖으로 넓힌다 */}
      <nav aria-label="Choose a garden" className="relative left-1/2 mt-2 flex w-max -translate-x-1/2 justify-center gap-2" data-testid="drop-gardens">
        {DROP_BOARDS.map((b, i) => (
          <button
            key={b.id}
            type="button"
            aria-pressed={i === bi}
            aria-label={`Garden ${i + 1}: ${b.name}`}
            onClick={() => reset(i)}
            className={`h-11 w-11 shrink-0 rounded-md border-2 text-sm font-semibold ${i === bi ? 'border-accent text-accent' : 'border-border'}`}
          >
            {i + 1}
          </button>
        ))}
      </nav>
    </div>
  )
}
