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
import { useReducedMotion } from '@/lib/useReducedMotion'
import { C } from './theme'

/**
 * Sunflower Drop — 공개판(#655, D-1212-03). 엔진·판 모양은 사람 테스트 중인 /tools 시제품(#421·#654)과 같고, 화면만 공개용이다:
 * 영어 문구, 디버그 UI 0(숫자 입력·기록 표·복사 버튼 없음), 저장 키 0, 크림 종이 셸(정원 틀 paper 판) 안에 노을 하늘 판.
 * 판 아래 띠를 눌러 당겼다 놓으면 말랑이가 스스로 튀어 올라(발사 장치 없음) 꽃잎·흙·토분 탑을 민다. 해바라기를 빛나는 화분 칸에
 * 떨어뜨리면 핀다 — 부수기가 아니라 꽃을 정한 자리로 '배달'하는 게 목표(원작 차별 핵심 메커닉, PR 본문).
 * 키보드: 띠에 초점을 두고 ←→ 각도, ↑↓ 세기, Enter·Space 점프. 분석 이벤트는 events.ts(시작·끝·재시도)만 보낸다.
 */

const TICK_MS = 1000 / 60
const STEP_MS = 300
const PREVIEW_TICKS = 14
const GHOSTS = 3
const KEY_AIM: Shot = { a: 80, p: 9 }
// 터치 끌기: 손가락이 화면 맨 끝 몇 px까지는 잘 안 닿으니 그만큼 덜 끌어도 세기 15. 1세기 하한은 아주 좁은 자리에서 손떨림이 세기를 흔들지 않게.
const PULL_EDGE_PX = 8
const MIN_UNIT_PX = 2


type Anim = { r: ShotResult; t0: number; flightMs: number }

const sx = (x: number) => x / S
const sy = (y: number) => H - y / S
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => 1 - (1 - t) * (1 - t)
const clampShot = (s: Shot): Shot => ({ a: Math.min(A_MAX, Math.max(A_MIN, s.a)), p: Math.min(P_MAX, Math.max(P_MIN, s.p)) })

function blend(from: Body[], to: Body[], t: number): { b: Body; cells: [number, number][]; alpha: number }[] {
  const next = new Map(to.map((b) => [b.id, b]))
  return from.map((b) => {
    const n = next.get(b.id)
    if (!n) return { b, cells: b.cells.map((c) => [c[0], c[1]] as [number, number]), alpha: 1 - t }
    const e = ease(t)
    return { b: n, cells: b.cells.map((c, i) => [lerp(c[0], n.cells[i][0], e), lerp(c[1], n.cells[i][1], e)] as [number, number]), alpha: 1 }
  })
}

