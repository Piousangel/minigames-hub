'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  BALL_R,
  clampPaddle,
  cpuTrack,
  FIELD_H,
  FIELD_W,
  newGame,
  PADDLE_LEN,
  PADDLE_THICK,
  PLAYER_X,
  step,
  WIN_SCORE,
  type Difficulty,
  type PongState,
} from '@/lib/games/pong/engine'
import { isTypingTarget } from '@/lib/isTypingTarget'
import { useReducedMotion } from '@/lib/useReducedMotion'
import { useGameGate } from '@/lib/useGameGate'
import { useGameSound } from '@/lib/sound/useGameSound'
import { recordResult } from '@/lib/gameStats'
import { GameButton, GameOverlay, GameShell } from '@/components/game-shell'
import { PlayZone, inPlayZone } from '@/components/game-shell/PlayZone'
import { GatePanel, PauseButton } from '@/components/game-shell/GatePanel'

interface Trail {
  x: number
  y: number
}

const KEY_PADDLE_SPEED = 9 // 화살표 한 프레임당 패들 이동량(논리 단위)
/** 득점 후 재서브 대기(ms). 공만 중앙에 멈추고 패들은 계속 움직인다(R1 리서치 2: 1~2초, 논블로킹). */
export const SERVE_HOLD_MS = 900

