'use client'

/**
 * 로그인한 사람의 기록을 다른 페이지에서도 가끔(30분에 한 번) 백업한다(#418). 렌더 0.
 * 비로그인(= JS가 읽는 __Host-csrf 쿠키 없음)이면 아무 요청도 하지 않는다 — 비로그인 경험은 그대로.
 * layout이 AUTH_ENABLED일 때만 붙인다(꺼진 빌드에는 이 모듈이 없다).
 */
import { useEffect } from 'react'
import { csrfCookie, syncNow } from '@/lib/auth/syncClient'
import { LAST_SYNC_KEY } from '@/lib/auth/snapshot'

export const AUTO_SYNC_EVERY_MS = 30 * 60_000

/** 세션이 무효(401)면 하루 쉰다 — 쿠키만 남은 브라우저가 페이지마다 요청하지 않게(#430 리뷰 ②-L-2). */
export const AUTO_SYNC_UNAUTHORIZED_BACKOFF_MS = 24 * 3600_000

/** 마지막 성공(at) 또는 마지막 시도(tried, 실패 포함) 뒤 30분, 401 뒤에는 until까지 쉰다. */
export function shouldAutoSync(lastRaw: string | null, now: number): boolean {
  try {
    const o = (JSON.parse(lastRaw ?? 'null') as { at?: number; tried?: number; until?: number } | null) ?? {}
    if (typeof o.until === 'number' && now < o.until && o.until - now <= AUTO_SYNC_UNAUTHORIZED_BACKOFF_MS) return false
    const latest = Math.max(Number(o.at) || 0, Number(o.tried) || 0)
    return latest === 0 || now - latest >= AUTO_SYNC_EVERY_MS || latest > now
  } catch {
    return true
  }
}

function noteAttempt(lastRaw: string | null, now: number, unauthorized: boolean): void {
  try {
    const o = (JSON.parse(lastRaw ?? 'null') as Record<string, unknown> | null) ?? {}
    localStorage.setItem(LAST_SYNC_KEY, JSON.stringify({ ...o, tried: now, ...(unauthorized ? { until: now + AUTO_SYNC_UNAUTHORIZED_BACKOFF_MS } : {}) }))
  } catch {
    // 저장 불가 무시
  }
}

export function AccountAutoSync() {
  useEffect(() => {
    const csrf = csrfCookie()
    if (!csrf) return
    let last: string | null = null
    try {
      last = localStorage.getItem(LAST_SYNC_KEY)
    } catch {
      return
    }
    if (!shouldAutoSync(last, Date.now())) return
    // 첫 화면을 막지 않게 한가할 때. 업로드만(로컬 쓰기 0 — 열린 게임의 best를 아래에서 덮지 않게).
    const t = window.setTimeout(() => {
      void syncNow(csrf, localStorage, Date.now, { applyLocal: false })
        .then((r) => {
          if (!r.ok) noteAttempt(localStorage.getItem(LAST_SYNC_KEY), Date.now(), r.error === '401')
        })
        .catch(() => noteAttempt(localStorage.getItem(LAST_SYNC_KEY), Date.now(), false))
    }, 3000)
    return () => window.clearTimeout(t)
  }, [])
  return null
}
