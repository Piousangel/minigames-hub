/**
 * Morse Relay 그림(카드 824 2차 — '정원 우편 송신대').
 *
 * - 판: 종이 정원 판(GARDEN_PAPER_BOARD) 위 나무 우편 송신대(따뜻한 호두나무 테두리 + 크림 편지지 바탕).
 * - 글자 상자: 크림 쪽지(상태별 잎/꿀/산호 테두리·잉크 글자, 네온 3색 미사용).
 *   부호 패턴은 씨앗(점)·새싹 줄기(대시) 그림 기호 + 13px 이상 스크린리더 글자로 둔다.
 * - 종이 리본: 친 기호가 크림 종이 띠에 도장으로 찍힌다(점 = 씨앗, 대시 = 새싹 줄기).
 *   단어를 끝내면 리본이 말려 씨앗 봉투가 되어 판 밖으로 날아가고, 틀리면 잉크 얼룩이 진다.
 * - 전신 키: 나무 받침에 놋쇠 종 모양 키. 누르면 내려가고 그림자가 줄어든다.
 *   점/대시 경계를 넘으면 놋쇠 고리가 잎색으로 바뀌며 '지금 떼면 대시'를 알린다.
 * - 화면 전용(엔진·시간 상수·점수·저장 키 diff 0, 다른 게임 캐릭터 미사용).
 */
import { memo, type CSSProperties } from 'react'
import type { Symbol as MorseSymbol } from '@/lib/games/morse-relay/engine'
import { FEEL_MS, type RibbonStamp } from './morseFeel'

/** 송신대 나무 테두리·안쪽 크림 편지지 */
export const DESK_WOOD = '#8c6239'
export const DESK_EDGE = '#4a2e14'
export const DESK_PLANK = '#6d4724'
export const DESK_PAPER = '#fff6e2'
export const DESK_PAPER_EDGE = '#c9ab7e'

/** 크림 쪽지(글자 상자) 5상태 — 모든 글자 대비 ≥ 6:1, 테두리·바탕 대비 ≥ 3:1 */
export const NOTE_COLORS = {
  upcoming: { bg: '#f6ebd4', border: '#7a5636', text: '#4a2e14' },
  current: { bg: '#fffdf7', border: '#b3431f', text: '#3a2410' },
  clean: { bg: '#e6f4d7', border: '#2f6b4f', text: '#1f4f38' },
  correct: { bg: '#fdf0c9', border: '#7a5228', text: '#472c12' },
  mistake: { bg: '#fce4dc', border: '#b3431f', text: '#8f2c12' },
} as const

/** 공통 잉크·HUD·도장 색 */
export const INK = '#3a2410'
export const INK_SOFT = '#5b3a1e'
export const CREAM = '#fffaf0'
export const CORAL_TEXT = '#9f3314'
export const LEAF_BG = '#e8f5d6'
export const LEAF_EDGE = '#2f6b4f'
export const LEAF_TEXT = '#1f4f38'

/** 종이 리본·도장·얼룩·씨앗 봉투 색 */
export const RIBBON_BG = '#fffaf0'
export const RIBBON_EDGE = '#6d4724'
export const SEED_FILL = '#5b3a1e'
export const SEED_STRIPE = '#f5dfb8'
export const SPROUT_STEM = '#2f6b4f'
export const SPROUT_LEAF = '#4f8a3c'
export const INK_BLOT = '#472a18'
export const WAX_SEAL = '#b3431f'

/** 놋쇠 종 모양 키·게이지 색 */
export const BRASS_TOP = '#e3b04b'
export const BRASS_HI = '#f7d882'
export const BRASS_SHADE = '#8f6018'
export const BRASS_DASH = '#2f6b4f'
export const BRASS_DASH_HI = '#62a856'
export const GAUGE_TRACK = '#f3e4c6'
export const GAUGE_DOT = '#b3431f'
export const GAUGE_DASH = '#2f6b4f'

/** 종이 판 위 공용 글자(ResultStrip 넛지 등) --neon-* 보정(이 게임 판만) */
export const NEON_ON_PAPER: Record<string, string> = {
  '--neon-cyan': '#1d6a86',
  '--neon-magenta': '#a2386a',
  '--neon-lime': 'var(--garden-leaf-text)',
  '--neon-amber': '#875300',
  '--neon-purple': '#6a4aa5',
  '--neon-blue': '#3a57b0',
  '--neon-red': 'var(--garden-coral-text)',
  '--neon-green': 'var(--garden-leaf-text)',
}

