'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { CelebrationBurst } from '@/components/CelebrationBurst'
import { useGameNav } from '@/components/GameNav'
import { copyText } from '@/lib/clipboard'
import { playCelebrateChime } from '@/lib/sound/celebrateChime'
import { useGameSound } from '@/lib/sound/useGameSound'
import { sendHit } from '@/lib/hit'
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
  runAngles,
  spawnPoint,
  START_ANGLE,
  type Game,
} from '@/lib/games/mossisle/engine'
import { FRESH, gameEvents, resumedMark, shareEvents, shareLine, type MossMark } from '@/lib/games/mossisle/events'
import { recordFinish, type DayRecord, type RecordResult, type RecordStore } from '@/lib/games/mossisle/record'
import { tagShareUrl } from '@/lib/share'
import { siteConfig } from '@/lib/siteConfig'
import { drawScene, drawStage, STAGE_NAMES, VIEW_HALF, type Fx } from './draw'

/**
 * Moss Isle(카드 #680) 게임 화면. 공개 /moss-isle(MossIsleGame — 저장 키·계측)과 비공개 /tools/moss-isle(메모리·계측 0)이 함께 쓴다.
 * 판 바깥 궤도를 따라 끌면 정수 각도로 조준하고, 떼면 놓는다. 정착 전에 떼면 엔진이 각도를 맡아 두었다가 정착하는 틱에 놓는다.
 * rAF는 판이 움직이거나 효과가 남았을 때만 돌고, 정착하거나 탭이 숨으면 멈춘다. 1/60 고정 틱 누산기(프레임당 ≤4틱)는 엔진 advance().
 * 화면 글자는 영어(공개 PR-B에서 그대로 쓴다). 캔버스: DPR 상한 2 · touch-action none · 흐림·필터 0.
 * 기록: 오늘의 판은 그날 첫 끝만 기록(record.ts). 저장소는 부모가 넘긴다 — /tools는 메모리, 공개는 best:moss-isle(store.ts).
 * 계측: 부모가 onEvent를 넘기면 판마다 start·first_merge·finish·result_sheet·share_copy를 한 번씩(events.ts). /tools는 넘기지 않는다.
 * 끝 화면: 고리 끝이면 끝을 만든 물체(엔진 overBy)를 판 위에 강조하고 결과 시트에 그 이름을 한 줄로 쓴다.
 */

type Mode = 'daily' | 'practice'
const FX_MS = 320
const DPR_MAX = 2
/** 결과 시트의 다음 게임(카드 #680: Sunflower Drop·꽃담) */
const NEXT_GAMES = [
  { href: '/sunflower-drop', name: 'Sunflower Drop' },
  { href: '/fence-garden', name: 'Fence Garden' },
] as const
const SHARE_URL = tagShareUrl(`${siteConfig.url}/moss-isle`, 'copy')

function practiceSeed(): number {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0]
}

interface DailyInit {
  game: Game
  angles: number[]
  resumed: boolean
  replay: boolean
  saved: DayRecord | null
}

function initDaily(date: string, records: RecordStore): DailyInit {
  const saved = records.get(date)
  if (saved) return { game: createGame({ mode: 'daily', date }), angles: [], resumed: false, replay: true, saved }
  const prog = records.getProgress(date)
  if (prog && prog.angles.length > 0) {
    const game = runAngles(createGame({ mode: 'daily', date }), prog.angles)
    return { game, angles: [...prog.angles], resumed: true, replay: false, saved: null }
  }
  return { game: createGame({ mode: 'daily', date }), angles: [], resumed: false, replay: false, saved: null }
}

function hudOf(g: Game, rec: RecordResult | null): Hud {
  const culprit = overBody(g)
  const overStage = culprit?.stage ?? null
  const overAt = culprit ? { x: culprit.x, y: culprit.y, r: culprit.r } : null
  return {
    score: g.score,
    best: g.best,
    index: g.index,
    next: queueAt(g, g.index),
    status: g.status,
    merges: g.merges,
    overReason: g.overReason,
    overStage,
    overAt,
    rec,
  }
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
  /** 끝 원인 물체 자리(엔진 좌표, 판 중심 0) — 판 위 표시·e2e가 읽는 상자 */
  overAt: { x: number; y: number; r: number } | null
  /** 끝난 판의 기록 결정(진행 중이면 null) */
  rec: RecordResult | null
}

