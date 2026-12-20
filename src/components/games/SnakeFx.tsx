'use client'

/**
 * Snake 판 위 뱀 그림·연출(카드 780). 칸 격자 위에 SVG 한 장을 얹어 뱀을 이어진 몸으로 그린다.
 * - 틱 사이 이어 그리기(2차, 뒤따라 그리기): 틱 N 동안 '직전 칸 → 엔진이 방금 둔 칸'을 그려 틱 N+1에 그 칸 중심에 닿는다.
 *   화면 머리는 엔진이 다음 방향을 정하는 칸을 지나치지 않는다 — 꺾는 자리·부딪히는 자리가 보이는 그 칸이다(snakeFeel.ts).
 *   requestAnimationFrame마다 경로를 직접 고친다(React 다시 그리기 0). 엔진은 읽기만 한다.
 * - 입력은 그 프레임에 받는다: 다음 틱에 꺾을 쪽으로 머리를 기울이고 눈동자를 돌린다. 꺾은 뒤엔 몸이 그만큼 돌 때까지 기울기를 남긴다.
 * - 머리: 진행 방향을 보는 눈, 사과 칸으로 들어가며 입을 벌린다. 머리가 사과 칸 중심에 닿는 순간(엔진 먹기 다음 틱) 먹는다 —
 *   그때까지 먹힌 사과를 그 자리에 그려 두고, 닿으면 +1·사과 조각·잎·고리, 머리가 한 번 부풀고 먹은 혹이 꼬리로 내려간다.
 * - 부딪힌 자리: 별·먼지(몸에 부딪혔으면 그 칸 고리 깜빡임), 죽은 머리는 × 눈.
 * - 움직임 줄이기: 엔진 칸 그대로(진행도 0), 기울기·혹·부풀기·입·입자·별 튀기 없음, 먹기 연출은 엔진 먹기 그 순간.
 *   +1·별·× 눈·꺾을 쪽 눈동자는 정지 그림으로 남는다.
 * 저장·점수·엔진 상태를 쓰지 않는다(소스 검사 테스트가 지킨다).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { GRID, type Dir, type Point, type SnakeState } from '@/lib/games/snake/engine'
import { AppleShape } from './SnakeGardenArt'
import {
  BODY_W,
  CRASH_NUDGE_MS,
  DIR_VEC,
  EAT_FX_MS,
  HEAD_RX,
  HEAD_RY,
  LOOK_DEG,
  LOOK_MS,
  NO_LEAD,
  angleDiff,
  bulgePositions,
  crashDust,
  crashNudge,
  crashPoint,
  DIR_DEG,
  eatCrumbs,
  frameFor,
  gulpScale,
  leadFor,
  lookEase,
  mouthOpen,
  nextStep,
  plusOffsetY,
  pupilOffset,
  scaleLead,
  tickProgress,
  transitOf,
  turnSign,
  type NextStep,
  type Transit,
} from './snakeFeel'

export interface SnakeBodyProps {
  game: SnakeState
  /** 지난 엔진 틱이 돈 시각(performance.now). 판을 새로 받으면 0 */
  tickAt: number
  tickMs: number
  running: boolean
  reduced: boolean
  /** 빠른 연속 먹기 단계(0 = 보통, 1~3 = 3초 내 연속 먹기 — 화면 연출만, 카드 780 D4) */
  eatStreak?: number
}

type EatFx = { id: number; x: number; y: number; n: number; streak: number }
/** 엔진이 먹었지만 화면 머리가 아직 닿지 않은 사과(그 칸에 그려 둔다) */
type Ghost = { id: number; x: number; y: number }
/** 머리 기울기 최대(도) — 다음 꺾기 기울기 + 꺾은 뒤 남긴 기울기를 더해도 이 안 */
const LOOK_CAP = 45

const STAR = (() => {
  const pts: string[] = []
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? 0.56 : 0.26
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2
    pts.push(`${(Math.cos(a) * r).toFixed(3)} ${(Math.sin(a) * r).toFixed(3)}`)
  }
  return `M${pts.join('L')}Z`
})()

const fx = (o: Record<string, string>) => o as CSSProperties

