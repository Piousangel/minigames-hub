import type { ReactNode } from 'react'

/**
 * 정원 손그림 글리프(#291) — 공용 결과 덮개·점수 올리기 칸·Daily 안내에 남아 있던 이모지(🏆·🗓️·🔥·🎉·☕·❄️…)와
 * '▶'·'→'·'★' 글리프를 대신한다. 리마스터(#283·#286·#288)와 같은 결: 갈색 잉크 외곽선(#5b3a1e) + 셀 셰이딩 2톤 + 하이라이트.
 *
 * - viewBox 24×24. 'md'(≥20px)는 셰이딩·하이라이트까지, 'sm'(≤18px, 기본)은 **단순판** — 디테일을 빼고 선을 굵게 해
 *   글자 옆 1em 크기에서도 뭉개지지 않는다.
 * - 크림 판(정원 페이지)과 보라 밤 판(data-garden-board) 양쪽에서 읽히도록 면은 밝은 정원 팔레트로 채운다(선만 쓰지 않는다).
 * - 전부 장식(aria-hidden·focusable=false): 뜻은 옆의 글자와 감싼 링크·버튼 이름이 맡는다.
 */
export type GardenGlyphName =
  | 'next' // 다음 게임 — 오른쪽을 가리키는 나무 팻말
  | 'trophy' // 리더보드·Champion — 금빛 화분 트로피
  | 'calendar' // Game Trio(옛 Daily Three) — 새싹 달력
  | 'flame' // 연속 판(RUN)·연속 일 — 손그림 불꽃
  | 'compass' // Explorer — 잎 바늘 나침반
  | 'bolt' // Marathon — 번개
  | 'bloom' // 축하(마일스톤) — 활짝 핀 꽃
  | 'cup' // 후원 — 찻잔
  | 'check' // 제출 완료 — 잎 체크
  | 'frost' // 스트릭 보호 — 눈송이
  | 'star' // Original — 별
  | 'gift' // 내일의 스포트라이트 — 리본 묶은 씨앗 꾸러미
  | 'chevron' // 링크 끝 — 꺾쇠
  | 'drag' // 끄는 조작(GOAL 띠, #359) — 네 방향 화살표 + 씨앗 손잡이(예전 ✋ 이모지)

export const INK = '#5b3a1e'

type Draw = (detail: boolean) => ReactNode

