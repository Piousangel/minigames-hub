import type { CSSProperties } from 'react'

/**
 * 게임별 로딩 자리 높이 표(카드 807). 게임 청크가 오는 동안 판 칸에 서는 빈 상자의 높이를 실제 판 칸 높이에 맞춰,
 * 판이 붙는 순간 아래 본문이 밀리지 않게 한다(CLS). 표에 없는 게임(새 게임 등)은 예전처럼 420px이다.
 *
 * - 값은 손으로 짐작하지 않는다. 빌드 미리보기에서 '마운트 뒤 판 칸 높이'(로딩 자리 높이 + 판이 붙은 뒤 다음 칸이 움직인 거리)를
 *   잰 값에 맞춘 식이다. 잰 폭: 폰 360×740·390×844·430×932·390×664(터치), 데스크톱 768×1024·1366×768·1920×1080.
 *   화면 높이에 맞춰 판을 줄이는 게임(Falling Blocks·Snake·Acorn Hop·Slime Slide·Sunflower Drop·Fence Garden·Chess)은
 *   폰 5폭·태블릿·데스크톱 10폭을 더 쟀다. 판·HUD 높이를 바꾸는 PR은 이 줄도 다시 잰다.
 * - m = 폭 < 640(폰), d = 640~1023, l = 1024 이상(없으면 d). 폰은 390에 무게를 두고 맞췄다(360·430 끝에서 글줄 바뀜으로 ±24px 안팎).
 * - 숫자 하나 = 고정 높이(px). 식 { a, b, c, e, lo, max } = min(a + b × 칸 폭, max(lo, c + e × 화면 높이), max) — 없는 항은 뺀다.
 *   칸 폭은 판 안쪽 폭(100cqw — 390 폭에서 358px, 768 이상 736px), 화면 높이는 100svh다.
 *   폰 식(m)의 칸 폭은 잰 범위 328~398px로 묶는다(PHONE_CW) — 그 밖(431~639 폭·320 폭)은 끝값을 써서 직선이 멀리 뻗지 않게.
 * - 새 게임은 공개 PR에서 한 줄을 더한다(없으면 420px — 깨지지는 않는다).
 */
export type BoxFit = number | { a: number; b?: number; c?: number; e?: number; lo?: number; max?: number }
export type LoadingBox = { m: BoxFit; d: BoxFit; l?: BoxFit }

/** 표에 없는 게임의 높이 — 예전 로딩 자리와 같다(GameErrorBoundary 대체 화면 높이와도 같다) */
export const DEFAULT_LOADING_BOX_PX = 420

