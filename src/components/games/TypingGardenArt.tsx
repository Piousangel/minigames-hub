import type { ReactNode } from 'react'
import type { FlowerKind } from '@/lib/games/typing/engine'

/**
 * Typing 정원 타자(#285) — 손그림 톤 SVG 꽃 5종 + 시든 잎 + 새싹. 갈색 잉크 외곽선(#5b3a1e) + 셀 셰이딩 2톤.
 * 장식이라 aria-hidden: 맞힘·틀림 수는 화면의 글자(정확도·단어 수)가 맡는다.
 * viewBox 24×32 — 꽃 머리는 위쪽, 줄기·잎은 아래쪽(화단 흙에 꽂힌 모양).
 */
const INK = '#5b3a1e'
const line = { stroke: INK, strokeWidth: 1.3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

const stem = (
  <>
    <path d="M12 31V16" fill="none" {...line} stroke="#3f7a3a" strokeWidth="2" />
    <path d="M12 26c-3.6-.4-6-2.6-6.6-5.6 3.2.2 5.8 2 6.6 5.6z" fill="#6fae5a" {...line} />
  </>
)

const FLOWERS: Record<FlowerKind, ReactNode> = {
  daisy: (
    <>
      {stem}
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse key={i} cx="12" cy="5.6" rx="2" ry="4" fill={i % 2 ? '#fff3dc' : '#fffaf0'} {...line} transform={`rotate(${i * 45} 12 10)`} />
      ))}
      <circle cx="12" cy="10" r="3" fill="#f2b52e" {...line} />
      <path d="M10.4 9.2a2 2 0 0 1 1.4-1.2" fill="none" stroke="#fde58a" strokeWidth="1" strokeLinecap="round" />
    </>
  ),
  tulip: (
    <>
      {stem}
      <path d="M6.4 4.4s1.8 2.2 3.2 2.4L12 2.6l2.4 4.2c1.4-.2 3.2-2.4 3.2-2.4 1 5.8-.6 11-5.6 11s-6.6-5.2-5.6-11z" fill="#e8607a" {...line} />
      <path d="M12 2.6l-2 6c.7 2.2 1.3 3.6 2 6.2.7-2.6 1.3-4 2-6.2z" fill="#c9455f" {...line} />
      <path d="M8.4 7.6c-.1 1.8.3 3.4 1.2 4.6" fill="none" stroke="#f7a1b2" strokeWidth="1" strokeLinecap="round" />
    </>
  ),
  poppy: (
    <>
      {stem}
      <path d="M12 3.2c3.6-1.8 8 .6 7.6 4.8-.3 3.6-3.4 6.4-7.6 6.4S4.7 11.6 4.4 8C4 3.8 8.4 1.4 12 3.2z" fill="#e0453a" {...line} />
      <path d="M12 3.4c-1.6 2-1.8 6.6 0 10.8M7.4 5.4c.4 2.6 2 5 4.6 6.4M16.6 5.4c-.4 2.6-2 5-4.6 6.4" fill="none" stroke="#a82c24" strokeWidth="1" strokeLinecap="round" />
      <circle cx="12" cy="8.4" r="2.2" fill="#3a2a22" {...line} />
      <path d="M6.6 6.6a4 4 0 0 1 2.2-2.4" fill="none" stroke="#f58a7e" strokeWidth="1" strokeLinecap="round" />
    </>
  ),
  bluebell: (
    <>
      <path d="M12 31V12c0-4 2.6-7 6-8" fill="none" {...line} stroke="#3f7a3a" strokeWidth="2" />
      <path d="M12 26c-3.6-.4-6-2.6-6.6-5.6 3.2.2 5.8 2 6.6 5.6z" fill="#6fae5a" {...line} />
      <path d="M13.4 6.4c-3 .2-5.4 2.6-5.6 6l-1.4 1.6 2.2.2 1 1.4 1.2-1.2 1.6.8.6-1.8 1.8-.8c.4-3-.2-5.4-1.4-6.2z" fill="#6f8fe0" {...line} />
      <path d="M17.6 3.2c-2.4-.4-4.6 1-5.2 3.6l-.8 1.4 1.6.4.8 1.2 1.2-.8 1.4.4.2-1.6 1.6-.8c.4-2-.2-3.4-.8-3.8z" fill="#8fa8ee" {...line} />
      <path d="M9.6 10.4c.2-.9.7-1.6 1.4-2.1" fill="none" stroke="#c8d6fa" strokeWidth="1" strokeLinecap="round" />
    </>
  ),
  sunflower: (
    <>
      {stem}
      <path d="M12 26c3.6-.4 6-2.6 6.6-5.6-3.2.2-5.8 2-6.6 5.6z" fill="#5c9a4b" {...line} />
      {Array.from({ length: 10 }, (_, i) => (
        <ellipse key={i} cx="12" cy="3.4" rx="2" ry="3.8" fill={i % 2 ? '#f2b52e' : '#f8cf4a'} {...line} transform={`rotate(${i * 36} 12 9)`} />
      ))}
      <circle cx="12" cy="9" r="3.8" fill="#8a5a2b" {...line} />
      <circle cx="11" cy="8.2" r=".7" fill={INK} />
      <circle cx="13.2" cy="8.8" r=".7" fill={INK} />
      <circle cx="11.8" cy="10.6" r=".7" fill={INK} />
    </>
  ),
}

