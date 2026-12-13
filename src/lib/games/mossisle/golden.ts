/**
 * Moss Isle 골든 입력 열(카드 #680). 엔진 vitest와 공개 PR-B의 e2e 재생(화면 data-* 점수 = 엔진 골든 점수)이 같은 값을 쓴다.
 * 각도는 사람형 봇(bots.ts)이 2026-12-19 오늘의 판에서 고른 30개를 그대로 굳힌 것. 물리 상수를 바꾸면 score·hash를 함께 고친다.
 */
export const GOLDEN = {
  date: '2026-12-19',
  // prettier-ignore
  angles: [0, 30, 48, 340, 78, 96, 316, 126, 290, 260, 28, 0, 144, 174, 220, 86, 242, 232, 100, 226, 24, 218, 352, 144, 344, 62, 2, 160, 330, 330],
  score: 268,
  best: 5,
  merges: 24,
  status: 'done',
  hash: '880df917',
} as const