export const LOADING_BOX: Record<string, LoadingBox> = {
  '2048': { m: { a: 88, b: 1 }, d: 488 },
  snake: { m: { a: 212, b: 0.973, c: -228, e: 1, lo: 432 }, d: 488 },
  '2048-animals': { m: { a: 267, b: 1.087 }, d: 701 },
  'memory-game': { m: { a: 112, b: 1 }, d: 512 },
  minesweeper: { m: { a: 174, b: 1 }, d: 574 },
  'typing-test': { m: { a: 533, b: -0.49 }, d: 316 },
  tetris: { m: { a: 188, b: 1.2, c: -182, e: 1, lo: 510, max: 670 }, d: { a: 670, c: -182, e: 1, lo: 510 } },
  'sliding-puzzle': { m: { a: 108, b: 1 }, d: 508 },
  breakout: { m: { a: 238, b: 0.74, max: 503 }, d: 611, l: 524 },
  'word-guess': { m: { a: 933, b: -0.515 }, d: 717 },
  'tic-tac-toe': { m: 460, d: 458 },
  'reaction-time': { m: { a: 265, b: 0.331 }, d: 408 },
  'connect-four': { m: { a: 152, b: 0.828 }, d: 525 },
  hangman: { m: { a: 885, b: -0.723 }, d: 614 },
  simon: { m: { a: 290, b: 0.51 }, d: 488 },
  'aim-trainer': { m: { a: 133, b: 0.713 }, d: 418 },
  'whack-a-mole': { m: { a: 160, b: 1 }, d: 560 },
  sudoku: { m: 589, d: 485 },
  'lights-out': { m: { a: 108, b: 1 }, d: 508 },
  pong: { m: 477, d: 613, l: 529 },
  'rock-paper-scissors': { m: 496, d: 570, l: 520 },
  mastermind: { m: 561, d: 614 },
  nonogram: { m: 589, d: 685, l: 482 },
  'bubble-shooter': { m: { a: 109, b: 1.091 }, d: { a: 112, b: 1.092 }, l: 515 },
  sokoban: { m: 491, d: 538, l: 546 },
  'dots-and-boxes': { m: { a: 192, b: 1.133, max: 598 }, d: 654, l: 584 },
  flappy: { m: 461, d: 592 },
  checkers: { m: { a: 75, b: 1.2, max: 524 }, d: 563, l: 517 },
  'number-memory': { m: 539, d: 539 },
  maze: { m: { a: 249, b: 1 }, d: 701, l: 538 },
  'word-search': { m: { a: 249, b: 0.867, max: 580 }, d: 668, l: 597 },
  reversi: { m: { a: 289, b: 0.742 }, d: 640 },
  'gem-match': { m: { a: 92, b: 1 }, d: 536, l: 553 },
  'space-shooter': { m: 476, d: 600, l: 546 },
  'tower-stack': { m: { a: 285, b: 0.7, max: 536 }, d: 566 },
  prospector: { m: { a: 744, b: -0.49 }, d: 520 },
  'zero-hour': { m: { a: 238, b: 0.709 }, d: 518 },
  overload: { m: { a: 415, b: 0.458 }, d: 592 },
  ricochet: { m: { a: 642, b: -0.124 }, d: 598 },
  stackpot: { m: 471, d: 472 },
  flywheel: { m: { a: 140, b: 1 }, d: 540 },
  ripple: { m: { a: 310, b: 0.51 }, d: 508 },
  ticker: { m: { a: 596, b: -0.49 }, d: 395 },
  overfold: { m: { a: 586, b: 0.152 }, d: 656 },
  splice: { m: { a: 479, b: 0.458 }, d: 676 },
  quarry: { m: { a: 445, b: 0.356 }, d: 580 },
  decant: { m: { a: 878, b: -0.8 }, d: 348 },
  latch: { m: { a: 290, b: 0.51 }, d: 488 },
  backspace: { m: { a: 108, b: 1.4 }, d: 668 },
  duplex: { m: { a: 758, b: -0.491 }, d: 550 },
  overdub: { m: { a: 140, b: 1 }, d: 608 },
  umbra: { m: { a: 509, b: -0.258 }, d: 380 },
  pinwheel: { m: { a: 503, b: 0.356 }, d: 676 },
  cleave: { m: { a: 608, b: -0.306 }, d: 450 },
  fuse: { m: { a: 266, b: 0.694 }, d: 540 },
  polytap: { m: { a: 852, b: -0.8 }, d: 510 },
  deepdive: { m: { a: 986, b: -0.95 }, d: 594 },
  handful: { m: { a: 1106, b: -1.523 }, d: 478 },
  flapjack: { m: { a: 806, b: -0.848 }, d: 434 },
  sonar: { m: { a: 671, b: -0.185 }, d: 682 },
  quadle: { m: { a: 626, b: 6.658 }, d: 1445 },
  clusters: { m: { a: 681, b: -0.542 }, d: 450 },
  interlock: { m: { a: 457, b: -0.164 }, d: 428 },
  equate: { m: { a: 536, b: 0.215 }, d: 627 },
  reactor: { m: { a: 1122, b: -0.748 }, d: 827 },
  solitaire: { m: 487, d: 649 },
  freecell: { m: 536, d: 641 },
  spider: { m: { a: 699, b: -0.848 }, d: 342 },
  pyramid: { m: { a: 744, b: -0.542 }, d: 586 },
  tripeaks: { m: { a: 700, b: -0.644 }, d: 436 },
  mahjong: { m: { a: 397, b: 0.015 }, d: 442 },
  chess: { m: { a: 194, b: 1 }, d: 648, l: 576 },
  'golf-solitaire': { m: { a: 654, b: -0.542 }, d: 440 },
  dominoes: { m: { a: 699, b: -0.613 }, d: 422 },
  jigsaw: { m: { a: 368, b: 1 }, d: 726 },
  gomoku: { m: { a: 174, b: 1 }, d: 640, l: 532 },
  'yukon-solitaire': { m: 509, d: 484 },
  flow: { m: { a: 276, b: 1 }, d: 692, l: 552 },
  yahtzee: { m: { a: 791, b: -0.29 }, d: 678 },
  unblock: { m: { a: 433, b: 1.298 }, d: 1060, l: 876 },
  mancala: { m: 639, d: 492 },
  kakuro: { m: { a: 647, b: -0.074 }, d: 610 },
  battleship: { m: { a: 50, b: 1.567 }, d: 696, l: 596 },
  beatline: { m: { a: 1043, b: -1.185 }, d: 554 },
  skew: { m: { a: 170, b: 1.328 }, d: 702 },
  turntile: { m: { a: 839, b: -1.084 }, d: 432 },
  stakehouse: { m: { a: 1145, b: -0.668 }, d: 521 },
  grasp: { m: { a: 1067, b: -1.492 }, d: 472 },
  countcircle: { m: { a: 427, b: 0.252 }, d: 528 },
  offbeat: { m: 432, d: 432 },
  hogline: { m: { a: 1684, b: -2.044 }, d: 862 },
  prismbox: { m: { a: 717, b: -0.542 }, d: 472 },
  gravwell: { m: { a: 925, b: -1.097 }, d: 606 },
  loopgrid: { m: { a: 743, b: -0.542 }, d: 498 },
  bisect: { m: 408, d: 408 },
  slotter: { m: 308, d: 256 },
  carousel: { m: { a: 844, b: -0.902 }, d: 482 },
  gridlock: { m: { a: 95, b: 1.356 }, d: 760 },
  bearing: { m: { a: 343, b: 0.458 }, d: 620 },
  strata: { m: { a: 913, b: -0.542 }, d: 502 },
  bankshot: { m: { a: 902, b: -0.892 }, d: 626 },
  // 카드 824 2차: 종이 리본·고정 글자 줄 추가로 실제 판 칸 높이에 맞춤(390: 552, 1366: 462)
  'morse-relay': { m: 552, d: 462 },
  recoil: { m: 485, d: 596 },
  lagline: { m: 563, d: 563 },
  hunch: { m: 700, d: 501 },
  siteswap: { m: { a: 621, b: -0.273 }, d: 555 },
  fizzbeat: { m: { a: 947, b: -0.565 }, d: 618 },
  shadowfit: { m: 732, d: 780 },
  slosh: { m: { a: 535, b: 0.15 }, d: 597 },
  polarity: { m: { a: 289, b: 1.242 }, d: 792 },
  'acorn-hop': { m: { a: 58, b: 1.5, c: -152, e: 1 }, d: { a: 658, c: -156, e: 1 } },
  'slime-slide': { m: { a: 221, b: 1.428, c: -18, e: 0.995, lo: 706 }, d: { a: 907, c: -22, e: 1 }, l: { a: 815, c: -30, e: 1 } },
  'fence-garden': { m: { a: 215, b: 1, c: -211, e: 1, lo: 501 }, d: { a: 495, c: -220, e: 1 } },
  'garden-turf': { m: { a: 619, b: -0.245 }, d: 522, l: 548 },
  'sprout-sums': { m: { a: 512, b: -0.284 }, d: 422, l: 414 },
  'sunflower-drop': { m: { a: 226, b: 0.928, c: -146, e: 1 }, d: { a: 643, c: -146, e: 1 } },
  'moss-isle': { m: { a: 150, b: 1, c: -150, e: 1, lo: 430 }, d: { a: 694, c: -150, e: 1, lo: 430 }, l: { a: 654, c: -246, e: 1, lo: 390 } },
  'halve-it': { m: 450, d: 500 },
  'true-hue': { m: 500, d: 500 },
  'dead-level': { m: 500, d: 500 },
  'tile-bloom': { m: 500, d: 560 },
  'nectar-pour': { m: 500, d: 560 },
  'petal-stack': { m: 500, d: 560 },
  'meadow-peaks': { m: 500, d: 560 },
  'nonogram-bloom': { m: 500, d: 560 },
  'vine-link': { m: 500, d: 560 },
  'honeycomb-hexa': { m: 500, d: 560 },
  'dewdrop-pop': { m: 500, d: 560 },
  'bloom-cascade': { m: 500, d: 560 },
  'botanical-mahjong': { m: 500, d: 560 },
  'meadow-freecell': { m: 500, d: 560 },
  'spider-bloom': { m: 500, d: 560 },
  'meadow-sudoku': { m: 540, d: 620 },
  'clover-klondike': { m: 512, d: 580 },
  'meadow-2048': { m: 512, d: 580 },
}

