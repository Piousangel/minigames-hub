import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { gamePages } from './registry'
import { GAME_INTROS } from './gameIntros'
import snapshot from './measured.snapshot.json'
import { guide as minesweeperGuide } from '@/content/guides/minesweeper'
import { guide as slimeGuide } from '@/content/guides/slime-slide'
import { guide as unblockGuide } from '@/content/guides/unblock'
import { guide as plopGuide } from '@/content/guides/plop-landing'
import { guide as tetrisGuide } from '@/content/guides/tetris'
import { MEASURED } from './measured'
import * as acorn from './acornhop/engine'
import { STAR_BONUS } from './plop/engine'
import { HEIGHT, TETROMINOES, gravityMs } from './tetris/engine'
import { planIds } from './slime/plan'
import { DAILY_ATTEMPTS } from './slime/daily'
import { GATE_STAGES, STAGE_HINTS } from './slime/stages'
import { EN as slimeEN } from './slime/strings'
import { LEVELS, RECOMMENDED_PATH, isPathEnd, solvePath } from './unblock/engine'
import { shakeSolveRate } from './unblock/difficulty'
import { DELTAS, LEVELS as DUPLEX_LEVELS, MIRROR, PACKS } from './duplex/engine'
import { neighborForDirection } from './sliding/engine'
import { DEFAULT_CONFIG as GRIDLOCK } from './gridlock/engine'
import { GAP_WORD_BOUNDARY_UNITS } from './morse-relay/engine'
import { MAX_INTERVAL, OK_MAX } from './bisect/engine'
import { guide as morseGuide } from '@/content/guides/morse-relay'
import { guide as bisectGuide } from '@/content/guides/bisect'

// #536·#537(#533 R4 표본 모순) 재발 방지: 같은 쪽 안에서 본문 주장이 측정값·실제 조작과 어긋나지 않게 한다.
const snap = snapshot as Record<string, { values: Record<string, unknown> }>
const page = (slug: string) => {
  const p = gamePages.find((g) => g.slug === slug)
  if (!p) throw new Error(`registry에 ${slug} 없음`)
  return p
}

