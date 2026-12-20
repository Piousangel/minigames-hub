/**
 * Morse Relay 손맛·끝나는 순간(카드 824 1차·2차):
 * - 1차: 마지막 목숨을 잃게 한 글자와 꺼진 키를 판 위에 먼저 보이고, 결과 창은 RESULT_DELAY_MS 뒤.
 * - 2차: 점/대시 경계('지금 떼면 대시') 판별, 바른 글자 이어 맞춤 음(chainPitch), 종이 리본 도장 목록,
 *   틀림 4px 키 흔들림·잉크 얼룩·단어 완성 씨앗 봉투 전송 연출 길이, 결과 창 다음 목표 문구.
 * 화면 전용 순수 함수·상수 — 엔진 상태를 읽기만 한다(엔진·시간 상수·점수·저장 키 diff 0, Math.random·Date 미사용).
 */
import { chainPitch } from '@/lib/games/g2048/garden'
import {
  SYMBOL_BOUNDARY_UNITS,
  type MorseEventTag,
  type MorseRelayState,
  type Symbol as MorseSymbol,
} from '@/lib/games/morse-relay/engine'

/**
 * 끝 → 결과 창(ms). 390 터치에서 마지막 목숨을 '틀린 누름'으로 잃으면 손을 떼는 순간 결과 창이 떴고, 같은 탭의 click이
 * 막 뜬 'Try again'에 떨어져 결과가 한 프레임도 안 보이고 새 판이 시작됐다(진단 3회 중 1회). 그 click보다 한참 뒤에 띄운다.
 */
export const RESULT_DELAY_MS = 900

/** 틀렸을 때 전신 키 가로 흔들림 거리(px) */
export const KEY_SHAKE_PX = 4

/** 누르는 동안 점/대시 경계를 넘는 순간 울리는 짧은 '똑' 배율(공용 tick 300Hz 삼각파) */
export const DASH_CROSS_PITCH = 1.25

/** 종이 리본에 한 번에 보여 주는 최대 도장 수(리본 가로 넘침 방지) */
export const MAX_RIBBON_STAMPS = 12

/** 화면 연출 길이(ms) — CSS 애니메이션 길이와 같다 */
export const FEEL_MS = {
  /** 종이 리본 도장 찍힘 */
  stamp: 180,
  /** 점/대시 경계 넘김 고리 */
  dashCross: 200,
  /** 틀림 키 4px 흔들림 */
  keyShake: 280,
  /** 틀림 리본 잉크 얼룩 */
  inkBlot: 480,
  /** 단어 완성 씨앗 봉투 날아감(WORD_ADVANCE_DELAY_MS 550ms 안에 끝남) */
  envelopeFly: 500,
} as const

/**
 * 마지막 목숨을 잃게 한 글자 자리, 끝나지 않았으면 null.
 * - 틀린 누름: 엔진은 그 글자에 머문다(failed, letterIndex 그대로) → 지금 글자
 * - 시간 초과·글자 끝에서 틀림: 엔진이 그 글자를 결과에 넣고 다음으로 넘어간다 → 결과의 마지막 글자
 */
export function deadLetterIndex(
  s: Pick<MorseRelayState, 'lost' | 'failed' | 'letterIndex' | 'target' | 'results'>,
): number | null {
  if (!s.lost) return null
  if (s.failed && s.letterIndex < s.target.length) return s.letterIndex
  return s.results.length > 0 ? s.results.length - 1 : null
}

/**
 * 지금 누르고 있는 시간이 점/대시 경계를 넘어 '지금 떼면 대시' 구간에 들었는지.
 * 엔진 classifySymbol(durationMs <= SYMBOL_BOUNDARY_UNITS * unitMs ? '.' : '-')과 같은 경계를 읽는다.
 * 첫 누름(unitMs === null)은 속도 맞춤 단계라 경계가 아직 없다(false).
 */
export function isDashZone(holdMs: number, unitMs: number | null): boolean {
  return unitMs !== null && holdMs > SYMBOL_BOUNDARY_UNITS * unitMs
}

/**
 * 바르게 친 글자 이어 맞춤 사슬(음 높이용, 화면 전용).
 * - 바른 글자 완료(letterComplete) → +1
 * - 단어 완료(wordComplete) → 마지막 글자가 맞았으면 +1, 틀렸으면 0
 * - 틀림·시간 초과·끝(symbolMistake·letterMistake·timeout·gameOver) → 0
 * - 그 밖(symbolOk·none) → 유지
 */
export function nextLetterChain(
  prevChain: number,
  event: MorseEventTag,
  lastLetterCorrect = true,
): number {
  switch (event) {
    case 'letterComplete':
      return prevChain + 1
    case 'wordComplete':
      return lastLetterCorrect ? prevChain + 1 : 0
    case 'symbolMistake':
    case 'letterMistake':
    case 'timeout':
    case 'gameOver':
      return 0
    default:
      return prevChain
  }
}

/** 바른 글자 완료 음 배율 — 공용 chainPitch(5음 음계 1단계씩 상승, 상한 1옥타브) */
export function letterPitch(chain: number): number {
  return chainPitch(Math.max(1, chain))
}

/** 전신 키 라벨 문구(고정 높이 배지 안, 상태별 1줄) */
export function keyStatusLabel(
  holding: boolean,
  dashZone: boolean,
  calibrated: boolean,
  lost: boolean,
): string {
  if (lost) return 'Key off'
  if (!holding) return 'Hold to key'
  if (!calibrated) return 'Setting pace…'
  return dashZone ? 'Dash ready — release' : 'Dot… hold for dash'
}

/** 종이 리본 도장 하나(점 = 씨앗, 대시 = 새싹 줄기) */
export interface RibbonStamp {
  id: number
  symbol: MorseSymbol
  kind: 'ok' | 'mistake'
}

/** 종이 리본에 새 도장을 붙이고 최대 길이로 자른다 */
export function appendRibbonStamp(
  stamps: readonly RibbonStamp[],
  stamp: RibbonStamp,
  limit = MAX_RIBBON_STAMPS,
): RibbonStamp[] {
  const next = [...stamps, stamp]
  return next.length > limit ? next.slice(next.length - limit) : next
}

/** 결과 창 다음 목표 문구(기존 best:morse-relay 값만 사용, 새 저장 키 0) */
export interface ResultGoalNote {
  kind: 'new-best' | 'tied' | 'gap'
  text: string
}

export function resultGoalNote(score: number, prevBest: number): ResultGoalNote | null {
  if (score > 0 && (prevBest <= 0 || score > prevBest)) {
    return { kind: 'new-best', text: 'New best!' }
  }
  if (score > 0 && score === prevBest) {
    return { kind: 'tied', text: `Tied your best (${prevBest})` }
  }
  if (prevBest > 0) {
    const diff = prevBest - score
    return {
      kind: 'gap',
      text: `Best ${prevBest} — ${diff} ${diff === 1 ? 'pt' : 'pts'} to beat`,
    }
  }
  return null
}