/** 폰 식을 잰 칸 폭 범위(360·430 폭 → 328·398px) */
export const PHONE_CW_RANGE = [328, 398] as const
const PHONE_CW = `clamp(${PHONE_CW_RANGE[0]}px, 100cqw, ${PHONE_CW_RANGE[1]}px)`

/** BoxFit → CSS 길이. 칸 폭(cw)은 로딩 자리 바깥 @container의 100cqw(폰 식은 PHONE_CW로 묶음)다. */
export function boxFitCss(fit: BoxFit, cw = '100cqw'): string {
  if (typeof fit === 'number') return `${fit}px`
  const terms = [fit.b ? `${fit.a}px + ${fit.b} * ${cw}` : `${fit.a}px`]
  if (fit.c !== undefined && fit.e !== undefined) {
    const byHeight = `${fit.c}px + ${fit.e} * 100svh`
    terms.push(fit.lo !== undefined ? `max(${fit.lo}px, ${byHeight})` : byHeight)
  }
  if (fit.max !== undefined) terms.push(`${fit.max}px`)
  if (terms.length > 1) return `min(${terms.join(', ')})`
  return fit.b ? `calc(${terms[0]})` : terms[0]
}

/** 로딩 자리 상자의 CSS 변수(--lb-m: 폰, --lb-d: 640 이상, --lb-l: 1024 이상). 표에 없으면 null — 기본 420px 상자를 쓴다. */
export function loadingBoxVars(slug: string): CSSProperties | null {
  const box = LOADING_BOX[slug]
  if (!box) return null
  const d = boxFitCss(box.d)
  return { ['--lb-m' as string]: boxFitCss(box.m, PHONE_CW), ['--lb-d' as string]: d, ['--lb-l' as string]: box.l === undefined ? d : boxFitCss(box.l) }
}
