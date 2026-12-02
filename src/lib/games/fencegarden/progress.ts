/**
 * 꽃담 정원 12판 진행·최고 기록(공개 #289) — 순수 함수. 저장 IO는 화면(FenceGarden)이 try/catch로 감싼다.
 * 키 = `${storageKey}:set`(storageKey = `best:fence-garden`, 기존 게임 규칙 `${storageKey}:…`). 값 = JSON `GardenProgress`.
 * 판 i(0부터)는 i = 0이거나 앞 판을 한 번이라도 깼으면 열린다. 최고 기록 = 그 판을 끝낸 가장 적은 턴.
 *
 * v1은 판 번호(index)로 기록을 묶는다 = 세트 시드 [141, 88, 55, 66, 122, 145, 152, 91, 164, 155, 52, 144] 순서를 전제한다.
 * **세트 구성·순서를 바꾸면 v를 올리고 v1 옛 값을 새 자리로 옮기는 parse + 이관 테스트를 함께 쓴다**(#295 리뷰 ②).
 * progress.test의 시드 스냅숏이 세트가 바뀐 것을 잡는다.
 */
import { GARDEN_SET } from './garden'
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

/** i번 판에서 나올 수 있는 턴 = 최소 ≤ t ≤ 턴 한도(최소 + 2, gardenPuzzleAt). 그 밖은 손으로 바꾼 값이라 버린다(#295 리뷰 ②). */
const okTurns = (i: number, x: unknown): x is number => {
  const min = GARDEN_SET[i].min
  return typeof x === 'number' && Number.isInteger(x) && x >= min && x <= min + 2
}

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
  const best = Array.from({ length: SET_SIZE }, (_, i) => (okTurns(i, src[i]) ? src[i] : null))
  const p: GardenProgress = { v: 1, cur: 0, best }
  const cur = (o as { cur?: unknown }).cur
  const want = typeof cur === 'number' && Number.isInteger(cur) ? Math.max(0, cur) : 0
  return { ...p, cur: isOpen(p, want) ? want : frontier(p) }
}