export function GamePong({ storageKey }: { storageKey: string }) {
  const [best, setBest] = useState(0)
  const [hud, setHud] = useState({ player: 0, cpu: 0 })
  const [phase, setPhase] = useState<'playing' | 'won' | 'lost'>('playing')
  const [difficulty, setDifficulty] = useState<Difficulty>('easy')
  const [ready, setReady] = useState(false)

  const { play, muted, toggleMuted } = useGameSound()
  const { reducedRef } = useReducedMotion()

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const gameRef = useRef<PongState | null>(null)
  const rafRef = useRef<number>(0)
  const lastTsRef = useRef<number>(0)
  const keysRef = useRef<Set<string>>(new Set())
  const trailRef = useRef<Trail[]>([])
  const playerFlashRef = useRef(0)
  const cpuFlashRef = useRef(0)
  const cssSizeRef = useRef(FIELD_W)
  const difficultyRef = useRef<Difficulty>('easy')
  const playerTargetRef = useRef(FIELD_H / 2) // 마우스/키보드가 갱신하는 목표 y
  const serveHoldRef = useRef(0) // 남은 재서브 대기(ms)

  // 시작 게이트 + 일시정지(R1). 로드 즉시 공이 움직이던 문제(8초 방치 0-7 패배) 수정.
  const gate = useGameGate({
    canPause: () => !gameRef.current?.over,
    onPause: () => keysRef.current.clear(),
    onBlur: () => keysRef.current.clear(),
  })
  // 첫 시작에도 재서브 대기를 둔다 — 시작 탭 직후 공이 바로 날아오지 않게(리뷰 5).
  const startGame = useCallback(() => {
    if (gate.phaseRef.current !== 'ready') return
    serveHoldRef.current = SERVE_HOLD_MS
    gate.start()
  }, [gate])
  const gatePhaseRef = gate.phaseRef

  // ---- HUD 동기화 (값이 바뀔 때만 리렌더) ----
  const syncHud = useCallback((s: PongState) => {
    setHud((prev) =>
      prev.player === s.playerScore && prev.cpu === s.cpuScore ? prev : { player: s.playerScore, cpu: s.cpuScore },
    )
    if (s.over) {
      if (s.winner === 'player') {
        setPhase((p) => (p === 'won' ? p : 'won'))
        setBest((b) => {
          const next = b + 1
          localStorage.setItem(storageKey, String(next))
          return next
        })
      } else {
        setPhase((p) => (p === 'lost' ? p : 'lost'))
      }
      recordResult(storageKey.replace(/^best:/, ''), { won: s.winner === 'player' })
    }
  }, [storageKey])

  // ---- 그리기 ----
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    const g = gameRef.current
    if (!canvas || !g) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const scale = (cssSizeRef.current / FIELD_W) * dpr
    ctx.setTransform(scale, 0, 0, scale, 0, 0)

    // 배경
    ctx.clearRect(0, 0, FIELD_W, FIELD_H)
    const bg = ctx.createLinearGradient(0, 0, 0, FIELD_H)
    bg.addColorStop(0, 'rgba(255,255,255,0.03)')
    bg.addColorStop(1, 'rgba(0,0,0,0.10)')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, FIELD_W, FIELD_H)

    // 센터 네트(점선)
    ctx.strokeStyle = 'rgba(140,220,255,0.25)'
    ctx.lineWidth = 3
    ctx.setLineDash([10, 12])
    ctx.beginPath()
    ctx.moveTo(FIELD_W / 2, 8)
    ctx.lineTo(FIELD_W / 2, FIELD_H - 8)
    ctx.stroke()
    ctx.setLineDash([])

    const reduced = reducedRef.current

    // 볼 트레일(네온)
    if (!reduced) {
      const tr = trailRef.current
      for (let i = 0; i < tr.length; i++) {
        const a = (i / tr.length) * 0.4
        ctx.globalAlpha = a
        ctx.fillStyle = '#22d3ee'
        ctx.beginPath()
        ctx.arc(tr[i].x, tr[i].y, BALL_R * (0.35 + (i / tr.length) * 0.65), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    // 패들
    drawPaddle(ctx, PLAYER_X, g.playerY, 'rgba(56,189,248,0.75)', playerFlashRef.current > 0 ? '#bae6fd' : '#38bdf8')
    drawPaddle(
      ctx,
      FIELD_W - PLAYER_X - PADDLE_THICK,
      g.cpuY,
      'rgba(244,114,182,0.7)',
      cpuFlashRef.current > 0 ? '#fbcfe8' : '#f472b6',
    )

    // 볼(글로우)
    ctx.save()
    ctx.shadowColor = 'rgba(255,255,255,0.9)'
    ctx.shadowBlur = 16
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(g.ball.x, g.ball.y, BALL_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }, [reducedRef])

  // ---- 게임 루프 ----
  const frame = useCallback((ts: number) => {
    const g = gameRef.current
    if (!g) {
      rafRef.current = requestAnimationFrame(frame)
      return
    }
    if (gatePhaseRef.current !== 'running') {
      // 대기·일시정지·카운트다운: 진행하지 않고, 재개 첫 프레임이 멈춘 시간만큼 점프하지 않게 기준 시각을 버린다.
      lastTsRef.current = 0
      draw()
      rafRef.current = requestAnimationFrame(frame)
      return
    }
    const last = lastTsRef.current || ts
    lastTsRef.current = ts
    let dt = (ts - last) / (1000 / 60)
    if (dt > 2.5) dt = 2.5 // 탭 복귀 등 큰 점프 방지

    if (!g.over) {
      // 화살표로 목표 y 갱신
      const keys = keysRef.current
      if (keys.has('ArrowUp')) playerTargetRef.current = clampPaddle(playerTargetRef.current - KEY_PADDLE_SPEED * dt)
      if (keys.has('ArrowDown')) playerTargetRef.current = clampPaddle(playerTargetRef.current + KEY_PADDLE_SPEED * dt)

      if (serveHoldRef.current > 0) {
        // 재서브 대기: 공은 중앙에 멈춰 있고 양쪽 패들만 움직인다.
        serveHoldRef.current -= dt * (1000 / 60)
        const held = cpuTrack(g, dt, difficultyRef.current)
        gameRef.current = { ...held, playerY: clampPaddle(playerTargetRef.current) }
        draw()
        rafRef.current = requestAnimationFrame(frame)
        return
      }

      let s = cpuTrack(g, dt, difficultyRef.current)
      s = step(s, { dt, playerPaddleY: playerTargetRef.current })
      gameRef.current = s

      const ev = s.events
      if (ev.wallHit) play('move')
      if (ev.paddleHit) {
        play('flip')
        if (s.ball.vx > 0) playerFlashRef.current = 6
        else cpuFlashRef.current = 6
      }
      if (ev.scored) {
        trailRef.current = []
        if (!s.over) {
          play(ev.scored === 'player' ? 'eat' : 'error')
          serveHoldRef.current = SERVE_HOLD_MS
        }
      }
      if (s.over) play(s.winner === 'player' ? 'win' : 'lose')

      // 트레일 갱신
      if (!reducedRef.current && !s.over) {
        const tr = trailRef.current
        tr.push({ x: s.ball.x, y: s.ball.y })
        if (tr.length > 12) tr.shift()
      }
      if (playerFlashRef.current > 0) playerFlashRef.current -= dt
      if (cpuFlashRef.current > 0) cpuFlashRef.current -= dt

      syncHud(s)
    }

    draw()
    rafRef.current = requestAnimationFrame(frame)
  }, [draw, gatePhaseRef, play, reducedRef, syncHud])

  // ---- 캔버스 크기(반응형 + DPR) ----
  const resize = useCallback(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const cssW = wrap.clientWidth
    cssSizeRef.current = cssW
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    canvas.width = Math.round(cssW * dpr)
    canvas.height = Math.round(cssW * dpr)
    canvas.style.height = `${cssW}px`
    draw()
  }, [draw])

  // ---- New Game ----
  const restart = useCallback(() => {
    gameRef.current = newGame(Math.random)
    trailRef.current = []
    playerFlashRef.current = 0
    cpuFlashRef.current = 0
    playerTargetRef.current = FIELD_H / 2
    serveHoldRef.current = SERVE_HOLD_MS
    lastTsRef.current = 0
    setHud({ player: 0, cpu: 0 })
    setPhase('playing')
    gate.reset('running') // Play again·New Game은 게이트를 다시 거치지 않는다
    draw()
  }, [draw, gate])

  // ---- 초기화(클라이언트 전용) ----
  useEffect(() => {
    setReady(true)
    gameRef.current = newGame(Math.random)
    playerTargetRef.current = FIELD_H / 2
    const stored = Number(localStorage.getItem(storageKey))
    setBest(Number.isFinite(stored) ? stored : 0)
    resize()
    rafRef.current = requestAnimationFrame(frame)
    const ro = new ResizeObserver(resize)
    if (wrapRef.current) ro.observe(wrapRef.current)
    return () => {
      cancelAnimationFrame(rafRef.current)
      ro.disconnect()
    }
    // 마운트 시 1회. frame/resize는 안정적인 useCallback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- 포인터(마우스/터치)로 패들 조작 ----
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    // 터치는 가운데 조작 구역에서 시작한 드래그만 패들을 움직인다(좌우 가장자리 띠는 페이지 스크롤용). 마우스는 어디서든 따라간다.
    if (e.pointerType === 'touch' && !inPlayZone(e)) return
    if (gatePhaseRef.current === 'paused') return // 일시정지 패널 위 마우스가 패들 목표를 바꾸지 않게
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const fy = ((e.clientY - rect.top) / rect.height) * FIELD_H
    playerTargetRef.current = clampPaddle(fy)
  }, [gatePhaseRef])

  // 터치·클릭으로 시작(마우스를 보드 위에 올려 둔 것만으로는 시작하지 않는다). 그 누름의 위치도 패들 목표로 쓴다.
  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (gatePhaseRef.current === 'ready') startGame()
      else if (gatePhaseRef.current === 'paused' || gatePhaseRef.current === 'countdown') return
      onPointerMove(e)
    },
    [gatePhaseRef, onPointerMove, startGame],
  )

  // ---- 키보드 ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        if (gatePhaseRef.current === 'ready') startGame() // 첫 입력은 시작이면서 그대로 조작이다
        else if (gatePhaseRef.current === 'paused' || gatePhaseRef.current === 'countdown') return
        keysRef.current.add(e.key)
      } else if ((e.key === 'Enter' || e.key === ' ') && gatePhaseRef.current === 'ready' && e.target === document.body) {
        e.preventDefault()
        startGame()
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key)
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [gatePhaseRef, startGame])

  const setDiff = useCallback((d: Difficulty) => {
    difficultyRef.current = d
    setDifficulty(d)
  }, [])

  const hint =
    phase === 'won'
      ? 'You win! Press New Game to play again.'
      : phase === 'lost'
        ? 'CPU wins. Press New Game to try again.'
        : `Drag or move with your mouse / ↑ ↓. First to ${WIN_SCORE} wins.`

  return (
    <GameShell
      stats={[
        { label: 'You', value: hud.player, testId: 'score', float: true },
        { label: 'CPU', value: hud.cpu },
        { label: 'Wins', value: best },
      ]}
      headerExtra={
        <div
          role="group"
          aria-label="CPU difficulty"
          className="flex items-center gap-1 rounded-lg border border-border bg-surface/80 p-0.5"
        >
          {(['easy', 'hard'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDiff(d)}
              aria-pressed={difficulty === d}
              className={`btn-press rounded-md px-2 py-1 text-xs font-semibold capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-cyan ${
                difficulty === d ? 'bg-accent/20 text-accent' : 'text-fg-muted hover:text-fg'
              }`}
            >
              {d}
            </button>
          ))}
        </div>
      }
      headerActions={<PauseButton phase={gate.phase} show={phase === 'playing'} onPause={() => gate.pause('manual')} />}
      onNewGame={restart}
      newGameDisabled={!ready}
      muted={muted}
      onToggleMute={toggleMuted}
      hint={hint}
    >
      <div
        ref={wrapRef}
        className="anim-board-in relative aspect-square w-full overflow-hidden rounded-xl bg-surface"
        onPointerMove={onPointerMove}
      >
        <canvas
          ref={canvasRef}
          data-testid="pong-board"
          className="block h-full w-full cursor-pointer"
          aria-label="Paddle Ball game board"
        />
        {/* 조작 구역: 패들은 세로 드래그라 위·아래는 그대로 조작하고 왼쪽·오른쪽 12%를 페이지 스크롤 띠로 비운다. 좌표는 canvasRef rect로 계산한다. */}
        <PlayZone top={0} bottom={0} left={0.12} right={0.12} className="cursor-pointer" onPointerDown={onPointerDown} />
        <GatePanel
          phase={gate.phase}
          count={gate.count}
          onStart={startGame}
          onResume={gate.resume}
          passThrough
          title="Tap or press ↑ ↓ to serve"
          hint={`Drag the left paddle (or ↑ ↓). First to ${WIN_SCORE} wins. P pauses.`}
        />
        <GameOverlay show={phase === 'won'} variant="win" title="You win!" testId="game-over">
          <p className="text-fg-muted">
            {hud.player} – {hud.cpu}
          </p>
          <GameButton onClick={restart} className="px-4 py-2">
            Play again
          </GameButton>
        </GameOverlay>
        <GameOverlay show={phase === 'lost'} variant="lose" title="CPU wins" testId="game-over">
          <p className="text-fg-muted">
            {hud.player} – {hud.cpu}
          </p>
          <GameButton onClick={restart} className="px-4 py-2">
            Try again
          </GameButton>
        </GameOverlay>
      </div>
    </GameShell>
  )
}

function drawPaddle(ctx: CanvasRenderingContext2D, x: number, cy: number, glow: string, fill: string) {
  ctx.save()
  ctx.shadowColor = glow
  ctx.shadowBlur = 14
  ctx.fillStyle = fill
  roundRect(ctx, x, cy - PADDLE_LEN / 2, PADDLE_THICK, PADDLE_LEN, 6)
  ctx.fill()
  ctx.restore()
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}
