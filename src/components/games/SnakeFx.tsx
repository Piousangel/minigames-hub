'use client'

/**
 * Snake 판 위 뱀 그림·연출(카드 780). 칸 격자 위에 SVG 한 장을 얹어 뱀을 이어진 몸으로 그린다.
 * - 틱 사이 보간: requestAnimationFrame마다 경로를 직접 고친다(React 다시 그리기 0). 엔진은 읽기만 한다 — snakeFeel.ts.
 * - 머리: 진행 방향을 보는 눈, 사과로 다가가면 입을 벌린다. 먹으면 머리가 한 번 부풀고 먹은 혹이 꼬리로 내려간다.
 * - 먹은 자리: +1·사과 조각·잎·고리. 부딪힌 자리: 별·먼지(몸에 부딪혔으면 그 칸 고리 깜빡임), 죽은 머리는 × 눈.
 * - 움직임 줄이기: 칸 단위 그대로(진행도 0), 혹·부풀기·입·입자·별 튀기 없음. +1·별·× 눈은 정지 그림으로 남는다.
 * 저장·점수·엔진 상태를 쓰지 않는다(소스 검사 테스트가 지킨다).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { GRID, type SnakeState } from '@/lib/games/snake/engine'
import {
  BODY_W,
  DIR_VEC,
  EAT_FX_MS,
  HEAD_RX,
  HEAD_RY,
  NO_LEAD,
  bulgePositions,
  crashDust,
  crashPoint,
  eatCrumbs,
  frameFor,
  glideAt,
  glideRetarget,
  glideStart,
  gulpScale,
  leadFor,
  mouthOpen,
  nextStep,
  tickProgress,
  type Glide,
  type NextStep,
} from './snakeFeel'

export interface SnakeBodyProps {
  game: SnakeState
  /** 지난 엔진 틱이 돈 시각(performance.now). 판을 새로 받으면 0 */
  tickAt: number
  /** 이번에 달리기 시작한 시각 — 첫 틱 전 진행도 기준(멈췄다 다시 달려도 여기서) */
  runStartRef: RefObject<number>
  tickMs: number
  running: boolean
  reduced: boolean
}

type EatFx = { id: number; x: number; y: number; n: number }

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

