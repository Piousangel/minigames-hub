/**
 * 2048 손맛·끝 장면 연출(카드 778). 화면에만 쓰인다 — 엔진(src/lib/games/g2048)·스폰 난수·점수·최고점·저장 키·
 * 리더보드·공유 문구와 무관하다. 판 값은 읽기만 하고, 돌려주는 것은 시각·음높이·화면 좌표·입자 모양뿐.
 * Math.random을 부르지 않는다: 엔진 스폰이 Math.random을 쓰므로 연출이 난수를 하나라도 먹으면 같은 시드의 판이 달라진다.
 *
 * - 막히는 순간(D1): 판이 막히면 타일 층이 한 번 흔들리고 판이 흐려진다. 이번 판 가장 큰 타일만 밝게 남고 판 윗변에
 *   'No moves left'. RESULT_DELAY_MS 뒤 결과 창. 2048을 만든 순간도 판 위 축하(큰 튐·입자·이름)를 WIN_DELAY_MS 본 뒤 'You win!'.
 * - 손맛: 합치기 음은 이어 합치기(chainPitch) × 값(valuePitch). 64 이상 합치기는 더 크게 튀고 작은 입자, 이번 판에서
 *   처음 생긴 128 이상 단계는 더 크게 튀고 단계 이름·종소리·진동.
 * - 움직임 줄이기: 흔들림·튐·입자는 끄고, 정보(흐린 판·가장 큰 타일·'No moves left'·단계 이름·소리)는 남긴다.
 *   결과 창까지 기다리는 시간도 REDUCED_DELAY_MS로 짧다.
 */
import { chainPitch } from '@/lib/games/g2048/garden'
import type { SoundName } from '@/lib/sound/useGameSound'

// ── 결과 창 지연 ──
export type ResultKind = 'over' | 'win'
/** 판이 막힌 뒤(미끄러짐이 끝난 순간) 결과 창까지(ms). 그동안 막힌 판을 본다(카드 778 수락 기준: 마지막 스와이프 뒤 ≥ 900). */
export const RESULT_DELAY_MS = 1000
/** 2048을 만든 뒤 'You win!'까지(ms) — 판 위 축하를 먼저 */
export const WIN_DELAY_MS = 900
/** 움직임 줄이기: 기다리는 시간도 짧게(카드 778 수락 기준 ≤ 300) */
export const REDUCED_DELAY_MS = 250
/** 결과 창이 뜬 뒤 상자 버튼이 입력을 받기까지(ms) — 연출 중 두드리던 손가락이 Try again·New Game에 꽂히지 않게 */
export const RESULT_ARM_MS = 250

export function resultDelay(kind: ResultKind, reduced: boolean): number {
  if (reduced) return REDUCED_DELAY_MS
  return kind === 'over' ? RESULT_DELAY_MS : WIN_DELAY_MS
}

/**
 * 결과 창 예약. delay 전에는 onShow를 부르지 않고, 그 뒤 RESULT_ARM_MS에 onArm.
 * 돌려준 함수로 취소한다 — 지연 중 New Game·Try again·언마운트면 늦게 뜨는 창이 새 판을 덮지 않게.
 */
export function scheduleResult(delay: number, onShow: () => void, onArm: () => void): () => void {
  const a = setTimeout(onShow, delay)
  const b = setTimeout(onArm, delay + RESULT_ARM_MS)
  return () => {
    clearTimeout(a)
    clearTimeout(b)
  }
}

// ── 합치기 음 ──
/** 값별 음: 8까지는 원래 음(가장 흔한 합치기라 귀가 지치지 않게), 16부터 한 배(2배)마다 온음씩 오르고 512에서 멈춘다. */
const VALUE_BASE_LOG2 = 3
const VALUE_STEP_SEMITONES = 2
const VALUE_MAX_STEPS = 6
/** 이어 합치기 × 값 음 상한 — 합치기 음(330→520Hz 삼각파)이 날카로워지지 않게 */
export const MAX_MERGE_PITCH = 2.4

export function valuePitch(value: number): number {
  const steps = Math.max(0, Math.min(VALUE_MAX_STEPS, Math.round(Math.log2(Math.max(1, value))) - VALUE_BASE_LOG2))
  return 2 ** ((steps * VALUE_STEP_SEMITONES) / 12)
}

/** 한 번 밀기의 합치기 음 높이: 이어 합치기(chainOn 테마만) × 이번에 합친 가장 큰 값. 8 이하만 합치면 예전 음 그대로. */
export function mergePitch(chain: number, maxMerged: number, chainOn: boolean): number {
  return Math.min(MAX_MERGE_PITCH, (chainOn ? chainPitch(chain) : 1) * valuePitch(maxMerged))
}

// ── 큰 합치기·새 단계 ──
/** 이 값 이상 합치기는 더 크게 튀고 작은 입자 */
export const SPARK_MIN = 64
/** 이번 판에서 처음 생긴 이 값 이상 단계는 단계 이름·종소리·진동 */
export const UNLOCK_MIN = 128
/** 입자가 날아 사라지는 시간(ms) — 이 뒤 입자 층을 걷는다 */
export const SPARK_MS = 620
/** 단계 이름이 떠 있는 시간(ms, 카드 778 D3 ~0.6초). 다음 입력이 오면 바로 접힌다 */
export const UNLOCK_MS = 650
/** 합치기 팝 뒤 종소리·진동(ms) — 팝과 겹치지 않고 한 박자 뒤 */
export const UNLOCK_CHIME_MS = 90
/** 새 단계 진동(ms) — 합치기 진동(8·18ms) 뒤 한 번 더 */
export const UNLOCK_VIBRATE_MS = 26

