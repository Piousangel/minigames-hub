'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PROTO_BOARDS } from '@/lib/games/dusksling/boards'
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
  shotFromDrag,
  W,
  type Body,
  type Game,
  type Pt,
  type Shot,
  type ShotResult,
} from '@/lib/games/dusksling/engine'

/**
 * 노을 새총(가칭) go/no-go 시제품 — 비공개(/tools/dusk-sling-proto, noindex, 저장 키 0, registry 0). 카드 #421, D-1209-01.
 * 아래 띠를 눌러 당겼다 놓으면 말랑이가 날아가 꽃잎 블록 탑을 민다. 해바라기를 '심을 자리'(화분 열)에 떨어뜨리면 핀다.
 * 넘어짐·밀림·낙하는 엔진 frames 3단을 0.3초씩 보간한다. 기록은 화면 밖으로 보내지 않고 복사 버튼으로만 꺼낸다.
 */

const TICK_MS = 1000 / 60
const STEP_MS = 300 // 카드 수락 기준: 넘어짐 0.3초 보간
const PREVIEW_TICKS = 14
const GHOSTS = 3

const C = {
  skyTop: '#2b2350',
  skyMid: '#7a4a7e',
  skyLow: '#f2a07b',
  ledge: '#f6eefe',
  ledgeShade: '#d9c9ee',
  soil: '#6b4a2e',
  grass: '#7cc36b',
  band: 'rgba(255,236,190,0.10)',
  pot: '#d7774a',
  potRim: '#a9532d',
  potGlow: 'rgba(255,214,102,0.22)',
  petal: '#f7a8c4',
  petalEdge: '#d9789c',
  earth: '#9a6b43',
  earthEdge: '#6f4a2b',
  clay: '#c8643c',
  clayEdge: '#8e3f20',
  sunPetal: '#ffcf3f',
  sunCore: '#7a4a1e',
  wilt: '#b9a777',
  trail: 'rgba(255,255,255,0.85)',
  ghost: 'rgba(255,255,255,0.28)',
}

type Anim = { r: ShotResult; t0: number; flightMs: number }
type Attempt = { board: string; shots: [number, number][]; result: 'bloom' | 'fail'; ms: number }

/** 하위 단위 점 → SVG(위가 +y인 판을 뒤집음) */
const sx = (x: number) => x / S
const sy = (y: number) => H - y / S

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}
const ease = (t: number) => 1 - (1 - t) * (1 - t)

