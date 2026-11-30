import type { ReactNode } from 'react'

/**
 * Memory 정원 친구 8종(#280) — 손그림 톤 SVG. 갈색 잉크 외곽선(#5b3a1e) + 셀 셰이딩 2톤.
 * 장식이라 aria-hidden: 이름은 카드 버튼의 aria-label이 맡는다.
 */
const INK = '#5b3a1e'
const line = { stroke: INK, strokeWidth: 1.6, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

const ART: Record<string, ReactNode> = {
  sunflower: (
    <>
      {Array.from({ length: 10 }, (_, i) => (
        <ellipse key={i} cx="20" cy="8.6" rx="3.6" ry="7" fill={i % 2 ? '#f2b52e' : '#f8cf4a'} {...line} transform={`rotate(${i * 36} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="7.2" fill="#8a5a2b" {...line} />
      <circle cx="18" cy="18" r="1" fill="#5b3a1e" />
      <circle cx="22" cy="19" r="1" fill="#5b3a1e" />
      <circle cx="19.5" cy="22.4" r="1" fill="#5b3a1e" />
      <path d="M15.6 17.4a5.4 5.4 0 0 1 3.4-3.2" fill="none" stroke="#c48a4a" strokeWidth="1.4" strokeLinecap="round" />
    </>
  ),
  tulip: (
    <>
      <path d="M20 36V22" fill="none" {...line} stroke="#3f7a3a" strokeWidth="2.4" />
      <path d="M20 31c-5-1-8.5-4.5-9-9 4.6.6 8 3.4 9 9z" fill="#6fae5a" {...line} />
      <path d="M11.5 8.5c0 0 2.6 3 4.4 3.2L20 6l4.1 5.7c1.8-.2 4.4-3.2 4.4-3.2 1.3 7.6-.6 14.6-8.5 14.6s-9.8-7-8.5-14.6z" fill="#e8607a" {...line} />
      <path d="M20 6l-3 8.2c1 3 2 5 3 8.6 1-3.6 2-5.6 3-8.6z" fill="#c9455f" {...line} />
      <path d="M14.2 12.6c-.2 2.6.4 5 1.8 6.6" fill="none" stroke="#f7a1b2" strokeWidth="1.4" strokeLinecap="round" />
    </>
  ),
  ladybug: (
    <>
      <path d="M13 9.5l-2.6-3M27 9.5l2.6-3" fill="none" {...line} />
      <circle cx="20" cy="11.5" r="5" fill="#3a2a22" {...line} />
      <circle cx="18" cy="10.6" r="1" fill="#fff3dc" />
      <circle cx="22" cy="10.6" r="1" fill="#fff3dc" />
      <ellipse cx="20" cy="23" rx="11.5" ry="11" fill="#e0453a" {...line} />
      <path d="M20 12.4V34" fill="none" {...line} />
      <circle cx="14.4" cy="19.6" r="2.3" fill="#3a2a22" />
      <circle cx="25.6" cy="19.6" r="2.3" fill="#3a2a22" />
      <circle cx="15.2" cy="27" r="2" fill="#3a2a22" />
      <circle cx="24.8" cy="27" r="2" fill="#3a2a22" />
      <path d="M11.6 21.4a9 9 0 0 1 3-6" fill="none" stroke="#f58a7e" strokeWidth="1.4" strokeLinecap="round" />
    </>
  ),
  bee: (
    <>
      <ellipse cx="14.5" cy="12" rx="5.4" ry="7" fill="#e6f3ff" {...line} transform="rotate(-25 14.5 12)" />
      <ellipse cx="25.5" cy="12" rx="5.4" ry="7" fill="#e6f3ff" {...line} transform="rotate(25 25.5 12)" />
      <ellipse cx="20" cy="24" rx="11" ry="8.6" fill="#f8cf4a" {...line} />
      <path d="M16 16.2c-1.4 5-1.4 10.6 0 15.6M23.6 16.2c1.4 5 1.4 10.6 0 15.6" fill="none" stroke="#5b3a1e" strokeWidth="3" />
      <circle cx="11.6" cy="22.4" r="1.2" fill="#5b3a1e" />
      <path d="M31 24l3.2 0" fill="none" {...line} />
      <path d="M10.4 26.4c.8 1.4 2 2 3 2" fill="none" stroke="#5b3a1e" strokeWidth="1.2" strokeLinecap="round" />
    </>
  ),
  snail: (
    <>
      <path d="M4 32c0-3 2-5 6-5h18c3 0 5-3 6-7l2-.4c.6 6-2.4 12.4-9 12.4z" fill="#c8d98a" {...line} />
      <path d="M33.4 19.6l-1-5.4M35.4 19.4l1.4-5" fill="none" {...line} />
      <circle cx="32.4" cy="14" r="1.2" fill="#5b3a1e" />
      <circle cx="36.8" cy="14.2" r="1.2" fill="#5b3a1e" />
      <circle cx="18" cy="19.4" r="10" fill="#d9a066" {...line} />
      <path d="M18 19.4m0 0c1.6 0 2.4 1.4 1.8 2.6-.8 1.8-3.6 1.6-4.4-.2-1.2-2.4 1-5.2 3.8-5 3.4.2 5.2 3.8 4 7-1.4 3.6-6.4 4.4-9.2 1.8-3.6-3.4-2.2-9.6 2.2-11.2" fill="none" {...line} stroke="#8a5a2b" />
    </>
  ),
  mushroom: (
    <>
      <path d="M15 22h10l1.2 10.6c.2 1.6-1 2.6-2.6 2.6h-7.2c-1.6 0-2.8-1-2.6-2.6z" fill="#fff3dc" {...line} />
      <path d="M5 22c0-8.4 6.6-15 15-15s15 6.6 15 15z" fill="#d9534f" {...line} />
      <circle cx="13" cy="15.4" r="2.6" fill="#fff3dc" />
      <circle cx="21.6" cy="12" r="2" fill="#fff3dc" />
      <circle cx="27.6" cy="17.4" r="2.4" fill="#fff3dc" />
      <circle cx="18.8" cy="18.6" r="1.4" fill="#fff3dc" />
      <path d="M17.6 25.6v5" fill="none" stroke="#e2cfa8" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
  butterfly: (
    <>
      <path d="M20 13C16 4 5 4 5.4 12.6 5.8 19 14 20.4 20 18.6z" fill="#b48be0" {...line} />
      <path d="M20 13c4-9 15-9 14.6-.4C34.2 19 26 20.4 20 18.6z" fill="#b48be0" {...line} />
      <path d="M20 19c-5 0-12.6 2.4-11 9 1.4 5.4 8 3.6 11-3z" fill="#f2a6c8" {...line} />
      <path d="M20 19c5 0 12.6 2.4 11 9-1.4 5.4-8 3.6-11-3z" fill="#f2a6c8" {...line} />
      <circle cx="11.4" cy="12" r="2" fill="#fff3dc" />
      <circle cx="28.6" cy="12" r="2" fill="#fff3dc" />
      <path d="M20 11.4v18" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
      <path d="M19.4 10.6l-3-4.6M20.6 10.6l3-4.6" fill="none" {...line} />
    </>
  ),
  acorn: (
    <>
      <path d="M10.4 17.6h19.2c0 9.2-3.6 16.6-9.6 18.4-6-1.8-9.6-9.2-9.6-18.4z" fill="#c98a4b" {...line} />
      <path d="M14 21c.2 5 1.6 9 4 11.4" fill="none" stroke="#e3b27a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M8.6 18.4c0-5.6 5-9.4 11.4-9.4s11.4 3.8 11.4 9.4z" fill="#8a5a2b" {...line} />
      <path d="M12 14l4 4.4M16.4 11l5 7.4M21.6 10.4l4.6 8M26.6 12.4l3 6" fill="none" stroke="#6b4421" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M20 9V5.4c0-1 .8-1.6 1.8-1.4" fill="none" {...line} strokeWidth="2" />
    </>
  ),
}

export function GardenFriend({ kind, className }: { kind: string; className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" data-art={kind} className={className}>
      {ART[kind] ?? <circle cx="20" cy="20" r="8" fill="#f8cf4a" {...line} />}
    </svg>
  )
}
