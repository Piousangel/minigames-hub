'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ghostPiece,
  gravityMs,
  hardDrop,
  HEIGHT,
  moveHorizontal,
  newGame,
  rotate,
  softDrop,
  tick,
  TETROMINOES,
  WIDTH,
  type Piece,
  type PieceType,
  type Rng,
  type TetrisState,
} from '@/lib/games/tetris/engine'
import { BlockGardenStyle, LockFxLayer, MATERIALS, PadIcon, type PadKind } from './blockGardenArt'
import {
  FEEL_MS,
  buzzFor,
  dropTrail,
  inputCue,
  joinEdges,
  lockFx,
  pieceKey,
  soilClass,
  tierChime,
  type DropTrail,
  type InputKind,
  type LockFx,
} from './blockGardenFeel'
import { DAILY_EVENTS, DAILY_LABEL, DAILY_SLUG, dailyAccess, dailyNumber, dailyRng, dailyShareText, dailySheetCopy } from '@/lib/games/tetris/daily'
import { todayUTC } from '@/lib/dailyDate'
import { sendHit } from '@/lib/hit'
import { DailyResultSheet } from '@/components/daily/DailyResultSheet'
import { recordDoneInBrowser, type DailyResult } from '@/lib/daily/result'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useIdleWarm } from '@/lib/sound/audioContext'
import { useGameSound } from '@/lib/sound/useGameSound'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { recordFinish } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { GatePanel, PauseButton } from '@/components/game-shell/GatePanel'
import { useGameGate, type GatePhase } from '@/lib/useGameGate'
import { bloomPitch, harvest, nextBloom, nextGoal } from '@/lib/games/tetris/garden'
import { GardenStageGlyph } from './Garden2048Art'
import { BedVines } from './TetrisGardenArt'
import { armGuard, resultDelay, useEndReveal } from './endReveal'
import { LeaderboardStrip, ResultNudge, ResultStrip } from './ResultStrip'
import { CLASSIC_SEAT_TOP, RESULT_DELAY_MS, blockedCells, classicResultTitle } from './tetrisFeel'

// 카드 800 2차: 조각 id(1..7) → 정원 재료 7종(통나무·이끼 바위·벽돌·조약돌·뗏장·짚단·장밋빛 화강암). 면 빛·결 그림은
// blockGardenArt(이 게임 판 안 <style> 한 장), 착지·줄 지움·회전 실패 손맛 자료는 blockGardenFeel.

type CellView = { id: number; ghost?: boolean; active?: boolean }

/** 보드 + 활성 조각 + 고스트를 하나의 렌더 그리드로 합성. */
function composeCells(state: TetrisState, showGhost: boolean): CellView[] {
  const cells: CellView[] = state.board.flat().map((v) => ({ id: v }))
  const at = (r: number, c: number) => r * WIDTH + c

  // 고스트(착지 미리보기) — 빈 칸에만
  if (showGhost) {
    const ghost = ghostPiece(state)
    if (ghost) paint(ghost, (r, c, id) => {
      if (cells[at(r, c)].id === 0) cells[at(r, c)] = { id, ghost: true }
    })
  }

  // 활성 조각(고스트 위에 덮어씀)
  if (state.active) paint(state.active, (r, c, id) => {
    if (r >= 0 && r < HEIGHT && c >= 0 && c < WIDTH) cells[at(r, c)] = { id, active: true }
  })

  return cells
}

function paint(piece: Piece, fn: (r: number, c: number, id: number) => void) {
  for (let r = 0; r < piece.matrix.length; r++) {
    for (let c = 0; c < piece.matrix[r].length; c++) {
      const v = piece.matrix[r][c]
      if (v === 0) continue
      const br = piece.row + r
      const bc = piece.col + c
      if (br >= 0 && br < HEIGHT && bc >= 0 && bc < WIDTH) fn(br, bc, v)
    }
  }
}

/** 미리보기용 4x4 그리드로 정규화한 조각 셀. */
function previewCells(type: TetrisState['next']): number[] {
  const src = {
    I: [[1, 1, 1, 1]],
    O: [[2, 2], [2, 2]],
    T: [[0, 3, 0], [3, 3, 3]],
    S: [[0, 4, 4], [4, 4, 0]],
    Z: [[5, 5, 0], [0, 5, 5]],
    J: [[6, 0, 0], [6, 6, 6]],
    L: [[0, 0, 7], [7, 7, 7]],
  }[type]
  const grid = Array<number>(16).fill(0)
  const rowOff = Math.floor((4 - src.length) / 2)
  const colOff = Math.floor((4 - src[0].length) / 2)
  src.forEach((row, r) => row.forEach((v, c) => { if (v) grid[(r + rowOff) * 4 + (c + colOff)] = v }))
  return grid
}

// #422 오늘의 블록: Classic(Math.random, best:tetris)과 Daily(날짜로 정해진 조각 순서). Daily는 best:tetris를 읽지도
// 쓰지도 않고 새 저장 키도 없다 — 끝나면 공용 garden:done:<UTC>:tetris(recordDoneInBrowser)만 남긴다.
type Mode = 'classic' | 'daily'

// 판 폭: 키 작은 폰(360×740)에서 조작 버튼까지 첫 화면에 들게 높이로도 줄인다(판 높이 ≈ 폭×2). 180px 아래로는 줄이지 않는다.
// 카드 800: 넓은 화면(lg)에서는 위 점수 줄을 판 옆 칸으로 옮기고 --fb-board-w 높이 기준을 키워 1366×768 판 폭 ≥ 250px로 만든다.
const BOARD_W = 'var(--fb-board-w, min(60vw, 260px, max(180px, calc(50svh - 166px))))'
/** Daily 결과 덮개 자리 폭 = 판(테두리 포함) + gap-3(12px) + 사이드바 w-20(80px) (#422 B1). */
const DAILY_SEAT_W = `calc(${BOARD_W} + 92px)`

