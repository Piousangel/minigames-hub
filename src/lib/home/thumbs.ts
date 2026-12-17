/**
 * 홈 히어로 썸네일 아트가 있는 게임(`public/art/thumb-<slug>.webp` 512 + `-144.webp`).
 * 빌드 시점에 확정한 목록 — 없는 그림을 <img>로 부르면 404·빈 칸이 된다(#326). thumbs.test.ts가 파일과 대조한다
 * (목록에 있는데 파일이 없거나, 파일이 있는데 목록에 없으면 실패).
 * 노을 정원 3종은 오너가 그린 아트(11-19), fence-garden은 게임 실제 화면 캡처(#326, 이미지 생성 API 아님).
 * sunflower-drop(#655)은 게임 판과 같은 색·도형 SVG 장면을 sharp로 래스터화(이미지 생성 API 아님, 표지와 같은 장면).
 * rock-grove(#711)는 실제 게임 판 DOM 캡처(연습 판 시드 2027, 답 1~4행 나무 8그루 — 오늘의 판은 안 보임)를 sharp로 줄인 것(이미지 생성 API 아님). 표지는 같은 판 + 규칙 칩 3개 캡처.
 */
export const THUMB_SLUGS: ReadonlySet<string> = new Set(['slime-slide', 'plop-landing', 'acorn-hop', 'fence-garden', 'garden-turf', 'tetris', 'snake', 'sunflower-drop', 'rock-grove'])

export function hasThumb(slug: string): boolean {
  return THUMB_SLUGS.has(slug)
}

/** 확장자 없는 경로. + '-144.webp'(작은 칸 2x) / '.webp'(512 원본). */
export const thumbBase = (slug: string) => `/art/thumb-${slug}`
