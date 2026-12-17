/**
 * 정원 테트리스(#339) 순수 함수 — 이어 지우기 음, 결과 꽃밭, 다음 목표, 조각 7종 = 꽃 7종.
 * 점수·속도·판·저장은 건드리지 않는다(엔진 그대로, 새 저장 키 0).
 * 음계는 2048 정원·기억·타자와 같다(장조 5음, 한 옥타브 상한) — chainPitch를 그대로 쓴다.
 */
import { MAX_CHAIN_STEP, chainPitch, nextChain } from '@/lib/games/g2048/garden'

export const MAX_BLOOM_STEP = MAX_CHAIN_STEP

/** 이어 지우기 사슬: 고정할 때 줄을 지우면 지운 줄 수만큼 더하고(한 번에 2줄이면 2), 줄 없이 고정하면 끊긴다(0). */
export function nextBloom(prev: number, cleared: number): number {
  return nextChain(prev, cleared)
}

/** 줄 지우기 음 높이 배율: 사슬 1은 원래 음(1), 2부터 한 단계씩, 상한에서 멈춘다(2 = 한 옥타브). */
export function bloomPitch(chain: number): number {
  return chainPitch(chain)
}

/** 결과 꽃밭에 그리는 꽃 상한 — 결과 시트가 판 아래로 길게 밀리지 않게. 넘으면 '+N'. */
export const HARVEST_CAP = 20

export function harvest(lines: number): { shown: number; extra: number } {
  const n = Math.max(0, Math.floor(lines))
  return { shown: Math.min(n, HARVEST_CAP), extra: Math.max(0, n - HARVEST_CAP) }
}

/** 줄 10개마다 레벨 1 — 엔진 levelForLines와 같은 규칙(읽기 전용 표시). */
const LINES_PER_LEVEL = 10

/**
 * 결과 '다음 목표' 한 줄: 기록을 못 넘었으면 남은 점수, 넘었거나 같으면 다음 레벨까지 남은 줄.
 * (점수만 같은 0점 판은 기록 경신이 아니므로 다음 레벨 목표를 보여 준다 — 'N more to beat'가 0이 되지 않게.)
 */
export function nextGoal({ score, best, lines, newBest }: { score: number; best: number; lines: number; newBest: boolean }): string {
  if (!newBest && best > score) return `${best - score} more to beat your best`
  const level = 1 + Math.floor(lines / LINES_PER_LEVEL)
  const need = LINES_PER_LEVEL - (lines % LINES_PER_LEVEL)
  return `Next goal: Level ${level + 1} · ${need} more ${need === 1 ? 'line' : 'lines'}`
}

/** 조각 id(1..7) → 꽃 이름(접근성 라벨·테스트용). 그림 무늬는 globals.css `.tetris-p1`~`.tetris-p7`. */
export const PIECE_FLOWER: Record<number, string> = {
  1: 'bluebell', // I
  2: 'sunflower', // O
  3: 'lavender', // T
  4: 'clover', // S
  5: 'poppy', // Z
  6: 'cherry-blossom', // J (#358: 파랑 둘이 헷갈려 블루베리 → 분홍 벚꽃)
  7: 'marigold', // L
}

/**
 * 줄 지우기 꽃 피움(#358)이 필 자리: 고정 직전 판(prevBoard)에 방금 고정된 칸을 얹었을 때 꽉 찬 행(고정 전 좌표, 위→아래).
 * 엔진은 지운 행 번호를 주지 않으므로 화면에서만 다시 센다(엔진·점수 불변). 직전 판이 어긋나 개수가 안 맞으면
 * 고정된 칸 중 아래쪽 행부터 cleared개로 대신한다(연출 위치만 조금 다를 뿐 판·점수와 무관).
 */
export function clearedRows(
  prevBoard: readonly (readonly number[])[] | null,
  locked: ReadonlyArray<{ r: number; c: number }>,
  cleared: number,
): number[] {
  if (cleared <= 0 || locked.length === 0) return []
  const rows = [...new Set(locked.map((p) => p.r))].sort((a, b) => a - b)
  if (prevBoard) {
    const full = rows.filter((r) => {
      const row = prevBoard[r]
      if (!row) return false
      return row.every((v, c) => v !== 0 || locked.some((p) => p.r === r && p.c === c))
    })
    if (full.length === cleared) return full
  }
  return rows.slice(-cleared)
}

/**
 * 흙 칸 결(#358): 칸 번호로 정하는 결정적 무늬 — 바둑판 2톤 + 흙 점·풀 한 줌·조약돌·새싹 자국.
 * 무늬는 대략 8칸에 1칸만(혹평 1차: 바닥이 조각보다 바쁘다).
 */
const SOIL_PATTERN = ['a', '', '', '', 'b', '', '', '', 'c', '', '', '', 'a', '', '', '', 'd', '', '', '', '', '', '', ''] as const
export function soilClass(index: number, width: number): string {
  const r = Math.floor(index / width)
  const c = index % width
  const tone = (r + c) % 2 === 0 ? 'tetris-hole' : 'tetris-hole tetris-hole-alt'
  const k = SOIL_PATTERN[(r * 7 + c * 3 + ((r * c) % 4)) % SOIL_PATTERN.length]
  return k ? `${tone} tetris-soil-${k}` : tone
}

/**
 * 같은 조각 이음(#358): 칸마다 오른쪽·아래 이웃이 같은 무리면 그 변을 잇는다(안쪽 잉크 선을 지워 조각이 한 덩어리로 읽히게).
 * groups[i] = 무리 키(고정된 칸은 꽃 id, 떨어지는 조각은 'a'+id, 빈 칸·고스트는 null). 반환 = 칸마다 이음 클래스.
 * 고정된 판에는 조각 경계가 남지 않으므로 같은 꽃끼리 맞닿으면 한 화단처럼 잇는다(판·점수와 무관한 그림).
 */
export function joinClasses(groups: ReadonlyArray<string | null>, width: number): string[] {
  return groups.map((g, i) => {
    if (g === null) return ''
    const c = i % width
    const out: string[] = []
    if (c < width - 1 && groups[i + 1] === g) out.push('tetris-jr')
    if (c > 0 && groups[i - 1] === g) out.push('tetris-jl')
    if (groups[i + width] === g) out.push('tetris-jb')
    if (i - width >= 0 && groups[i - width] === g) out.push('tetris-jt')
    // 2×2로 모인 가운데(오른쪽·아래·오른아래가 다 같은 무리) — 가운데 십자 틈을 메운다
    if (c < width - 1 && groups[i + 1] === g && groups[i + width] === g && groups[i + width + 1] === g) out.push('tetris-jc')
    return out.join(' ')
  })
}