/**
 * internal: /tools/tetris-daily 내부 미리보기만 true — 날짜와 무관하게 Daily 체험 판으로 열고, Classic으로 바꿔도
 * best:tetris·stats·garden:·sendHit 어떤 기록도 남기지 않는다(Sprout Sums /tools와 같은 원칙, 리뷰 ① 지적 1).
 */
export function GameTetris({ storageKey, internal = false }: { storageKey: string; internal?: boolean }) {
  // SSR 불일치 방지: 초기 상태는 클라이언트에서만 생성
  const [state, setState] = useState<TetrisState | null>(null)
  const [best, setBest] = useState(0)
  // 출시 게이트(dailyAccess): 클라이언트에서만 정해 SSR·출시 전 화면엔 Daily 흔적이 없다.
  const [showToggle, setShowToggle] = useState(false)
  // 미리보기(/tools 내부 경로 · 비운영 빌드의 ?daily=preview)는 체험 판: 기록·이벤트·공유·#번호 0(리뷰 ① 지적 1).
  // 운영 빌드 공개 경로는 출시일(UTC)부터 true, 그 전엔 Daily 자체가 닫혀 있다.
  const [canRecord, setCanRecord] = useState(false)
  const canRecordRef = useRef(false)
  const [mode, setMode] = useState<Mode>('classic')
  const modeRef = useRef<Mode>('classic')
  // 이 판 전용 rng(엔진 호출에만 넘긴다 — 효과음·연출과 나눠 쓰지 않는다). Classic은 Math.random.
  const rngRef = useRef<Rng>(Math.random)
  const dailyDateRef = useRef('') // 자정을 넘겨도 판이 끝날 때까지 그 날짜
  const dailyDoneRef = useRef(false)
  const dailyStartedRef = useRef(false)
  const [daily, setDaily] = useState<DailyResult | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [dailyDay, setDailyDay] = useState('')
  const newBestRef = useRef(false)
  const hadBestRef = useRef(false)
  const [newBest, setNewBest] = useState(false)
  const [hadBest, setHadBest] = useState(false)
  // 카드 800 2차 손맛: 고정 한 번의 연출(착지 눌림·흙먼지·내려찍기 자국·줄 지움 꽃·여러 줄 이름표). seq로 연출을 다시 튼다.
  // 판·점수와 무관한 화면 자료 — commit에서 직전 상태와 비교해 blockGardenFeel.lockFx가 만든다.
  const [fx, setFx] = useState<LockFx | null>(null)
  const fxSeqRef = useRef(0)
  // 내려찍기: 그 입력이 만든 상태와 지나온 자국(같은 상태가 화면에 올 때만 자국·쿵 소리)
  const dropRef = useRef<{ state: TetrisState; trail: DropTrail } | null>(null)
  // 회전 실패 떨림: 막힌 그 자리의 조각에만(조각이 움직이면 사라진다)
  const [nudge, setNudge] = useState({ seq: 0, key: '' })
  const chimeRef = useRef<number | null>(null)
  // 이어 지우기 사슬 — 고정 때 줄을 지우면 지운 줄 수만큼 오르고, 줄 없이 고정하면 0.
  // 점수·속도·저장과 무관한 표시·음 전용(엔진 그대로, 새 저장 키 0).
  const bloomRef = useRef(0)
  const longestRef = useRef(0)
  const lockedRef = useRef<TetrisState['lastLockedCells'] | null>(null)
  const [bloom, setBloom] = useState({ n: 0, longest: 0 })

  const { play, muted, toggleMuted, warm } = useGameSound()
  const mutedRef = useRef(muted)
  mutedRef.current = muted
  const { reduced: reducedPref, reducedRef } = useReducedMotion()
  const stateRef = useRef<TetrisState | null>(null)
  // 판 번호 — 결과 창 예약 키가 판마다 다르게(Play again·모드 전환이면 지난 예약을 버린다)
  const [run, setRun] = useState(0)
  // 막힌 판에서 나오지 못한 조각(끝 장면 표시용, 엔진 상태엔 없다)
  const [blockedType, setBlockedType] = useState<PieceType | null>(null)

  // 시작 게이트 + 일시정지(R1). 로드 즉시 조각이 떨어지던 문제와, 탭 복귀 뒤 아무 키가
  // '재개 + 조각 이동'을 동시에 하던 문제(옛 act의 setRunning(true))를 고친다.
  const gate = useGameGate({ canPause: () => !stateRef.current?.over })
  const gatePhaseRef = gate.phaseRef

  // updater를 setState 안에서 돌리면 StrictMode가 두 번 불러 Daily rng가 두 번 소비된다 — stateRef 기준으로 한 번만 계산한다.
  const commit = useCallback((updater: (s: TetrisState) => TetrisState) => {
    const s = stateRef.current
    if (!s) return
    const next = updater(s)
    if (next === s) return
    // 카드 800 끝 장면: 엔진은 막힌 판에서 active를 비운다 — 나오지 못한 조각(직전 판의 next)을 기억해 겹친 칸을 짚는다
    if (next.over && !s.over) setBlockedType(s.next)
    // 카드 800 2차 손맛: 고정이면 연출 자료를 같은 갱신에 싣는다(effect에서 따로 setState하면 고정마다 판을 두 번 그린다)
    const drop = dropRef.current?.state === next ? dropRef.current.trail : null
    const lock = lockFx(s, next, fxSeqRef.current + 1, drop)
    if (lock) {
      fxSeqRef.current = lock.seq
      setFx(lock)
    }
    stateRef.current = next
    setState(next)
  }, [])

  const fresh = useCallback(() => {
    if (modeRef.current === 'daily') {
      const d = todayUTC()
      dailyDateRef.current = d
      setDailyDay(d)
      rngRef.current = dailyRng(d)
    } else {
      rngRef.current = Math.random
    }
    dailyDoneRef.current = false
    dailyStartedRef.current = false
    setDaily(null)
    setSheetOpen(false)
    const s = newGame(rngRef.current)
    stateRef.current = s
    setState(s)
    newBestRef.current = false
    hadBestRef.current = false
    setNewBest(false)
    setHadBest(false)
    bloomRef.current = 0
    longestRef.current = 0
    lockedRef.current = null
    dropRef.current = null
    setBloom({ n: 0, longest: 0 })
    setFx(null)
    setNudge({ seq: 0, key: '' })
    setBlockedType(null)
    setRun((r) => r + 1)
  }, [])

  // Play again·New Game은 게이트를 다시 거치지 않는다.
  const restart = useCallback(() => {
    fresh()
    gate.reset('running')
  }, [fresh, gate])

  // 마운트: 판만 만들고 ready에서 기다린다.
  const loadBest = useCallback(() => {
    const stored = Number(localStorage.getItem(storageKey))
    setBest(Number.isFinite(stored) ? stored : 0)
  }, [storageKey])

  useEffect(() => {
    const access = dailyAccess(window.location.search, todayUTC(), { internal, dev: process.env.NODE_ENV !== 'production' })
    setShowToggle(access.toggle)
    canRecordRef.current = access.record
    setCanRecord(access.record)
    if (access.startDaily) {
      modeRef.current = 'daily'
      setMode('daily')
    }
    fresh()
    if (!access.startDaily) loadBest() // Daily로 열면 best:tetris는 읽지 않는다
  }, [fresh, loadBest, internal])

  /** Classic ↔ Daily. 진행 중인 판은 버리고 새 판(시작 게이트부터). */
  const switchMode = useCallback(() => {
    warm()
    const next: Mode = modeRef.current === 'daily' ? 'classic' : 'daily'
    modeRef.current = next
    setMode(next)
    if (next === 'classic') loadBest()
    fresh()
    gate.reset('ready')
  }, [fresh, loadBest, gate, warm])

  const over = state?.over ?? false
  const level = state?.level ?? 1

  // 중력 루프 — 레벨에 따라 간격이 짧아진다. running일 때만(탭 숨김 정지는 useGameGate가 맡는다).
  const running = gate.phase === 'running'
  useEffect(() => {
    if (!running || over) return
    const id = setInterval(() => commit((s) => (s.over ? s : tick(s, rngRef.current))), gravityMs(level))
    return () => clearInterval(id)
  }, [running, over, level, commit])

  // Best 저장. 죽는 순간에 score와 best를 비교하면 안 된다 — 그땐 이미 같아져 있다.
  // 경신이 실제로 일어나는 이 지점에서 플래그를 세운다(GameTowerStack과 같은 방식).
  useEffect(() => {
    if (state && modeRef.current === 'classic' && state.score > best) {
      if (!newBestRef.current) hadBestRef.current = best > 0
      setBest(state.score)
      if (!internal) localStorage.setItem(storageKey, String(state.score)) // /tools 미리보기는 저장 0
      newBestRef.current = true
    }
  }, [state, best, storageKey, internal])

  // 사운드 + 라인 클리어 연출을 상태 전이에서 구동.
  const prevOver = useRef(false)
  useEffect(() => {
    if (!state) return
    // 고정은 lastLockedCells 배열이 새로 생길 때 한 번만 센다(같은 상태로 effect가 다시 돌아도 사슬이 두 번 오르지 않게).
    const locked = state.lastLockedCells.length > 0 && state.lastLockedCells !== lockedRef.current
    if (locked) {
      lockedRef.current = state.lastLockedCells
      bloomRef.current = nextBloom(bloomRef.current, state.lastClearedCount)
      longestRef.current = Math.max(longestRef.current, bloomRef.current)
      setBloom({ n: bloomRef.current, longest: longestRef.current })
      if (state.lastClearedCount > 0) {
        // 이어 지우면 장조 5음 음계로 한 단계씩(상한 한 옥타브), 끊기면 처음 음
        play('merge', { pitch: bloomPitch(bloomRef.current) })
      } else {
        // 카드 800 2차: 내려찍기 착지는 낮은 '쿵', 저절로·한 칸씩 내려 놓이면 예전 '톡'
        play(dropRef.current?.state === state ? 'bump' : 'move')
      }
    }
    if (state.over && !prevOver.current) {
      // 이 effect는 위의 best 갱신 effect보다 뒤에 선언돼 있어 플래그가 이미 서 있다.
      if (modeRef.current === 'daily') {
        play('win') // Daily는 Classic 기록(newBest·플레이 통계)을 건드리지 않는다
      } else {
        setHadBest(hadBestRef.current)
        setNewBest(newBestRef.current)
        play(newBestRef.current ? 'win' : 'lose')
        if (!internal) recordFinish(storageKey.replace(/^best:/, ''))
      }
    }
    prevOver.current = state.over
  }, [state, play, storageKey, internal])

  // 카드 800 2차 손맛: 고정 연출 하나마다 — 여러 줄이면 줄 지움 소리 뒤 두 번째 차임 + 진동, 내려찍기 착지·막힘은 짧은 진동.
  // 화면·소리만 — 엔진 상태·점수·저장은 읽기만(같은 입력이면 움직임 줄이기와 무관하게 같은 판).
  const buzz = useCallback((pattern: number | number[] | null) => {
    if (pattern && !mutedRef.current && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
  }, [])
  useEffect(() => {
    if (!fx) return
    if (fx.tier >= 2) {
      if (chimeRef.current !== null) clearTimeout(chimeRef.current)
      const pitch = tierChime(fx.tier)
      chimeRef.current = window.setTimeout(() => play('match', { pitch }), FEEL_MS.chime)
      buzz(buzzFor('clear', fx.tier))
    } else if (fx.trail) buzz(buzzFor('hard'))
  }, [fx, play, buzz])
  useEffect(() => {
    if (over) buzz(buzzFor('over'))
  }, [over, buzz])
  useEffect(
    () => () => {
      if (chimeRef.current !== null) clearTimeout(chimeRef.current)
    },
    [],
  )

  // Daily 시작 이벤트: 판마다 첫 'running'에서 한 번(로드만 한 화면은 세지 않는다).
  useEffect(() => {
    if (running && state && modeRef.current === 'daily' && !dailyStartedRef.current) {
      dailyStartedRef.current = true
      if (canRecordRef.current) sendHit(DAILY_SLUG, DAILY_EVENTS.start)
    }
  }, [running, state])

  // Daily 한 판이 끝남 = 오늘의 정원 완료. 날짜 = 그 판을 시작한 UTC 날짜. 연타 중 끝나도 마지막 입력이 시트 버튼을 누르지 않게 잠깐 있다 연다.
  useEffect(() => {
    const s = stateRef.current
    if (!over || !s || modeRef.current !== 'daily' || dailyDoneRef.current || !dailyDateRef.current) return
    dailyDoneRef.current = true
    if (!canRecordRef.current) return // 출시 전 미리보기: garden: 키·이벤트·결과 시트 0
    setDaily(
      recordDoneInBrowser({
        slug: DAILY_SLUG,
        day: dailyDateRef.current,
        primary: { label: 'lines', value: s.lines },
        secondary: { label: 'points', value: String(s.score) },
      }),
    )
    sendHit(DAILY_SLUG, DAILY_EVENTS.done)
    // 카드 800: 결과 덮개가 막힌 장면(RESULT_DELAY_MS) 뒤에 뜨므로, 시트도 덮개가 뜬 뒤 800ms에 연다
    const t = setTimeout(() => setSheetOpen(true), resultDelay(RESULT_DELAY_MS, reducedRef.current) + 800)
    return () => clearTimeout(t)
  }, [over, reducedRef])

  // --- 액션(사운드 즉시 반응) ---
  // 엔진 호출은 예전과 같다(종류마다 같은 함수·같은 rng). 카드 800 2차: 옆 이동 '똑'·회전 '휙'·회전 막힘 떨림+낮은 소리,
  // 내려찍기는 지나온 자국을 그 결과 상태와 함께 기억한다(착지 연출·'쿵'은 고정 effect가 같은 상태를 볼 때만).
  const act = useCallback(
    (kind: InputKind) => {
      const p = gatePhaseRef.current
      if (p === 'paused' || p === 'countdown') return // 멈춘 동안의 입력은 버린다(재개는 Resume·P만)
      warm() // 카드 800: 첫 입력 프레임의 AudioContext 멈춤(83~93ms) — 만들기는 쉬는 틈에, 여기선 깨우기만
      if (p === 'ready') gate.start() // 첫 입력은 시작이면서 그대로 조작이다(Space·Enter 제외, 아래)
      const io: { prev?: TetrisState; next?: TetrisState } = {}
      commit((s) => {
        if (s.over) return s
        let next: TetrisState
        if (kind === 'left' || kind === 'right') next = moveHorizontal(s, kind === 'left' ? -1 : 1)
        else if (kind === 'rotate') next = rotate(s)
        else if (kind === 'soft') next = softDrop(s, rngRef.current)
        else {
          const landed = ghostPiece(s)
          next = hardDrop(s, rngRef.current)
          if (s.active && landed && next !== s) dropRef.current = { state: next, trail: dropTrail(s.active, landed.row) }
        }
        io.prev = s
        io.next = next
        return next
      })
      if (!io.prev || !io.next) return
      const cue = inputCue(kind, io.prev, io.next)
      if (cue === 'tick') play('tick')
      else if (cue === 'turn') play('turn')
      else if (cue === 'nudge') {
        play('mismatch')
        const key = pieceKey(io.next.active)
        setNudge((n) => ({ seq: n.seq + 1, key }))
      }
    },
    [commit, gate, gatePhaseRef, play, warm],
  )

  const doMoveLeft = useCallback(() => act('left'), [act])
  const doMoveRight = useCallback(() => act('right'), [act])
  const doRotate = useCallback(() => act('rotate'), [act])
  const doSoftDrop = useCallback(() => act('soft'), [act])
  const doHardDrop = useCallback(() => act('hard'), [act])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return // 포커스된 Resume·⏸는 Space/Enter로 눌려야 한다
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault()
          doMoveLeft()
          break
        case 'ArrowRight':
          e.preventDefault()
          doMoveRight()
          break
        case 'ArrowUp':
          e.preventDefault()
          doRotate()
          break
        case 'ArrowDown':
          e.preventDefault()
          doSoftDrop()
          break
        case ' ':
          e.preventDefault()
          // ready에서 Space는 '시작'이 1순위 의도 — 첫 조각을 하드드롭하지 않는다(리뷰 4).
          if (gatePhaseRef.current === 'ready') {
            warm()
            gate.start()
          } else doHardDrop()
          break
        case 'Enter':
          if (gatePhaseRef.current === 'ready' && e.target === document.body) {
            e.preventDefault()
            warm()
            gate.start()
          }
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doMoveLeft, doMoveRight, doRotate, doSoftDrop, doHardDrop, gate, gatePhaseRef, warm])

  const hint = 'Arrow keys move/rotate, Down soft-drops, Space hard-drops, P pauses. Use the buttons on mobile.'
  const isDaily = mode === 'daily'
  const pauseBtn = (
    <>
      {showToggle && (
        <button
          type="button"
          onClick={switchMode}
          aria-pressed={isDaily}
          aria-label={isDaily ? 'Daily mode on — tap for classic Falling Blocks' : `Play ${DAILY_LABEL}`}
          title={isDaily ? 'Back to classic' : DAILY_LABEL}
          data-testid="daily-toggle"
          className={`btn-press min-h-11 shrink-0 rounded-lg border-2 border-garden-ink-deep px-2 py-1.5 text-sm font-semibold text-garden-ink-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            isDaily ? 'bg-garden-cream-shade shadow-[inset_0_2px_0_color-mix(in_srgb,var(--garden-ink-deep)_35%,transparent)]' : 'bg-garden-cream shadow-garden-button'
          }`}
        >
          {isDaily ? 'Daily ✓' : 'Daily'}
        </button>
      )}
      <PauseButton phase={gate.phase} show={!over} onPause={() => gate.pause('manual')} />
    </>
  )
  const dailyLine = (
    <span data-testid="tetris-daily-line">
      <span className="font-semibold text-fg">{DAILY_LABEL}</span> ·{' '}
      {canRecord ? `Daily #${dailyNumber(dailyDay)} · same pieces for everyone` : 'Preview · not saved'}
    </span>
  )

  // 헤더에는 Score만(compactHeader 한 줄·고정 높이). Best·Lines·Level은 판 옆 고정 폭 칸으로 — 4칸이 헤더에 있으면
  // 좁은 폰에서 헤더가 2~4줄로 접혀 조작 버튼이 첫 화면 밖으로 밀리고, 자릿수가 늘 때마다 판이 내려갔다(#253).
  // 카드 800 2차: 줄 지움 점수 '+N'은 판 안 지운 줄 자리에서 뜬다 — 헤더 점수 칸의 공용 float은 이 게임만 끈다(제목 칸 위로 겹치던 것)
  const stats = [{ label: 'Score', value: state?.score ?? 0, testId: 'score' }]
  const sideStats = [
    isDaily && canRecord ? { label: 'Daily #', value: dailyNumber(dailyDay) } : isDaily ? { label: 'Preview', value: '–' } : { label: 'Best', value: best },
    { label: 'Lines', value: state?.lines ?? 0 },
    { label: 'Level', value: level },
  ]

  // 카드 800: 판이 뜬 뒤 쉬는 틈에 AudioContext를 만들어 멈춰 둔다(첫 입력 프레임 83~93ms 멈춤 제거)
  useIdleWarm(warm, !muted && state !== null)
  // 카드 800: 막힌 화단을 먼저 보이고 결과 덮개는 그 뒤(움직임 줄이기면 짧게). Play again·모드 전환이면 예약을 버린다.
  const reveal = useEndReveal(state?.over ? `${mode}:over:${run}` : null, resultDelay(RESULT_DELAY_MS, reducedPref))

  if (!state) {
    return (
      <div className="fb-root">
        <BlockGardenStyle />
        <GameShell
          stats={stats}
          onNewGame={restart}
          newGameDisabled
          muted={muted}
          onToggleMute={toggleMuted}
          hint={hint}
          maxWidthClassName="fb-shell max-w-100"
          compactHeader
        >
          <div className="fb-stage flex items-start justify-center gap-3">
            <div className="aspect-[1/2] rounded-xl bg-surface" style={{ width: BOARD_W }} data-testid="tetris-loading" />
            <div className="w-20 shrink-0" aria-hidden="true" />
          </div>
        </GameShell>
      </div>
    )
  }

  const reduced = reducedRef.current
  // 고스트는 착지 자리 정보라 reduced-motion이어도 보인다(카드 748 — 예전엔 움직임 줄이기에서 숨어 정보만 잃었다).
  const cells = composeCells(state, !state.over)
  const preview = previewCells(state.next)
  // 같은 조각 이음: 떨어지는 조각은 자기끼리만, 고정 칸은 같은 재료끼리
  const joins = joinEdges(
    cells.map((c) => (c.id === 0 || c.ghost ? null : c.active ? `a${c.id}` : String(c.id))),
    WIDTH,
  )
  const previewJoins = joinEdges(preview.map((v) => (v ? String(v) : null)), 4)
  const shown = reveal.shown
  // 카드 800 끝 장면: 새 조각이 나오자마자 겹친 칸(막힌 이유)
  const blocked = state.over && blockedType ? blockedCells(state.board, TETROMINOES[blockedType]) : []
  const classicResult = state.over && shown && !isDaily
  // 카드 800 2차 손맛(움직임 줄이기면 클래스를 붙이지 않는다): 줄 없이 놓인 칸은 눌렸다 돌아오고(내려찍기면 더 세게),
  // 내려찍기면 판 전체가 2~3px 눌린다. 회전이 막히면 그 자리 조각만 떤다. a/b 번갈아 같은 칸에서도 다시 튼다.
  const ab = (n: number) => (n % 2 ? 'a' : 'b')
  const landing = fx && !reduced && fx.rows.length === 0 ? new Set(fx.cells.map((p) => p.r * WIDTH + p.c)) : null
  const landCls = fx ? `${fx.trail ? 'fb-slam' : 'fb-land'}-${ab(fx.seq)}` : ''
  const pressCls = fx && !reduced && fx.trail ? `fb-press-${ab(fx.seq)}` : ''
  const nudgeCls = !reduced && nudge.seq > 0 && nudge.key === pieceKey(state.active) ? `fb-nudge-${ab(nudge.seq)}` : ''

  // 카드 800 2차: 종이 판 위에서 공용 넛지·점수 제출 칸의 네온 글자색(밤 판 기준 밝은 색)을 크림에서 읽히는 정원 색으로(fb-root, 이 게임만)
  return (
    <div className="fb-root">
    <BlockGardenStyle />
    <GameShell
      stats={stats}
      headerActions={pauseBtn}
      onNewGame={restart}
      muted={muted}
      onToggleMute={toggleMuted}
      maxWidthClassName="fb-shell max-w-100"
      hint={
        bloom.n >= 2 && !state.over ? (
          <span
            key={bloom.n}
            data-testid="tetris-bloom"
            className={`fb-chip inline-flex h-5 items-center gap-1 rounded-full border-2 px-2 align-top text-[13px] leading-none font-bold tabular-nums ${reduced ? '' : 'anim-garden-chain'}`}
          >
            <GardenStageGlyph stage="flower" className="h-3.5 w-3.5" />
            Bloom ×{bloom.n}
          </span>
        ) : isDaily ? (
          dailyLine
        ) : (
          hint
        )
      }
      compactHeader
    >
      <div className="fb-stage flex items-start justify-center gap-3">
        {/* 보드 */}
        <div
          className={`fb-bed anim-board-in relative rounded-xl border-[3px] border-garden-ink p-2 shadow-garden-island ${pressCls}`}
          style={{ width: BOARD_W }}
          data-testid="tetris-board"
        >
          <div className="relative z-[1]">
            <div
              className={`fb-grid isolate grid aspect-[1/2] w-full gap-px overflow-hidden rounded-md ${state.over ? 'fb-wilt' : ''}`}
              // 행도 열처럼 고정 등분(#358): 행이 auto면 테두리 있는 칸(블록·고스트)이 든 행만 몇 px 커지고
              // 나머지가 줄어, 조각이 한 칸 내려올 때마다 모든 행 경계가 출렁였다(e2e tetris-jitter).
              // 칸 연출은 transform 애니메이션뿐이라 칸 자리·크기(레이아웃)는 그대로다(줄 지우기 = 위에 겹친 연출 층).
              style={{
                gridTemplateColumns: `repeat(${WIDTH}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${HEIGHT}, minmax(0, 1fr))`,
              }}
              data-testid="tetris-grid"
            >
              {cells.map((cell, i) => {
                if (cell.id === 0) {
                  // 흙 칸: 바둑판 2톤 + 칸마다 정해진 조약돌·새싹·고랑·씨앗 자국
                  return <div key={i} className={`${soilClass(i, WIDTH)} rounded-[2px]`} />
                }
                if (cell.ghost) {
                  // 고스트 = 떨어질 자리(크림 점선 + 그 재료 빛 씨앗 점)
                  return <div key={i} className={`fb-ghost fb-g${cell.id}`} />
                }
                const motion = cell.active ? nudgeCls : landing?.has(i) ? landCls : ''
                return <div key={i} data-piece={MATERIALS[cell.id]?.name} className={`fb-tile fb-m${cell.id} ${joins[i]} ${motion}`} />
              })}
            </div>
            {/* 카드 800 2차: 고정 연출 층(착지 흙먼지·내려찍기 자국·줄 지움 꽃·여러 줄 이름표). 칸 위에 겹칠 뿐 격자는 그대로 */}
            {/* key = 연출 번호: 고정마다 새 노드라 먼지·자국·꽃잎·이름표 애니메이션이 매번 다시 돈다 */}
            {fx && <LockFxLayer key={fx.seq} fx={fx} reduced={reduced} height={HEIGHT} />}
            {/* 카드 800 끝 장면: 막힌 칸에 X 고리 + 화단 위끝 'Blocked!' 이름표 — 결과 덮개(판 위쪽 36% 아래)가 떠도 보인다 */}
            {state.over && (
              <div className="pointer-events-none absolute inset-0" aria-hidden="true" data-testid="tetris-blocked">
                {blocked.map((i) => (
                  <span
                    key={i}
                    data-blocked-cell=""
                    className={`fb-blocked-cell absolute rounded-[4px] ${reduced ? '' : 'fb-blocked-in'}`}
                    style={{
                      left: `${((i % WIDTH) / WIDTH) * 100}%`,
                      top: `${(Math.floor(i / WIDTH) / HEIGHT) * 100}%`,
                      width: `${100 / WIDTH}%`,
                      height: `${100 / HEIGHT}%`,
                    }}
                  />
                ))}
                <span
                  className={`fb-blocked-label absolute left-1/2 top-[11%] -translate-x-1/2 whitespace-nowrap rounded-full border-2 border-garden-ink px-3 py-0.5 text-sm font-bold shadow-garden-button ${reduced ? '' : 'fb-blocked-label-in'}`}
                >
                  Blocked!
                </span>
              </div>
            )}
          </div>
          <BedVines />

          {!state.over && (
            <GatePanel
              phase={gate.phase}
              count={gate.count}
              onStart={() => {
                warm()
                gate.start()
              }}
              onResume={gate.resume}
              title="Ready?"
              hint="Tap Play or press any arrow key. ← → move, ↑ rotates, Space drops."
            />
          )}
          {/* 결과 시트 자리: 판 위쪽은 비워 마지막으로 꼭대기까지 쌓인 모습이 보이게 한다(카드 253).
              Daily(카드 422 B1 덮개 관문, D-1209-06 ②(b)): 자리를 판 + 사이드바 폭·판 전체 높이로 넓혀 상자가 판 안에 든다.
              카드 800: Classic도 판 + 사이드바 폭(위쪽 CLASSIC_SEAT_TOP은 비움)으로 넓히고, 상자엔 꽃밭·Play again·다음 게임만 —
              점수·다음 목표·리더보드는 조작 버튼 자리 줄로. 예전엔 판 폭(204~234px) 자리에 298×426 상자가 넘쳐 360에서 왼쪽이
              잘리고(x −15) 조작 버튼을 171~207px 덮었다. 덮개는 막힌 장면(RESULT_DELAY_MS) 뒤에만 뜬다. */}
          {state.over && shown && (
            <div
              className={isDaily ? 'absolute -top-[3px] -bottom-[3px] -left-[3px]' : 'absolute -bottom-[3px] -left-[3px]'}
              style={isDaily ? { width: DAILY_SEAT_W } : { width: DAILY_SEAT_W, top: CLASSIC_SEAT_TOP }}
              data-testid="tetris-result-seat"
              {...armGuard(reveal.armed)}
            >
              <GameOverlay
                show
                variant={isDaily ? 'win' : newBest && hadBest ? 'win' : newBest ? 'draw' : 'lose'}
                title={isDaily ? (canRecord ? `Daily #${dailyNumber(dailyDay)} done` : 'Preview done') : classicResultTitle({ newBest, hadBest })}
                testId="game-over"
                tone="cozy"
                // 카드 800 2차: 크림 35% 덮개(흐림 없음)로 막힌 화단이 비친다. Classic 자리는 이미 판 위쪽 36% 아래라 4px,
                // Daily 자리는 판 전체라 'Blocked!' 이름표·꼭대기 줄 아래(96px)부터 상자
                peek={isDaily ? '96px' : '4px'}
                compact
                minimal={!isDaily}
                noBoard={isDaily}
                keepSeat
              >
                {isDaily ? (
                  <>
                    {/* 줄 수는 아래 꽃밭 줄, 점수는 헤더 Score가 맡는다(#422 B1 덮개 관문 — 예전 'n lines · n pts' 줄 중복 제거) */}
                    <TetrisHarvest lines={state.lines} longest={bloom.longest} />
                    {/* 판 폭(218~234px)에 한 줄 2개·44px — Classic 전환은 헤더 Daily 칩이 맡는다(리뷰 ② 지적 1·2: 3줄로 쌓여 덮개가 길어짐) */}
                    <div className="flex flex-nowrap items-center justify-center gap-2">
                      {daily && (
                        <GameButton onClick={() => setSheetOpen(true)} className="min-h-11 px-3 py-2" data-testid="open-result-sheet" aria-label="Today’s result">
                          Result
                        </GameButton>
                      )}
                      <GameButton onClick={restart} className="min-h-11 px-3 py-2">
                        Play again
                      </GameButton>
                    </div>
                  </>
                ) : (
                  <>
                    <TetrisHarvest lines={state.lines} longest={bloom.longest} />
                    <GameButton onClick={restart} className="px-4 py-2">
                      Play again
                    </GameButton>
                  </>
                )}
              </GameOverlay>
            </div>
          )}
        </div>

        {/* 사이드바: 다음 조각(크림 식물 이름표 위 작은 흙판) + Best·Lines·Level(고정 폭·tabular-nums — 자릿수가 늘어도 판이 움직이지 않는다) */}
        <div className="flex w-20 shrink-0 flex-col gap-2">
          <div className={isDaily && state.over && shown ? 'hidden' : 'fb-tag px-1 pb-1.5 pt-1'}>
            <p className="mb-1 text-center text-[13px] font-bold leading-4">Next</p>
            <div className="fb-patch mx-auto p-[3px]" style={{ width: 70 }}>
              <div className="isolate grid grid-cols-4 gap-px" style={{ width: 64 }} data-testid="tetris-next" data-piece={state.next}>
                {preview.map((v, i) => (
                  <div key={i} className={`aspect-square ${v ? `fb-tile fb-m${v} ${previewJoins[i]}` : ''}`} />
                ))}
              </div>
            </div>
          </div>
          {sideStats.map((s) => (
            <div key={s.label} className={state.over && shown ? 'hidden' : 'fb-stat rounded-lg px-2 py-1 text-center'}>
              <p className="text-[13px] font-bold leading-4">{s.label}</p>
              <p className="fb-stat-num font-bold tabular-nums" data-tetris-stat={s.label.toLowerCase()}>
                {s.value}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* 모바일 터치 컨트롤 — 5칸 같은 폭(320 폭에서도 칸마다 44px 이상).
          카드 800: Classic 결과 덮개가 뜨면 쓸 일 없는 이 자리에 점수·다음 목표·넛지·리더보드 줄(덮개는 판 안에만 든다). */}
      {classicResult ? (
        <ResultStrip testId="tetris-result-strip" armed={reveal.armed}>
          <p className="text-fg-muted tabular-nums">
            Score: {state.score} · Best: {best}
          </p>
          <p data-testid="tetris-next-goal" className="font-bold tabular-nums text-accent">
            {nextGoal({ score: state.score, best, lines: state.lines, newBest })}
          </p>
          <ResultNudge show={shown} />
          <LeaderboardStrip show={shown} tone="garden" />
        </ResultStrip>
      ) : (
        <div className="mx-auto mt-3 grid max-w-sm grid-cols-5 gap-2">
          <TouchButton phase={gate.phase} icon="left" aria="Move left" onPress={doMoveLeft} repeat />
          <TouchButton phase={gate.phase} icon="rotate" aria="Rotate" onPress={doRotate} />
          <TouchButton phase={gate.phase} icon="right" aria="Move right" onPress={doMoveRight} repeat />
          <TouchButton phase={gate.phase} icon="soft" aria="Soft drop" onPress={doSoftDrop} repeat />
          <TouchButton phase={gate.phase} icon="hard" aria="Hard drop" onPress={doHardDrop} />
        </div>
      )}
    </GameShell>
    {daily && (
      <DailyResultSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        slug={DAILY_SLUG}
        gameTitle="Falling Blocks"
        result={daily}
        shareText={dailyShareText(dailyDateRef.current, state.lines, state.score, daily.streak)}
        own={dailySheetCopy(dailyDateRef.current, state.lines, bloom.longest)}
        dailyLink
      />
    )}
    </div>
  )
}

/**
 * 결과 '이번 판 꽃밭'(#339): 지운 줄 하나마다 꽃 한 송이(상한 HARVEST_CAP, 넘으면 +N) + 가장 길게 이어 지운 사슬.
 * 이번 판 상태만 읽는다(새 저장 키 0).
 */
function TetrisHarvest({ lines, longest }: { lines: number; longest: number }) {
  const { shown, extra } = harvest(lines)
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        data-testid="tetris-harvest"
        role="img"
        aria-label={lines > 0 ? `Your garden: ${lines} ${lines === 1 ? 'flower' : 'flowers'}, one per line cleared` : 'No flowers yet — clear a line to grow one'}
        className="fb-harvest flex min-h-7 max-w-60 flex-wrap items-center justify-center gap-0.5 rounded-lg border-2 px-1.5 py-1"
      >
        {Array.from({ length: shown }, (_, i) => (
          <span key={i} data-flower="" className={`fb-f fb-f${(i % 7) + 1} inline-block h-4 w-4`} />
        ))}
        {extra > 0 && <span className="ml-0.5 text-[13px] font-bold tabular-nums text-garden-ink">+{extra}</span>}
        {shown === 0 && <span className="text-[13px] font-bold text-garden-ink">Clear a line to grow a flower</span>}
      </div>
      <p data-testid="tetris-longest" className="text-sm font-bold tabular-nums text-fg-muted">
        {lines} {lines === 1 ? 'line' : 'lines'} · Longest bloom ×{longest}
      </p>
    </div>
  )
}

