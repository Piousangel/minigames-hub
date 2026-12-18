/**
 * 게임별 로딩 자리 높이를 쓰는 클래스(카드 807). 로딩 자리(GameLoadingBox)와 오류 대체 화면(GameErrorBoundary)이 같이 쓴다 —
 * 로딩 → 대체 화면으로 바뀌어도 칸 높이가 같다. 값은 loadingBoxVars(slug)의 CSS 변수(--lb-m 폰 · --lb-d 640+ · --lb-l 1024+).
 * 높이 표(loadingBox.ts)와 따로 둔 까닭: 모든 게임 쪽이 받는 클라이언트 청크(오류 경계)에 표가 실리지 않게.
 */
export const LOADING_BOX_MIN_H = 'min-h-[var(--lb-m)] sm:min-h-[var(--lb-d)] lg:min-h-[var(--lb-l)]'