export function SnakeBody({ game, tickAt, runStartRef, tickMs, running, reduced }: SnakeBodyProps) {
  const shadowRef = useRef<SVGPathElement>(null)
  const bodyRef = useRef<SVGPathElement>(null)
  const bandsRef = useRef<SVGPathElement>(null)
  const shineRef = useRef<SVGPathElement>(null)
  const headRef = useRef<SVGGElement>(null)
  const mouthRef = useRef<SVGGElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  // 루프가 읽는 최신 값(렌더마다 레이아웃 효과에서 채운다)
  const live = useRef({ game, tickAt, running, reduced })
  const motion = useRef({
    stepOf: null as SnakeState | null,
    step: null as NextStep | null,
    glide: glideStart(NO_LEAD) as Glide,
    glideKey: '',
    eats: [] as number[],
    lastEatAt: Number.NEGATIVE_INFINITY,
    prev: null as SnakeState | null,
    wasRunning: false,
    // 달리기가 막 켜진 커밋에서 본 시작 시각. 부모가 이번 시작 시각을 적을 때까지(passive effect) 진행도 0으로 둔다.
    // 지난 시작 시각으로 그리면 진행도가 1로 차서 머리를 한 칸 앞에 그렸다가 되돌린다(스와이프는 그 사이 그림이 나간다).
    staleStart: null as number | null,
  })
  const [eatFx, setEatFx] = useState<EatFx | null>(null)
  const fxTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const fxSeq = useRef(0)

  const draw = useCallback(
    (now: number) => {
      const { game: g, tickAt: at, running: run, reduced: red } = live.current
      const m = motion.current
      if (m.stepOf !== g) {
        m.step = nextStep(g)
        m.stepOf = g
      }
      const step = m.step as NextStep
      const start = runStartRef.current ?? 0
      if (m.staleStart !== null && start !== m.staleStart) m.staleStart = null
      const since = Math.max(at, start)
      const moving = run && !g.over && !red && m.staleStart === null
      // 끝난 판은 부딪힌 쪽으로 코를 댄 채(진행도 1), 움직임 줄이기는 칸 그대로(0)
      const p = red ? 0 : g.over ? 1 : moving ? tickProgress(now, since, tickMs) : 0
      const target = red ? NO_LEAD : leadFor(g.snake, step)
      const key = `${since}|${g.snake.length}|${g.snake[0]?.x},${g.snake[0]?.y}|${g.over}`
      if (m.glideKey !== key) {
        m.glide = glideStart(target)
        m.glideKey = key
      } else m.glide = glideRetarget(m.glide, target, p)
      const lead = moving || (g.over && !red) ? glideAt(m.glide, p) : NO_LEAD
      if (m.eats.length && now - m.eats[0] > 6000) m.eats = m.eats.filter((t) => now - t <= 6000)
      const bulges = red ? [] : bulgePositions(m.eats, now, g.snake.length + 2)
      const fr = frameFor({ snake: g.snake, dir: g.dir, lead, bulges })
      shadowRef.current?.setAttribute('d', fr.body)
      bodyRef.current?.setAttribute('d', fr.body)
      bandsRef.current?.setAttribute('d', fr.bands)
      shineRef.current?.setAttribute('d', fr.shine)
      const s = red ? 1 : gulpScale(now - m.lastEatAt)
      headRef.current?.setAttribute(
        'transform',
        `translate(${fr.head.x.toFixed(3)} ${fr.head.y.toFixed(3)}) rotate(${fr.head.angle.toFixed(1)}) scale(${s.toFixed(3)})`,
      )
      const open = moving ? mouthOpen(step, p) : 0
      const mouth = mouthRef.current
      if (mouth) {
        mouth.setAttribute('transform', `scale(1 ${Math.max(0.001, open).toFixed(3)})`)
        mouth.setAttribute('visibility', open > 0.02 ? 'visible' : 'hidden')
      }
      svgRef.current?.setAttribute('data-progress', p.toFixed(2))
    },
    [runStartRef, tickMs],
  )

  // 상태가 바뀐 그 커밋에 곧바로 맞춘다(틱 N+1의 첫 모습 = 칸 그대로 + 진행도 ~0). 먹기·새 판 감지도 여기서.
  useLayoutEffect(() => {
    live.current = { game, tickAt, running, reduced }
    const m = motion.current
    if (running && !m.wasRunning) m.staleStart = runStartRef.current ?? 0
    m.wasRunning = running
    const prev = m.prev
    m.prev = game
    if (prev && game.score < prev.score) {
      // 새 판(Try again·New Game·모드 바꾸기): 혹·부풀기·먹기 입자 정리
      m.eats = []
      m.lastEatAt = Number.NEGATIVE_INFINITY
      if (fxTimer.current) clearTimeout(fxTimer.current)
      fxTimer.current = null
      setEatFx(null)
    } else if (prev && game.score > prev.score) {
      const head = game.snake[0]
      if (!reduced) {
        m.eats = [...m.eats, tickAt]
        m.lastEatAt = tickAt
      }
      const id = ++fxSeq.current
      setEatFx({ id, x: head.x + 0.5, y: head.y + 0.5, n: game.score })
      if (fxTimer.current) clearTimeout(fxTimer.current)
      fxTimer.current = setTimeout(() => {
        fxTimer.current = null
        setEatFx((e) => (e && e.id === id ? null : e))
      }, EAT_FX_MS)
    }
    draw(performance.now())
  }, [game, tickAt, running, reduced, draw, runStartRef])

  useEffect(
    () => () => {
      if (fxTimer.current) clearTimeout(fxTimer.current)
    },
    [],
  )

  // 달리는 동안만 매 프레임(움직임 줄이기·멈춤·끝난 판은 0)
  const active = running && !game.over && !reduced
  useEffect(() => {
    if (!active) return
    let id = requestAnimationFrame(function loop() {
      // 첫 rAF는 이 커밋의 passive effect(부모가 시작 시각을 적는 것 포함)가 다 돈 뒤다 → 이제 시작 시각을 믿는다
      motion.current.staleStart = null
      draw(performance.now())
      id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [active, draw])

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
              <circle cx={0.06} r={0.09} className="fill-garden-ink-deep" />
              <circle cx={0.035} cy={-0.04} r={0.032} className="fill-garden-cream" />
            </g>
          ),
        )}
      </g>

      {eatFx && (
        <g key={eatFx.id} data-testid="snake-eat-fx" transform={`translate(${eatFx.x} ${eatFx.y})`}>
          {!reduced && <circle r={0.34} fill="none" className="snake-eat-ring stroke-garden-sun" strokeWidth={0.14} />}
          {!reduced &&
            eatCrumbs(eatFx.n).map((c, i) => (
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
            y={-0.62}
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
