/**
 * 로컬 저장소 ↔ 동기화 스냅샷(#418). 읽기: 화이트리스트 + never 제외 + 미래 날짜 제외 + 64KB 맞추기.
 * 쓰기: 병합 결과에서 바뀐 키만 쓰고, 쓰기 전에 병합 전 로컬을 `sync:backup` 1회분으로 남긴다(되돌리기).
 * 저장 키 신설(high-risk): `sync:backup`(병합 직전 로컬 사본), `sync:last`(마지막 동기화 시각·버전), `sync:paused`(되돌린 뒤 동기화 멈춤),
 * `account:nudge-hide`(결과 시트 링크 30일 숨김), `sync:account`(이 기기 기록을 마지막으로 합친 계정의 표지 — 해시 앞 16자, #431-M5).
 */
import { addDaysUTC, hasFutureDate, isSyncKey, SYNC_MAX_BYTES, SYNC_VERSION, type SyncSnapshot } from './syncSchema'
import { ruleFor } from './mergeRules'
import { mergeItems, type Items } from './merge'

export const BACKUP_KEY = 'sync:backup'
export const LAST_SYNC_KEY = 'sync:last'
/** 되돌린 뒤 '동기화 멈춤'(서버본이 되돌린 값을 다시 덮지 않게, #430 리뷰 ①-B3). 'Upload this device'나 'Resume'으로 푼다. */
export const PAUSED_KEY = 'sync:paused'
/** 이 기기 기록을 마지막으로 합친 계정의 표지(#431-M5). Google sub를 그대로 두지 않고 해시 앞 16자만. */
export const ACCOUNT_KEY = 'sync:account'
/** 이 시간 안의 병합들은 사본 하나로 묶는다 — 되돌리기는 그 창의 첫 병합 직전으로 간다(409 재시도·페이지 진입 동기화가 사본을 덮지 않게). */
export const BACKUP_WINDOW_MS = 24 * 3600_000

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

/** 키 안의 날짜(날짜 키만). */
const keyDate = (k: string) => /:(\d{4}-\d{2}-\d{2})(:|$)/.exec(k)?.[1]

/**
 * 64KB를 넘으면 날짜가 박힌 오래된 키(quest·garden:done·duplex 하루 기록)부터 뺀다 — 로컬에서는 지우지 않는다.
 * 그래도 넘으면 그대로 돌려주고 서버가 413으로 거절한다(화면은 'too-large' 문구, #430 리뷰 ①-M2).
 */
export function fitToLimit(items: Items): Items {
  if (snapshotBytes(items) <= SYNC_MAX_BYTES) return items
  const out = { ...items }
  const dated = Object.keys(out)
    .filter((k) => keyDate(k) && k !== 'site:streak')
    .sort((a, b) => (keyDate(a)! < keyDate(b)! ? -1 : keyDate(a)! > keyDate(b)! ? 1 : a < b ? -1 : 1))
  for (const k of dated) {
    delete out[k]
    if (snapshotBytes(out) <= SYNC_MAX_BYTES) break
  }
  return out
}

export function toSnapshot(items: Items): SyncSnapshot {
  return { v: SYNC_VERSION, items: fitToLimit(items) }
}

interface Backup {
  at: number
  previous: Items
  added: string[]
  /** 병합이 마지막으로 쓴 값(#431-④). Undo 때 지금 값이 이것과 다르면 병합 뒤 이 기기에서 바뀐 것이다. 옛 사본엔 없다. */
  wrote?: Items
}

function readBackup(store: Store): Backup | null {
  try {
    const b = JSON.parse(store.getItem(BACKUP_KEY) ?? 'null') as Backup | null
    return b && typeof b.at === 'number' && b.previous && Array.isArray(b.added) ? b : null
  } catch {
    return null
  }
}

/**
 * 병합 결과를 로컬에 적용. 바뀐 키 수를 돌려준다. 바뀌는 게 있으면 먼저 병합 전 사본을 남긴다.
 * 사본은 BACKUP_WINDOW_MS 안에서 하나로 묶는다: 이미 사본에 있는 키는 처음 값을 지키고 새 키만 더한다(첫 병합 직전으로 되돌리기).
 * wrote에는 병합이 쓴 마지막 값을 남긴다(Undo가 병합 뒤 새 기록을 알아보게).
 */
