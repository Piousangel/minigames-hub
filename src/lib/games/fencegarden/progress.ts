/**
 * 꽃담 정원 12판 진행·최고 기록(공개 #289) — 순수 함수. 저장 IO는 화면(FenceGarden)이 try/catch로 감싼다.
 * 키 = `${storageKey}:set`(storageKey = `best:fence-garden`, 기존 게임 규칙 `${storageKey}:…`). 값 = JSON `GardenProgress`.
 * 판 i(0부터)는 i = 0이거나 앞 판을 한 번이라도 깼으면 열린다. 최고 기록 = 그 판을 끝낸 가장 적은 턴.
 */
import { SET_SIZE } from './generator'

export type GardenProgress = {
  v: 1
  /** 지금 열어 둔 판(0부터). 새로고침하면 여기서 다시 시작한다. */
  cur: number
  /** 판별 최고 기록(가장 적은 턴), 안 깼으면 null. 길이 SET_SIZE. */
  best: (number | null)[]
}

export const progressKey = (storageKey: string) => `${storageKey}:set`

export function emptyProgress(): GardenProgress {
  return { v: 1, cur: 0, best: Array<number | null>(SET_SIZE).fill(null) }
}

export function isOpen(p: GardenProgress, i: number): boolean {
  return i >= 0 && i < SET_SIZE && (i === 0 || p.best[i - 1] !== null)
}

/** 열린 판 가운데 마지막(아직 안 깬 첫 판, 다 깼으면 마지막 판). */
export function frontier(p: GardenProgress): number {
  let i = 0
  while (i < SET_SIZE - 1 && isOpen(p, i + 1)) i++
  return i
}

export function openGarden(p: GardenProgress, i: number): GardenProgress {
  return isOpen(p, i) ? { ...p, cur: i } : p
}

export function clearGarden(p: GardenProgress, i: number, turns: number): { next: GardenProgress; newBest: boolean; prevBest: number | null } {
  const prevBest = p.best[i] ?? null
  const newBest = prevBest === null || turns < prevBest
  const best = [...p.best]
  if (newBest) best[i] = turns
  return { next: { ...p, best }, newBest, prevBest }
}

export function serializeProgress(p: GardenProgress): string {
  return JSON.stringify(p)
}

const okTurns = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x > 0 && x < 100

/** 저장 값 → 진행. 손상·다른 버전이면 빈 진행, 이상한 칸은 null, 잠긴 판을 가리키는 cur은 열린 마지막 판으로. */
export function parseProgress(raw: string | null): GardenProgress {
  if (!raw) return emptyProgress()
  let o: unknown
  try {
    o = JSON.parse(raw)
  } catch {
    return emptyProgress()
  }
  if (!o || typeof o !== 'object' || (o as { v?: unknown }).v !== 1 || !Array.isArray((o as { best?: unknown }).best)) return emptyProgress()
  const src = (o as { best: unknown[] }).best
  const best = Array.from({ length: SET_SIZE }, (_, i) => (okTurns(src[i]) ? src[i] : null))
  const p: GardenProgress = { v: 1, cur: 0, best }
  const cur = (o as { cur?: unknown }).cur
  const want = typeof cur === 'number' && Number.isInteger(cur) ? Math.max(0, cur) : 0
  return { ...p, cur: isOpen(p, want) ? want : frontier(p) }
}
