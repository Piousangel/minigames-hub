/**
 * Moss Isle 공개 계측·공유(카드 #680 PR-B). 순수 로직 — sendHit·클립보드·저장소는 화면 쪽이 부른다.
 * 계측과 공개는 같은 배포(#464 교훈). 이름·slug는 scripts/metrics-breakdown.mjs WATCH_SLUGS 항목과 같아야 한다(테스트가 대조).
 * 카드 이벤트 이름 → 실제 이름: start = `moss_start` · first_merge = `moss_first_merge`(허브 관례대로 게임 접두) ·
 * finish · result_sheet · share_copy(공용 이름 그대로). `recordResult`는 `stats:<slug>` 키를 새로 쓰므로 쓰지 않는다(새 저장 키는 best:<slug> 1개).
 * - 시작: 한 판에서 첫 물체를 실제로 놓았을 때 1회(맡아 둔 각도가 놓인 순간 포함 — index가 0 → 1).
 * - 첫 합치기: 한 판에서 처음 합쳐졌을 때 1회(10초 안 첫 합치기 지표).
 * - 끝: 판이 끝났을 때(고리 끝·가득 참·30개 완주) finish 1회 + 결과 시트가 그 자리에서 열리므로 result_sheet 1회.
 * - 공유: 결과 시트의 Copy가 성공했을 때 판마다 1회(실패·두 번째 누름은 0).
 */
import type { Game } from './engine'

export const MOSS_SLUG = 'moss-isle'
export const MOSS_START = 'moss_start'
export const MOSS_FIRST_MERGE = 'moss_first_merge'
export const MOSS_EVENTS = [MOSS_START, MOSS_FIRST_MERGE, 'finish', 'result_sheet', 'share_copy'] as const

/** 한 판의 이벤트 표시 상태. 판을 새로 열면 FRESH로 돌아간다. */
export interface MossMark {
  started: boolean
  merged: boolean
  ended: boolean
  shared: boolean
}
export const FRESH: MossMark = { started: false, merged: false, ended: false, shared: false }

/** 진행 저장에서 복원한 판의 초기 표시(#710): 이미 놓은 판이면 moss_start(및 이미 합쳐졌으면 moss_first_merge)를 다시 보내지 않는다. */
export function resumedMark(g: Pick<Game, 'index' | 'merges'>): MossMark {
  return { started: g.index > 0, merged: g.merges > 0, ended: false, shared: false }
}

/** 판 상태가 바뀐 뒤 보낼 이벤트와 새 표시(같은 상태로 다시 불러도 이벤트 0 — 멱등). */
export function gameEvents(mark: MossMark, g: Pick<Game, 'index' | 'merges' | 'status'>): { events: string[]; mark: MossMark } {
  const events: string[] = []
  const next = { ...mark }
  if (!next.started && g.index > 0) {
    next.started = true
    events.push(MOSS_START)
  }
  if (!next.merged && g.merges > 0) {
    next.merged = true
    events.push(MOSS_FIRST_MERGE)
  }
  if (!next.ended && g.status !== 'play') {
    next.ended = true
    events.push('finish', 'result_sheet')
  }
  return events.length ? { events, mark: next } : { events, mark }
}

/** Copy 성공 뒤 보낼 이벤트(판마다 1회). */
export function shareEvents(mark: MossMark): { events: string[]; mark: MossMark } {
  if (mark.shared) return { events: [], mark }
  return { events: ['share_copy'], mark: { ...mark, shared: true } }
}

/** 단계별 공유 이모지(씨앗·잎·클로버·솔방울(상록수)·버섯·들꽃·그루터기(통나무)) — 과일·행성 0. */
export const STAGE_EMOJI = ['🌰', '🍃', '🍀', '🌲', '🍄', '🌼', '🪵'] as const

/**
 * 공유 한 줄(카드: 최고 단계 이모지 + 점수). 오늘의 판은 날짜를, 연습은 'practice'를 붙인다. 합치기 0이면 씨앗 이모지.
 * 오늘의 판 다시 하기(그날 기록 아님)는 끝에 ' (replay)' — 기록 판과 같은 꼴로 공유되지 않게(#726 리뷰 ② 1).
 * 예: 'Moss Isle 2026-12-19 · 🌼 268' / 'Moss Isle 2026-12-19 · 🍀 8 (replay)' / 'Moss Isle practice · 🍄 96'
 */
export function shareLine(g: Pick<Game, 'mode' | 'date' | 'best' | 'score'>, opts: { replay?: boolean } = {}): string {
  const stage = Math.min(Math.max(g.best, 0), STAGE_EMOJI.length - 1)
  const when = g.mode === 'daily' && g.date ? g.date : 'practice'
  return `Moss Isle ${when} · ${STAGE_EMOJI[stage]} ${g.score}${opts.replay ? ' (replay)' : ''}`
}
