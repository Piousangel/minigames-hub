/** 말랑 미끄럼길 일일 구조(순수 로직). 하루 1스테이지, 시도 3회, 최고점 제출, 결과 공유 문구. */
import { LEGACY_V2_PLAN, planIds } from './plan'
import type { Outcome } from './types'

export const DAILY_ATTEMPTS = 3
/** 일일 기록 저장 키(현지 날짜). 게임과 홈 오늘의 정원(src/lib/home/garden.ts)이 같은 키를 본다. */
export const slimeDayKey = (iso: string): string => `slime:daily2:${iso}`
/** 일일 #1 = 출시일(UTC). 뿅 착지와 같은 방식으로 번호를 센다. */
export const DAILY_EPOCH = Date.UTC(2026, 10, 20)

export const dailyNumber = (iso: string): number => Math.max(1, Math.floor((Date.parse(iso + 'T00:00:00Z') - DAILY_EPOCH) / 86_400_000) + 1)

/** 오늘의 스테이지 인덱스. 풀이 N개면 N일 주기로 돈다(스테이지가 늘면 같은 날짜의 결과가 바뀌므로 추가는 풀 끝에만 한다). */
export const stageIndexForDay = (iso: string, poolSize: number): number => (dailyNumber(iso) - 1) % Math.max(1, poolSize)

export interface Attempt {
  outcome: Outcome
  stars: number // 0~3
  score: number // 도착이 아니면 0
  hint: boolean // 추천 길을 본 뒤의 시도인가(공유·순위에서 구분)
  /** 그은 선(좌표×2 정수 [x2,y2][]). 다음 스테이지의 고스트와 서버 재생 입력에 쓴다. 구 데이터에는 없다. */
  line?: number[][]
  /** 이 시도를 한 판의 스테이지 id(#382). 분기 틀 이전 번들이 쓴 시도에는 없다 = 기존 판(`LEGACY_V2_PLAN`) 그 칸. */
  sid?: string
}

/** 점수 = 별 × 100 + 남긴 잉크 %(0~100). 도착하지 못하면 0. */
export function scoreOf(outcome: Outcome, stars: number, inkUsed: number, inkMax: number): number {
  if (outcome !== 'nest') return 0
  return stars * 100 + Math.max(0, Math.min(100, Math.round((100 * (inkMax - inkUsed)) / inkMax)))
}

/** 힌트를 본 시도의 별 상한(오너 승인 11-19 ④: 추천 길이 곧 만점이 되지 않게). 표시는 실제 별, 점수만 상한. */
export const HINT_STAR_CAP = 2

/** 시도 점수 = scoreOf, 단 힌트가 보인 시도는 별을 HINT_STAR_CAP으로 상한. 클라와 서버 재생 검증이 같은 함수를 쓴다. */
export function attemptScore(outcome: Outcome, stars: number, inkUsed: number, inkMax: number, hint: boolean): number {
  return scoreOf(outcome, hint ? Math.min(stars, HINT_STAR_CAP) : stars, inkUsed, inkMax)
}

export const bestOf =(attempts: Attempt[]): Attempt | null => attempts.reduce<Attempt | null>((b, a) => (a.score > (b?.score ?? -1) ? a : b), null)

export const attemptsLeft = (attempts: Attempt[]): number => Math.max(0, DAILY_ATTEMPTS - attempts.length)

/** 오늘 끝났는가: 3번 썼거나, 별 3개로 도착했다(더 올릴 여지가 잉크뿐이라도 3회까지 계속할 수 있게 하려면 false로 둔다). */
export const dailyDone = (attempts: Attempt[]): boolean => attempts.length >= DAILY_ATTEMPTS

const MARK = (a: Attempt): string => (a.outcome === 'nest' ? (a.stars === 3 ? '🌟' : a.stars > 0 ? '⭐' : '🌼') : '💥')

/** 스포일러 없는 공유 문구(경로는 담지 않는다). 힌트를 봤으면 표시. */
export function shareText(iso: string, attempts: Attempt[], url: string): string {
  const best = bestOf(attempts)
  const head = `Slime Slide #${dailyNumber(iso)}`
  const marks = attempts.map(MARK).join('')
  const hinted = attempts.some((a) => a.hint) ? ' (used a hint)' : ''
  const tail = best && best.score > 0 ? `${'⭐'.repeat(best.stars)}${'☆'.repeat(3 - best.stars)} ${best.score} pts` : 'No landing yet'
  return [`${head} ${tail}${hinted}`, `${marks} ${attempts.length}/${DAILY_ATTEMPTS}`, url].filter(Boolean).join('\n')
}

// ───────── 순차 해금 일일(오너 11-19): 1스테이지를 깨야 2스테이지가 열린다 ─────────
/** 하루 진행: 스테이지 순서대로의 시도 기록. progress[i] = i번째 스테이지의 시도들(최대 DAILY_ATTEMPTS). */
export type DailyProgress = Attempt[][]
export type StageState = 'locked' | 'open' | 'cleared' | 'failed'

export const emptyProgress = (total: number): DailyProgress => Array.from({ length: total }, () => [])