function TouchButton({
  phase,
  icon,
  aria,
  onPress,
  className = '',
  repeat = false,
}: {
  phase: GatePhase
  icon: PadKind
  aria: string
  onPress: () => void
  className?: string
  repeat?: boolean
}) {
  const timeoutRef = useRef<number | null>(null)
  const intervalRef = useRef<number | null>(null)
  // 정원 나무 패드(#358): 잉크 테두리 2px만큼 py를 줄여 버튼 높이(48px)·첫 화면 안 위치는 그대로
  // 카드 800 2차: 아이콘은 직접 그린 SVG(PadIcon). 글자 줄 높이(text-xl 28px) 칸에 그대로 넣어 버튼 높이가 같다.
  const cls = `fb-pad btn-press touch-none rounded-lg py-2.5 text-xl font-bold ${className}`
  const label = (
    <span aria-hidden="true" className="flex h-7 items-center justify-center">
      <PadIcon kind={icon} />
    </span>
  )

  const clear = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  // 언마운트 시 인터벌 누수 방지(세션 넘어 잔존 금지).
  useEffect(() => clear, [clear])
  // 누른 채로 일시정지(탭 숨김 등)되면 pointerup을 놓칠 수 있다 — 반복을 끊어 재개 뒤 저절로 움직이지 않게(리뷰 2).
  useEffect(() => {
    if (phase !== 'running' && phase !== 'ready') clear()
  }, [phase, clear])

  if (!repeat) {
    return (
      <button aria-label={aria} onClick={onPress} className={cls}>
        {label}
      </button>
    )
  }

  // 홀드 반복(DAS): 즉시 1회 → 200ms 후 110ms 간격. click 대신 pointerdown만
  // 쓰고 preventDefault로 합성 click 이중 발화를 막는다.
  const startRepeat = (e: React.PointerEvent) => {
    e.preventDefault()
    onPress()
    timeoutRef.current = window.setTimeout(() => {
      intervalRef.current = window.setInterval(onPress, 110)
    }, 200)
  }

  return (
    <button
      aria-label={aria}
      onPointerDown={startRepeat}
      onPointerUp={clear}
      onPointerCancel={clear}
      onPointerLeave={clear}
      className={cls}
    >
      {label}
    </button>
  )
}
