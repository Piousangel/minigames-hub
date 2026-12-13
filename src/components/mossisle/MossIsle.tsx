'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  advance,
  angleFromVector,
  canDrop,
  createGame,
  DAILY_LEN,
  isBusy,
  normAngle,
  overBody,
  queueAt,
  RADII,
  release,
  spawnPoint,
  START_ANGLE,
  type Game,
} from '@/lib/games/mossisle/engine'
import { isReplay, recordFinish, type RecordResult, type RecordStore } from '@/lib/games/mossisle/record'
import { drawScene, drawStage, STAGE_NAMES, VIEW_HALF, type Fx } from './draw'

/**
 * Moss Isle(가칭, 카드 #680) 게임 화면. PR-A에서는 비공개 /tools/moss-isle 전용이다 — 저장 키·계측·registry 0.
 * 판 바깥 궤도를 따라 끌면 정수 각도로 조준하고, 떼면 놓는다. 정착 전에 떼면 엔진이 각도를 맡아 두었다가 정착하는 틱에 놓는다.
 * rAF는 판이 움직이거나 효과가 남았을 때만 돌고, 정착하거나 탭이 숨으면 멈춘다. 1/60 고정 틱 누산기(프레임당 ≤4틱)는 엔진 advance().
 * 화면 글자는 영어(공개 PR-B에서 그대로 쓴다). 캔버스: DPR 상한 2 · touch-action none · 흐림·필터 0.
 * 기록: 오늘의 판은 그날 첫 끝만 기록(record.ts). 저장소는 부모가 넘긴다 — /tools는 메모리, 공개 PR-B가 저장 키를 붙인다.
 * 끝 화면: 고리 끝이면 끝을 만든 물체(엔진 overBy)를 판 위에 강조하고 결과 시트에 그 이름을 한 줄로 쓴다.
 */

type Mode = 'daily' | 'practice'
const FX_MS = 320
const DPR_MAX = 2

function practiceSeed(): number {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0]
}

function newGame(mode: Mode, date: string): Game {
  return mode === 'daily' ? createGame({ mode: 'daily', date }) : createGame({ mode: 'practice', seed: practiceSeed() })
}

function StageIcon({ stage, size, dim = false }: { stage: number; size: number; dim?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX)
    c.width = Math.round(size * dpr)
    c.height = Math.round(size * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size, size)
    ctx.translate(size / 2, size / 2)
    drawStage(ctx, stage, size * 0.4)
  }, [stage, size])
  return <canvas ref={ref} aria-hidden style={{ width: size, height: size, opacity: dim ? 0.35 : 1 }} />
}

interface Hud {
  score: number
  best: number
  index: number
  next: number | null
  status: Game['status']
  merges: number
  /** 끝 사유와 원인 물체 단계(고리 끝일 때) */
  overReason: Game['overReason']
  overStage: number | null
  /** 끝난 판의 기록 결정(진행 중이면 null) */
  rec: RecordResult | null
}