export function symbolGlyph(s: MorseSymbol): string {
  return s === '.' ? '•' : '—'
}

export function patternText(pattern: readonly MorseSymbol[]): string {
  return pattern.length ? pattern.map(symbolGlyph).join(' ') : '\u00a0'
}

/**
 * 글자 아래 부호 패턴: 점 = 작은 씨앗, 대시 = 가로 줄기 그림 기호(시각 높이 14px급, 46px 폭 안에 4기호도 여유 있게 들어감).
 * 스크린리더·테스트가 기호를 그대로 읽을 수 있게 sr-only 13px 글자(`• —`)를 함께 둔다.
 */
export const MorsePatternGlyphs = memo(function MorsePatternGlyphs({
  pattern,
  variant = 'target',
  testId,
}: {
  pattern: readonly MorseSymbol[]
  variant?: 'target' | 'entered'
  testId?: string
}) {
  const fill = variant === 'entered' ? CORAL_TEXT : INK
  const stroke = variant === 'entered' ? INK : INK
  return (
    <span
      data-testid={testId}
      data-part={variant === 'entered' ? 'entered-glyphs' : 'pattern-glyphs'}
      className="inline-flex h-4 items-center justify-center gap-1 text-[13px] leading-none"
    >
      {pattern.map((s, i) =>
        s === '.' ? (
          <svg
            key={i}
            viewBox="0 0 10 10"
            className="h-2.5 w-2.5 shrink-0"
            aria-hidden="true"
          >
            <circle cx="5" cy="5" r="3.8" fill={fill} stroke={stroke} strokeWidth="0.8" />
          </svg>
        ) : (
          <svg
            key={i}
            viewBox="0 0 18 10"
            className="h-2.5 w-4 shrink-0"
            aria-hidden="true"
          >
            <rect x="1" y="2.2" width="16" height="5.6" rx="2.8" fill={variant === 'entered' ? LEAF_EDGE : fill} stroke={stroke} strokeWidth="0.8" />
          </svg>
        ),
      )}
      <span className="sr-only text-[13px]">{patternText(pattern)}</span>
    </span>
  )
})

