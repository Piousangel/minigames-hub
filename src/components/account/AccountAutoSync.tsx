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

export function shouldAutoSync(lastRaw: string | null, now: number): boolean {
  try {
    const at = Number((JSON.parse(lastRaw ?? 'null') as { at?: number } | null)?.at)
    return !Number.isFinite(at) || now - at >= AUTO_SYNC_EVERY_MS || at > now
  } catch {
    return true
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
    // 첫 화면을 막지 않게 한가할 때
    const t = window.setTimeout(() => void syncNow(csrf).catch(() => undefined), 3000)
    return () => window.clearTimeout(t)
  }, [])
  return null
}