/** 시도 하나가 객체인가(null·숫자·문자열·배열이면 아니다 — #307: `[[null]]`이 stageState에서 TypeError를 냈다). */
const isAttemptLike = (a: unknown): boolean => typeof a === 'object' && a !== null && !Array.isArray(a)

/** 저장값이 위치 배열(칸마다 시도 객체 배열)인가. 아니면 null — 원소 하나라도 깨졌으면 값 전체를 버린다(빈 진행). */
function storedCells(raw: string | null): Attempt[][] | null {
  try {
    const v: unknown = JSON.parse(raw ?? 'null')
    if (Array.isArray(v) && v.length >= 1 && v.every((l) => Array.isArray(l) && l.every(isAttemptLike))) return v as Attempt[][]
  } catch {
    /* 깨진 저장값 */
  }
  return null
}

/**
 * 저장값(`slime:daily2:<날짜>` 문자열) → 하루 진행. 형식은 예전 그대로(위치 배열, 칸 = 스테이지 순서)이고, 읽기만 넓혔다:
 * - 단계가 끝에 추가되기 전 번들이 남긴 **짧은 배열은 뒤를 빈 칸으로 채워** 그대로 이어 간다(12-01 6단계 출시 — 예전 `length === TOTAL` 검사는 옛 기록을 지웠다).
 * - **긴 배열은 앞 total칸만** 읽는다(#298 — 풀에서 끝 단계만 빼는 부분 되돌리기에도 앞 단계 기록이 남는다).
 * 풀은 끝에만 늘거나 줄므로 앞 칸의 의미는 바뀌지 않는다. 깨진 값·빈 배열·배열 아닌 값은 빈 진행. 칸마다 시도는 DAILY_ATTEMPTS개까지.
 */
export function parseProgress(raw: string | null, total: number, ids?: string[]): DailyProgress {
  return readProgress(raw, total, ids).progress
}

/**
 * 판이 바뀌어 저장된 시도를 버린 첫 칸(0부터). 버린 시도가 없으면 null — 화면의 중립 안내 한 줄("Stage N부터 다시")에 쓴다(#456 ②).
 * 12-14부터(#473 교체 칸 3·4) 그 칸에 sid 없는 시도(옛 탭이 교체일에 남긴 값)가 있으면 그 첫 칸(3 또는 4), 없으면 null.
 */
export const planResetSlot = (raw: string | null, total: number, ids?: string[]): number | null => readProgress(raw, total, ids).resetFrom

/** 교체 칸 비움 안내 한 줄(카드 471): 이어 할 칸 번호는 버린 첫 칸(resetFrom)이 아니라 실제 열린 칸(currentStage) 기준. 다 끝났으면(null) 앞부분만. */
export function planResetNotice(resetFrom: number | null, openStage: number | null): string | null {
  if (resetFrom === null) return null
  const head = `Today’s Stage ${resetFrom + 1} changed`
  return openStage === null ? `${head}.` : `${head} — continue from Stage ${openStage + 1}.`
}

function readProgress(raw: string | null, total: number, ids?: string[]): { progress: DailyProgress; resetFrom: number | null } {
  const v = storedCells(raw)
  if (!v) return { progress: emptyProgress(total), resetFrom: null }
  // 판 id를 주면(#382): 그 칸의 판과 다른 판에서 한 시도는 버린다. sid 없는 시도 = 기존 판 칸(옛 탭이 교체일에 남긴 값). 교체 칸이 없으면 아무것도 안 버린다
  const sameStage = (a: Attempt, i: number) => !ids || ids[i] === undefined || (a.sid ?? LEGACY_V2_PLAN[i]?.id) === ids[i]
  let resetFrom: number | null = null
  const p = v.slice(0, total).map((l, i) => {
    const kept = l.filter((a) => sameStage(a, i))
    if (kept.length < l.length && resetFrom === null) resetFrom = i
    return kept.slice(0, DAILY_ATTEMPTS)
  })
  while (p.length < total) p.push([])
  // 시도를 버렸으면(#456 ②) 불변식 '열린 칸 앞은 모두 통과'를 되살린다: 지나가지 못한 칸 뒤의 시도는 모두 비운다.
  // 안 비우면 잠긴 칸 점수가 dailyTotal·공유 문구에 들어가고 제출 본문을 서버가 locked로 거절한다(선례 progressForSave #305 ②).
  // 버린 시도가 없으면(교체 전 날짜, 또는 교체 칸 시도에 그날 판 sid가 있으면) 예전과 같은 값을 돌려준다
  if (resetFrom !== null) {
    let open = true
    for (let i = 0; i < p.length; i++) {
      if (!open) p[i] = []
      else open = passedAt(p, i)
    }
  }
  return { progress: p, resetFrom }
}

/**
 * 저장할 값 = 메모리 진행 + (기존 저장값이 더 길면) 그 뒤 칸 그대로(#298).
 * 이 번들의 풀보다 긴 저장값은 더 새 번들(다음 단계가 추가된 탭)이 쓴 것이다 — 이 번들은 그 칸을 모르므로 지우지 않고 남긴다.
 * 앞 칸은 예전처럼 메모리 진행이 이긴다(같은 번들의 다른 탭 사이 덮어쓰기는 그대로).
 */