export function applyMerged(store: Store, before: Items, merged: Items, nowMs: number): number {
  const changed = Object.keys(merged).filter((k) => merged[k] !== before[k])
  if (!changed.length) return 0
  const prev = readBackup(store)
  const keep = prev && nowMs - prev.at < BACKUP_WINDOW_MS && nowMs >= prev.at ? prev : null
  const previous: Items = { ...(keep?.previous ?? {}) }
  const added = new Set(keep?.added ?? [])
  const wrote: Items = { ...(keep?.wrote ?? {}) }
  const today = new Date(nowMs).toISOString().slice(0, 10)
  for (const k of changed) {
    const prevWrote = keep?.wrote?.[k]
    if (prevWrote !== undefined && k in before && before[k] !== prevWrote) {
      // 창 안 앞선 병합 뒤 이 기기에서 바뀐 키(새 기록) — Undo 기준값을 그 값까지 올린다(#436 리뷰 ①-M2)
      if (added.has(k)) {
        added.delete(k)
        previous[k] = before[k]
      } else if (k in previous) previous[k] = mergeItems({ [k]: previous[k] }, { [k]: before[k] }, today)[k] ?? before[k]
    }
    wrote[k] = merged[k]
    if (k in previous || added.has(k)) continue // 창 안의 앞선 병합이 이미 처음 값을 기록함
    if (k in before) previous[k] = before[k]
    else added.add(k)
  }
  store.setItem(BACKUP_KEY, JSON.stringify({ at: keep?.at ?? nowMs, previous, added: [...added], wrote }))
  for (const k of changed) store.setItem(k, merged[k])
  return changed.length
}

/** 계정 확인 대기로 멈춘 상태(#431-M5)의 PAUSED_KEY 값 접두사. 값 = 'account:<새 계정 표지>'. */
export const ACCOUNT_HOLD_PREFIX = 'account:'

export interface UndoResult {
  /** 병합 전으로 되돌린 키 수 */
  restored: number
  /** 병합 뒤 이 기기에서 바뀌어 지금 값을 지킨 키 수 */
  kept: number
}

/**
 * 마지막 병합 되돌리기(#431-④). 병합이 쓴 값 그대로인 키만 병합 전으로 되돌린다(추가된 키는 지움).
 * 병합 뒤 이 기기에서 바뀐 키(새 기록을 세움)는 '지금 값 vs 병합 전 값'을 규칙표로 다시 합쳐 지킨다 — 병합이 넣은 서버 값만 빠지고
 * 이후 개선은 남는다. 단 누적 카운터(stats)처럼 병합값 위에 쌓인 키는 서버 몫을 떼어 낼 수 없어 지금 값을 지킨다.
 * wrote가 없는 옛 사본은 예전처럼 전부 되돌린다.
 */
export function undoMerge(store: Store, today: string): UndoResult {
  const b = readBackup(store)
  if (!b) {
    store.removeItem(BACKUP_KEY)
    return { restored: 0, kept: 0 }
  }
  const touched = (k: string) => b.wrote !== undefined && k in b.wrote && store.getItem(k) !== b.wrote[k]
  let restored = 0
  let kept = 0
  for (const [k, v] of Object.entries(b.previous)) {
    const cur = store.getItem(k)
    if (touched(k) && cur != null) {
      const m = mergeItems({ [k]: cur }, { [k]: v }, today)[k]
      if (m !== undefined && m !== cur) store.setItem(k, m)
      kept++
      continue
    }
    store.setItem(k, v)
    restored++
  }
  for (const k of b.added) {
    if (touched(k)) {
      kept++
      continue
    }
    store.removeItem(k)
    restored++
  }
  store.removeItem(BACKUP_KEY)
  // 서버에는 병합본이 있으므로 다음 동기화가 되돌린 값을 다시 덮지 않게 멈춘다(계정 확인 대기 중이면 그 표지를 지킨다)
  if (restored && !(store.getItem(PAUSED_KEY) ?? '').startsWith(ACCOUNT_HOLD_PREFIX)) store.setItem(PAUSED_KEY, String(Date.now()))
  return { restored, kept }
}

/** 마지막 병합 되돌리기. 되돌리거나 지킨 키 수(사본이 없으면 0). */
export function undoLastMerge(store: Store, today: string = new Date().toISOString().slice(0, 10)): number {
  const r = undoMerge(store, today)
  return r.restored + r.kept
}
