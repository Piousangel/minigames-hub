import { DEFAULT_LOADING_BOX_PX, loadingBoxVars } from '@/lib/games/loadingBox'
import { LOADING_BOX_MIN_H } from '@/lib/games/loadingBoxClass'

/**
 * 게임 칸 로딩 자리(카드 807). 게임 페이지(서버 컴포넌트)가 그려 GameRenderer의 dynamic loading 자리에 넘긴다
 * → 서버 HTML에 그 게임 판 칸 높이로 들어가, 판이 붙는 순간 아래 본문이 밀리지 않는다.
 * 높이 표는 이 페이지의 서버 HTML·RSC에만 실리고 모든 게임 페이지가 받는 GameRenderer 청크에는 들어가지 않는다.
 * 바깥 @container = 판 칸 폭(100cqw)을 높이 식에 쓰려고. 안쪽 상자의 animate-pulse는 e2e가 '로딩 끝'을 보는 표식이다.
 */
export function GameLoadingBox({ slug }: { slug: string }) {
  const vars = loadingBoxVars(slug)
  return (
    <div className="@container w-full" data-game-loading aria-hidden="true">
      <div
        className={`w-full animate-pulse rounded-xl bg-surface/40 ${vars ? LOADING_BOX_MIN_H : ''}`}
        style={vars ?? { minHeight: DEFAULT_LOADING_BOX_PX }}
      />
    </div>
  )
}
