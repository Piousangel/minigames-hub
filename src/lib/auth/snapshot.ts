/**
 * 로컬 저장소 ↔ 동기화 스냅샷(#418). 읽기: 화이트리스트 + never 제외 + 미래 날짜 제외 + 64KB 맞추기.
 * 쓰기: 병합 결과에서 바뀐 키만 쓰고, 쓰기 전에 병합 전 로컬을 `sync:backup` 1회분으로 남긴다(되돌리기).
 * 저장 키 신설(high-risk): `sync:backup`(병합 직전 로컬 사본), `sync:last`(마지막 동기화 시각·버전), `account:nudge-hide`(결과 시트 링크 30일 숨김).
 */
import { addDaysUTC, hasFutureDate, isSyncKey, SYNC_MAX_BYTES, SYNC_VERSION, type SyncSnapshot } from './syncSchema'
import { ruleFor } from './mergeRules'
import type { Items } from './merge'

export const BACKUP_KEY = 'sync:backup'
export const LAST_SYNC_KEY = 'sync:last'

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

export function syncableKey(k: string): boolean {
  return isSyncKey(k) && ruleFor(k) !== 'never'
}

export function readLocal(store: Store, today: string): Items {
  const limit = addDaysUTC(today, 1)
  const out: Items = {}
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i)
    if (!k || !syncableKey(k)) continue
    const v = store.getItem(k)
    if (v == null || hasFutureDate(k, v, limit)) continue
    out[k] = v
  }
  return out
}

export function snapshotBytes(items: Items): number {
  return new TextEncoder().encode(JSON.stringify({ v: SYNC_VERSION, items })).length
}

/** 64KB를 넘으면 오래된 quest 날짜부터 뺀다(과거 quest는 연속 재생에만 쓰이고, 로컬에서는 지우지 않는다). */
export function fitToLimit(items: Items): Items {
  if (snapshotBytes(items) <= SYNC_MAX_BYTES) return items
  const out = { ...items }
  const quests = Object.keys(out).filter((k) => k.startsWith('quest:')).sort()
  for (const k of quests) {
    delete out[k]
    if (snapshotBytes(out) <= SYNC_MAX_BYTES) break
  }
  return out
}

export function toSnapshot(items: Items): SyncSnapshot {
  return { v: SYNC_VERSION, items: fitToLimit(items) }
}

/** 병합 결과를 로컬에 적용. 바뀐 키 수를 돌려준다. 바뀌는 게 있으면 먼저 병합 전 사본을 남긴다. */
export function applyMerged(store: Store, before: Items, merged: Items, nowMs: number): number {
  const changed = Object.keys(merged).filter((k) => merged[k] !== before[k])
  if (!changed.length) return 0
  const added = changed.filter((k) => !(k in before))
  const previous: Items = {}
  for (const k of changed) if (k in before) previous[k] = before[k]
  store.setItem(BACKUP_KEY, JSON.stringify({ at: nowMs, previous, added }))
  for (const k of changed) store.setItem(k, merged[k])
  return changed.length
}

/** 마지막 병합 되돌리기. 되돌린 키 수(사본이 없으면 0). */
export function undoLastMerge(store: Store): number {
  let b: { previous?: Items; added?: string[] }
  try {
    b = JSON.parse(store.getItem(BACKUP_KEY) ?? 'null') ?? {}
  } catch {
    return 0
  }
  let n = 0
  for (const [k, v] of Object.entries(b.previous ?? {})) {
    store.setItem(k, v)
    n++
  }
  for (const k of b.added ?? []) {
    store.removeItem(k)
    n++
  }
  store.removeItem(BACKUP_KEY)
  return n
}