describe('본문 주장 ↔ 측정·조작 대조', () => {
  it('lights-out(#536): chase 팁은 측정 블록의 chaseAlonePct와 같은 수치를 쓰고, 측정이 50% 미만이면 "대부분 푼다"고 하지 않는다', () => {
    const pct = Number(snap['lights-out'].values.chaseAlonePct)
    expect(Number.isFinite(pct)).toBe(true)
    const tips = page('lights-out').strategy.filter((t) => /chase/i.test(t))
    expect(tips.length).toBeGreaterThan(0)
    for (const t of tips) {
      if (pct < 50) expect(t, t).not.toMatch(/\b(solves|clears|cracks) (most|nearly all|almost all|every)\b/i)
      const nums = [...t.matchAll(/(\d+(?:\.\d+)?)%/g)].map((m) => Number(m[1]))
      for (const n of nums) expect(n, `팁 수치 ${n}% ≠ 측정 ${pct}%`).toBe(pct)
    }
  })

  it('nonogram(#537): 화면이 3단 순환(toggleCell)을 쓰지 않으면 About이 "빈칸·채움·X 순환"이라고 하지 않고 Fill·Mark 모드를 말한다', () => {
    const ui = readFileSync(path.join(__dirname, '../../components/games/GameNonogram.tsx'), 'utf8')
    const usesCycle = /\btoggleCell\s*\(/.test(ui)
    const intro = GAME_INTROS.nonogram
    if (!usesCycle) {
      expect(intro).not.toMatch(/cycles? (through|between)/i)
      expect(intro).toMatch(/Fill mode/)
      expect(intro).toMatch(/Mark mode/)
    }
  })

  // #533 재판정(12-17) 새 모순 3건: 글을 코드에 맞춘 뒤 옛 문장이 돌아오면 빨강.
  const src = (rel: string) => readFileSync(path.join(__dirname, rel), 'utf8')
  const pageText = (slug: string) => {
    const p = page(slug)
    return [...p.howToPlay, ...p.faq.map((f) => `${f.q} ${f.a}`)].join('\n')
  }

  it('minesweeper 4·9항: 화면이 Dig/Flag 두 버튼(판 아래)이면 본문은 "Flag toggle"·"above the board"·"toggle again"이라 하지 않고 Dig로 돌아간다고 쓴다', () => {
    const ui = src('../../components/games/GameMinesweeper.tsx')
    if (/\['dig', 'Dig', false\]/.test(ui) && /setFlagMode\(isFlag\)/.test(ui)) {
      const text = pageText('minesweeper')
      expect(text).not.toMatch(/flag toggle|above the board|toggle again/i)
      expect(text).toMatch(/Dig \/ Flag switch under the board/)
      expect(text).toMatch(/tap Dig to go back to revealing/)
    }
  })

  it('minesweeper 공략: 열린 숫자 칸 클릭이 chord()를 부르면 공략은 "no chording"·"ignores clicks on revealed squares"라 하지 않고 chord 조건을 쓴다', () => {
    const ui = src('../../components/games/GameMinesweeper.tsx')
    if (/revealed \? chord\(s, x, y\)/.test(ui)) {
      const text = JSON.stringify(minesweeperGuide)
      expect(text).not.toMatch(/no chording|ignores clicks on revealed squares|every safe square has to be opened with its own click/i)
      expect(text).toMatch(/This build supports chording/)
      expect(text).toMatch(/neighbouring flags already equal it/)
      expect(text).not.toMatch(/flag toggle/i)
    }
  })

  it('number-memory 4항: 입력이 레벨 자릿수에서 막히면 FAQ는 "extra digit"을 실수 사례로 들지 않는다', () => {
    const ui = src('../../components/games/GameNumberMemory.tsx')
    if (/inputRef\.current\.length >= cur\.level\) return/.test(ui)) {
      const faq = page('number-memory').faq.map((f) => f.a).join('\n')
      expect(faq).not.toMatch(/wrong, missing or extra digit/i)
      expect(faq).toMatch(/cannot type an extra digit/)
    }
  })

  it('battleship 3항: Easy가 무작위·배치 계산은 Hard만이면 소개는 컴퓨터 전체가 "배 자리를 따진다"고 하지 않고 난이도별로 쓴다', () => {
    const engine = src('battleship/engine.ts')
    const body = (from: string, to: string) => engine.slice(engine.indexOf(from), engine.indexOf(to))
    const easyRandom = body('function easyMove', 'function normalMove').includes('pick(cells, rng)')
    const hardOnlyDensity =
      !body('function normalMove', 'function hardMove').includes('bestDensityCell') &&
      body('function hardMove', 'export function aiMove').includes('bestDensityCell')
    if (easyRandom && hardOnlyDensity) {
      const intro = GAME_INTROS.battleship
      expect(intro).not.toMatch(/computer here does exactly the same, weighing/i)
      expect(intro).toMatch(/Easy fires at random/)
      expect(intro).toMatch(/Hard goes further, weighing where your ships can still fit/)
    }
  })
})

