'use client'

/**
 * /account로 가는 텍스트 링크(#418, 기획 7장). 버튼·G 로고·모달 없음. 부르는 쪽이 `AUTH_ENABLED &&`로 감싼다 —
 * 꺼진 빌드에서는 이 모듈 자체가 번들에서 빠진다(scripts/checks/auth-off.mjs가 out/에 '/account'가 없는지 본다).
 * 허용 위치: 푸터(chromeLinks) · GameStats 아래 · DailyDock 연속 ≥3 · 결과 시트 맨 아래 연속 ≥3(닫으면 30일 숨김).
 * 금지 위치(테스트로 검사): 판·캔버스·GameOverlay·OverlayScoreSubmit·헤더·홈 히어로.
 */
import Link from 'next/link'
import { useEffect, useState } from 'react'

export const NUDGE_HIDE_KEY = 'account:nudge-hide'
export const NUDGE_HIDE_MS = 30 * 86_400_000
export const KEEP_RECORDS_TEXT = 'Keep your scores and streak on any device'

const linkCls = 'inline-flex min-h-11 items-center underline decoration-dotted underline-offset-4'

export function AccountTextLink({ text = KEEP_RECORDS_TEXT, className = '' }: { text?: string; className?: string }) {
  return (
    <Link href="/account" data-testid="account-link" className={`${linkCls} ${className}`}>
      {text} →
    </Link>
  )
}

export function nudgeHidden(raw: string | null, now: number): boolean {
  const at = Number(raw)
  return Number.isFinite(at) && at > 0 && now - at < NUDGE_HIDE_MS && at <= now
}

/** 결과 시트 맨 아래 보조 링크. 연속 ≥3일 때만, 닫으면 30일 숨김(localStorage — 쿠키 아님). */
export function AccountNudge({ streak }: { streak: number }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (streak < 3) return
    try {
      setShow(!nudgeHidden(localStorage.getItem(NUDGE_HIDE_KEY), Date.now()))
    } catch {
      setShow(true)
    }
  }, [streak])
  if (!show) return null
  const hide = () => {
    try {
      localStorage.setItem(NUDGE_HIDE_KEY, String(Date.now()))
    } catch {
      // 저장 불가면 이번 화면만 숨김
    }
    setShow(false)
  }
  return (
    <p className="mt-1 flex items-center justify-center gap-2 text-[13px] text-garden-ink-soft" data-testid="account-nudge">
      <AccountTextLink />
      <button type="button" onClick={hide} className="min-h-11 px-2 text-[13px]" aria-label="Not now — hide for 30 days">
        Not now
      </button>
    </p>
  )
}
