'use client'

/**
 * /account 본체(#418). 이 사이트에서 Google 로그인 스크립트(GIS)를 불러오는 유일한 곳이다.
 * - 버튼만(공식 renderButton, popup·FedCM). One Tap·prompt()·auto_select 없음 — 자동으로 뜨는 것은 0.
 * - 인앱 브라우저(카톡·인스타 등)는 Google이 막으므로 버튼 대신 '브라우저로 열기' 안내 + 링크 복사.
 * - 로그인하면 바로 동기화(병합 규칙 src/lib/auth/merge.ts). 로그아웃·삭제는 이 기기 기록을 건드리지 않는다.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { detectInAppBrowser } from '@/lib/inAppBrowser'
import { BACKUP_KEY, undoLastMerge } from '@/lib/auth/snapshot'
import { EXPORT_URL, deleteAccount, getMe, getNonce, signIn, signOut, syncNow, type Me, type SyncResult } from '@/lib/auth/syncClient'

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

export function AccountPanel() {
  const [view, setView] = useState<View>('loading')
  const [me, setMe] = useState<Me>({ signedIn: false })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(0)
  const [hasBackup, setHasBackup] = useState(false)
  const btn = useRef<HTMLDivElement>(null)

  const refresh = useCallback(async () => {
    const m = await getMe().catch(() => ({ signedIn: false }) as Me)
    setMe(m)
    try {
      setHasBackup(!!localStorage.getItem(BACKUP_KEY))
    } catch {
      setHasBackup(false)
    }
    return m
  }, [])

  const runSync = useCallback(async (csrf: string) => {
    setBusy(true)
    const r: SyncResult = await syncNow(csrf).catch(() => ({ ok: false, changed: 0, version: 0, error: 'network' }))
    setBusy(false)
    setMsg(
      r.ok
        ? r.changed > 0
          ? `Records merged — we kept your best result for each game (${r.changed} updated on this device).`
          : 'Your records are backed up and up to date.'
        : 'Sync failed. Your records on this device are unchanged — try again in a moment.',
    )
    await refresh()
  }, [refresh])

  useEffect(() => {
    if (detectInAppBrowser(navigator.userAgent)) {
      setView('inapp')
      return
    }
    void refresh().then((m) => {
      setView(m.signedIn ? 'signedIn' : 'signedOut')
      if (m.signedIn) void runSync(m.csrf)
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
            const res = await signIn(r.credential).catch(() => null)
            setBusy(false)
            if (res?.status === 200 && res.body.csrf) {
              setView('signedIn')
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
  }, [view, runSync])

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
    await signOut(me.csrf).catch(() => null)
    window.google?.accounts?.id?.disableAutoSelect()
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
      setMsg('Your account and its backup were deleted. Records on this device were not touched.')
      setView('signedOut')
      await refresh()
    } else setMsg('Delete failed. Please try again.')
  }

  const doUndo = () => {
    try {
      const n = undoLastMerge(localStorage)
      setMsg(n ? 'Restored this device to how it was before the last merge.' : 'Nothing to undo.')
    } catch {
      setMsg('Nothing to undo.')
    }
    setHasBackup(false)
  }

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
          <div className="flex flex-wrap gap-3">
            <button type="button" className={btnCls} disabled={busy} onClick={() => runSync(me.csrf)}>
              {busy ? 'Syncing…' : 'Sync now'}
            </button>
            {hasBackup && (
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