export function progressForSave(prevRaw: string | null, p: DailyProgress): DailyProgress {
  const prev = storedCells(prevRaw)
  // 이 번들 풀을 다 끝냈을 때만 붙인다 — 앞 칸이 진행 중인데 뒤 칸을 남기면 새 번들이 잠긴 칸 점수를 합계에 넣고
  // 제출 본문을 서버가 locked로 거절한다(#305 리뷰 ②).
  return prev && prev.length > p.length && dailyOver(p) ? [...p, ...prev.slice(p.length)] : p
}

const clearedAt = (p: DailyProgress, i: number): boolean => (p[i] ?? []).some((a) => a.outcome === 'nest')
/** 시도 3번을 다 쓰고도 못 깼다 = 0점으로 지나간다(다음 스테이지는 열린다. 팀 종합 11-19: 막히면 이탈이 몰린다). */
const exhaustedAt = (p: DailyProgress, i: number): boolean => !clearedAt(p, i) && (p[i] ?? []).length >= DAILY_ATTEMPTS
const passedAt = (p: DailyProgress, i: number): boolean => clearedAt(p, i) || exhaustedAt(p, i)

/**
 * 스테이지 상태. 앞 스테이지를 지나가야 열린다(깼거나, 3번 다 쓰고 0점으로 포기). 3번 다 실패한 스테이지는 'failed'.
 */
export function stageState(p: DailyProgress, i: number): StageState {
  for (let k = 0; k < i; k++) if (!passedAt(p, k)) return 'locked'
  if (clearedAt(p, i)) return 'cleared'
  return (p[i] ?? []).length >= DAILY_ATTEMPTS ? 'failed' : 'open'
}

/** 지금 플레이할 스테이지 인덱스. 하루가 끝났으면(모든 스테이지를 지나갔으면) null. */
export function currentStage(p: DailyProgress): number | null {
  for (let i = 0; i < p.length; i++) if (stageState(p, i) === 'open') return i
  return null
}

/** 시도를 기록한다(불변). 열려 있지 않은 스테이지·이미 깬 스테이지·시도 소진 후의 기록은 무시한다. */
export function recordAttempt(p: DailyProgress, i: number, a: Attempt): DailyProgress {
  if (stageState(p, i) !== 'open') return p
  return p.map((list, k) => (k === i ? [...list, a] : list))
}

/** 하루 점수 = 스테이지별 최고점의 합. */
export const dailyTotal = (p: DailyProgress): number => p.reduce((sum, list) => sum + (bestOf(list)?.score ?? 0), 0)
export const clearedCount = (p: DailyProgress): number => p.filter((_, i) => clearedAt(p, i)).length
export const dailyOver = (p: DailyProgress): boolean => currentStage(p) === null
export const usedHint = (p: DailyProgress): boolean => p.some((l) => l.some((a) => a.hint))

/** 스포일러 없는 하루 공유 문구: 스테이지별 한 칸(🌟 별3 / ⭐ 도착 / 💥 막힘 / ⬜ 못 감). 경로는 담지 않는다. */
export function progressShareText(iso: string, p: DailyProgress, url = ''): string {
  const marks = p
    .map((list, i) => {
      const s = stageState(p, i)
      if (s === 'locked') return '⬜'
      const best = bestOf(list.filter((a) => a.outcome === 'nest'))
      if (!best) return list.length > 0 ? '💥' : '⬜' // 시도했지만 못 깼으면 💥, 열렸지만 아직 안 해 봤으면 ⬜
      return best.stars === 3 ? '🌟' : '⭐'
    })
    .join('')
  const head = `Slime Slide #${dailyNumber(iso)} · ${clearedCount(p)}/${p.length} stages · ${dailyTotal(p)} pts${usedHint(p) ? ' (used a hint)' : ''}`
  return [head, marks, url].filter(Boolean).join('\n')
}

/**
 * 서버 재생 검증 제출 본문(/api/slime/submit). 시도마다 그은 선을 그린 순서대로 보내고, 서버가 다시 시뮬해 점수를 낸다.
 * 선이 없는 옛 시도가 섞여 있으면 null(증거를 못 만든다).
 * v:3(#382): 보낸 칸 수만큼 그날 판의 스테이지 id(`ids`)를 싣는다 — 서버는 자기 `planForDay(day)`와 다르면 거부한다. 기본값은 같은 함수의 결과.
 */
export function slimeSubmitBody(day: string, p: DailyProgress, name: string, vid: string, ids: string[] = planIds(day)): Record<string, unknown> | null {
  let last = -1
  p.forEach((list, i) => {
    if (list.length) last = i
  })
  if (last < 0) return null
  const stages = p.slice(0, last + 1).map((list) => list.map((a) => (a.line ? { lines: [a.line] } : null)))
  if (stages.some((l) => l.some((a) => a === null))) return null
  return { v: 3, day, vid, name, ids: ids.slice(0, stages.length), stages }
}