/** 맞힌 단어 꽃 — data-kind로 종류를 남긴다(테스트·e2e). */
export function TypingFlower({ kind, className }: { kind: FlowerKind; className?: string }) {
  return (
    <svg viewBox="0 0 24 32" aria-hidden="true" data-kind={kind} className={className}>
      {FLOWERS[kind]}
    </svg>
  )
}

/** 틀린 단어 자리 — 고개 숙인 시든 잎. */
export function TypingWilt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 32" aria-hidden="true" data-wilt="" className={className}>
      <path d="M12 31v-9c0-4-2-6.6-5-7.4" fill="none" {...line} stroke="#8a7a4a" strokeWidth="1.8" />
      <path d="M7 14.6c-2.6.4-4.4 2.6-4.2 5.4 2.6-.2 4.6-2.2 4.2-5.4z" fill="#b59a5a" {...line} />
      <path d="M12 26c2.8-.2 4.8-1.8 5.4-4.2-2.6 0-4.6 1.4-5.4 4.2z" fill="#a98f52" {...line} />
    </svg>
  )
}

/** 아직 비어 있는 화단 칸 — 흙 둔덕. */
export function TypingMound({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 32" aria-hidden="true" className={className}>
      <path d="M5 31c.6-3 3.4-4.6 7-4.6s6.4 1.6 7 4.6z" fill="#7a5434" {...line} strokeWidth="1" />
      <circle cx="10" cy="29" r=".7" fill="#a47a52" />
      <circle cx="14" cy="28.4" r=".6" fill="#a47a52" />
    </svg>
  )
}

/** 단어 판 안 최근 정오 표시(✓/✗ 글자 대신) — 맞힘은 새싹, 틀림은 시든 잎. */
export function TypingMark({ ok }: { ok: boolean }) {
  return ok ? (
    <svg viewBox="0 0 16 16" aria-hidden="true" data-mark="ok" className="inline-block h-4 w-4 self-center">
      <path d="M8 15V8" fill="none" stroke="#6fbf5a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M8 9C8 5.6 5.6 3.4 2.4 3.6 2.4 6.8 4.6 9 8 9z" fill="#6fbf5a" />
      <path d="M8 8c0-2.8 2-4.6 4.8-4.4 0 2.8-2 4.6-4.8 4.4z" fill="#9ad67e" />
    </svg>
  ) : (
    <svg viewBox="0 0 16 16" aria-hidden="true" data-mark="miss" className="inline-block h-4 w-4 self-center">
      <path d="M8 15v-4.6c0-2.4-1.4-4-3.4-4.4" fill="none" stroke="#c9a46a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M4.6 6c-2 .2-3.2 1.8-3 3.8 1.8-.2 3.2-1.6 3-3.8z" fill="#c9a46a" />
    </svg>
  )
}