/** 두 프레임 사이 몸 보간(id로 짝). 사라진 몸은 흐려진다. */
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
      <g opacity={alpha} transform={wilted ? `rotate(35 ${cx} ${cy})` : undefined} data-kind="sun">
        {petals.map((a, i) => (
          <ellipse key={i} cx={cx + Math.cos(a) * r * 0.62} cy={cy + Math.sin(a) * r * 0.62} rx={r * 0.34} ry={r * 0.18} transform={`rotate(${(a * 180) / Math.PI} ${cx + Math.cos(a) * r * 0.62} ${cy + Math.sin(a) * r * 0.62})`} fill={wilted ? C.wilt : C.sunPetal} />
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
      {b.mat === 'petal' && !isPillar && <path d={`M${x0 + 0.5} ${H - y0 - 0.78} q0.22 0.28 0 0.56 q-0.22 -0.28 0 -0.56`} fill="#fff" opacity={0.7} />}
      {b.mat === 'earth' && cells.map((c, i) => <circle key={i} cx={c[0] + 0.32} cy={H - c[1] - 0.4} r={0.07} fill={edge} />)}
      {b.mat === 'clay' && <line x1={x0 + 0.1} x2={x1 - 0.1} y1={H - y1 + 0.3} y2={H - y1 + 0.3} stroke={edge} strokeWidth={0.07} />}
    </g>
  )
}

export function DuskSlingProto() {
  const [bi, setBi] = useState(0)
  const board = PROTO_BOARDS[bi]
  const [game, setGame] = useState<Game>(() => newGame(PROTO_BOARDS[0]))
  const [shown, setShown] = useState<Game>(game) // 애니메이션이 끝난 뒤 보이는 상태
  const [anim, setAnim] = useState<Anim | null>(null)
  const [now, setNow] = useState(0)
  const [aim, setAim] = useState<Shot | null>(null)
  const [ghosts, setGhosts] = useState<Pt[][]>([])
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState({ a: 80, p: 12 })
  const startMs = useRef(0)
  const drag = useRef<{ x: number; y: number; id: number } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const bandRef = useRef<HTMLDivElement>(null)

  const reset = useCallback((i: number, sameBoard: boolean) => {
    const g = newGame(PROTO_BOARDS[i])
    // 같은 탑 다시: 지난 궤적을 남겨 조준을 고치게 한다. 다른 판으로 가면 지운다.
    if (!sameBoard) setGhosts([])
    setBi(i)
    setGame(g)
    setShown(g)
    setAnim(null)
    setAim(null)
    startMs.current = performance.now()
  }, [])
  useEffect(() => {
    startMs.current = performance.now()
  }, [])

  // 애니메이션 루프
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

  const shoot = useCallback(
    (shot: Shot) => {
      if (anim || game.status !== 'aim') return
      const next = fire(game, shot)
      const r = next.shots[next.shots.length - 1]
      const cut = r.hit ? r.hit.t : r.trace.length - 1
      setGame(next)
      setGhosts((g) => [r.trace.slice(0, cut + 1), ...g].slice(0, GHOSTS))
      setAnim({ r, t0: performance.now(), flightMs: Math.min(cut, 240) * TICK_MS })
      if (next.status !== 'aim') {
        const rec: Attempt = { board: board.id, shots: next.shots.map((s) => [s.shot.a, s.shot.p]), result: next.status, ms: Math.round(performance.now() - startMs.current) }
        setAttempts((a) => [...a, rec])
      }
    },
    [anim, game, board.id],
  )

  // 끈 입력: 아래 띠에서 누른 점 → 손가락 벡터. 1세기 = 칸 크기 비례(26px 칸에서 10px).
  const unit = () => {
    const w = svgRef.current?.getBoundingClientRect().width ?? 390
    return (10 * (w / W)) / 26
  }
  useEffect(() => {
    const el = bandRef.current
    if (!el) return
    const stop = (e: TouchEvent) => e.cancelable && e.preventDefault()
    el.addEventListener('touchstart', stop, { passive: false })
    el.addEventListener('touchmove', stop, { passive: false })
    return () => {
      el.removeEventListener('touchstart', stop)
      el.removeEventListener('touchmove', stop)
    }
  }, [])
  const onDown = (e: React.PointerEvent) => {
    if (anim || game.status !== 'aim') return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    setAim(null)
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    setAim(shotFromDrag(e.clientX - d.x, e.clientY - d.y, unit()))
  }
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    const s = shotFromDrag(e.clientX - d.x, e.clientY - d.y, unit())
    setAim(null)
    if (s) shoot(s)
  }

  // 그릴 몸
  const drawBodies = useMemo(() => {
    if (!anim) return shown.bodies.map((b) => ({ b, cells: b.cells.map((c) => [c[0], c[1]] as [number, number]), alpha: 1 }))
    const t = now - anim.t0 - anim.flightMs
    const [f0, f1, f2] = anim.r.frames
    if (t < 0) return blend(f0, f0, 0)
    if (t < STEP_MS) return blend(f0, f1, t / STEP_MS)
    return blend(f1, f2, Math.min(1, (t - STEP_MS) / STEP_MS))
  }, [anim, now, shown.bodies])

  const projectile = useMemo(() => {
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
  const mallang = shown.status === 'bloom' && settled ? 'happy' : shown.status === 'fail' && settled ? 'dizzy' : 'idle'
  const pull = aim ? { dx: -Math.cos((aim.a * Math.PI) / 180) * aim.p * 0.03, dy: Math.sin((aim.a * Math.PI) / 180) * aim.p * 0.03 } : { dx: 0, dy: 0 }

  const status =
    shown.status === 'bloom' && settled
      ? `${shown.shots.length}발로 심었어요! 해바라기가 피었어요.`
      : shown.status === 'fail' && settled
        ? last?.verdict === 'wilt'
          ? '화분 옆에 떨어져 시들었어요. 같은 탑을 다시 해 보세요.'
          : last?.verdict === 'lost'
            ? '해바라기가 판 밖으로 나갔어요.'
            : '세 발을 다 썼어요.'
        : aim
          ? `각도 ${aim.a}° · 세기 ${aim.p}`
          : '아래 띠를 눌러 당겼다 놓으세요.'

  const copy = async () => {
    const text = JSON.stringify({ proto: 'dusk-sling-proto', v: 1, ua: navigator.userAgent, attempts }, null, 0)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="lg:grid lg:grid-cols-[440px_minmax(0,1fr)] lg:items-start lg:gap-8">
      <section aria-label="시제품 판">
        <div className="mb-1 flex items-center justify-between text-sm">
          <span className="font-semibold">
            판 {bi + 1}/{PROTO_BOARDS.length} · {board.name}
          </span>
          <span aria-label={`남은 발 ${left}`} className="tracking-widest">
            {Array.from({ length: SHOTS_PER_BOARD }, (_, i) => (i < left ? '●' : '○')).join('')}
          </span>
        </div>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${board.name} 판`} className="block w-full select-none rounded-lg" style={{ aspectRatio: `${W} / ${H}` }}>
          <defs>
            <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={C.skyTop} />
              <stop offset="0.55" stopColor={C.skyMid} />
              <stop offset="1" stopColor={C.skyLow} />
            </linearGradient>
          </defs>
          <rect x={0} y={0} width={W} height={H} fill="url(#dusk)" />
          {/* 정원 띠(가장 낮은 턱 아래) */}
          <rect x={0} y={H - band} width={W} height={band - 1} fill={C.band} />
          {/* 심을 자리 */}
          {board.pots.map((px) => (
            <g key={px} data-pot={px}>
              <rect x={px + 0.1} y={H - band} width={0.8} height={band - 1} fill={C.potGlow} />
            </g>
          ))}
          {/* 흙 줄 */}
          <rect x={0} y={H - 1} width={W} height={1} fill={C.soil} />
          <rect x={0} y={H - 1} width={W} height={0.12} fill={C.grass} />
          {board.pots.map((px) => (
            <path key={`p${px}`} d={`M${px + 0.08} ${H - 1.02} h0.84 l-0.12 0.9 h-0.6 z`} fill={C.pot} stroke={C.potRim} strokeWidth={0.06} />
          ))}
          {/* 구름 턱 */}
          {board.fixed.map(([x, y]) => (
            <g key={`${x},${y}`}>
              <rect x={x} y={H - y - 1 + 0.25} width={1} height={0.6} rx={0.3} fill={C.ledgeShade} />
              <rect x={x} y={H - y - 1 + 0.15} width={1} height={0.55} rx={0.28} fill={C.ledge} />
            </g>
          ))}
          {/* 지난 궤적 */}
          {ghosts.map((g, gi) => (
            <polyline key={gi} points={g.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ')} fill="none" stroke={C.ghost} strokeWidth={0.06} strokeDasharray="0.15 0.2" />
          ))}
          {drawBodies.map(({ b, cells, alpha }) => (
            <BodyShape key={b.id} b={b} cells={cells} alpha={alpha} verdict={b.kind === 'sun' ? verdict : null} />
          ))}
          {/* 미리보기 */}
          {previewPts.map((p, i) => (i % 2 === 0 ? <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={0.09} fill={C.trail} /> : null))}
          {/* 말랑이(발사대) */}
          {!projectile && (
            <image href={`/art/mallang-${mallang}.webp`} x={sx(LAUNCH_X) - 0.6 + pull.dx} y={sy(LAUNCH_Y) - 0.75 + pull.dy} width={1.2} height={1.2} />
          )}
          {projectile && <image href="/art/mallang-idle.webp" x={sx(projectile.x) - 0.45} y={sy(projectile.y) - 0.45} width={0.9} height={0.9} />}
        </svg>
        <div
          ref={bandRef}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => {
            drag.current = null
            setAim(null)
          }}
          role="application"
          aria-label="당기는 띠"
          className="mt-2 flex h-32 touch-none items-center justify-center rounded-lg border border-dashed border-border bg-surface text-center text-sm text-fg-muted lg:h-40"
        >
          <p aria-live="polite">{status}</p>
        </div>
        <div className="mt-2 flex flex-wrap gap-2 text-sm">
          {shown.status !== 'aim' && settled && (
            <button type="button" className="rounded-md bg-accent px-3 py-1.5 font-semibold text-bg" onClick={() => reset(bi, true)}>
              같은 탑 다시
            </button>
          )}
          {shown.status === 'bloom' && settled && bi < PROTO_BOARDS.length - 1 && (
            <button type="button" className="rounded-md border border-border px-3 py-1.5" onClick={() => reset(bi + 1, false)}>
              다음 탑
            </button>
          )}
        </div>
      </section>

      <aside className="mt-4 space-y-4 text-sm lg:mt-0">
        <div>
          <h2 className="mb-1 font-semibold">판 고르기</h2>
          <div className="flex flex-wrap gap-2">
            {PROTO_BOARDS.map((b, i) => (
              <button key={b.id} type="button" aria-pressed={i === bi} onClick={() => reset(i, i === bi)} className={`rounded-md border px-3 py-1.5 ${i === bi ? 'border-accent text-accent' : 'border-border'}`}>
                {i + 1}
              </button>
            ))}
          </div>
          <p className="mt-2 text-fg-muted">{board.hint}</p>
        </div>
        <div>
          <h2 className="mb-1 font-semibold">규칙</h2>
          <ul className="list-disc space-y-1 pl-5 text-fg-muted">
            <li>말랑이를 당겼다 놓으면 날아가 블록을 밀어요. 같은 샷은 언제나 같은 결과예요.</li>
            <li>
              해바라기를 <b className="text-fg">빛나는 화분 칸</b>에 떨어뜨리면 피어요. 다른 칸에 떨어지면 시들어요.
            </li>
            <li>세게 맞히면 두 칸 밀리고, 너무 세면 블록이 부서져요. 판당 {SHOTS_PER_BOARD}발.</li>
          </ul>
        </div>
        <details>
          <summary className="cursor-pointer font-semibold">숫자로 쏘기 (재현용)</summary>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="flex flex-col">
              각도
              <input type="number" min={A_MIN} max={A_MAX} value={manual.a} onChange={(e) => setManual((m) => ({ ...m, a: Number(e.target.value) }))} className="w-20 rounded border border-border bg-surface px-2 py-1" />
            </label>
            <label className="flex flex-col">
              세기
              <input type="number" min={P_MIN} max={P_MAX} value={manual.p} onChange={(e) => setManual((m) => ({ ...m, p: Number(e.target.value) }))} className="w-20 rounded border border-border bg-surface px-2 py-1" />
            </label>
            <button
              type="button"
              className="rounded-md border border-border px-3 py-1.5"
              onClick={() => shoot({ a: Math.min(A_MAX, Math.max(A_MIN, Math.round(manual.a))), p: Math.min(P_MAX, Math.max(P_MIN, Math.round(manual.p))) })}
            >
              쏘기
            </button>
          </div>
        </details>
        <div>
          <h2 className="mb-1 font-semibold">이번 세션 기록</h2>
          {attempts.length === 0 ? (
            <p className="text-fg-muted">아직 없어요.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-fg-muted">
                  <th className="py-1">판</th>
                  <th>결과</th>
                  <th>발</th>
                  <th>시간</th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((a, i) => (
                  <tr key={i}>
                    <td className="py-0.5">{PROTO_BOARDS.findIndex((b) => b.id === a.board) + 1}</td>
                    <td>{a.result === 'bloom' ? '핌' : '실패'}</td>
                    <td>{a.shots.map(([x, y]) => `${x}°·${y}`).join(' → ')}</td>
                    <td>{(a.ms / 1000).toFixed(1)}초</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <button type="button" className="mt-2 rounded-md border border-border px-3 py-1.5" onClick={copy}>
            {copied ? '복사했어요' : `기록 복사 (${attempts.length})`}
          </button>
        </div>
      </aside>
    </div>
  )
}
