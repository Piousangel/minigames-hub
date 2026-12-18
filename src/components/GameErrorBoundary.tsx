'use client'

import { Component, createRef, type CSSProperties, type ReactNode } from 'react'
import { GameButton } from '@/components/game-shell/GameButton'
import { sendHit } from '@/lib/hit'
import { LOADING_BOX_MIN_H } from '@/lib/games/loadingBoxClass'

/**
 * 게임 칸 오류 경계(#731). 게임 하나의 렌더 예외나 지운 청크(배포 사이 옛 런타임이 받는 404 — ChunkLoadError)가
 * 루트까지 올라가 쪽 전체가 'Application error' 한 줄이 되던 것을 막는다. 경계는 [slug] 쪽의 `<GameRenderer>`만 감싼다 —
 * 제목·소개(About)·FAQ·가이드 링크는 경계 밖이라 그대로 남는다(렌더 뒤 DOM 본문 보존, Google 색인).
 * - 비콘: 기존 `/api/hit`에 `event='game_error'`, tag = 오류 종류(이름만). 메시지 원문·스택·사용자 입력은 보내지 않는다.
 * - 청크 오류만 탭당 1회 자동 새로고침(sessionStorage 표식 + 새로고침으로 연 쪽·오프라인이면 안 함 — 두 번째 실패는 버튼만,
 *   무한 반복 0). 새로고침 직전엔 경고가 아니라 상태 한 줄(role=status). #714 메모의 선택지 (b).
 * - 비콘은 대체 화면이 뜰 때마다 1건: 자동 새로고침 뒤 회복되면 1건, 다시 실패하면 2건. 이벤트 핸들러·rAF·setTimeout 안 예외는
 *   React 경계가 잡지 않으므로 세지 않는다(쪽도 깨지지 않는다).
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

/** 오프라인이면 새로고침해도 청크를 못 받는다 — 자동 새로고침을 건너뛰고 버튼만 */
function isOffline(): boolean {
  try {
    return navigator.onLine === false
  } catch {
    return false
  }
}

/** 자동 새로고침을 해도 되나(읽기만 — 렌더 단계에서 부른다). 이미 새로고침으로 연 쪽·표식 있음·저장소 막힘이면 false */
function canAutoReload(): boolean {
  if (openedByReload()) return false
  try {
    return !sessionStorage.getItem(CHUNK_RELOAD_KEY)
  } catch {
    return false
  }
}

/** 표식을 남긴다. 못 남기면 false(표식 없이 새로고침하면 반복 위험) */
function markAutoReload(): boolean {
  try {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
    return sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1'
  } catch {
    return false
  }
}

function reloadPage() {
  location.reload()
}

/** error = 일반 예외 · chunk = 청크 오류인데 자동 새로고침 안 함(두 번째 실패 등) · offline · reloading = 자동 새로고침 직전 */
type Failure = 'error' | 'chunk' | 'offline' | 'reloading'
/** box = 게임별 로딩 자리 높이 변수(loadingBoxVars, 카드 807) — 쪽(서버)이 넘긴다. 없으면 420px */
type Props = { slug: string; box?: CSSProperties | null; children: ReactNode }
type State = { failure: Failure | null }

const STILL_BELOW = 'How to play and the FAQ are still below.'
const MESSAGE: Record<Exclude<Failure, 'reloading'>, string> = {
  error: `Reload to try again. ${STILL_BELOW}`,
  chunk: `The site may have just been updated. Reload to try again. ${STILL_BELOW}`,
  offline: `You appear to be offline. Reconnect, then reload. ${STILL_BELOW}`,
}

/** 일반 오류는 플레이 중 멈춤일 수 있어 '로드 실패'라 하지 않는다. 청크 오류·오프라인은 실제로 게임 코드를 못 받은 것 */
const TITLE: Record<Exclude<Failure, 'reloading'>, string> = {
  error: 'Something went wrong with this game',
  chunk: 'This game failed to load',
  offline: 'This game failed to load',
}

/** 높이 = 로딩 자리와 같게 — 로딩 → 대체 화면으로 바뀌어도 아래 본문이 튀지 않는다(테스트가 대조).
 *  기본은 GameRenderer 로딩 자리(min-h-[420px]), 게임별 높이(box)를 받으면 GameLoadingBox와 같은 변수·클래스(카드 807) */
const BOX_BODY = 'flex w-full flex-col items-center justify-center gap-3 rounded-xl border border-border bg-surface/40 px-6 py-10 text-center'
const BOX = `${BOX_BODY} min-h-[420px]`
const BOX_SIZED = `${BOX_BODY} ${LOADING_BOX_MIN_H}`

export class GameErrorBoundary extends Component<Props, State> {
  state: State = { failure: null }
  private box = createRef<HTMLDivElement>()

  static getDerivedStateFromError(error: unknown): State {
    if (!isChunkLoadError(error)) return { failure: 'error' }
    if (isOffline()) return { failure: 'offline' }
    return { failure: canAutoReload() ? 'reloading' : 'chunk' }
  }

  componentDidCatch(error: unknown) {
    sendHit(this.props.slug, 'game_error', undefined, errorKind(error))
    if (this.state.failure !== 'reloading') return this.focusReload()
    if (markAutoReload()) reloadPage()
    else this.setState({ failure: 'chunk' })
  }

  componentDidUpdate(_: Props, prev: State) {
    if (prev.failure === 'reloading' && this.state.failure === 'chunk') this.focusReload()
  }

  /**
   * 대체 화면이 뜨면 Reload로 포커스(키보드·스크린리더가 바로 닿게, 스크롤은 옮기지 않는다). 단 남의 포커스는 빼앗지 않는다(#736 F2):
   * 포커스가 없거나(body — 게임 칸 안에 있던 요소가 대체 화면으로 바뀌며 사라진 경우 포함) 경계 안일 때, 그리고 사람이 이미 쪽을
   * 만진 뒤(navigator.userActivation.hasBeenActive, API가 없으면 안 함)만. 댓글을 쓰던 중이면 그대로 둬 Space·Enter가 새로고침이 되지 않게.
   */
  private focusReload() {
    const box = this.box.current
    const active = document.activeElement
    const free = !active || active === document.body || Boolean(box?.contains(active))
    const activated = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation?.hasBeenActive === true
    if (free && activated) box?.querySelector('button')?.focus({ preventScroll: true })
  }

  render() {
    const { failure } = this.state
    if (!failure) return this.props.children
    const sized = this.props.box ? { className: BOX_SIZED, style: this.props.box } : { className: BOX }
    if (failure === 'reloading') {
      return (
        <div ref={this.box} role="status" data-testid="game-error" {...sized}>
          <p className="text-sm text-fg-muted">Loading the latest version…</p>
        </div>
      )
    }
    return (
      <div ref={this.box} role="alert" data-testid="game-error" {...sized}>
        <p className="text-lg font-semibold text-fg">{TITLE[failure]}</p>
        <p className="max-w-sm text-sm text-fg-muted">{MESSAGE[failure]}</p>
        <GameButton type="button" onClick={reloadPage} className="min-w-28 text-base">
          Reload
        </GameButton>
      </div>
    )
  }
}
