'use client'

/**
 * /account 본체(#418). 이 사이트에서 Google 로그인 스크립트(GIS)를 불러오는 유일한 곳이다.
 * - 버튼만(공식 renderButton, popup·FedCM). One Tap·prompt()·auto_select 없음 — 자동으로 뜨는 것은 0.
 * - 인앱 브라우저(카톡·인스타 등)는 Google이 막으므로 버튼 대신 '브라우저로 열기' 안내 + 링크 복사.
 * - 로그인하면 바로 동기화(병합 규칙 src/lib/auth/merge.ts). 로그아웃·삭제는 이 기기 기록을 건드리지 않는다.
 * - 이 기기 기록을 마지막으로 합친 계정과 다른 계정으로 로그인하면 합치기 전에 묻는다(#431-M5). 답하기 전엔 동기화 0.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { detectInAppBrowser } from '@/lib/inAppBrowser'
import { BACKUP_KEY, undoMerge } from '@/lib/auth/snapshot'
import {
  EXPORT_URL,
  accountHold,
  accountTag,
  clearAccountHold,
  confirmAccountMerge,
  holdForAccount,
  markAccount,
  needsAccountConfirm,
  deleteAccount,
  getMe,
  getNonce,
  isPaused,
  overwriteServer,
  resumeSync,
  signIn,
  signOut,
  syncNow,
  type Me,
  type SyncResult,
} from '@/lib/auth/syncClient'

export const GIS_SRC = 'https://accounts.google.com/gsi/client'
const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''

interface GoogleId {
  initialize(o: Record<string, unknown>): void
  renderButton(el: HTMLElement, o: Record<string, unknown>): void
  disableAutoSelect(): void
}
declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } }
  }
}

function loadGis(): Promise<GoogleId> {
  return new Promise((resolve, reject) => {
    const ready = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('gis')))
    if (window.google?.accounts?.id) return ready()
    const s = document.createElement('script')
    s.src = GIS_SRC
    s.async = true
    s.onload = ready
    s.onerror = () => reject(new Error('gis'))
    document.head.appendChild(s)
  })
}

type View = 'loading' | 'inapp' | 'signedOut' | 'signedIn'

/** 동기화 결과 문구(#430 리뷰 ①-M6: 병합은 됐는데 저장이 실패한 경우를 '변화 없음'이라고 하지 않는다). */
export function syncMessage(r: SyncResult): string {
  if (r.ok) {
    return r.changed > 0
      ? `Records merged — we kept your best result for each game (${r.changed} updated on this device).`
      : 'Your records are backed up and up to date.'
  }
  if (r.error === 'paused') return 'Syncing is paused because you undid a merge. Choose below how to continue.'
  if (r.error === 'too-large') return "Your records are too large to back up right now. They're still safe on this device."
  return r.changed > 0
    ? `We updated ${r.changed} record${r.changed === 1 ? '' : 's'} on this device, but the backup didn't save. We'll try again next time — you can also press Sync now.`
    : 'Sync failed. Your records on this device are unchanged — try again in a moment.'
}

/** Undo 결과 문구(#431-④): 병합 뒤 새로 세운 기록은 지켰다고 알린다. */
export function undoMessage(restored: number, kept: number): string {
  if (!restored && !kept) return 'Nothing to undo.'
  const keptNote = kept ? ` ${kept} record${kept === 1 ? '' : 's'} you set after the merge ${kept === 1 ? 'was' : 'were'} kept.` : ''
  if (!restored) return `Nothing to undo — every merged record has changed since.${keptNote}`
  return `Restored this device to how it was before the last merge.${keptNote} Syncing is paused so the backup does not merge it back.`
}