const GLYPHS: Record<GardenGlyphName, Draw> = {
  next: (d) => (
    <>
      <path d="M10.5 15.5v6" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M3 6.5h12.5l5 4.5-5 4.5H3z" fill="#e2aa70" />
      {d && <path d="M4.5 12.8h10.6l3-2.2" fill="none" stroke="#c88a4e" strokeWidth="1.6" strokeLinecap="round" />}
      {d && <path d="M5 8.6h8" stroke="#f6d3a6" strokeWidth="1.4" strokeLinecap="round" />}
      <path d="M3 6.5h12.5l5 4.5-5 4.5H3z" fill="none" />
    </>
  ),
  trophy: (d) => (
    <>
      <path d="M7.5 6.5c-3 0-4 1.6-3.6 3.4.4 1.8 2.2 2.8 4.4 2.8M16.5 6.5c3 0 4 1.6 3.6 3.4-.4 1.8-2.2 2.8-4.4 2.8" fill="none" />
      <path d="M6.5 3.5h11v4.2c0 3.6-2.4 6.3-5.5 6.3s-5.5-2.7-5.5-6.3z" fill="#ffc933" />
      {d && <path d="M8.4 5.6v2.2c0 1.6.6 3 1.6 3.9" fill="none" stroke="#fff1b8" strokeWidth="1.4" strokeLinecap="round" />}
      {d && <path d="M15.6 5c0 4-1.2 6.6-3.6 7.6 2.4-.2 4.4-2 5-4.6z" fill="#e39f12" stroke="none" />}
      <path d="M12 14v3.2" fill="none" />
      <path d="M8 20.5c0-2 1.8-3.3 4-3.3s4 1.3 4 3.3z" fill="#a8693a" />
    </>
  ),
  calendar: (d) => (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.6" fill="#fff3dc" />
      <path d="M3.5 7.6A2.6 2.6 0 0 1 6.1 5h11.8a2.6 2.6 0 0 1 2.6 2.6V10h-17z" fill="#e8607a" />
      <path d="M8 3.3v3.4M16 3.3v3.4" fill="none" />
      {[7.5, 12, 16.5].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 17.6v-2.4`} stroke="#3f7a3a" strokeWidth={d ? 1.5 : 1.9} strokeLinecap="round" />
          <circle cx={x} cy={d ? 14.2 : 14.4} r={d ? 1.7 : 1.9} fill={['#f2b52e', '#6fae5a', '#8fa8ee'][i]} strokeWidth={d ? 1.1 : 1.4} />
        </g>
      ))}
    </>
  ),
  flame: (d) => (
    <>
      <path
        d="M12 2.8c.6 3.2 5.8 5.2 5.8 10.6a5.8 5.8 0 0 1-11.6 0c0-2.6 1.2-4.2 2.4-5.4.2 1.6.8 2.6 1.8 3.2-.2-3.6.4-6.2 1.6-8.4z"
        fill="#e8643f"
      />
      <path d="M12 12.2c1.8 1.6 3 3 3 4.6a3 3 0 0 1-6 0c0-1.6 1.2-3 3-4.6z" fill="#ffc933" strokeWidth={d ? 1.2 : 1.5} />
      {d && <path d="M8.6 13.6c0-1 .3-1.8.8-2.6" fill="none" stroke="#f7a27f" strokeWidth="1.2" strokeLinecap="round" />}
    </>
  ),
  compass: (d) => (
    <>
      <circle cx="12" cy="12" r="8.8" fill="#fff3dc" />
      {d && <circle cx="12" cy="12" r="6.6" fill="none" stroke="#e7cfa4" strokeWidth="1.2" />}
      <path d="M12 4.8c1.8 2.6 2.4 4.8 2.4 7.2H9.6c0-2.4.6-4.6 2.4-7.2z" fill="#6fae5a" strokeWidth={d ? 1.3 : 1.6} />
      <path d="M12 19.2c-1.8-2.6-2.4-4.8-2.4-7.2h4.8c0 2.4-.6 4.6-2.4 7.2z" fill="#e8607a" strokeWidth={d ? 1.3 : 1.6} />
      <circle cx="12" cy="12" r="1.3" fill={INK} stroke="none" />
    </>
  ),
  bolt: (d) => (
    <>
      <path d="M13.8 2.8 5.6 13.4h5.6l-1.4 7.8 8.6-11h-5.8z" fill="#ffc933" />
      {d && <path d="M12.4 6.2 8.6 11.2" fill="none" stroke="#fff1b8" strokeWidth="1.3" strokeLinecap="round" />}
    </>
  ),
  bloom: (d) => {
    const n = d ? 8 : 6
    return (
      <>
        {Array.from({ length: n }, (_, i) => (
          <ellipse
            key={i}
            cx="12"
            cy="6"
            rx={d ? 2.6 : 3.1}
            ry="4.4"
            fill={i % 2 ? '#e8607a' : '#f58fa2'}
            strokeWidth={d ? 1.2 : 1.5}
            transform={`rotate(${(360 / n) * i} 12 12)`}
          />
        ))}
        <circle cx="12" cy="12" r="3.4" fill="#ffc933" />
        {d && <path d="M10.4 11.2a2 2 0 0 1 1.4-1.2" fill="none" stroke="#fff1b8" strokeWidth="1.1" strokeLinecap="round" />}
      </>
    )
  },
  cup: (d) => (
    <>
      <path d="M17 10.5h1.6a2.6 2.6 0 0 1 0 5.2h-2.4" fill="none" />
      <path d="M4.5 8.5h13v4.8c0 3.6-2.9 6.2-6.5 6.2s-6.5-2.6-6.5-6.2z" fill="#fff3dc" />
      {d && <path d="M5.6 11.6h10.8" stroke="#e8607a" strokeWidth="1.6" strokeLinecap="round" />}
      <path d="M3 21h16" fill="none" />
      {d && <path d="M9 2.8c-1 1.2 1 2 0 3.4M13 2.8c-1 1.2 1 2 0 3.4" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />}
    </>
  ),
  check: (d) => (
    <>
      <path
        d="M3.6 12.6c2.2-.4 4.4.8 5.6 3.4 2.4-5.4 6.4-9.2 11.2-10.8-3.4 3-6.6 8-8.4 13.6-1.6.2-2.4-.2-3-1.2-1.4-2-3-3.6-5.4-5z"
        fill="#6fae5a"
      />
      {d && <path d="M10.6 16.4c1.8-4 4.2-7 7-9" fill="none" stroke="#3f7a3a" strokeWidth="1.2" strokeLinecap="round" />}
    </>
  ),
  frost: (d) => (
    <>
      <circle cx="12" cy="12" r="9" fill="#dcecff" />
      <path d="M12 5.2v13.6M6.1 8.6l11.8 6.8M6.1 15.4l11.8-6.8" fill="none" stroke="#3a57b0" strokeWidth={d ? 1.6 : 2} />
      {d && <path d="M10.4 6.6 12 8l1.6-1.4M10.4 17.4 12 16l1.6 1.4" fill="none" stroke="#3a57b0" strokeWidth="1.2" />}
    </>
  ),
  star: (d) => (
    <>
      <path d="M12 3.2l2.6 5.4 5.8.8-4.2 4.1 1 5.8L12 16.6l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill="#ffc933" />
      {d && <path d="M9.6 10.2l1.6-3" fill="none" stroke="#fff1b8" strokeWidth="1.3" strokeLinecap="round" />}
    </>
  ),
  gift: (d) => (
    <>
      <rect x="4" y="10" width="16" height="10.5" rx="1.8" fill="#e8607a" />
      <rect x="3" y="7" width="18" height="4" rx="1.4" fill="#f58fa2" />
      <path d="M12 7v13.5" fill="none" stroke="#ffc933" strokeWidth={d ? 2.6 : 3} strokeLinecap="butt" />
      <path d="M12 7c-1.4-3-5-3.6-5.4-1.6C6.2 7 9.6 7 12 7zm0 0c1.4-3 5-3.6 5.4-1.6C17.8 7 14.4 7 12 7z" fill="#ffc933" />
      {d && <path d="M5.6 13h4" stroke="#f7a1b2" strokeWidth="1.3" strokeLinecap="round" />}
    </>
  ),
  chevron: () => <path d="M9.5 6l6 6-6 6" fill="none" strokeWidth="2.4" />,
  drag: (d) => (
    <>
      <path d="M12 3.5v17M3.5 12h17M9.2 6.3 12 3.5l2.8 2.8M9.2 17.7l2.8 2.8 2.8-2.8M6.3 9.2 3.5 12l2.8 2.8M17.7 9.2l2.8 2.8-2.8 2.8" fill="none" />
      <circle cx="12" cy="12" r={d ? 3.2 : 3.4} fill="#e2aa70" />
      {d && <path d="M10.8 10.6a1.6 1.6 0 0 1 1.6-.9" fill="none" stroke="#f6d3a6" strokeWidth="1.2" />}
    </>
  ),
}

/** 정원 글리프. size 'sm'(기본) = 글자 옆 단순판, 'md' = 디테일판. className으로 크기(h-4 w-4 등)를 준다. */
export function GardenGlyph({
  name,
  size = 'sm',
  className = 'inline-block h-[1.15em] w-[1.15em] shrink-0 align-[-0.2em]',
}: {
  name: GardenGlyphName
  size?: 'sm' | 'md'
  className?: string
}) {
  const detail = size === 'md'
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      data-glyph={name}
      className={className}
      stroke={INK}
      strokeWidth={detail ? 1.6 : 2}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {GLYPHS[name](detail)}
    </svg>
  )
}

export const GARDEN_GLYPH_NAMES = Object.keys(GLYPHS) as GardenGlyphName[]