// 12-17 기존 게임 공개 글 사실 대조 1차분: 글을 코드에 맞춘 뒤 옛 문장이 돌아오면 빨강.
// 숫자는 엔진 값에서 계산해 대조하고, 코드 모양에 기대는 주장은 codeIs가 먼저 확인한다 — 코드가 바뀌면 건너뛰지 않고 빨강이 되어 글을 다시 대조하게 한다.
describe('공개 글 ↔ 코드 대조 1차분(12-17)', () => {
  const src = (rel: string) => readFileSync(path.join(__dirname, rel), 'utf8')
  const all = (slug: string) => JSON.stringify(page(slug)) + '\n' + (GAME_INTROS[slug] ?? '')
  const measuredText = (slug: string) => [...MEASURED[slug].body, ...(MEASURED[slug].detail ?? [])].join('\n')
  const codeIs = (cond: boolean, what: string) => expect(cond, `코드가 바뀌었다(${what}) — 이 주장을 쓴 공개 글을 코드와 다시 대조하고 이 테스트를 고치세요`).toBe(true)
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

  it('acorn-hop: 한 번 튀는 높이·정점까지 옆 밀림은 엔진 상수로 계산한 값, 미리보기는 섬 위에서만, 도토리는 주머니 상한까지만', () => {
    let vy = acorn.TAP_VY
    let vx = acorn.TAP_VX
    let rise = 0
    let drift = 0
    while (vy + acorn.G < 0) {
      vy += acorn.G
      vx *= acorn.DRAG
      rise -= vy
      drift += vx
    }
    const text = all('acorn-hop')
    expect(text).not.toMatch(/straight up/)
    expect(text).toContain(`about ${Math.round(rise)} pixels`)
    expect(text).toContain(`roughly ${Math.round(drift)} pixels by the top of the hop`)
    codeIs(/\(s\.phase === 'ready' \|\| s\.grounded\) && s\.ammo > 0/.test(src('../../components/games/GameAcornHop.tsx')), 'acorn-hop 미리보기 조건')
    expect(text).toMatch(/whenever Tori stands on an island the dotted preview/)
    codeIs(/ammo = Math\.min\(AMMO_MAX, ammo \+ ACORN_REFILL\)/.test(src('acornhop/engine.ts')), 'acorn-hop 도토리 충전 상한')
    expect(text).not.toMatch(/buys you four more hops/)
    expect(text).toContain(`up to ${words[acorn.ACORN_REFILL]} more hops, since the pouch tops out at ${words[acorn.AMMO_MAX]}`)
    const v = snap['acorn-hop'].values as { centre: { stormedPct: string }; careful: { stormedPct: string } }
    const rose = Number(v.careful.stormedPct) > Number(v.centre.stormedPct)
    expect(measuredText('acorn-hop')).not.toMatch(/stayed about the same/)
    expect(/went up rather than down/.test(measuredText('acorn-hop')), '측정값 방향과 문장 방향이 같아야 한다').toBe(rose)
  })

  it('garden-turf: 끝난 판 숫자는 말이 있고 꽃이 있는 영역에만 붙는다', () => {
    codeIs(/t\.flowers\[r\] === 0\) continue/.test(src('gardenturf/summary.ts')), 'garden-turf 영역 숫자 조건')
    expect(GAME_INTROS['garden-turf']).not.toMatch(/flower count of every patch/)
    expect(GAME_INTROS['garden-turf']).toMatch(/every patch that has a piece and at least one flower/)
  })

  it('tetris: 끝나는 조건은 새 조각 자리, 속도 바닥 레벨, 낙하 행 수는 엔진에서 계산', () => {
    const text = all('tetris')
    codeIs(/const over = collides\(board, active\)/.test(src('tetris/engine.ts')), 'tetris 게임 오버 조건')
    expect(text).not.toMatch(/ends when the stack reaches the top/)
    expect(text).toMatch(/a new piece has no room to appear at the top/)
    let floor = 1
    while (gravityMs(floor + 1) < gravityMs(floor)) floor++
    expect(text).toContain(`fastest pace at level ${floor} (${(floor - 1) * 10} lines)`)
    const bottom = Math.max(...Object.values(TETROMINOES).map((m) => m.reduce((b, row, i) => (row.some(Boolean) ? i : b), 0)))
    const rows = HEIGHT - 1 - bottom
    const guideAndMeasured = JSON.stringify(tetrisGuide) + measuredText('tetris')
    expect(guideAndMeasured).not.toMatch(/19 rows|19-row/)
    expect(guideAndMeasured).toContain(`${rows} rows of falling plus the final lock tick`)
    expect(guideAndMeasured).toContain(`(${rows} rows of falling plus the lock tick)`)
    expect(guideAndMeasured).toContain(`(${rows} rows plus the lock tick)`)
    expect(guideAndMeasured).not.toMatch(/a common way to lose/)
  })

  it('plop-landing: 게이지 링은 말랑이 둘레, 별 섬 보너스는 엔진 값, 맞춰야 할 게이지는 섬마다 다르다', () => {
    const ui = src('../../components/games/GamePlopLanding.tsx')
    const text = all('plop-landing')
    codeIs(/const gx = sx\(cur\.cx\)/.test(ui) && /ctx\.arc\(gx, gy, 58/.test(ui), 'plop-landing 게이지 링 위치')
    expect(text).not.toMatch(/ring at the bottom/)
    expect(text).toMatch(/a ring around Mallang fills up/)
    expect(text).toMatch(/landing on a star island/)
    expect(text).toContain(`adds ${STAR_BONUS} bonus points`)
    const engine = src('plop/engine.ts')
    codeIs(/return p \* rangeMax\(wind\)/.test(engine) && /lo \+ rnd\(\) \* \(Math\.max\(dHi, lo\) - lo\)/.test(engine), 'plop-landing 사거리·섬 거리')
    const g = JSON.stringify(plopGuide)
    expect(g).not.toMatch(/same point on the ring/)
    expect(g).toMatch(/the point on the ring that matches the gap/)
    expect(g).toMatch(/let go while the ring is filling on the way up/)
  })

  it('slime-slide: 날마다 같은 6단계, Practice는 오늘 Daily가 연 단계 중 무작위, 3단계는 오를 필요 없음, 실패 문구·스크롤 띠', () => {
    const text = all('slime-slide')
    const g = JSON.stringify(slimeGuide)
    const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 11, 14 + i)).toISOString().slice(0, 10))
    expect(new Set(days.map((d) => planIds(d).join())).size, '날마다 판이 바뀌면 metaDescription을 다시 쓴다').toBe(1)
    expect(text).not.toMatch(/new daily stage every day/i)
    expect(text).toContain(`${['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'][planIds(days[0]).length]} daily stages with ${words[DAILY_ATTEMPTS]} tries each`)
    const game = src('../../components/games/GameSlimeSlide.tsx')
    codeIs(
      /setPracticeIdx\(Math\.floor\(Math\.random\(\) \* open\)\)/.test(game) &&
        /progress\.filter\(\(_, i\) => stageState\(progress, i\) !== 'locked'\)/.test(game) &&
        /hidden=\{fixedStage !== undefined\}/.test(src('../../components/SlimeProto.tsx')),
      'slime-slide Practice 단계 고르기',
    )
    expect(text + g).not.toMatch(/Practice lets you replay|ones you have (already )?unlocked/)
    expect(page('slime-slide').faq.map((f) => f.a).join()).toMatch(/random stage from the ones today’s Daily has opened so far/)
    expect(GAME_INTROS['slime-slide']).toMatch(/random stage from the ones today's Daily has already opened/)
    expect(g).toMatch(/stage 6 once today's Daily has opened them: it deals a random stage/)
    const post = GATE_STAGES[1]
    const hint = STAGE_HINTS[post.id]
    expect(post.spawn.y, '3단계 출발이 기둥 꼭대기보다 위').toBeLessThan(post.terrain[0].a.y)
    expect(hint.every((p, i) => i === 0 || p.y > hint[i - 1].y), '3단계 추천 길이 내내 내리막').toBe(true)
    expect(g).not.toMatch(/curve upward just in front|has to lift Mallang/)
    expect(g).toMatch(/the line does not need to climb/)
    const proto = src('../../components/SlimeProto.tsx')
    codeIs(/tx\.failBubble\[why\]/.test(proto), 'slime-slide 실패 말풍선')
    expect(g).not.toMatch(/usually tells you which of the three/)
    expect(g).toMatch(/a short message names what went wrong/)
    codeIs(/<PlayZone top=\{0\.08\} bottom=\{0\.08\} left=\{0\.05\} right=\{0\.05\}/.test(proto), 'slime-slide 스크롤 띠')
    expect(slimeEN.scrollNote).not.toMatch(/outside the board/)
    expect(slimeEN.scrollNote).toMatch(/edges of the board/)
  })

  it('unblock: 추천 경로 앞 3판·빠진 판·경로 끝·벌 이동 수는 엔진에서 계산, 한 수 비용·엔딩 문구', () => {
    const text = all('unblock')
    const g = JSON.stringify(unblockGuide)
    const warm = RECOMMENDED_PATH.slice(0, 3)
    const rates = warm.map((i) => shakeSolveRate(LEVELS[i]))
    for (const r of rates) expect(r).toBeGreaterThanOrEqual(25)
    expect(text).not.toMatch(/expert that skips the boards random shuffling or greedy play can solve/)
    expect(text).toMatch(/after its first three warm-ups it skips/)
    expect(g).not.toMatch(/Nine of the original levels fell/)
    expect(g).toContain(`the warm-ups ${warm[0] + 1}, ${warm[1] + 1} and ${warm[2] + 1} (${rates[0]}%, ${rates[1]}% and ${rates[2]}%)`)
    const december = Array.from({ length: 8 }, (_, k) => 27 + k) // 28~35번
    const off = december.filter((i) => !RECOMMENDED_PATH.includes(i)).map((i) => i + 1)
    expect(off).toHaveLength(2)
    expect(g).not.toMatch(/each placed on the recommended path/)
    expect(g).toContain(`${words[december.length - off.length]} of them sit on the recommended path`)
    expect(g).toContain(`levels ${off[0]} and ${off[1]} were later taken off it`)
    const lastStand = LEVELS.findIndex((l) => l.name === 'Last Stand')
    expect(isPathEnd(lastStand)).toBe(true)
    expect(g).not.toMatch(/Last Stand, the final level/)
    expect(g).toMatch(/Last Stand, the last stop on the recommended path/)
    const beeMoves = (from: number, to: number) => {
      const n = Array.from({ length: to - from + 1 }, (_, k) => solvePath(LEVELS[from + k - 1])!.filter((st) => st.id === 'X').length)
      return [Math.min(...n), Math.max(...n)]
    }
    const [lo1, hi1] = beeMoves(18, 27)
    const [lo2, hi2] = beeMoves(28, LEVELS.length)
    expect(g).not.toMatch(/From level 18 onward/)
    expect(g).toContain(`From level 18 through level 27 it moved ${words[lo1]} to ${words[hi1]} times`)
    expect(g).toContain(`on the levels added later it moved anywhere from ${words[lo2]} to ${words[hi2]} times`)
    codeIs(/moves: state\.moves \+ 1/.test(src('unblock/engine.ts')), 'unblock 한 수 = 이동 수 +1')
    expect(g).not.toMatch(/costs at least two moves/)
    expect(g).toMatch(/it costs at least one extra move/)
    const ui = src('../../components/games/GameUnblock.tsx')
    codeIs(/const ending = !isDaily && won && isPathEnd\(idx\)/.test(ui), 'unblock 엔딩 조건')
    expect(ui).not.toMatch(/delivered every letter on the path/)
    expect(ui).toMatch(/Bomi reached the end of the garden path!/)
  })

  it('duplex: Echo는 대각선으로 가지 않고, Echo 골 없는 판 수·얼음 판·화살표 문은 레벨 데이터에서 세고, 끝 판·팩 잠금 문구', () => {
    const intro = GAME_INTROS.duplex
    expect(Object.values(DELTAS).every((d) => d.row === 0 || d.col === 0)).toBe(true)
    expect(MIRROR.horizontal.up).toBe('up')
    expect(intro).not.toMatch(/or diagonally/)
    expect(intro).toMatch(/or the same way you do/)
    const noEchoGoal = DUPLEX_LEVELS.filter((l) => !l.grid.join('').includes('H')).length
    expect(intro).not.toMatch(/land both tokens on their goals to clear each of the/)
    expect(intro).toContain(`(${words[noEchoGoal]} levels give only You a goal)`)
    const ice = DUPLEX_LEVELS.map((l, i) => (l.grid.join('').includes('~') ? i : -1)).filter((i) => i >= 0)
    expect(ice, '얼음 판이 바뀌면 소개의 얼음 문장을 다시 쓴다').toEqual([PACKS[1].end])
    expect(DUPLEX_LEVELS.filter((l) => l.grid.some((r) => /[\^v<>]/.test(r))), '화살표 문 판이 생기면 소개에 다시 쓴다').toHaveLength(0)
    expect(intro).not.toMatch(/one-way gates|Some levels add ice/)
    expect(intro).toMatch(/One level, the last in the vertical pack, adds ice/)
    codeIs(/if \(!state\.ice\[cur\.row\]\[cur\.col\]\) break/.test(src('duplex/engine.ts')), 'duplex 얼음 미끄러짐')
    expect(intro).toMatch(/or runs into a wall, in which case it stops on the ice itself/)
    const ui = src('../../components/games/GameDuplex.tsx')
    codeIs(/isLastLevel = !isDaily && s\.levelIndex === levelCount - 1/.test(ui), 'duplex 마지막 판 판정')
    expect(ui).not.toMatch(/All levels cleared!/)
    expect(ui).toMatch(/Final level cleared!/)
    codeIs(/return solved\.has\(PACKS\[packIdx - 1\]\.end\)/.test(ui), 'duplex 팩 잠금 조건')
    expect(ui).not.toContain('`Clear ${PACKS[i - 1]?.name} to unlock`')
    expect(ui).toContain('`Clear the last ${PACKS[i - 1]?.name} level to unlock`')
  })

  it('sliding-puzzle: 위 화살표는 빈칸 아래 타일을 올린다(누른 방향 쪽 타일이 아님)', () => {
    const empty = 5 // 둘째 줄 둘째 칸
    expect(neighborForDirection(empty, 'up')).toBe(empty + 4)
    expect(GAME_INTROS['sliding-puzzle']).not.toMatch(/on the matching side of the gap/)
    expect(GAME_INTROS['sliding-puzzle']).toMatch(/each arrow key moves the adjacent tile that can travel in that direction into the gap/)
  })

  it('gridlock: 신호를 바꾸는 것만으로는 충돌하지 않고, 칸당 틱·호박색·빨강·시간 초과 초는 엔진·틱 간격에서 계산', () => {
    const engine = src('gridlock/engine.ts')
    const ui = src('../../components/games/GameGridlock.tsx')
    const text = all('gridlock')
    codeIs(
      /return \{ \.\.\.state, activeLane: action\.lane, lastEvent: 'switch' \}/.test(engine) && /if \(occupant !== null && occupant\.lane !== lane\)/.test(engine),
      'gridlock 신호 전환·충돌 조건',
    )
    expect(text).not.toMatch(/Switching to a lane while another car is still crossing causes a crash|switching lanes while a car is still crossing/)
    expect(page('gridlock').howToPlay.join()).toMatch(/tries to enter while another car is still crossing/)
    expect(page('gridlock').faq.map((f) => f.a).join()).toMatch(/tries to enter while another car is still crossing/)
    codeIs(/if \(v\.cooldown > 0\)/.test(engine) && /cooldown: v\.speed, waitTicks: 0/.test(engine), 'gridlock 칸당 speed+1틱')
    expect(text).toContain(`from ${words[GRIDLOCK.minSpeed + 1]} to ${words[GRIDLOCK.maxSpeed + 1]} ticks per cell`)
    const tickMs = Number(/const TICK_INTERVAL_MS = (\d+)/.exec(ui)?.[1])
    const red = Math.floor(GRIDLOCK.maxWaitTicks * 0.7)
    const sec = (ticks: number) => Math.round((ticks * tickMs) / 1000)
    // 정지선에 선 뒤 cooldown(speed틱)을 마치고 대기 틱을 센다. 시간 초과 = maxWaitTicks + 1번째 대기 틱
    const timeoutMs = [GRIDLOCK.minSpeed, GRIDLOCK.maxSpeed].map((sp) => (sp + GRIDLOCK.maxWaitTicks + 1) * tickMs)
    const timeout = timeoutMs.map((ms) => Math.floor(ms / 1000))
    const redAt = [GRIDLOCK.minSpeed, GRIDLOCK.maxSpeed].map((sp) => sec(sp + red))
    expect(new Set(timeout).size).toBe(1)
    expect(Math.min(...timeoutMs)).toBeGreaterThan(timeout[0] * 1000)
    expect(new Set(redAt).size).toBe(1)
    expect(text).not.toMatch(/six and a half seconds|4\.7 seconds|most common way runs end/)
    expect(text).toContain(`a little over ${words[timeout[0]]} seconds after it stops there`)
    expect(text).toContain(`roughly ${words[redAt[0]]} seconds after it stopped`)
    expect(text).toContain(`about ${words[sec(GRIDLOCK.maxWaitTicks + 1 - red)]} seconds later`)
    codeIs(/if \(v\.distance === 1 && lane !== activeLane\) return 'waiting'/.test(ui), 'gridlock 호박색 조건')
    expect(text).not.toMatch(/The amber warning appears once/)
    expect(text).toMatch(/turns amber straight away, and the red warning appears once/)
  })

  it('morse-relay: 단어 간격 경계는 엔진 값, 끝난 글자 뒤 간격 실수는 보너스도 잃고, 글자 안 긴 쉼은 목숨, 도전 판 버튼은 Rematch', () => {
    const engine = src('morse-relay/engine.ts')
    const text = all('morse-relay')
    const g = JSON.stringify(morseGuide)
    expect(text).not.toMatch(/long gaps both take roughly three times/)
    expect(text).toContain(`while a word gap must run past ${words[GAP_WORD_BOUNDARY_UNITS]} units`)
    expect(g).not.toMatch(/most common way to wreck a phrase/)
    expect(g).toMatch(/a word gap you key at your normal pace can be read as a mere letter gap/)
    codeIs(/if \(!delimiterOk\) \{\s*wordMistakes \+= 1/.test(engine) && /next\.wordMistakes === 0 \? CLEAN_WORD_BONUS/.test(engine), 'morse-relay 간격 실수 처리')
    expect(text).not.toMatch(/only breaks your combo/)
    expect(text).toMatch(/costs no life, but it breaks your combo and forfeits the clean-word bonus/)
    codeIs(/if \(!symbolsDone\) \{[\s\S]*?lives -= 1/.test(engine), 'morse-relay 글자 안 긴 쉼')
    expect(GAME_INTROS['morse-relay']).not.toMatch(/drift on a gap and you forfeit/)
    expect(GAME_INTROS['morse-relay']).toMatch(/pause so long inside a letter that it ends early, and you lose one of five lives/)
    const ui = src('../../components/games/GameMorseRelay.tsx')
    codeIs(ui.includes('scaleX(${holdRatio})'), 'morse-relay 키 안 채움 막대')
    expect(g).not.toMatch(/hold bar under the key/)
    expect(g).toMatch(/The key itself fills from left to right as a hold bar/)
    codeIs(/\{challenge \? 'Rematch' : 'Try again'\}/.test(ui), 'morse-relay 결과 버튼 이름')
    expect(ui).toMatch(/press Try again \(Rematch in a challenge\)/)
  })

  it('bisect: 끝 신호를 보고 누르면 늦다, 음수 miss 경계·양수 miss 구간은 엔진 상수로 계산, 판은 목숨이 다해야 끝난다', () => {
    const text = all('bisect')
    const g = JSON.stringify(bisectGuide)
    expect(OK_MAX).toBeLessThan(1)
    expect(page('bisect').metaDescription).not.toMatch(/an end signal, then tap/)
    expect(page('bisect').metaDescription).toMatch(/before the end signal arrives/)
    // 고정 지연 D(틱)로 누를 때 음수 miss = D < (1 - OK_MAX)/2·L, 가장 긴 L에서 경계가 가장 늦다
    const negEdgeTicks = ((1 - OK_MAX) / 2) * MAX_INTERVAL
    const posEdgeSec = negEdgeTicks / ((1 + OK_MAX) / 2) / 60
    expect(g).not.toMatch(/positive means late, negative means early/)
    expect(g).toContain(`a negative miss appears only once your delay slips under ${negEdgeTicks / 60} s`)
    expect(g).toContain(`misses late (a positive error) on every interval shorter than about ${posEdgeSec.toFixed(2)} s`)
    codeIs(/const crossedEnd = prevTick < round\.endTick && tick >= round\.endTick/.test(src('bisect/engine.ts')), 'bisect 끝 신호는 탭 전에만')
    expect(measuredText('bisect')).not.toMatch(/hard to read/)
    expect(measuredText('bisect')).toMatch(/No round shows its length before your tap is due/)
    const ui = src('../../components/games/GameBisect.tsx')
    codeIs(/const over = lives <= 0/.test(src('bisect/engine.ts')), 'bisect 끝나는 조건')
    expect(ui).not.toMatch(/Time's up/)
    expect(ui).toMatch(/'Out of lives'/)
    codeIs(/phase === 'live' && \(\s*<span aria-hidden="true" className="[^"]*bg-fg-muted\/20/.test(ui), 'bisect live 단계 점')
    expect(text).not.toMatch(/stays completely blank between flashes/)
    expect(text).toMatch(/the length of the gap is never revealed before you tap/)
  })
})
