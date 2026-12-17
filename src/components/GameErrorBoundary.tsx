'use client'

import { Component, type ReactNode } from 'react'
import { GameButton } from '@/components/game-shell/GameButton'
import { sendHit } from '@/lib/hit'

/**
 * 게임 칸 오류 경계(#731). 게임 하나의 렌더 예외나 지운 청크(배포 사이 옛 런타임이 받는 404 — ChunkLoadError)가
 * 루트까지 올라가 쪽 전체가 'Application error' 한 줄이 되던 것을 막는다. 경계는 [slug] 쪽의 `<GameRenderer>`만 감싼다 —
 * 제목·소개(About)·FAQ·가이드 링크는 경계 밖이라 그대로 남는다(렌더 뒤 DOM 본문 보존, Google 색인).
 * - 비콘: 기존 `/api/hit`에 `event='game_error'`, tag = 오류 종류(이름만). 메시지 원문·스택·사용자 입력은 보내지 않는다.
 * - 청크 오류만 탭당 1회 자동 새로고침(sessionStorage 표식 + 새로고침으로 연 쪽은 다시 안 함 — 두 번째 실패는 버튼만, 무한 반복 0).
 *   #714 메모의 선택지 (b).
 * 서버 렌더에는 관여하지 않는다(정적 HTML diff 0) — 오류가 없으면 children을 그대로 돌려준다.
 */

/** 이 탭에서 자동 새로고침을 이미 했다는 표식(sessionStorage — 탭을 닫으면 사라진다. localStorage 키는 만들지 않는다) */
export const CHUNK_RELOAD_KEY = 'game-error:reloaded'

const CHUNK_MESSAGE =
  /Loading (CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i

/** 게임 코드 청크를 못 받은 오류 — webpack ChunkLoadError(JS·CSS)와 브라우저별 동적 import 실패 문구 */
export function isChunkLoadError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const { name, message } = error as { name?: unknown; message?: unknown }
  return name === 'ChunkLoadError' || (typeof message === 'string' && CHUNK_MESSAGE.test(message))
}

/** 비콘 tag에 싣는 오류 종류 — 이름만, 영숫자·_ 20자(worker tag 상한). 청크 오류는 브라우저 문구가 달라도 ChunkLoadError 하나로 */
export function errorKind(error: unknown): string {
  if (isChunkLoadError(error)) return 'ChunkLoadError'
  const name = error && typeof error === 'object' ? (error as { name?: unknown }).name : undefined
  const clean = typeof name === 'string' ? name.replace(/[^A-Za-z0-9_]/g, '').slice(0, 20) : ''
  return clean || 'Unknown'
}

/** 지금 쪽이 새로고침으로 열렸나(Navigation Timing) — 저장소가 쪽마다 비는 환경(크롤러 렌더러 등)에서도 반복을 막는 두 번째 잠금 */
function openedByReload(): boolean {
  try {
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    return nav?.type === 'reload'
  } catch {
    return false
  }
}

/** 이 탭에서 아직 자동 새로고침을 안 했으면 표식을 남기고 true. 이미 새로고침으로 연 쪽이거나 저장소가 막혀 표식을 못 남기면 false */
function claimAutoReload(): boolean {
  if (openedByReload()) return false
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_KEY)) return false
    sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
    return sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1'
  } catch {
    return false
  }
}

function reloadPage() {
  location.reload()
}

type Props = { slug: string; children: ReactNode }
type State = { failed: boolean }

export class GameErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    sendHit(this.props.slug, 'game_error', undefined, errorKind(error))
    if (isChunkLoadError(error) && claimAutoReload()) reloadPage()
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div
        role="alert"
        data-testid="game-error"
        className="flex min-h-[320px] w-full flex-col items-center justify-center gap-3 rounded-xl border border-border bg-surface/40 px-6 py-10 text-center"
      >
        <p className="text-lg font-semibold text-fg">This game failed to load</p>
        <p className="max-w-sm text-sm text-fg-muted">
          The site may have just been updated. Reload to get the latest version — the guide below still works.
        </p>
        <GameButton type="button" onClick={reloadPage} className="min-w-28 text-base">
          Reload
        </GameButton>
      </div>
    )
  }
}