export function AccountPanel() {
  const [view, setView] = useState<View>('loading')
  const [me, setMe] = useState<Me>({ signedIn: false })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(0)
  const [hasBackup, setHasBackup] = useState(false)
  const [paused, setPaused] = useState(false)
  const [hold, setHold] = useState(false)
  // 이 페이지에서 로그인한 계정의 표지(새로고침하면 없음 — 그때 보류 표지 = 지금 계정: 보류는 로그아웃·삭제·다른 로그인에서 풀린다)
  const [sessionTag, setSessionTag] = useState<string | null>(null)
  const btn = useRef<HTMLDivElement>(null)
  const holdFirst = useRef<HTMLButtonElement>(null)

  const refresh = useCallback(async () => {
    const m = await getMe().catch(() => ({ signedIn: false }) as Me)
    setMe(m)
    try {
      setHasBackup(!!localStorage.getItem(BACKUP_KEY))
    } catch {
      setHasBackup(false)
    }
    setPaused(isPaused())
    setHold(!!accountHold())
    return m
  }, [])

  const runSync = useCallback(async (csrf: string) => {
    setBusy(true)
    const r: SyncResult = await syncNow(csrf).catch(() => ({ ok: false, changed: 0, version: 0, error: 'network' }))
    setBusy(false)
    setMsg(syncMessage(r))
    await refresh()
  }, [refresh])

  useEffect(() => {
    if (detectInAppBrowser(navigator.userAgent)) {
      setView('inapp')
      return
    }
    void refresh().then((m) => {
      setView(m.signedIn ? 'signedIn' : 'signedOut')
      if (m.signedIn && !accountHold()) void runSync(m.csrf) // 계정 확인 대기 중이면 묻는 상자만(#431-M5)
    })
  }, [refresh, runSync])

  // 비로그인 화면에서만 GIS를 불러 버튼을 그린다(사용자가 누를 때만 팝업).
  useEffect(() => {
    if (view !== 'signedOut' || !btn.current || !CLIENT_ID) return
    let cancelled = false
    void (async () => {
      try {
        const [gis, nonce] = await Promise.all([loadGis(), getNonce()])
        if (cancelled || !btn.current) return
        gis.initialize({
          client_id: CLIENT_ID,
          nonce,
          ux_mode: 'popup',
          use_fedcm_for_button: true,
          auto_select: false,
          cancel_on_tap_outside: true,
          callback: async (r: { credential?: string }) => {
            if (!r.credential) return
            setBusy(true)
            const tag = await accountTag(r.credential)
            const res = await signIn(r.credential).catch(() => null)
            setBusy(false)
            if (res?.status === 200 && res.body.csrf) {
              setView('signedIn')
              setSessionTag(tag)
              if (tag && needsAccountConfirm(localStorage, tag)) {
                // 다른 계정의 기록 — 묻기 전엔 합치지도 올리지도 않는다
                holdForAccount(localStorage, tag)
                await refresh()
                return
              }
              // 묻지 않는 로그인: 앞서 다른 계정이 남긴 보류는 지금 계정 것이 아니다(#436 리뷰 ①-M1)
              clearAccountHold()
              if (tag) markAccount(localStorage, tag)
              await runSync(res.body.csrf)
            } else {
              setMsg(res?.status === 429 ? 'Too many attempts — wait a few seconds and try again.' : 'Sign-in failed. Please try again.')
            }
          },
        })
        gis.renderButton(btn.current, { type: 'standard', theme: 'outline', shape: 'pill', text: 'signin_with', size: 'large', logo_alignment: 'left' })
      } catch {
        if (!cancelled) setMsg('Google sign-in could not load. Check your connection or content blocker and reload the page.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [view, runSync, refresh])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href)
      setMsg('Link copied — paste it into Safari or Chrome.')
    } catch {
      setMsg(location.href)
    }
  }

  const doSignOut = async () => {
    if (!me.signedIn) return
    const r = await signOut(me.csrf).catch(() => null)
    if (r?.status !== 200) {
      setMsg("Couldn't sign out — check your connection and try again. Your records on this device are unchanged.")
      return
    }
    window.google?.accounts?.id?.disableAutoSelect()
    clearAccountHold() // 보류는 로그인한 계정에만 유효(#436 리뷰 ①-M1)
    setSessionTag(null)
    setMsg('Signed out. Your records stay on this device.')
    setView('signedOut')
    await refresh()
  }

  const doDelete = async () => {
    if (!me.signedIn) return
    if (confirmDelete < 1) return setConfirmDelete(1)
    const r = await deleteAccount(me.csrf).catch(() => null)
    setConfirmDelete(0)
    if (r?.status === 200) {
      clearAccountHold()
      setSessionTag(null)
      setMsg('Your account and its backup were deleted. Records on this device were not touched.')
      setView('signedOut')
      await refresh()
    } else setMsg('Delete failed. Please try again.')
  }

  const doUndo = () => {
    try {
      const r = undoMerge(localStorage, new Date().toISOString().slice(0, 10))
      setMsg(undoMessage(r.restored, r.kept))
    } catch {
      setMsg('Nothing to undo.')
    }
    setHasBackup(false)
    setPaused(isPaused())
  }

  const doOverwrite = async () => {
    if (!me.signedIn) return
    setBusy(true)
    const r = await overwriteServer(me.csrf).catch(() => ({ ok: false, changed: 0, version: 0 }) as SyncResult)
    setBusy(false)
    setMsg(r.ok ? 'Backup replaced with the records on this device. Syncing is back on.' : 'Could not replace the backup. Please try again.')
    await refresh()
  }

  const doMergeAccount = async () => {
    if (!me.signedIn) return
    const current = sessionTag ?? accountHold()
    if (!current || !confirmAccountMerge(localStorage, current)) {
      // 낡은 보류(다른 계정 것) — 합치지 않고 풀어 둔다. 다음 로그인 때 다시 판단한다
      clearAccountHold()
      setMsg('Please sign in again to choose how to combine your records.')
      await refresh()
      return
    }
    setHold(false)
    setPaused(isPaused())
    await runSync(me.csrf)
  }

  const doKeepLocal = () => {
    setMsg(
      "Nothing was merged. This device's records stay here and won't be backed up to this account. You can merge them later, or sign out.",
    )
  }

  const doResume = async () => {
    resumeSync()
    setPaused(false)
    if (me.signedIn) await runSync(me.csrf)
  }

  // 확인 상자가 나타나면 첫 버튼으로 포커스(GIS 팝업이 닫힌 뒤 화면이 바뀐 것을 키보드·스크린리더가 놓치지 않게, #436 리뷰 ②-L-2)
  useEffect(() => {
    if (hold) holdFirst.current?.focus()
  }, [hold])

  const btnCls = 'min-h-11 rounded-full border border-garden-ink/30 px-4 font-semibold text-garden-ink disabled:opacity-50'

  return (
    <div data-testid="account-panel" className="space-y-5">
      <p>
        Playing without an account works exactly as before. Signing in just backs up your scores, streaks and gardens so you can
        pick them up on another device.
      </p>
      {view === 'loading' && <p aria-live="polite">Loading…</p>}
      {view === 'inapp' && (
        <div className="space-y-3">
          <p>Google sign-in doesn&apos;t work inside this app. Open this page in Safari or Chrome to sign in.</p>
          <button type="button" className={btnCls} onClick={copyLink}>
            Copy link
          </button>
        </div>
      )}
      {view === 'signedOut' && (
        <div className="space-y-3">
          {CLIENT_ID ? <div ref={btn} data-testid="gis-button" className="min-h-11" /> : <p>Sign-in is being set up. Please check back soon.</p>}
          <p className="text-[15px]">We store only an anonymous Google account ID — not your name or email.</p>
        </div>
      )}
      {view === 'signedIn' && me.signedIn && (
        <div className="space-y-3">
          <p>
            You&apos;re signed in.{' '}
            {me.sync ? `Last backup: ${new Date(me.sync.updatedAt).toLocaleString()}.` : 'No backup yet.'}
          </p>
          {hold && (
            <div className="space-y-2" data-testid="account-hold" role="region" aria-labelledby="account-hold-q">
              <p id="account-hold-q" role="alert">
                This device has records from a different account. Merge them into the account you&apos;re signed in with? Your best
                result for each game would be kept in this account&apos;s backup. Syncing is off on this device until you choose.
              </p>
              <div className="flex flex-wrap gap-3">
                <button ref={holdFirst} type="button" className={btnCls} disabled={busy} onClick={doMergeAccount}>
                  Merge into this account
                </button>
                <button type="button" className={btnCls} disabled={busy} onClick={doKeepLocal}>
                  Keep them on this device only
                </button>
              </div>
            </div>
          )}
          {paused && !hold && (
            <div className="space-y-2" data-testid="sync-paused">
              <p>Syncing is paused after an undo. Keep this device&apos;s records as the backup, or merge with the backup again?</p>
              <div className="flex flex-wrap gap-3">
                <button type="button" className={btnCls} disabled={busy} onClick={doOverwrite}>
                  Use this device&apos;s records
                </button>
                <button type="button" className={btnCls} disabled={busy} onClick={doResume}>
                  Merge again
                </button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            {!hold && (
              <button type="button" className={btnCls} disabled={busy || paused} onClick={() => runSync(me.csrf)}>
                {busy ? 'Syncing…' : 'Sync now'}
              </button>
            )}
            {hasBackup && !hold && (
              <button type="button" className={btnCls} onClick={doUndo}>
                Undo last merge
              </button>
            )}
            <a className={`${btnCls} inline-flex items-center no-underline`} href={EXPORT_URL} download>
              Download my data
            </a>
            <button type="button" className={btnCls} onClick={doSignOut}>
              Sign out
            </button>
          </div>
          <div className="space-y-2">
            <button type="button" className={btnCls} onClick={doDelete}>
              {confirmDelete ? 'Yes, delete my account' : 'Delete account'}
            </button>
            {confirmDelete > 0 && (
              <p role="alert">This deletes the backup on our server. Records on this device are not touched. This can&apos;t be undone.</p>
            )}
          </div>
        </div>
      )}
      {msg && (
        <p role="status" aria-live="polite">
          {msg}
        </p>
      )}
    </div>
  )
}
