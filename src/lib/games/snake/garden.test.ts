import { describe, expect, it } from 'vitest'
import { changeDir, tick, type SnakeState } from './engine'
import { EAT_STREAK_TICKS, MAX_EAT_STEP, eatPitch, growGarden, newGarden, nextEatStep, type Garden } from './garden'

// 맨 윗줄 왼쪽에서 오른쪽으로 진행. rng=0이면 먹이는 '첫 빈 칸'이라 (3,0)→(4,0)→(5,0)… 한 칸씩 바로 앞에 놓인다.
const lineStart = (): SnakeState => ({
  snake: [{ x: 2, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }],
  dir: 'right',
  pendingDir: 'right',
  queue: [],
  food: { x: 3, y: 0 },
  score: 0,
  over: false,
})

/** 한 틱 진행 + 정원 기록 — 컴포넌트가 쓰는 것과 같은 조합. */
function step(run: { game: SnakeState; garden: Garden }) {
  const game = tick(run.game, () => 0)
  return { game, garden: growGarden(run.garden, run.game, game) }
}

describe('정원 지도(먹은 자리 꽃)', () => {
  it('사과 3개를 먹고 죽는 판 → 꽃 좌표 3개가 먹은 칸과 정확히 일치', () => {
    let run = { game: lineStart(), garden: newGarden() }
    for (let i = 0; i < 3; i++) run = step(run)
    expect(run.game.score).toBe(3)
    // 아래로 꺾어 바닥 벽까지 — 길에 먹이가 없다((6,0)은 윗줄)
    run = { ...run, game: changeDir(run.game, 'down') }
    while (!run.game.over) run = step(run)
    expect(run.garden.blooms).toEqual([
      { x: 3, y: 0 },
      { x: 4, y: 0 },
      { x: 5, y: 0 },
    ])
    expect(run.garden.blooms).toHaveLength(run.game.score) // 먹은 수 = 꽃 수
  })

  it('새 판(재시작)은 꽃 0', () => {
    expect(newGarden().blooms).toEqual([])
    expect(newGarden().step).toBe(0)
  })

  it('죽는 틱·이미 끝난 판은 꽃을 더하지 않는다', () => {
    const over = { ...lineStart(), over: true }
    const g = growGarden(newGarden(), over, over)
    expect(g.blooms).toEqual([])
  })
})

describe('연속 먹기 음 단계', () => {
  it(`간격 ≤ EAT_STREAK_TICKS(${EAT_STREAK_TICKS})면 한 단계 오르고, 넘으면 0`, () => {
    expect(nextEatStep(0, 1)).toBe(1)
    expect(nextEatStep(1, EAT_STREAK_TICKS)).toBe(2) // 경계 N: 이어짐
    expect(nextEatStep(2, EAT_STREAK_TICKS + 1)).toBe(0) // 경계 N+1: 끊김
    expect(nextEatStep(3, null)).toBe(0) // 이번 판 첫 먹기
  })

  it(`상한 MAX_EAT_STEP(${MAX_EAT_STEP})에서 멈춘다`, () => {
    expect(nextEatStep(MAX_EAT_STEP, 1)).toBe(MAX_EAT_STEP)
  })

  it('붙어서 먹으면 0→1→2, 실제 틱 간격으로 계산', () => {
    let run = { game: lineStart(), garden: newGarden() }
    const steps: number[] = []
    for (let i = 0; i < 3; i++) {
      run = step(run)
      steps.push(run.garden.step)
    }
    expect(steps).toEqual([0, 1, 2])
  })

  it('간격 N틱이면 이어지고 N+1틱이면 처음 음으로', () => {
    // 먹은 직후 상태에서 빈 틱을 흘린 뒤 다시 먹게 만든다(먹이를 머리 바로 앞에 놓아).
    const eatAfter = (gap: number) => {
      let run = { game: lineStart(), garden: newGarden() }
      run = step(run) // 첫 먹기(단계 0) — 머리 (3,0)
      run = { ...run, game: changeDir(run.game, 'down') }
      for (let i = 0; i < gap - 1; i++) run = step(run) // 빈 틱(먹이는 윗줄에 있어 안 먹음)
      const h = run.game.snake[0]
      run = { ...run, game: { ...run.game, food: { x: h.x, y: h.y + 1 } } }
      run = step(run)
      expect(run.game.score).toBe(2)
      return run.garden.step
    }
    expect(eatAfter(EAT_STREAK_TICKS)).toBe(1)
    expect(eatAfter(EAT_STREAK_TICKS + 1)).toBe(0)
  })

  it('음 높이: 단계가 오를수록 높고, 0단계는 원래 음(배율 1)', () => {
    expect(eatPitch(0)).toBe(1)
    for (let s = 1; s <= MAX_EAT_STEP; s++) expect(eatPitch(s)).toBeGreaterThan(eatPitch(s - 1))
    expect(eatPitch(MAX_EAT_STEP + 5)).toBe(eatPitch(MAX_EAT_STEP))
  })
})