function BodyShape({ b, cells, alpha, verdict }: { b: Body; cells: [number, number][]; alpha: number; verdict: 'bloom' | 'wilt' | null }) {
  if (b.kind === 'sun') {
    const [x, y] = cells[0]
    const cx = x + 0.5
    const cy = H - y - 0.5
    const wilted = verdict === 'wilt'
    const petals = Array.from({ length: 10 }, (_, i) => (i * Math.PI) / 5)
    const r = verdict === 'bloom' ? 0.5 : 0.38
    return (
      <g opacity={alpha} transform={wilted ? `rotate(35 ${cx} ${cy})` : undefined} data-kind="sun" data-verdict={verdict ?? undefined}>
        {petals.map((a, i) => (
          <ellipse
            key={i}
            cx={cx + Math.cos(a) * r * 0.62}
            cy={cy + Math.sin(a) * r * 0.62}
            rx={r * 0.34}
            ry={r * 0.18}
            transform={`rotate(${(a * 180) / Math.PI} ${cx + Math.cos(a) * r * 0.62} ${cy + Math.sin(a) * r * 0.62})`}
            fill={wilted ? C.wilt : C.sunPetal}
          />
        ))}
        <circle cx={cx} cy={cy} r={r * 0.36} fill={C.sunCore} />
      </g>
    )
  }
  const xs = cells.map((c) => c[0])
  const ys = cells.map((c) => c[1])
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs) + 1
  const y0 = Math.min(...ys)
  const y1 = Math.max(...ys) + 1
  const fill = b.mat === 'petal' ? C.petal : b.mat === 'earth' ? C.earth : C.clay
  const edge = b.mat === 'petal' ? C.petalEdge : b.mat === 'earth' ? C.earthEdge : C.clayEdge
  const isPillar = b.kind === 'pillar' || b.kind === 'lying'
  return (
    <g opacity={alpha} data-kind={b.kind}>
      <rect x={x0 + 0.06} y={H - y1 + 0.06} width={x1 - x0 - 0.12} height={y1 - y0 - 0.12} rx={b.mat === 'petal' ? 0.28 : 0.12} fill={fill} stroke={edge} strokeWidth={0.06} />
      {b.mat === 'petal' && !isPillar && <path d={`M${x0 + 0.5} ${H - y0 - 0.78} q0.22 0.28 0 0.56 q-0.22 -0.28 0 -0.56`} fill={C.shine} opacity={0.7} />}
      {b.mat === 'earth' && cells.map((c, i) => <circle key={i} cx={c[0] + 0.32} cy={H - c[1] - 0.4} r={0.07} fill={edge} />)}
      {b.mat === 'clay' && <line x1={x0 + 0.1} x2={x1 - 0.1} y1={H - y1 + 0.3} y2={H - y1 + 0.3} stroke={edge} strokeWidth={0.07} />}
    </g>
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
  const mark = useRef<AttemptMark>(FRESH)
  const drag = useRef<{ x: number; y: number; id: number; unit: number } | null>(null)
  // 마지막 키보드 조준 — 점프·blur 뒤에도 남아 '각도 1~2°만 고쳐 다시'가 키보드로도 된다(리뷰 #665 ④)
  const keyAim = useRef<Shot>(KEY_AIM)
  const svgRef = useRef<SVGSVGElement>(null)
  const padRef = useRef<HTMLDivElement>(null)
  const { reducedRef } = useReducedMotion()

  const reset = useCallback((i: number) => {
    const same = i === bi
    for (const e of resetEvents(mark.current, same)) sendHit(DROP_SLUG, e)
    mark.current = FRESH
    const g = newGame(DROP_BOARDS[i])
    // 같은 정원 다시: 지난 궤적을 남겨 조준을 고치게 한다(실패가 정보가 되는 루프). 다른 정원으로 가면 지운다.
    if (!same) setGhosts([])
    setBi(i)
    setGame(g)
    setShown(g)
    setAnim(null)
    setAim(null)
  }, [bi])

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
      if (reducedRef.current) setShown(next)
      else setAnim({ r, t0: performance.now(), flightMs: Math.min(cut, 240) * TICK_MS })
    },
    [anim, game, reducedRef],
  )

  // 1세기 = 칸 크기 비례(26px 칸에서 10px) — 시제품과 같은 손맛. 끌기마다 누를 때 한 번 정해 끝까지 쓴다(미리보기 = 실제 점프).
  // 터치·펜은 화면 끝 밖으로 못 나가는데 띠가 첫 화면 맨 아래에 있어, 가운데를 누르면 아래로 46~109px밖에 못 당겼다(최대 세기 7~12, 리뷰 #665 ②).
  // 그래서 누른 곳에서 화면 아래 끝까지 남은 거리가 세기 15에 닿도록 1세기를 줄인다(자리가 넉넉하면 원래 값 그대로). 마우스는 창 밖까지 끌리니 원래 값.
  // 바꾸는 건 끌기 거리 → 세기 환산뿐 — 같은 각도·세기는 엔진에서 늘 같은 결과다. 취소 문턱은 1세기와 떼어 픽셀 고정(drag.ts, #678 ②).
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
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, unit: unitFor(e) }
    setAim(null)
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    setAim(dragShot(e.clientX - d.x, e.clientY - d.y, d.unit))
  }
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    const s = dragShot(e.clientX - d.x, e.clientY - d.y, d.unit)
    setAim(null)
    if (s) jump(s)
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (!ready) return
    const base = aim ?? keyAim.current
    const step = e.shiftKey ? 5 : 1
    let next: Shot | null = null
    if (e.key === 'ArrowLeft') next = { a: base.a + step, p: base.p }
    else if (e.key === 'ArrowRight') next = { a: base.a - step, p: base.p }
    else if (e.key === 'ArrowUp') next = { a: base.a, p: base.p + 1 }
    else if (e.key === 'ArrowDown') next = { a: base.a, p: base.p - 1 }
    else if (e.key === 'Escape') {
      setAim(null)
      return
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      // 누르고 있으면 키 반복이 와도 점프는 한 번(세 번을 한꺼번에 쓰지 않게)
      if (e.repeat) return
      keyAim.current = base
      setAim(null)
      jump(base)
      return
    }
    if (next) {
      e.preventDefault()
      const c = clampShot(next)
      keyAim.current = c
      setAim(c)
    }
  }

  const drawBodies = useMemo(() => {
    if (!anim) return shown.bodies.map((b) => ({ b, cells: b.cells.map((c) => [c[0], c[1]] as [number, number]), alpha: 1 }))
    const t = now - anim.t0 - anim.flightMs
    const [f0, f1, f2] = anim.r.frames
    if (t < 0) return blend(f0, f0, 0)
    if (t < STEP_MS) return blend(f0, f1, t / STEP_MS)
    return blend(f1, f2, Math.min(1, (t - STEP_MS) / STEP_MS))
  }, [anim, now, shown.bodies])

  const flyer = useMemo(() => {
    if (!anim) return null
    const i = Math.floor((now - anim.t0) / TICK_MS)
    const cut = anim.r.hit ? anim.r.hit.t : anim.r.trace.length - 1
    if (i > cut) return null
    return anim.r.trace[Math.max(0, i)]
  }, [anim, now])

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

  return (
    // 폭 상한 = 화면 높이에서 판 위 틀(제목·목표 ≈250px)과 당김 띠를 뺀 만큼(판 15:18) — 390·1366 첫 화면에 판·띠가 다 들어온다(#655 기준 3).
    // 하한 180px: 260px이던 때는 높이 682px 미만(360×640·390×664)에서 하한이 이겨 띠가 첫 화면 밖으로 밀렸다 — 띠 가운데 아래 자리가 모자라 최대 세기 11(리뷰 #665).
    // 높이 = --drop-vh: svh(주소창이 보이는 첫 화면 높이)를 지원하면 100svh, 아니면 100vh. 100vh는 주소창이 숨은 높이라 실제 폰 첫 화면에서 띠가 밀렸다(리뷰 #665 ①).
    <div
      className="mx-auto w-full [--drop-vh:100vh] supports-[height:100svh]:[--drop-vh:100svh] max-w-[min(28rem,max(180px,calc((var(--drop-vh)_-_370px)*5/6)))] text-fg lg:max-w-[min(28rem,max(180px,calc((var(--drop-vh)_-_400px)*5/6)))]"
      data-testid="drop-root"
    >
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
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Garden ${bi + 1}, ${board.name}: a sunflower on a block tower above a glowing pot`}
        data-testid="drop-board"
        className="drop-board mx-auto block w-full select-none rounded-lg"
        style={{ aspectRatio: `${W} / ${H}` }}
      >
        <defs>
          <linearGradient id="drop-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={C.skyTop} />
            <stop offset="0.55" stopColor={C.skyMid} />
            <stop offset="1" stopColor={C.skyLow} />
          </linearGradient>
        </defs>
        <rect x={0} y={0} width={W} height={H} fill="url(#drop-sky)" />
        <rect x={0} y={H - band} width={W} height={band - 1} fill={C.band} />
        {board.pots.map((px) => (
          <rect key={px} data-pot={px} x={px + 0.1} y={H - band} width={0.8} height={band - 1} fill={C.potGlow} />
        ))}
        <rect x={0} y={H - 1} width={W} height={1} fill={C.soil} />
        <rect x={0} y={H - 1} width={W} height={0.12} fill={C.grass} />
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
        {drawBodies.map(({ b, cells, alpha }) => (
          <BodyShape key={b.id} b={b} cells={cells} alpha={alpha} verdict={b.kind === 'sun' ? verdict : null} />
        ))}
        {previewPts.map((p, i) => (i % 2 === 0 ? <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={0.09} fill={C.trail} /> : null))}
        {!flyer && (
          <g transform={`translate(${sx(LAUNCH_X) + pull.dx} ${sy(LAUNCH_Y) + 0.45 + pull.dy}) scale(${1 + squish} ${1 - squish})`}>
            <image href={`/art/mallang-${mallang}.webp`} x={-0.6} y={-1.2} width={1.2} height={1.2} />
          </g>
        )}
        {flyer && <image href="/art/mallang-idle.webp" x={sx(flyer.x) - 0.45} y={sy(flyer.y) - 0.45} width={0.9} height={0.9} />}
      </svg>
      {/* 폰(lg 미만)은 핀·시듦 뒤 Try again·Next garden을 당김 띠 안 아래쪽에 겹쳐 띄운다 — 띠 아래 줄에 두면 412×800·390×764에서
          버튼이 첫 화면 밖으로 35px 밀렸다(#678 ①). 겹친 줄은 띠의 형제라 띠의 touchstart preventDefault가 버튼 탭을 막지 않는다.
          lg는 자리가 넉넉해 띠 아래 줄 그대로(1366×768 첫 화면 안, #665 ②). */}
      <div className="relative mt-2">
        <div
          ref={padRef}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            drag.current = null
            setAim(null)
          }}
          onKeyDown={onKey}
          onBlur={() => setAim(null)}
          tabIndex={0}
          role="application"
          aria-label="Pull pad. Drag back and let go to jump. Keyboard: arrow keys aim, Enter jumps."
          aria-describedby="drop-status"
          data-testid="drop-pad"
          className={`flex h-24 touch-none justify-center rounded-lg border-2 border-dashed border-border bg-surface px-3 text-center text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:h-20 lg:items-center lg:pt-0 lg:text-sm ${done ? 'items-start pt-1 text-xs leading-4' : 'items-center text-sm'}`}
        >
          <p id="drop-status" aria-live="polite" data-testid="drop-status">
            {status}
          </p>
        </div>
        {/* 핀·시듦 뒤 버튼이 1366×768 첫 화면 안에 들도록 lg 띠는 h-20, 버튼 줄 간격 lg:mt-1(리뷰 #665 ② 비차단 1 — 전엔 757~801로 잘림).
            버튼은 줄지도 접히지도 않는다(shrink-0·whitespace-nowrap) — 결과 줄에 flex-wrap이 없어 옆 글·좁은 줄이 'Try / again' 두 줄로 접었다(리뷰 #689 ②).
            360×640 띄운 줄 폭 209px < 두 버튼 213px(px-4)이라 lg 미만은 px-3(197px). */}
        {done && (
          <div className="absolute inset-x-2 bottom-1.5 flex items-center justify-center gap-2 text-sm lg:static lg:mt-1 lg:min-h-11" data-testid="drop-result">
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
      <nav aria-label="Choose a garden" className="relative left-1/2 mt-2 flex w-max -translate-x-1/2 justify-center gap-2">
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