export function MossIsle({ date, records }: { date: string; records: RecordStore }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<Mode>('daily')
  /** 지금 판이 오늘의 판 다시 하기(그날 이미 끝낸 판이 있음 — 기록 안 됨)인가 */
  const [replay, setReplay] = useState(() => isReplay(records, date))
  const gameRef = useRef<Game>(createGame({ mode: 'daily', date }))
  const aimRef = useRef(START_ANGLE)
  const dragRef = useRef<number | null>(null)
  const accRef = useRef(0)
  const lastRef = useRef<number | null>(null)
  const rafRef = useRef<number | null>(null)
  const fxRef = useRef<{ stage: number; x: number; y: number; at: number }[]>([])
  const seenFxRef = useRef(0)
  const sizeRef = useRef({ css: 0, dpr: 1 })
  // HUD는 상태 복사본으로 다시 그린다(캔버스는 ref로 직접)
  const [hud, setHud] = useState<Hud>({ score: 0, best: -1, index: 0, next: 0, status: 'play', merges: 0, overReason: null, overStage: null, rec: null })

  const syncHud = useCallback(() => {
    const g = gameRef.current
    // 끝난 판은 여기서 한 번 기록 정책에 넘긴다(같은 판을 다시 넘겨도 첫 결정 그대로). status가 바뀌는 곳은
    // loop의 advance()와 drop()의 release()뿐이고, 둘 다 같은 콜백 안에서 곧바로 syncHud를 부른다 — 사이에 언마운트·탭 숨김이 끼지 않는다.
    const rec = g.status === 'play' ? null : recordFinish(records, g)
    const overStage = overBody(g)?.stage ?? null
    setHud((h) => {
      const next = queueAt(g, g.index)
      if (
        h.score === g.score &&
        h.best === g.best &&
        h.index === g.index &&
        h.next === next &&
        h.status === g.status &&
        h.merges === g.merges &&
        h.overReason === g.overReason &&
        h.overStage === overStage &&
        h.rec === rec
      )
        return h
      return { score: g.score, best: g.best, index: g.index, next, status: g.status, merges: g.merges, overReason: g.overReason, overStage, rec }
    })
  }, [records])

  const draw = useCallback((now: number) => {
    const c = canvasRef.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const g = gameRef.current
    const { css, dpr } = sizeRef.current
    if (css === 0) return
    // 새 합치기 효과를 벽시계에 묶는다(엔진 틱을 효과 때문에 돌리지 않게)
    const born = g.fx.filter((f) => f.tick > seenFxRef.current)
    for (const f of born) fxRef.current.push({ stage: f.stage, x: f.x, y: f.y, at: now })
    if (g.fx.length) seenFxRef.current = Math.max(seenFxRef.current, g.fx[g.fx.length - 1].tick)
    fxRef.current = fxRef.current.filter((f) => now - f.at < FX_MS)
    const fx: Fx[] = fxRef.current.map((f) => ({ stage: f.stage, x: f.x, y: f.y, t: (now - f.at) / FX_MS }))
    // 경고는 끝 판정을 세는 중인 물체만(정지 + 고리 밖) — 떨어지는 중인 물체는 고리 밖이어도 경고하지 않는다
    const outIds = new Set<number>()
    for (const b of g.bodies) if (b.out > 0) outIds.add(b.id)
    const warn = outIds.size > 0 && g.status === 'play' ? 0.5 + 0.5 * ((Math.floor(now / 160) % 2) as number) : 0
    const k = (css / (VIEW_HALF * 2)) * dpr
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.setTransform(k, 0, 0, k, (css * dpr) / 2, (css * dpr) / 2)
    const ready = canDrop(g)
    let held = g.status === 'play' && g.pending === null ? queueAt(g, g.index) : null
    // 막 놓은 물체가 아직 투하 자리 근처면 다음 물체를 겹쳐 그리지 않는다
    if (held !== null && !ready) {
      const p = spawnPoint(aimRef.current)
      for (const b of g.bodies) {
        const dx = b.x - p.x
        const dy = b.y - p.y
        const near = b.r + RADII[held] + 6
        if (dx * dx + dy * dy < near * near) held = null
        if (held === null) break
      }
    }
    drawScene(ctx, { bodies: g.bodies, aim: aimRef.current, held, ready, warn, outIds, fx, culprit: g.status === 'over' ? g.overBy : null })
  }, [])

  const stop = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    lastRef.current = null
  }, [])

  const loop = useCallback(
    (now: number) => {
      const g = gameRef.current
      const last = lastRef.current ?? now
      lastRef.current = now
      if (isBusy(g)) {
        const r = advance(g, accRef.current, (now - last) / 1000)
        accRef.current = r.acc
      } else accRef.current = 0
      draw(now)
      syncHud()
      if (isBusy(g) || fxRef.current.length > 0) rafRef.current = requestAnimationFrame(loop)
      else {
        rafRef.current = null
        lastRef.current = null
      }
    },
    [draw, syncHud],
  )

  const kick = useCallback(() => {
    if (document.visibilityState === 'hidden') return
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(loop)
  }, [loop])

  // 판 크기: CSS 폭 × DPR(상한 2)로 뒷면을 맞춘다
  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const fit = () => {
      const css = c.clientWidth
      const dpr = Math.min(window.devicePixelRatio || 1, DPR_MAX)
      sizeRef.current = { css, dpr }
      c.width = Math.round(css * dpr)
      c.height = Math.round(css * dpr)
      draw(performance.now())
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(c)
    return () => ro.disconnect()
  }, [draw])

  // 탭이 숨으면 rAF 정지, 돌아오면 필요할 때만 다시
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') stop()
      else if (isBusy(gameRef.current)) kick()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      stop()
    }
  }, [kick, stop])

  const restart = useCallback(
    (m: Mode) => {
      stop()
      gameRef.current = newGame(m, date)
      aimRef.current = START_ANGLE
      accRef.current = 0
      fxRef.current = []
      seenFxRef.current = 0
      setMode(m)
      setReplay(m === 'daily' && isReplay(records, date))
      syncHud()
      draw(performance.now())
    },
    [date, draw, records, stop, syncHud],
  )

  const aimAt = (clientX: number, clientY: number) => {
    const c = canvasRef.current
    if (!c) return
    const rect = c.getBoundingClientRect()
    const a = angleFromVector(clientX - (rect.left + rect.width / 2), clientY - (rect.top + rect.height / 2))
    if (a !== null) aimRef.current = a
  }

  const drop = () => {
    const g = gameRef.current
    if (release(g, aimRef.current)) {
      syncHud()
      kick()
    }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current !== null || gameRef.current.status !== 'play') return
    dragRef.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    aimAt(e.clientX, e.clientY)
    draw(performance.now())
  }
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current !== e.pointerId) return
    aimAt(e.clientX, e.clientY)
    if (rafRef.current === null) draw(performance.now())
  }
  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current !== e.pointerId) return
    dragRef.current = null
    aimAt(e.clientX, e.clientY)
    drop()
    draw(performance.now())
  }
  const onPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current === e.pointerId) dragRef.current = null
  }
  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      aimRef.current = normAngle(aimRef.current + (e.key === 'ArrowLeft' ? -3 : 3))
      if (rafRef.current === null) draw(performance.now())
    } else if ((e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') && !e.repeat) {
      e.preventDefault()
      drop()
    }
  }

  const left = mode === 'daily' ? DAILY_LEN - hud.index : null
  // 든 물체(queue[index])는 판 위 투하 자리에 그리고, 'Next'는 그다음 칸
  const nextUp = hud.status === 'play' ? queueAt(gameRef.current, hud.index + 1) : null
  const reached = Math.max(hud.best, hud.next ?? 0)
  const over = hud.status !== 'play'
  // 오늘의 판 기록 한 줄(연습은 없음): 첫 끝 = 그날 기록, 그 뒤 = 다시 하기(기록 안 됨)
  const rec = hud.rec
  const recLine =
    rec === null || (!rec.recorded && rec.reason === 'practice')
      ? null
      : rec.recorded
        ? "Today's score is set — only your first game each day counts."
        : `Replay — not recorded. Today's score: ${rec.record?.score ?? 0}.`
  // 결과 시트는 판을 덮지 않게 판 아래(넓은 화면 ≥1280은 판 오른쪽 옆)에 둔다 — 화면 밖이면 보이는 데까지만 끌어올린다.
  // 1366×768에서 판 아래에 두면 시트로 끌어올릴 때 판 위쪽(끝 원인 물체가 자주 있는 곳)이 고정 헤더 밑으로 숨는다.
  const sheetRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (over) sheetRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [over])
  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      onClick={() => restart(m)}
      aria-pressed={mode === m}
      className={`min-h-11 rounded-full border-2 border-[var(--garden-ink)] px-4 text-sm font-extrabold text-[var(--garden-ink)] ${mode === m ? 'bg-[var(--garden-cream-shade)]' : 'bg-[var(--garden-paper)]'}`}
    >
      {label}
    </button>
  )

  return (
    <div
      className="relative mx-auto flex w-full max-w-[560px] flex-col items-center gap-2 text-[var(--garden-ink)]"
      data-moss-isle
      data-moss-score={hud.score}
      data-moss-status={hud.status}
      data-moss-drops={hud.index}
      data-moss-mode={mode}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <div className="flex gap-2" role="group" aria-label="Mode">
          {tab('daily', 'Today')}
          {tab('practice', 'Practice')}
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right leading-none">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--garden-ink-soft)]">Score</div>
            <div className="text-[28px] font-black text-[var(--garden-coral)]" aria-live="polite">
              {hud.score}
            </div>
          </div>
          <div className="flex flex-col items-center leading-none">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--garden-ink-soft)]">Next</div>
            {nextUp !== null && !over ? <StageIcon stage={nextUp} size={30} /> : <div style={{ width: 30, height: 30 }} />}
          </div>
        </div>
      </div>

      <div className="relative w-full" style={{ maxWidth: 'min(560px, calc(100svh - 210px))' }}>
        <canvas
          ref={canvasRef}
          role="application"
          tabIndex={0}
          aria-label="Moss Isle board. Drag around the ring to aim, release to drop. Arrow keys aim, Space drops."
          className="block aspect-square w-full rounded-[20px] border-[3px] border-[var(--garden-ink)] outline-none focus-visible:ring-4 focus-visible:ring-[var(--garden-sun)]"
          style={{ touchAction: 'none', background: 'var(--garden-sky-dawn)', WebkitUserSelect: 'none', userSelect: 'none' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onKeyDown={onKeyDown}
          onContextMenu={(e) => e.preventDefault()}
        />
        {left !== null && !over && (
          <div className="pointer-events-none absolute left-3 top-2 rounded-full border-2 border-[var(--garden-ink)] bg-[var(--garden-paper)] px-2.5 py-0.5 text-xs font-extrabold">
            {left} left{replay ? ' · replay, not recorded' : ''}
          </div>
        )}
      </div>

      {over && (
        <div
          ref={sheetRef}
          className="w-full max-w-[340px] rounded-[18px] border-[3px] border-[var(--garden-ink)] bg-[var(--garden-cream)] p-3 text-center xl:absolute xl:left-[calc(100%+20px)] xl:top-14 xl:w-[300px]"
          role="region"
          aria-label="Result"
        >
          <div className="text-sm font-extrabold">{hud.status === 'done' ? 'All placed — the isle is full of life!' : hud.overReason === 'full' ? 'The isle is full!' : 'Over the ring!'}</div>
          {hud.overStage !== null && (
            <p className="mt-0.5 text-xs font-bold text-[var(--garden-ink-soft)]" data-moss-cause>
              The marked {STAGE_NAMES[hud.overStage] ?? 'piece'} came to rest past the dashed ring.
            </p>
          )}
          <div className="text-[36px] font-black leading-tight text-[var(--garden-coral)]">{hud.score}</div>
          <div className="mb-2 flex items-center justify-center gap-2 text-sm font-bold">
            {hud.best >= 0 && hud.best < STAGE_NAMES.length ? (
              <>
                <StageIcon stage={hud.best} size={28} /> Best: {STAGE_NAMES[hud.best]}
              </>
            ) : hud.best >= STAGE_NAMES.length ? (
              'Best: two Stumps cleared!'
            ) : (
              'No merges yet'
            )}
          </div>
          {recLine !== null && (
            <p className="mb-2 text-xs font-bold text-[var(--garden-ink-soft)]" data-moss-record={hud.rec?.recorded ? 'recorded' : 'replay'}>
              {recLine}
            </p>
          )}
          {/* 오늘의 판의 '다시 하기'는 연습으로 보낸다(같은 판 다시 하기는 보조 버튼 · 기록 안 됨) */}
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={() => restart('practice')}
              className="min-h-12 rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-sun)] px-5 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none"
            >
              {mode === 'daily' ? 'Practice' : 'Play again'}
            </button>
            {mode === 'daily' && (
              <button
                type="button"
                onClick={() => restart('daily')}
                className="min-h-12 rounded-[14px] border-[2.5px] border-[var(--garden-ink)] bg-[var(--garden-paper)] px-4 text-base font-black shadow-[var(--garden-shadow-button)] active:translate-y-[3px] active:shadow-none"
              >
                Replay today
              </button>
            )}
          </div>
        </div>
      )}

      <ol className="flex w-full items-center justify-center gap-1" aria-label="Merge path">
        {STAGE_NAMES.map((n, i) => (
          <li key={n} className="flex items-center gap-1">
            <span title={n} className="flex">
              <StageIcon stage={i} size={26} dim={i > reached} />
            </span>
            {i < STAGE_NAMES.length - 1 && <span aria-hidden className="text-xs font-black text-[var(--garden-ink-soft)]">›</span>}
          </li>
        ))}
      </ol>
      <p className="text-center text-xs font-semibold text-[var(--garden-ink-soft)]">Drag around the ring, let go to drop. Two alike merge — keep the pile inside the dashed ring.</p>
    </div>
  )
}