export function MossIsle({ date, records, onEvent }: { date: string; records: RecordStore; onEvent?: (event: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const [init] = useState(() => initDaily(date, records))
  const markRef = useRef<MossMark>(init.resumed ? resumedMark(init.game) : FRESH)
  const onEventRef = useRef(onEvent)
  onEventRef.current = onEvent
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [savedCopied, setSavedCopied] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [manualShare, setManualShare] = useState('')
  const [manualSaved, setManualSaved] = useState('')
  const savedSharedRef = useRef(false)
  const nav = useGameNav()
  const { muted } = useGameSound()
  const chimedRef = useRef(false)
  const [mode, setMode] = useState<Mode>('daily')
  /** 지금 판이 오늘의 판 다시 하기(그날 이미 끝낸 판이 있음 — 기록 안 됨)인가 */
  const [replay, setReplay] = useState(init.replay)
  const replayRef = useRef(init.replay)
  replayRef.current = replay
  /** 저장된 진행(status: 'play')에서 이어 한 판인가 */
  const [resumed, setResumed] = useState(init.resumed)
  /** 그날 이미 끝낸 기록(재방문 시 결과·Copy 복원용) */
  const [savedRecord, setSavedRecord] = useState<DayRecord | null>(init.saved)
  const gameRef = useRef<Game>(init.game)
  const anglesRef = useRef<number[]>(init.angles)
  const aimRef = useRef(START_ANGLE)
  const dragRef = useRef<number | null>(null)
  const accRef = useRef(0)
  const lastRef = useRef<number | null>(null)
  const rafRef = useRef<number | null>(null)
  const fxRef = useRef<{ stage: number; x: number; y: number; at: number }[]>([])
  const seenFxRef = useRef(init.resumed ? init.game.tick : 0)
  const sizeRef = useRef({ css: 0, dpr: 1 })
  // HUD는 상태 복사본으로 다시 그린다(캔버스는 ref로 직접)
  const [hud, setHud] = useState<Hud>(() => hudOf(init.game, null))

  const syncHud = useCallback(() => {
    const g = gameRef.current
    // 끝난 판은 여기서 한 번 기록 정책에 넘긴다(같은 판을 다시 넘겨도 첫 결정 그대로). status가 바뀌는 곳은
    // loop의 advance()와 drop()의 release()뿐이고, 둘 다 같은 콜백 안에서 곧바로 syncHud를 부른다 — 사이에 언마운트·탭 숨김이 끼지 않는다.
    const rec = g.status === 'play' ? null : recordFinish(records, g)
    const culprit = overBody(g)
    const overStage = culprit?.stage ?? null
    // 계측: 판마다 한 번씩(같은 상태로 다시 불러도 0 — events.ts)
    const ev = gameEvents(markRef.current, g)
    markRef.current = ev.mark
    for (const e of ev.events) onEventRef.current?.(e)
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
        (h.overAt === null) === (culprit === null) &&
        h.rec === rec
      )
        return h
      const overAt = culprit ? { x: culprit.x, y: culprit.y, r: culprit.r } : null
      return { score: g.score, best: g.best, index: g.index, next, status: g.status, merges: g.merges, overReason: g.overReason, overStage, overAt, rec }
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

  // 복원 직후 이미 끝난 판(마지막 투하 직후 새로 고침 등)이면 끝 기록·시트를 곧바로 반영한다
  useEffect(() => {
    if (gameRef.current.status !== 'play') syncHud()
  }, [syncHud])

  const drop = useCallback(() => {
    const g = gameRef.current
    const angle = normAngle(aimRef.current)
    if (release(g, angle)) {
      if (g.mode === 'daily' && !replayRef.current) {
        anglesRef.current.push(angle)
        if (g.status === 'play') records.putProgress({ date, status: 'play', angles: [...anglesRef.current] })
      }
      syncHud()
      kick()
    }
  }, [date, kick, records, syncHud])

  // 판에 포커스가 없을 때(문서 본문) Space = 놓기 — howToPlay 'Space drops'인데 페이지가 648px 스크롤되던 것(#726 리뷰 ② 사소).
  // 판 가운데가 화면 안일 때만(글을 읽으려고 내렸으면 Space는 페이지 스크롤 그대로). 입력·버튼·링크에 포커스가 있으면 그쪽 몫(target이 본문이 아니면 손대지 않음).
  // 놓은 뒤 판에 포커스를 줘 화살표 조준·Space가 판의 onKeyDown으로 이어진다.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || e.defaultPrevented || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.target !== document.body && e.target !== document.documentElement) return
      const c = canvasRef.current
      if (!c || gameRef.current.status !== 'play') return
      const r = c.getBoundingClientRect()
      const cy = r.top + r.height / 2
      if (cy < 0 || cy > window.innerHeight) return
      e.preventDefault()
      c.focus({ preventScroll: true })
      if (!e.repeat) drop()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drop])

  const restart = useCallback(
    (m: Mode) => {
      stop()
      if (m === 'daily') {
        const d = initDaily(date, records)
        gameRef.current = d.game
        anglesRef.current = d.angles
        seenFxRef.current = d.resumed ? d.game.tick : 0
        markRef.current = d.resumed ? resumedMark(d.game) : FRESH
        setReplay(d.replay)
        replayRef.current = d.replay
        setResumed(d.resumed)
        setSavedRecord(d.saved)
        setSavedCopied('idle')
        setManualSaved('')
      } else {
        gameRef.current = createGame({ mode: 'practice', seed: practiceSeed() })
        anglesRef.current = []
        seenFxRef.current = 0
        markRef.current = FRESH
        setReplay(false)
        replayRef.current = false
        setResumed(false)
      }
      aimRef.current = START_ANGLE
      accRef.current = 0
      fxRef.current = []
      chimedRef.current = false
      setCopied('idle')
      setManualShare('')
      setMode(m)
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
  useEffect(() => {
    if (hud.status === 'done' && !chimedRef.current) {
      chimedRef.current = true
      playCelebrateChime(muted)
    }
  }, [hud.status, muted])
  // 오늘의 판 기록 한 줄(연습은 없음): 첫 끝 = 그날 기록, 그 뒤 = 다시 하기(기록 안 됨)
  const rec = hud.rec
  // 오늘의 판 첫 판(아직 기록 없음) 동안 '첫 끝만 기록' 한 줄(#726 리뷰 ② 3 — 끝난 뒤 시트에서야 알던 것). 끝나면 시트의 기록 줄이, 다시 하기는 replay 칩이 맡는다.
  // 판을 밀어내지 않게 폰은 판 아래, ≥1024(lg)는 모드 줄 가운데(판 아래는 1366×768 첫 화면 밖).
  const ruleLine = mode === 'daily' && !replay && !over ? 'Only your first finished game today counts.' : null
  const recLine =
    rec === null || (!rec.recorded && rec.reason === 'practice')
      ? null
      : rec.recorded
        ? "Today's score is set — only your first finished game each day counts."
        : `Replay — not recorded. Today's score: ${rec.record?.score ?? 0}.`
  // 다시 하기 판(그날 기록 아님)의 공유 줄·Copy에는 (replay)를 붙인다 — 기록 판과 같은 꼴로 공유되지 않게(#726 리뷰 ② 1)
  const shareOpts = { replay: rec !== null && !rec.recorded && rec.reason === 'replay' }
  // 결과 시트는 판을 덮지 않게 판 아래(≥1024는 판 오른쪽 옆 — 리뷰 #685 ④)에 둔다. 화면 밖이면 시트가 보이게 내리되,
  // 판 위 끝(고리 위쪽 = 끝 원인 물체가 자주 있는 곳)이 sticky 헤더 밑으로 들어가기 전까지만 내린다. 헤더 몫은 html scroll-padding-top
  // (globals.css: 56px 헤더 → 4rem, lg 64px → 5rem)을 그대로 읽는다. 시트 아래쪽이 첫 화면 밖에 남으면 사람이 내려서 본다.
  const sheetRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!over) return
    const sheet = sheetRef.current
    const board = boardRef.current
    if (!sheet || !board || typeof window.scrollBy !== 'function') return
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
    const s = sheet.getBoundingClientRect()
    const b = board.getBoundingClientRect()
    // 판 위 끝이 이미 헤더 밑이면 그만큼만 올린다(시트가 다 보여도 더 올리지 않음 — 판 아래 고리가 밀려나지 않게).
    const dy = b.top < pad ? b.top - pad : Math.min(Math.max(0, s.bottom + 8 - window.innerHeight), b.top - pad)
    if (dy !== 0) window.scrollBy({ top: dy, behavior: 'instant' })
  }, [over])
  const copy = async () => {
    const text = `${shareLine(gameRef.current, shareOpts)}\n${SHARE_URL}`
    const ok = await copyText(text)
    if (ok) {
      setCopied('copied')
      setManualShare('')
      const r = shareEvents(markRef.current)
      markRef.current = r.mark
      for (const e of r.events) onEventRef.current?.(e)
    } else {
      setCopied('failed')
      setManualShare(text)
    }
  }
  const copySaved = async () => {
    if (!savedRecord) return
    const text = `${shareLine({ mode: 'daily', date: savedRecord.date, best: savedRecord.best, score: savedRecord.score })}\n${SHARE_URL}`
    const ok = await copyText(text)
    if (ok) {
      setSavedCopied('copied')
      setManualSaved('')
      if (!savedSharedRef.current) {
        savedSharedRef.current = true
        onEventRef.current?.('share_copy')
      }
    } else {
      setSavedCopied('failed')
      setManualSaved(text)
    }
  }
  // 진행 중에 지금 탭을 다시 누르면 무시한다(D-1217-01) — 실수 탭에 진행이 사라지지 않게.
  // Today→Practice→Today 왕복·새로 고침 시에도 진행 중인 오늘의 판은 best:moss-isle에서 복원한다(#710).
  // 끝난 뒤의 탭·결과 시트 버튼은 그대로 새 판(다시 하기).
  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      onClick={() => {
        if (m === mode && gameRef.current.status === 'play') return
        restart(m)
      }}
      aria-pressed={mode === m}
      className={`min-h-11 rounded-full border-2 border-[var(--garden-ink)] px-4 text-sm font-extrabold text-[var(--garden-ink)] ${mode === m ? 'bg-[var(--garden-cream-shade)]' : 'bg-[var(--garden-paper)]'}`}
    >
      {label}
    </button>
  )

  return (
    <div
      // 카드 728: ≥1024(lg) 끝 화면에서 판 + 결과 시트가 정원 액자(736px) 안에 나란히 들도록 폭을 736px까지 연다.
      // 진행 중(첫 화면)은 max-w-[560px] 그대로이고, ≥1024 세로 상한만 356px로 맞춰 1366×768 첫 화면에 합치기 길·조작 안내까지 든다.
      className={`relative mx-auto flex w-full max-w-[560px] flex-col items-center gap-2 text-[var(--garden-ink)] [--moss-cap:calc(100svh_-_300px)] lg:[--moss-cap:calc(100svh_-_356px)] ${
        over ? '[--moss-max:560px] lg:max-w-[736px] lg:[--moss-max:424px]' : '[--moss-max:560px]'
      }`}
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
        {ruleLine !== null && (
          <p data-moss-rule className="hidden flex-1 px-1 text-center text-[11px] font-bold leading-tight text-[var(--garden-ink-soft)] lg:block">
            {ruleLine}
          </p>
        )}
        <div className="flex items-center gap-3">
          <div className="text-right leading-none">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--garden-ink-soft)]">Score</div>
            <div className="text-[28px] font-black text-[var(--garden-coral-text)]" aria-live="polite">
              {hud.score}
            </div>
          </div>
          <div className="flex flex-col items-center leading-none">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--garden-ink-soft)]">Next</div>
            {nextUp !== null && !over ? <StageIcon stage={nextUp} size={30} /> : <div style={{ width: 30, height: 30 }} />}
          </div>
        </div>
      </div>

      {/* 판 폭 상한 = 화면 높이 − 판 위 몫(공개 페이지: sticky 헤더·내비 줄·제목·목표 띠·정원 액자 여백·모드 줄 ≈ 290px,
          ≥1024는 아래 합치기 길·조작 안내까지 첫 화면 안에 들도록 --moss-cap 356px — 카드 728).
          낮은 화면(폰 가로 등)에서 판이 사라지지 않게 하한 280px(좁은 폭은 w-full이 먼저 줄인다).
          끝 화면 ≥1024에서는 판(≤424px)과 결과 시트(300px)가 gap 12px로 정원 액자(736px) 안에 나란히 선다(카드 728). */}
      <div
        className={
          over
            ? 'flex w-full flex-col items-center gap-2 lg:flex-row lg:items-start lg:justify-center lg:gap-3'
            : 'flex w-full flex-col items-center gap-2'
        }
      >
        <div
          ref={boardRef}
          className={over ? 'relative w-full lg:shrink-0' : 'relative w-full'}
          style={{ maxWidth: 'max(280px, min(var(--moss-max), var(--moss-cap)))' }}
        >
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
          {resumed && mode === 'daily' && !over && (
            <div
              data-moss-resumed
              className="pointer-events-none absolute right-3 top-2 rounded-full border-2 border-[var(--garden-ink)] bg-[var(--garden-cream)] px-2.5 py-0.5 text-xs font-extrabold"
            >
              Resumed
            </div>
          )}
          {over && hud.overAt !== null && (
            // 끝 원인 물체 자리(캔버스 강조와 같은 원의 바깥 상자). 보조 기술은 시트의 원인 한 줄을 읽는다 — 이 상자는 자리만.
            <div
              aria-hidden
              data-moss-culprit
              className="pointer-events-none absolute"
              style={{
                left: `${50 + ((hud.overAt.x - hud.overAt.r) / (VIEW_HALF * 2)) * 100}%`,
                top: `${50 + ((hud.overAt.y - hud.overAt.r) / (VIEW_HALF * 2)) * 100}%`,
                width: `${((hud.overAt.r * 2) / (VIEW_HALF * 2)) * 100}%`,
                height: `${((hud.overAt.r * 2) / (VIEW_HALF * 2)) * 100}%`,
              }}
            />
          )}
        </div>

        {over && (
          <div
            ref={sheetRef}
            // ≥1024: 정원 액자(736px) 안에서 판(≤424px) 오른쪽 옆 300px 고정 배치 — 오른쪽 테두리 넘침 0(카드 728).
            className="relative w-full max-w-[340px] overflow-hidden rounded-[18px] border-[3px] border-[var(--garden-ink)] bg-[var(--garden-cream)] p-3 text-center lg:w-[300px] lg:max-w-none lg:shrink-0"
            role="region"
            aria-label="Result"
            data-moss-sheet
          >
            <CelebrationBurst active={hud.status === 'done'} count={48} />
            <div className="text-sm font-extrabold">{hud.status === 'done' ? 'All placed — the isle is full of life!' : hud.overReason === 'full' ? 'The isle is full!' : 'Over the ring!'}</div>
            {hud.overStage !== null && (
              <p className="mt-0.5 text-xs font-bold text-[var(--garden-ink-soft)]" data-moss-cause>
                The marked {STAGE_NAMES[hud.overStage] ?? 'piece'} came to rest past the dashed ring.
              </p>
            )}
            <div className="text-[36px] font-black leading-tight text-[var(--garden-coral-text)]">{hud.score}</div>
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
            <div className="mb-2 flex flex-wrap items-center justify-center gap-2 rounded-xl bg-[var(--garden-paper)] px-2 py-1 text-sm font-extrabold">
              <span data-moss-share>{shareLine(gameRef.current, shareOpts)}</span>
              <button
                type="button"
                onClick={copy}
                className="min-h-11 rounded-full border-2 border-[var(--garden-ink)] bg-[var(--garden-cream)] px-3 text-sm font-extrabold"
              >
                {copied === 'copied' ? 'Copied' : copied === 'failed' ? 'Retry copy' : 'Copy'}
              </button>
              <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
                {copied === 'copied' ? 'Moss Isle result copied to clipboard.' : copied === 'failed' ? 'Clipboard blocked. Copy the result below.' : ''}
              </span>
            </div>
            {manualShare && (
              <textarea
                readOnly
                rows={2}
                value={manualShare}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                aria-label="Result to copy"
                data-testid="moss-share-manual"
                className="mb-2 w-full resize-none rounded-xl border-2 border-[var(--garden-ink)] bg-[var(--garden-paper)] px-2 py-1 text-[16px] font-bold text-[var(--garden-ink)]"
              />
            )}
            {/* 오늘의 판의 '다시 하기'는 연습으로 보낸다(같은 판 다시 하기는 보조 버튼 · 기록 안 됨) */}
            <div className="flex flex-wrap justify-center gap-2">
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
            {nav.picks.today && nav.nextHref && nav.nextTitle ? (
              <div className="mt-2">
                <Link
                  href={nav.nextHref}
                  onClick={() => sendHit('moss-isle', 'next_ovl')}
                  data-testid="moss-next-daily"
                  data-next-slug={nav.picks.today.slug}
                  title={`Next Daily: ${nav.nextTitle}`}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-[12px] border-2 border-[var(--garden-ink)] bg-[var(--garden-paper)] px-3 text-xs font-extrabold text-[var(--garden-ink)] hover:bg-[var(--garden-cream-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--garden-ink)]"
                >
                  Next Daily Challenge →
                </Link>
              </div>
            ) : nav.slug ? (
              <div className="mt-2">
                <Link
                  href="/daily"
                  data-testid="moss-all-dailies"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-[12px] border-2 border-[var(--garden-ink)] bg-[var(--garden-paper)] px-3 text-xs font-extrabold text-[var(--garden-leaf-text)] hover:bg-[var(--garden-cream-2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--garden-ink)]"
                >
                  All dailies complete · More puzzles →
                </Link>
              </div>
            ) : null}
            <nav aria-label="Next game" className="mt-2 flex flex-wrap items-center justify-center gap-x-2 text-xs font-bold text-[var(--garden-ink-soft)]">
              <span>Next:</span>
              {NEXT_GAMES.map((n) => (
                <a key={n.href} href={n.href} className="inline-flex min-h-11 items-center px-1 font-extrabold text-[var(--garden-coral-text)] underline underline-offset-2">
                  {n.name}
                </a>
              ))}
            </nav>
          </div>
        )}
      </div>

      {ruleLine !== null && (
        <p data-moss-rule className="text-center text-xs font-bold text-[var(--garden-ink-soft)] lg:hidden">
          {ruleLine}
        </p>
      )}

      {savedRecord !== null && mode === 'daily' && !over && (
        <div
          data-moss-saved
          className="flex w-full max-w-[380px] flex-wrap items-center justify-center gap-2 rounded-xl border-2 border-[var(--garden-ink)] bg-[var(--garden-paper)] px-2.5 py-1 text-xs font-extrabold"
        >
          <span>Today&apos;s score:</span>
          <span data-moss-saved-share>{shareLine({ mode: 'daily', date: savedRecord.date, best: savedRecord.best, score: savedRecord.score })}</span>
          <button
            type="button"
            onClick={copySaved}
            className="min-h-11 rounded-full border-2 border-[var(--garden-ink)] bg-[var(--garden-cream)] px-3 text-xs font-extrabold"
          >
            {savedCopied === 'copied' ? 'Copied' : savedCopied === 'failed' ? 'Retry copy' : 'Copy'}
          </button>
          <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {savedCopied === 'copied' ? 'Saved score copied to clipboard.' : savedCopied === 'failed' ? 'Clipboard blocked. Copy the result below.' : ''}
          </span>
          {manualSaved && (
            <textarea
              readOnly
              rows={2}
              value={manualSaved}
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.currentTarget.select()}
              aria-label="Saved result to copy"
              data-testid="moss-saved-manual"
              className="mt-1 w-full resize-none rounded-xl border-2 border-[var(--garden-ink)] bg-[var(--garden-cream)] px-2 py-1 text-[16px] font-bold text-[var(--garden-ink)]"
            />
          )}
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