/** 종이 리본 위 도장 하나: 점 = 씨앗, 대시 = 새싹 줄기 */
const RibbonStampSvg = memo(function RibbonStampSvg({
  symbol,
  kind,
  fresh,
  reduced,
}: {
  symbol: MorseSymbol
  kind: 'ok' | 'mistake' | 'preview'
  fresh: boolean
  reduced: boolean
}) {
  const anim: CSSProperties | undefined =
    fresh && !reduced
      ? { animation: `mr-stamp-in ${FEEL_MS.stamp}ms cubic-bezier(.25,1.5,.4,1) both` }
      : undefined
  const isMistake = kind === 'mistake'
  const isPreview = kind === 'preview'

  if (symbol === '.') {
    return (
      <svg
        viewBox="0 0 22 24"
        className="h-6 w-5 shrink-0"
        aria-hidden="true"
        data-stamp="seed"
        data-stamp-kind={kind}
        style={anim}
      >
        <g transform="rotate(-18 11 12)" opacity={isPreview ? 0.65 : 1}>
          <path
            d="M11 3 C16.5 7.5 17 16.5 11 21 C5 16.5 5.5 7.5 11 3 Z"
            fill={isMistake ? WAX_SEAL : SEED_FILL}
            stroke={INK}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path
            d="M11 7 L11 17.5"
            stroke={SEED_STRIPE}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </g>
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 38 24"
      className="h-6 w-9 shrink-0"
      aria-hidden="true"
      data-stamp="sprout"
      data-stamp-kind={kind}
      style={anim}
    >
      <g opacity={isPreview ? 0.72 : 1}>
        {/* 가로 새싹 줄기(대시) */}
        <rect
          x="2.5"
          y="10.5"
          width="31"
          height="5.5"
          rx="2.75"
          fill={isMistake ? WAX_SEAL : SPROUT_STEM}
          stroke={INK}
          strokeWidth="1.5"
        />
        {/* 오른쪽 끝 작은 잎 두 장 */}
        <path
          d="M27 10.5 C26.5 5.5 31 3.5 34.5 5.5 C34 9 30.5 10.8 27 10.5 Z"
          fill={isMistake ? WAX_SEAL : SPROUT_LEAF}
          stroke={INK}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path
          d="M21 10.5 C20 6.5 16 5 13.5 7 C14.5 9.8 18 10.8 21 10.5 Z"
          fill={isMistake ? WAX_SEAL : SPROUT_LEAF}
          stroke={INK}
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
})

/** 틀림 시 종이 리본에 번지는 잉크 얼룩 */
function InkBlotSvg({ reduced }: { reduced: boolean }) {
  return (
    <svg
      viewBox="0 0 64 36"
      className="pointer-events-none h-9 w-16 shrink-0"
      aria-hidden="true"
      data-fx="ink-blot"
      style={
        reduced
          ? undefined
          : { animation: `mr-ink-blot ${FEEL_MS.inkBlot}ms ease-out both` }
      }
    >
      <path
        d="M18 17 C16 9 25 6 31 11 C36 6 47 8 46 16 C52 19 50 28 41 26 C37 32 25 32 23 25 C15 26 12 20 18 17 Z"
        fill={INK_BLOT}
        opacity="0.82"
      />
      <circle cx="11" cy="11" r="2.6" fill={WAX_SEAL} opacity="0.88" />
      <circle cx="53" cy="12" r="2.1" fill={INK_BLOT} opacity="0.75" />
      <circle cx="55" cy="26" r="2.8" fill={WAX_SEAL} opacity="0.82" />
      <circle cx="13" cy="27" r="1.9" fill={INK_BLOT} opacity="0.7" />
    </svg>
  )
}

/** 단어 완성 시 리본이 말려 날아가는 씨앗 봉투 */
function SeedEnvelopeFx({ word, reduced }: { word: string; reduced: boolean }) {
  return (
    <div
      data-fx="seed-envelope"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
      style={
        reduced
          ? undefined
          : { animation: `mr-envelope-fly ${FEEL_MS.envelopeFly}ms cubic-bezier(.22,.85,.35,1) both` }
      }
    >
      <div
        className="flex items-center gap-2 rounded-lg border-2 px-3 py-1 text-sm font-bold leading-none shadow-sm"
        style={{
          background: CREAM,
          borderColor: INK,
          color: LEAF_TEXT,
          boxShadow: `0 2px 0 ${DESK_EDGE}`,
        }}
      >
        <svg viewBox="0 0 32 22" className="h-5 w-7 shrink-0" aria-hidden="true">
          <rect x="1.5" y="2" width="29" height="18" rx="3" fill={DESK_PAPER} stroke={INK} strokeWidth="1.8" />
          <path d="M2.5 3.5 L16 12.5 L29.5 3.5" fill="none" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="16" cy="12.5" r="3.6" fill={WAX_SEAL} stroke={INK} strokeWidth="1.2" />
          <circle cx="16" cy="12.5" r="1.3" fill={BRASS_HI} />
        </svg>
        <span>Sent {word}</span>
      </div>
    </div>
  )
}

/**
 * 판 위 고정 높이(h-11) 크림 종이 리본: 친 기호를 씨앗(점)·새싹 줄기(대시) 도장으로 찍는다.
 * 높이가 고정이라 도장·잉크 얼룩·씨앗 봉투 연출 중에도 전신 키 y가 0px 움직인다.
 * 오른쪽 정렬(justify-end)로 오래된 왼쪽 도장만 자연스럽게 밀려나고, 최신 도장과 실시간 hold preview는 390px에서도
 * 항상 리본 안쪽에 온전히 남는다. hold preview 슬롯은 고정 폭(w-9 min-w-[36px])이라 점→대시 전환 시 흔들림이 없다.
 */
export const PaperRibbon = memo(function PaperRibbon({
  stamps,
  holding,
  dashZone,
  mistakeFxSeq,
  sentWord,
  reduced,
}: {
  stamps: readonly RibbonStamp[]
  holding: boolean
  dashZone: boolean
  mistakeFxSeq: number | null
  sentWord: { seq: number; word: string } | null
  reduced: boolean
}) {
  const showLegend = stamps.length === 0 && !holding && mistakeFxSeq === null && sentWord === null

  return (
    <div
      data-testid="morse-ribbon"
      data-part="paper-ribbon"
      className="relative mb-3 flex h-11 w-full items-center"
    >
      {/* 좌우 놋쇠 종이 가이드 클립 */}
      <span
        aria-hidden="true"
        className="h-7 w-2 shrink-0 rounded-l-sm border border-r-0"
        style={{ background: BRASS_TOP, borderColor: DESK_EDGE }}
      />
      <div
        data-part="ribbon-track"
        className={`relative flex h-10 flex-1 items-center overflow-hidden rounded-sm border-y-2 px-3 ${
          showLegend ? 'justify-center' : 'justify-end'
        }`}
        style={{
          background: RIBBON_BG,
          borderColor: RIBBON_EDGE,
          boxShadow: `inset 0 2px 0 rgba(74, 46, 20, 0.08), inset 0 -2px 0 rgba(74, 46, 20, 0.08)`,
        }}
      >
        {/* 위아래 작은 종이 펀치 구멍 장식 */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-0.5 h-[2px] opacity-35"
          style={{
            backgroundImage: `radial-gradient(circle, ${RIBBON_EDGE} 1px, transparent 1px)`,
            backgroundSize: '10px 2px',
          }}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 bottom-0.5 h-[2px] opacity-35"
          style={{
            backgroundImage: `radial-gradient(circle, ${RIBBON_EDGE} 1px, transparent 1px)`,
            backgroundSize: '10px 2px',
          }}
        />

        {showLegend ? (
          <span className="text-[13px] font-medium" style={{ color: INK_SOFT }}>
            Seed = dot · Sprout = dash
          </span>
        ) : (
          <div className="flex shrink-0 items-center justify-end gap-1.5">
            {stamps.map((s, idx) => (
              <RibbonStampSvg
                key={s.id}
                symbol={s.symbol}
                kind={s.kind}
                fresh={idx === stamps.length - 1}
                reduced={reduced}
              />
            ))}
            <span
              data-part="ribbon-preview-slot"
              className="inline-flex h-6 w-9 min-w-[36px] shrink-0 items-center justify-center"
            >
              {holding && (
                <RibbonStampSvg
                  symbol={dashZone ? '-' : '.'}
                  kind="preview"
                  fresh={false}
                  reduced={reduced}
                />
              )}
            </span>
          </div>
        )}

        {mistakeFxSeq !== null && (
          <div
            key={`blot-${mistakeFxSeq}`}
            className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2"
          >
            <InkBlotSvg reduced={reduced} />
          </div>
        )}
      </div>
      <span
        aria-hidden="true"
        className="h-7 w-2 shrink-0 rounded-r-sm border border-l-0"
        style={{ background: BRASS_TOP, borderColor: DESK_EDGE }}
      />

      {sentWord !== null && (
        <SeedEnvelopeFx key={`env-${sentWord.seq}`} word={sentWord.word} reduced={reduced} />
      )}
    </div>
  )
})

/**
 * 나무 받침 + 놋쇠 종 모양 전신 키(고정 높이 h-24 안).
 * - 누르면 놋쇠 종 키가 아래로 내려가고 그림자가 줄어든다.
 * - 점/대시 경계를 넘으면 놋쇠 고리가 잎색으로 바뀌고 게이지 바가 채워진다('지금 떼면 대시').
 * - 라벨은 크림 명판 위에 진한 잉크 글자(14px, 대비 > 13:1).
 */
export const TelegraphKeyArt = memo(function TelegraphKeyArt({
  holding,
  dashZone,
  label,
  lost,
  reduced,
}: {
  holding: boolean
  dashZone: boolean
  label: string
  lost: boolean
  reduced: boolean
}) {
  const bellColor = lost ? '#9c866a' : holding && dashZone ? BRASS_DASH : BRASS_TOP
  const bellHi = lost ? '#bfa98d' : holding && dashZone ? BRASS_DASH_HI : BRASS_HI
  const pressOffset = holding && !lost ? (reduced ? 2 : 5) : 0

  return (
    <div
      data-part="telegraph-key-art"
      data-holding={holding ? '' : undefined}
      data-dash-zone={holding && dashZone ? '' : undefined}
      className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-lg px-3 pb-5 pt-2"
      style={{
        background: `linear-gradient(180deg, ${DESK_WOOD} 0%, ${DESK_PLANK} 100%)`,
        boxShadow: `inset 0 2px 0 rgba(255, 243, 220, 0.25), inset 0 -3px 0 ${DESK_EDGE}`,
      }}
    >
      {/* 좌우 놋쇠 나사 못 */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-2.5 h-2.5 w-2.5 rounded-full border"
        style={{ background: BRASS_TOP, borderColor: DESK_EDGE }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full border"
        style={{ background: BRASS_TOP, borderColor: DESK_EDGE }}
      />

      {/* 중앙: 놋쇠 종 모양 키 + 크림 명판 라벨 */}
      <div className="relative z-10 flex flex-1 items-center justify-center gap-3">
        <svg
          viewBox="0 0 64 46"
          className="h-11 w-16 shrink-0 overflow-visible"
          aria-hidden="true"
          data-part="brass-bell-key"
        >
          {/* 바닥 접점 그림자 — 누르면 줄어든다 */}
          <ellipse
            cx="32"
            cy="41"
            rx={holding && !lost ? 17 : 22}
            ry={holding && !lost ? 3.2 : 4.5}
            fill={DESK_EDGE}
            opacity={holding && !lost ? 0.55 : 0.35}
          />
          {/* 접점 받침(모루) */}
          <rect x="14" y="34" width="36" height="6" rx="3" fill={BRASS_SHADE} stroke={DESK_EDGE} strokeWidth="1.8" />
          {/* 움직이는 놋쇠 종 모양 키 뭉치 */}
          <g
            style={{
              transform: `translateY(${pressOffset}px)`,
              transition: reduced ? undefined : 'transform 60ms ease-out',
            }}
          >
            {/* 대시 경계 넘김 반짝 고리 */}
            {holding && dashZone && !lost && (
              <ellipse
                cx="32"
                cy="20"
                rx="23"
                ry="13"
                fill="none"
                stroke={BRASS_HI}
                strokeWidth="2.4"
                data-part="dash-ring"
                style={
                  reduced
                    ? undefined
                    : { animation: `mr-dash-cross ${FEEL_MS.dashCross}ms ease-out both` }
                }
              />
            )}
            {/* 놋쇠 지렛대 팔 */}
            <rect x="6" y="25" width="52" height="5" rx="2.5" fill={BRASS_TOP} stroke={DESK_EDGE} strokeWidth="1.6" />
            {/* 종 모양 놋쇠 손잡이 */}
            <path
              d="M17 25 C17 12 22 7 32 7 C42 7 47 12 47 25 Z"
              fill={bellColor}
              stroke={DESK_EDGE}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* 종 꼭지 + 광택 */}
            <circle cx="32" cy="6" r="3.5" fill={bellHi} stroke={DESK_EDGE} strokeWidth="1.6" />
            <path
              d="M23 19 C23 13.5 26 11 30 10.5"
              fill="none"
              stroke={bellHi}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            {/* 대시 구간 진입 시 종 위 새싹 표시 */}
            {holding && dashZone && !lost && (
              <path
                d="M32 22 L32 14 M32 17 C29 14.5 26.5 15 26 17.5 C28 18.5 30.5 18 32 17 M32 16 C35 13.5 37.5 14 38 16.5 C36 17.5 33.5 17 32 16"
                fill={BRASS_HI}
                stroke={DESK_EDGE}
                strokeWidth="1.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </g>
        </svg>

        <span
          data-part="key-label"
          aria-hidden={lost ? true : undefined}
          className={`rounded-md border-2 px-3 py-1 text-sm font-extrabold leading-none tracking-wide ${lost ? 'invisible' : ''}`}
          style={{
            background: holding && dashZone && !lost ? LEAF_BG : CREAM,
            borderColor: holding && dashZone && !lost ? LEAF_EDGE : DESK_EDGE,
            color: holding && dashZone && !lost ? LEAF_TEXT : INK,
          }}
        >
          {label}
        </span>
      </div>
    </div>
  )
})