export type PopKind = 'big' | 'unlock'

export interface MergedTile {
  /** 타일 얼굴 animKey(합칠 때마다 새로 붙는다) */
  key: string
  value: number
  row: number
  col: number
}

export interface Spark {
  /** 타일 가운데에서의 이동(칸 폭 단위, 화면 y는 아래가 +) */
  dx: number
  dy: number
  /** 칸 폭 대비 크기 */
  size: number
  rot: number
  color: string
  delay: number
}

export interface MergeFx {
  /** 이번 밀기에서 튐을 키울 타일 얼굴(animKey → 세기). 판이 끝날 때까지 유지 — 중간에 바뀌면 애니메이션이 다시 돈다 */
  pops: Record<string, PopKind>
  /** 입자 묶음(64 이상 합친 타일마다) */
  bursts: Array<{ key: string; row: number; col: number; sparks: Spark[] }>
  /** 이번 판에서 처음 생긴 128 이상 단계(같은 밀기에 둘이면 큰 것) */
  unlock: MergedTile | null
}

/** 이번 판에서 처음 생긴 단계: 합친 값 중 가장 큰 것이 이번 판 지금까지의 최고를 넘고 UNLOCK_MIN 이상이면 그 값. */
export function stageUnlock(prevMax: number, merged: readonly number[]): number | null {
  const top = merged.length ? Math.max(...merged) : 0
  return top > prevMax && top >= UNLOCK_MIN ? top : null
}

// 판 위 노랑은 해바라기 단계 몫 — 입자는 해바라기·꽃분홍·크림·잎초록(정원 팔레트, 숲가 판 Animals도 같이)
const SPARK_COLORS = ['#ffd966', '#ff8fa8', '#fff3dc', '#8fd18a']

function sparkCount(value: number): number {
  if (value >= 2048) return 14
  if (value >= 512) return 10
  if (value >= 128) return 8
  return 6
}

/** 합친 타일 가운데에서 사방으로 튀는 작은 꽃잎(결정적 — 같은 값·seq면 같은 모양, 난수 0). seq로 묶음마다 각도를 돌린다. */
export function mergeSparks(value: number, seq: number): Spark[] {
  const n = sparkCount(value)
  const turn = (seq * 37) % 360
  const out: Spark[] = []
  for (let i = 0; i < n; i++) {
    const deg = turn + (i * 360) / n + (i % 2 ? 11 : -7)
    const rad = (deg * Math.PI) / 180
    const dist = [1.05, 0.82, 0.64][i % 3]
    out.push({
      dx: +(Math.cos(rad) * dist).toFixed(3),
      dy: +(Math.sin(rad) * dist).toFixed(3),
      size: i % 2 ? 0.12 : 0.16,
      rot: Math.round(deg + 45),
      color: SPARK_COLORS[i % SPARK_COLORS.length],
      delay: (i % 3) * 18,
    })
  }
  return out
}

/**
 * 한 번 밀기의 연출 계획. merged = 이번 밀기에서 합쳐진 타일(값·자리·얼굴 키), prevMax = 밀기 전 판의 최고 값.
 * 움직임 줄이기면 튐·입자는 빼고(정보가 아닌 움직임) 새 단계(이름·소리)만 남긴다. 연출할 것이 없으면 null.
 */
export function planMergeFx(merged: readonly MergedTile[], prevMax: number, seq: number, reduced: boolean): MergeFx | null {
  const unlockValue = stageUnlock(
    prevMax,
    merged.map((m) => m.value),
  )
  const unlock = unlockValue === null ? null : (merged.find((m) => m.value === unlockValue) ?? null)
  const pops: Record<string, PopKind> = {}
  const bursts: MergeFx['bursts'] = []
  if (!reduced) {
    for (const m of merged) {
      if (m.value < SPARK_MIN) continue
      pops[m.key] = unlock && m.key === unlock.key ? 'unlock' : 'big'
      bursts.push({ key: m.key, row: m.row, col: m.col, sparks: mergeSparks(m.value, seq + bursts.length) })
    }
  }
  if (!unlock && bursts.length === 0) return null
  return { pops, bursts, unlock }
}

/** 새 단계 종소리: 128 → 1배, 한 단계(2배)마다 장조로 오른다. 2048은 'win' 팡파르가 맡아서 종소리 없음. */
export function unlockSound(value: number): { name: SoundName; pitch: number } | null {
  if (value >= 2048) return null
  const semis = [0, 2, 4, 7][Math.max(0, Math.min(3, Math.round(Math.log2(value)) - 7))]
  return { name: 'match', pitch: +(2 ** (semis / 12)).toFixed(4) }
}

/**
 * 새 단계 이름표('Bud 128!'·'Sunflower 2048!') 자리 계산(카드 778 D3).
 * - 맨 윗줄(row === 0)은 위로 뜨면 SCORE·BEST 헤더 칩을 가리므로 타일 아랫변 아래(below)로 반전한다.
 * - 긴 이름('Sunflower 2048!')도 col 0·3에서 나무 판 좌우 테두리 밖으로 넘치지 않게 글자 수에 맞춰 안쪽으로 여백을 둔다.
 */
export function unlockBadgeLayout(
  row: number,
  col: number,
  cell: number,
  gap: number,
  span: number,
  labelLength: number,
): { left: number; top: number; below: boolean } {
  const step = cell + gap
  const edgePad = Math.min(span / 2, Math.max(56, Math.ceil(labelLength * 5.4 + 18)))
  const left = Math.round(Math.min(Math.max(col * step + cell / 2, edgePad), Math.max(edgePad, span - edgePad)))
  const below = row === 0
  const top = Math.round(below ? cell : row * step)
  return { left, top, below }
}