export function SnakeBody({ game, tickAt, tickMs, running, reduced, eatStreak = 0 }: SnakeBodyProps) {
  const shadowRef = useRef<SVGPathElement>(null)
  const bodyRef = useRef<SVGPathElement>(null)
  const bandsRef = useRef<SVGPathElement>(null)
  const shineRef = useRef<SVGPathElement>(null)
  const headRef = useRef<SVGGElement>(null)
  const mouthRef = useRef<SVGGElement>(null)
  const pupilsRef = useRef<(SVGGElement | null)[]>([])
  const svgRef = useRef<SVGSVGElement>(null)

  // 루프가 읽는 최신 값(렌더마다 레이아웃 효과에서 채운다)
  const live = useRef({ game, tickAt, running, reduced })
  const motion = useRef({
    stepOf: null as SnakeState | null,
    step: null as NextStep | null,
    /** 마지막으로 본 엔진 틱 시각과 그때까지의 엔진 몸(다음 틱의 '직전 몸') */
    tickAt: -1,
    body: null as readonly Point[] | null,
    /** 이번 틱에 그리는 한 칸 이동(없으면 엔진 칸 그대로) */
    transit: null as Transit | null,
    eats: [] as number[],
    lastEatAt: Number.NEGATIVE_INFINITY,
    prev: null as SnakeState | null,
    /** 고개: 지금 바라보는 다음 꺾기와 시작 시각, 지난 프레임 기울기, 꺾은 뒤 남긴 기울기 */
    look: null as { dir: Dir; since: number } | null,
    lookNow: 0,
    headDir: null as Dir | null,
    carry: null as { amt: number; base: number } | null,
  })
  const [eatFx, setEatFx] = useState<EatFx | null>(null)
  const [ghost, setGhost] = useState<Ghost | null>(null)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const fxSeq = useRef(0)
  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.current.delete(t)
      fn()
    }, ms)
    timers.current.add(t)
  }
  const clearTimers = () => {
    for (const t of timers.current) clearTimeout(t)
    timers.current.clear()
  }

  const draw = useCallback(
    (now: number) => {
      const { game: g, tickAt: at, running: run, reduced: red } = live.current
      const m = motion.current
      if (m.stepOf !== g) {
        m.step = nextStep(g)
        m.stepOf = g
      }
      const pending = m.step as NextStep
      const tr = red ? null : m.transit
      // 진행도: 이번 틱 이동이 있으면 그 틱부터(멈춘 동안은 다 온 것으로), 없으면 엔진 칸 그대로
      const p = tr ? (run ? tickProgress(now, at, tickMs) : 1) : 0
      let snake: readonly Point[] = g.snake
      let lead = NO_LEAD
      let headDir = g.dir
      if (tr) {
        snake = tr.from
        headDir = tr.step.dir
        lead = scaleLead(leadFor(tr.from, tr.step), p)
      } else if (g.over && !red) lead = scaleLead(leadFor(g.snake, pending), crashNudge(now - at)) // 끝난 판: 부딪힌 틱부터 CRASH_NUDGE_MS 동안 부딪힌 쪽으로 코를 댄다(FATAL_NUDGE)
      if (m.eats.length && now - m.eats[0] > 6000) m.eats = m.eats.filter((t) => now - t <= 6000)
      const bulges = red ? [] : bulgePositions(m.eats, now, g.snake.length + 2)
      const fr = frameFor({ snake, dir: headDir, lead, bulges })

      // 고개: 엔진이 다음 틱에 꺾을 쪽(입력을 그 프레임에 받는 표시). 움직임 줄이기·끝난 판은 없음.
      const sign = g.over ? 0 : turnSign(headDir, pending.dir)
      let look = 0
      if (!red && sign !== 0) {
        if (!m.look || m.look.dir !== pending.dir) m.look = { dir: pending.dir, since: now }
        look = sign * LOOK_DEG * lookEase((now - m.look.since) / LOOK_MS)
      } else m.look = null
      // 머리가 막 꺾인 프레임: 그 쪽으로 기울어 있던 만큼을 몸이 다 돌 때까지 남긴다(되돌아갔다 다시 도는 흔들림 없게)
      if (m.headDir && headDir !== m.headDir) {
        const turned = turnSign(m.headDir, headDir)
        m.carry = !red && turned !== 0 && Math.sign(m.lookNow) === turned ? { amt: m.lookNow, base: DIR_DEG[m.headDir] } : null
      }
      m.headDir = headDir
      m.lookNow = look
      let carry = 0
      if (m.carry && !g.over) {
        const rest = Math.abs(m.carry.amt) - Math.abs(angleDiff(m.carry.base, fr.head.angle))
        if (rest > 0) carry = Math.sign(m.carry.amt) * rest
        else m.carry = null
      } else m.carry = null
      const tilt = Math.max(-LOOK_CAP, Math.min(LOOK_CAP, look + carry))

      shadowRef.current?.setAttribute('d', fr.body)
      bodyRef.current?.setAttribute('d', fr.body)
      bandsRef.current?.setAttribute('d', fr.bands)
      shineRef.current?.setAttribute('d', fr.shine)
      const s = red ? 1 : gulpScale(now - m.lastEatAt)
      headRef.current?.setAttribute(
        'transform',
        `translate(${fr.head.x.toFixed(3)} ${fr.head.y.toFixed(3)}) rotate(${(fr.head.angle + tilt).toFixed(1)}) scale(${s.toFixed(3)})`,
      )
      // 눈동자: 큐 마지막 방향 쪽으로 즉시 돌린다 — 한 틱 안 두 번째 입력도 그 프레임에 반응(정지 그림이라 움직임 줄이기에도 보인다, 카드 780 마감)
      const eye = pupilOffset(headDir, g)
      for (const el of pupilsRef.current) el?.setAttribute('transform', `translate(${eye.x.toFixed(2)} ${eye.y.toFixed(2)})`)
      const open = tr && run ? mouthOpen(tr.step, p) : 0
      const mouth = mouthRef.current
      if (mouth) {
        mouth.setAttribute('transform', `scale(1 ${Math.max(0.001, open).toFixed(3)})`)
        mouth.setAttribute('visibility', open > 0.02 ? 'visible' : 'hidden')
      }
      svgRef.current?.setAttribute('data-progress', p.toFixed(2))
    },
    [tickMs],
  )

  // 상태가 바뀐 그 커밋에 곧바로 맞춘다(새 틱이면 이동을 새로 잡는다). 먹기·새 판 감지도 여기서.
  useLayoutEffect(() => {
    live.current = { game, tickAt, running, reduced }
    const m = motion.current
    if (tickAt !== m.tickAt) {
      // 새 엔진 틱: 직전 몸 → 지금 몸 한 칸(판을 새로 받으면 0 → 이동 없음)
      m.transit = tickAt > 0 ? transitOf(m.body, game) : null
      if (tickAt === 0) {
        m.look = null
        m.carry = null
        m.headDir = null
        m.lookNow = 0
      }
      m.tickAt = tickAt
    }
    m.body = game.snake
    const prev = m.prev
    m.prev = game
    if (prev && game.score < prev.score) {
      // 새 판(Try again·New Game·모드 바꾸기): 혹·부풀기·먹은 사과·먹기 입자 정리, 늦게 닿는 먹기 0
      m.eats = []
      m.lastEatAt = Number.NEGATIVE_INFINITY
      clearTimers()
      setEatFx(null)
      setGhost(null)
    } else if (prev && game.score > prev.score) {
      const head = game.snake[0]
      const id = ++fxSeq.current
      const streak = eatStreak
      const eat = (at: number) => {
        if (!reduced) {
          m.eats = [...m.eats, at]
          m.lastEatAt = at
        }
        setEatFx({ id, x: head.x + 0.5, y: head.y + 0.5, n: game.score, streak })
        later(() => setEatFx((e) => (e && e.id === id ? null : e)), EAT_FX_MS)
      }
      if (reduced) eat(performance.now())
      else {
        // 화면 머리는 다음 틱에 이 칸 중심에 닿는다 — 그때 먹는다. 그때까지 먹힌 사과를 그 자리에 둔다.
        setGhost({ id, x: head.x, y: head.y })
        later(
          () => {
            setGhost((gh) => (gh && gh.id === id ? null : gh))
            eat(performance.now())
          },
          Math.max(0, tickAt + tickMs - performance.now()),
        )
      }
    }
    draw(performance.now())
  }, [game, tickAt, running, reduced, eatStreak, draw, tickMs])

  useEffect(() => clearTimers, [])

  // 달리는 동안만 매 프레임(움직임 줄이기·멈춤·끝난 판은 0)
  // 끝난 판은 코를 대는 CRASH_NUDGE_MS 동안만 더 그린다
  const active = running && !game.over && !reduced
  const nudging = game.over && !reduced
  useEffect(() => {
    if (!active && !nudging) return
    let id = requestAnimationFrame(function loop() {
      const now = performance.now()
      draw(now)
      if (nudging && now - live.current.tickAt >= CRASH_NUDGE_MS) return
      id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [active, nudging, draw])

  const dead = game.over
  const crash = dead ? crashPoint(game) : null
  // 부딪힌 칸이 판 안이면 몸(그 칸에 고리), 밖이면 벽
  const hit = dead ? { x: game.snake[0].x + DIR_VEC[game.dir].x, y: game.snake[0].y + DIR_VEC[game.dir].y } : null
  const hitBody = !!hit && hit.x >= 0 && hit.x < GRID && hit.y >= 0 && hit.y < GRID

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      data-testid="snake-body"
      viewBox={`0 0 ${GRID} ${GRID}`}
      preserveAspectRatio="none"
      overflow="visible"
      className="pointer-events-none absolute z-[2]"
      // 판 안쪽 여백(p-1.5)에서 시작. 칸 사이 1px 틈까지 20칸 = 판 안쪽 폭 + 1px → 1단위 = 칸 간격
      style={{ left: '0.375rem', top: '0.375rem', width: 'calc(100% - 0.75rem + 1px)', height: 'calc(100% - 0.75rem + 1px)' }}
    >
      {ghost && (
        // 엔진은 먹었지만 화면 머리가 닿기 전 — 먹힌 사과를 그 칸에(판 칸 사과와 같은 크기 124%). 머리가 위로 덮으며 닿는다.
        <g data-testid="snake-ghost-apple" transform={`translate(${ghost.x - 0.12} ${ghost.y - 0.12}) scale(${1.24 / 24})`}>
          <AppleShape />
        </g>
      )}
      <path ref={shadowRef} className="fill-garden-ink-deep" opacity={0.2} transform="translate(0.06 0.16)" />
      <path ref={bodyRef} className="fill-garden-leaf-deep stroke-garden-ink" strokeWidth={0.09} strokeLinejoin="round" />
      {/* 무늬 띠: 머리에서 잰 길이마다 하나 — 몸이 미끄러지면 같이 흘러간다 */}
      <path
        ref={bandsRef}
        fill="none"
        className="stroke-garden-leaf-text"
        strokeOpacity={0.42}
        strokeWidth={BODY_W * 1.6}
        strokeDasharray="0.22 0.78"
        strokeDashoffset={-0.62}
      />
      <path ref={shineRef} fill="none" className="stroke-garden-clover" strokeWidth={0.13} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
      <g ref={headRef} data-testid="snake-head-art" data-dead={dead ? '' : undefined}>
        <ellipse
          cx={0.02}
          rx={HEAD_RX}
          ry={HEAD_RY}
          className={`${dead ? 'fill-garden-danger' : 'fill-garden-leaf-deep'} stroke-garden-ink`}
          strokeWidth={0.09}
        />
        <ellipse cx={-0.08} cy={-0.22} rx={0.22} ry={0.09} className="fill-garden-clover" opacity={dead ? 0.35 : 0.75} />
        {/* 입: 사과로 다가가면 벌린다(어두운 입 안 + 혀) */}
        <g ref={mouthRef} visibility="hidden">
          <path d="M0.56 0L0.16 -0.24Q0.04 0 0.16 0.24Z" className="fill-garden-ink-deep stroke-garden-ink" strokeWidth={0.04} strokeLinejoin="round" />
          <ellipse cx={0.3} rx={0.12} ry={0.09} className="fill-garden-coral" />
        </g>
        {[-1, 1].map((side) =>
          dead ? (
            // 죽은 머리: 색만으로 구분하지 않게 × 눈(움직임 줄이기에서도 보인다)
            <g key={side} transform={`translate(0.12 ${side * 0.22})`} className="stroke-garden-cream" strokeWidth={0.09} strokeLinecap="round">
              <path d="M-0.11 -0.11L0.11 0.11M0.11 -0.11L-0.11 0.11" />
            </g>
          ) : (
            <g key={side} transform={`translate(0.12 ${side * 0.22})`}>
              <circle r={0.17} className="fill-garden-cream stroke-garden-ink" strokeWidth={0.05} />
              {/* 눈동자: 다음 틱에 꺾을 쪽으로(draw가 transform을 고친다) */}
              <g
                data-testid="snake-pupil"
                ref={(el) => {
                  pupilsRef.current[side < 0 ? 0 : 1] = el
                }}
              >
                <circle cx={0.06} r={0.09} className="fill-garden-ink-deep" />
                <circle cx={0.035} cy={-0.04} r={0.032} className="fill-garden-cream" />
              </g>
            </g>
          ),
        )}
      </g>

      {eatFx && (
        <g key={eatFx.id} data-testid="snake-eat-fx" data-streak={eatFx.streak > 0 ? String(eatFx.streak) : undefined} transform={`translate(${eatFx.x} ${eatFx.y})`}>
          {!reduced && (
            <circle
              r={0.34 + Math.min(eatFx.streak, 3) * 0.05}
              fill="none"
              className="snake-eat-ring stroke-garden-sun"
              strokeWidth={eatFx.streak > 0 ? 0.16 : 0.14}
            />
          )}
          {!reduced &&
            eatCrumbs(eatFx.n, 9 + Math.min(eatFx.streak, 3) * 2).map((c, i) => (
              <g key={i} className="snake-crumb" style={fx({ '--dx': `${c.dx}px`, '--dy': `${c.dy}px`, '--rot': `${c.rot}deg` })}>
                {c.kind === 'leaf' ? (
                  <ellipse rx={0.22} ry={0.1} className="fill-garden-leaf stroke-garden-ink" strokeWidth={0.04} />
                ) : c.kind === 'apple' ? (
                  <circle r={c.r} className="fill-garden-coral stroke-garden-ink" strokeWidth={0.03} />
                ) : (
                  <circle r={c.r} className="fill-garden-sunflower" />
                )}
              </g>
            ))}
          <text
            data-testid="snake-plus"
            y={plusOffsetY(eatFx.y)}
            textAnchor="middle"
            fontSize={0.92}
            fontWeight={900}
            className={`${reduced ? '' : 'snake-plus '}fill-garden-cream stroke-garden-ink`}
            strokeWidth={0.14}
            paintOrder="stroke"
          >
            +1
          </text>
        </g>
      )}

      {crash && (
        <g data-testid="snake-crash-mark" data-crash={hitBody ? 'body' : 'wall'} transform={`translate(${crash.x} ${crash.y})`}>
          {hitBody && (
            <circle
              cx={DIR_VEC[game.dir].x * 0.5}
              cy={DIR_VEC[game.dir].y * 0.5}
              r={0.46}
              fill="none"
              className={`stroke-garden-ink ${reduced ? '' : 'anim-snake-blink'}`}
              strokeWidth={0.12}
            />
          )}
          {!reduced &&
            crashDust(game.dir).map((d, i) => (
              <circle key={i} r={0.09} className="snake-dust fill-garden-cream stroke-garden-ink" strokeWidth={0.03} style={fx({ '--dx': `${d.x}px`, '--dy': `${d.y}px` })} />
            ))}
          <path d={STAR} className={`${reduced ? '' : 'snake-bonk '}fill-garden-sun stroke-garden-ink`} strokeWidth={0.07} strokeLinejoin="round" />
        </g>
      )}
    </svg>
  )
}
