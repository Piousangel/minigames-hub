import type { ReactNode } from 'react'
import type { PieceKind } from '@/lib/games/unblock/engine'

/**
 * Unblock 정원 길 트기(#287) — 손그림 톤 SVG. 갈색 잉크 외곽선(#5b3a1e) + 셀 셰이딩 2톤.
 * 장식이라 aria-hidden: 판의 뜻(레벨·이동 수·par)은 화면 글자와 aria-label이 맡는다.
 * 조각은 가로 기준(폭 len×100, 높이 100)으로 그리고, 세로 조각은 90° 돌린다.
 */
export const INK = '#5b3a1e'
const ink = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

/** 출구 줄 흙길 색 — 판 테두리의 출구 틈도 같은 색으로 메운다. */
export const PATH_SOIL = '#d9b47c'

function Oak({ w, birch }: { w: number; birch?: boolean }) {
  const body = birch ? '#efe6d2' : '#a8693a'
  const shade = birch ? '#d5c8ad' : '#87522c'
  const hi = birch ? '#fffaf0' : '#c98a55'
  return (
    <>
      <rect x="6" y="14" width={w - 12} height="72" rx="30" fill={body} {...ink} />
      <path d={`M24 64h${w - 60}c6 0 10 6 10 14H20c0-8 0-14 4-14z`} fill={shade} />
      <path d={`M30 26h${Math.max(10, w - 96)}`} fill="none" stroke={hi} strokeWidth="5" strokeLinecap="round" />
      {birch
        ? Array.from({ length: Math.round(w / 34) }, (_, i) => (
            <rect key={i} x={22 + i * 32} y={i % 2 ? 40 : 58} width={14 - (i % 3) * 3} height="5" rx="2" fill="#3d2f25" />
          ))
        : Array.from({ length: Math.round(w / 46) }, (_, i) => (
            <path key={i} d={`M${30 + i * 44} ${i % 2 ? 36 : 46}q8 8 0 18`} fill="none" stroke="#6b3f20" strokeWidth="3" strokeLinecap="round" />
          ))}
      {/* 잘린 끝 나이테 */}
      <ellipse cx={w - 28} cy="50" rx="18" ry="34" fill="#e8c48c" {...ink} />
      <ellipse cx={w - 28} cy="50" rx="10" ry="21" fill="none" stroke="#bf8a52" strokeWidth="2.5" />
      <ellipse cx={w - 28} cy="50" rx="3.5" ry="8" fill="#bf8a52" />
    </>
  )
}

function Hedge({ w }: { w: number }) {
  const xs: number[] = []
  for (let x = 34; x <= w - 30; x += 32) xs.push(x)
  if (xs[xs.length - 1] < w - 36) xs.push(w - 34)
  const cy = (i: number) => (i % 2 ? 50 : 44)
  return (
    <>
      {/* 겹친 덤불 — 잉크로 한 번 그리고 안쪽을 다시 칠해 겹친 선을 지운다 */}
      <rect x="10" y="20" width={w - 20} height="66" rx="30" fill="#4f8c3d" {...ink} />
      {xs.map((x, i) => (
        <circle key={`o${i}`} cx={x} cy={cy(i)} r="32" fill="#4f8c3d" {...ink} />
      ))}
      <rect x="13" y="23" width={w - 26} height="60" rx="27" fill="#4f8c3d" />
      {xs.map((x, i) => (
        <circle key={`f${i}`} cx={x} cy={cy(i)} r="29.5" fill="#4f8c3d" />
      ))}
      <path d={`M22 74c${(w - 44) / 2} 14 ${w - 44} 0 ${w - 44} 0`} fill="none" stroke="#3b6d2d" strokeWidth="6" strokeLinecap="round" />
      {xs.map((x, i) => (
        <circle key={`h${i}`} cx={x - 8} cy={cy(i) - 10} r="12" fill="#74b356" />
      ))}
      {xs.map((x, i) => (
        <circle key={`b${i}`} cx={x + 10} cy={cy(i) + 8} r="5.5" fill={i % 2 ? '#f2b52e' : '#e8607a'} stroke={INK} strokeWidth="1.5" />
      ))}
    </>
  )
}

const CRATE_FLOWERS = ['#f2b52e', '#e8607a', '#fff3dc', '#8fa8ee']

function Crate({ w }: { w: number }) {
  const heads: number[] = []
  for (let x = 30; x <= w - 26; x += 38) heads.push(x)
  return (
    <>
      {heads.map((x, i) => (
        <g key={i}>
          <path d={`M${x} 40V24`} stroke="#3f7a3a" strokeWidth="3" strokeLinecap="round" />
          <path d={`M${x} 34c-7 0-11-4-12-9 6 0 10 3 12 9z`} fill="#6fae5a" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx={x} cy="20" r="10" fill={CRATE_FLOWERS[i % CRATE_FLOWERS.length]} stroke={INK} strokeWidth="2" />
          <circle cx={x} cy="20" r="3.5" fill="#a0561b" />
        </g>
      ))}
      <rect x="8" y="38" width={w - 16} height="54" rx="6" fill="#c88a4e" {...ink} />
      <path d={`M10 65h${w - 20}`} stroke="#8c5a2e" strokeWidth="3" />
      <path d={`M16 74h${w - 32}`} stroke="#a7703e" strokeWidth="6" strokeLinecap="round" opacity="0.5" />
      <path d={`M26 40v50M${w - 26} 40v50`} stroke="#8c5a2e" strokeWidth="3" />
      <path d={`M18 46h${w - 36}`} stroke="#e2aa70" strokeWidth="4" strokeLinecap="round" />
    </>
  )
}

/** 일반 블록 조각. `len`·`dir`에 맞춘 viewBox로 칸을 꽉 채운다. */
export function GardenPiece({ kind, len, dir }: { kind: PieceKind; len: number; dir: 'h' | 'v' }) {
  const w = len * 100
  const body: ReactNode =
    kind === 'hedge' ? <Hedge w={w} /> : kind === 'crate' ? <Crate w={w} /> : <Oak w={w} birch={kind === 'birch'} />
  return (
    <svg
      aria-hidden="true"
      data-art={kind}
      viewBox={dir === 'h' ? `0 0 ${w} 100` : `0 0 100 ${w}`}
      preserveAspectRatio="none"
      className="block h-full w-full overflow-visible"
    >
      {dir === 'h' ? body : <g transform="translate(100 0) rotate(90)">{body}</g>}
    </svg>
  )
}

/** 목표 블록 = 빨간 무당벌레(머리가 오른쪽 정원 문을 본다). 가로 2칸. */
export function Ladybug() {
  return (
    <svg aria-hidden="true" data-art="ladybug" viewBox="0 0 200 100" preserveAspectRatio="none" className="block h-full w-full overflow-visible">
      {[48, 92, 132].map((x) => (
        <path key={x} d={`M${x} 16l-6-10M${x} 84l-6 10`} stroke="#2b1d17" strokeWidth="5" strokeLinecap="round" />
      ))}
      <path d="M176 36c8-12 14-20 20-22M176 64c8 12 14 20 20 22" fill="none" stroke="#2b1d17" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="170" cy="50" r="22" fill="#2b1d17" {...ink} />
      <circle cx="178" cy="40" r="5" fill="#fffaf0" />
      <circle cx="178" cy="60" r="5" fill="#fffaf0" />
      <ellipse cx="92" cy="50" rx="78" ry="40" fill="#d93a32" {...ink} />
      <path d="M22 64c18 20 110 26 140 2-4 12-30 22-70 22S26 78 22 64z" fill="#ad2a24" />
      <path d="M152 50H16" stroke="#2b1d17" strokeWidth="3.5" strokeLinecap="round" />
      {[
        [124, 30],
        [124, 70],
        [84, 25],
        [84, 75],
        [46, 36],
        [46, 64],
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="9" fill="#2b1d17" />
      ))}
      <ellipse cx="100" cy="24" rx="26" ry="5" fill="#fffaf0" opacity="0.45" />
    </svg>
  )
}

/** 판 바닥: 잔디 체크 화단 + 출구 줄 흙길·디딤돌. 6×6, viewBox 600. */
export function GardenBed({ grid, exitRow }: { grid: number; exitRow: number }) {
  const cell = 600 / grid
  return (
    <svg aria-hidden="true" data-art="bed" viewBox="0 0 600 600" preserveAspectRatio="none" className="block h-full w-full">
      {Array.from({ length: grid * grid }, (_, i) => {
        const r = Math.floor(i / grid)
        const c = i % grid
        return <rect key={i} x={c * cell} y={r * cell} width={cell} height={cell} fill={(r + c) % 2 ? '#8cc463' : '#9ccf72'} />
      })}
      {/* 풀잎 무늬 */}
      {Array.from({ length: grid * grid }, (_, i) => {
        const r = Math.floor(i / grid)
        const c = i % grid
        if (r === exitRow || (r * 7 + c * 3) % 4 !== 0) return null
        const x = c * cell + 30 + ((r * 13 + c * 29) % 40)
        const y = r * cell + 60
        return <path key={`g${i}`} d={`M${x} ${y}l-4-12M${x} ${y}l1-14M${x} ${y}l6-11`} stroke="#6aa64a" strokeWidth="3" strokeLinecap="round" />
      })}
      <rect x="0" y={exitRow * cell + 8} width="600" height={cell - 16} fill={PATH_SOIL} />
      <path d={`M0 ${exitRow * cell + 8}h600M0 ${(exitRow + 1) * cell - 8}h600`} stroke="#b88d55" strokeWidth="3" strokeDasharray="14 10" />
      {Array.from({ length: grid }, (_, c) => (
        <ellipse key={`s${c}`} cx={c * cell + cell / 2} cy={exitRow * cell + cell / 2} rx="22" ry="14" fill="#cfc6b4" stroke="#9b8d75" strokeWidth="3" />
      ))}
      {/* 칸 경계 — 옅은 잉크 */}
      {Array.from({ length: grid - 1 }, (_, i) => (
        <path key={`l${i}`} d={`M${(i + 1) * cell} 0V600M0 ${(i + 1) * cell}H600`} stroke={INK} strokeOpacity="0.12" strokeWidth="2" />
      ))}
    </svg>
  )
}

/** 출구 밖 정원 문: 문기둥 둘 + 바깥으로 열린 문짝 + 깜빡이는 길 표시. */
export function GardenGate({ pulse }: { pulse: boolean }) {
  return (
    <svg aria-hidden="true" data-art="gate" viewBox="0 0 24 64" className="block h-full w-full overflow-visible">
      <path d="M3 9l17-7v14L3 20z" fill="#e2b27a" stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M8 7v11M13 5v11M17 3.5v11" stroke="#a8693a" strokeWidth="1.4" />
      <rect x="0" y="0" width="6" height="14" rx="1.5" fill="#8a5a33" stroke={INK} strokeWidth="1.5" />
      <rect x="0" y="50" width="6" height="14" rx="1.5" fill="#8a5a33" stroke={INK} strokeWidth="1.5" />
      <g className={pulse ? 'anim-pulse' : ''} style={{ transformOrigin: '14px 32px' }}>
        <path d="M9 25l7 7-7 7" fill="none" stroke="#d93a32" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

const PETALS = ['#f2b52e', '#e8607a', '#8fa8ee']

/** 꽃 한 송이(피었으면 색 꽃잎, 아니면 닫힌 봉오리). viewBox 24×28. */
export function BloomFlower({ open, i }: { open: boolean; i: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 28" className="h-full w-full" data-open={open ? '1' : '0'}>
      <path d="M12 27V14" stroke="#3f7a3a" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 23c-3.4-.3-5.6-2.3-6.2-5 3 .2 5.4 1.8 6.2 5z" fill="#6fae5a" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
      {open ? (
        <>
          {Array.from({ length: 6 }, (_, k) => (
            <ellipse key={k} cx="12" cy="4.2" rx="2.6" ry="4" fill={PETALS[i % PETALS.length]} stroke={INK} strokeWidth="1" transform={`rotate(${k * 60} 12 9)`} />
          ))}
          <circle cx="12" cy="9" r="2.8" fill="#a0561b" stroke={INK} strokeWidth="1" />
        </>
      ) : (
        <path d="M12 6c2.6 1.6 3.4 4.4 2.4 7.4h-4.8C8.6 10.4 9.4 7.6 12 6z" fill="#b7cf8a" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
      )}
    </svg>
  )
}

/** 정원 지도 한 칸: 흙 둔덕 + 꽃 0~3. viewBox 30×30. */
export function MapPlot({ bloom }: { bloom: number }) {
  const spots = [
    [15, 12],
    [8, 15],
    [22, 15],
  ]
  return (
    <svg aria-hidden="true" viewBox="0 0 30 30" className="block h-full w-full">
      <ellipse cx="15" cy="24" rx="12" ry="5" fill="#8a5a33" stroke={INK} strokeWidth="1.2" />
      <ellipse cx="13" cy="22.6" rx="6" ry="1.4" fill="#a8743f" />
      {bloom === 0 ? (
        <path d="M15 22v-4M15 19c-2 0-3-1-3.4-2.4 1.6 0 2.8.8 3.4 2.4z" fill="#b7cf8a" stroke="#6b8f4a" strokeWidth="1" strokeLinecap="round" />
      ) : (
        spots.slice(0, bloom).map(([x, y], k) => (
          <g key={k}>
            <path d={`M${x} 22V${y + 3}`} stroke="#3f7a3a" strokeWidth="1.4" />
            <circle cx={x} cy={y} r="3.6" fill={PETALS[k]} stroke={INK} strokeWidth="1" />
            <circle cx={x} cy={y} r="1.2" fill="#a0561b" />
          </g>
        ))
      )}
    </svg>
  )
}

/** 버튼 안 작은 화살표(글리프 ▶◀ 대신). */
export function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 12 12" className="inline-block h-3 w-3">
      <path d={dir === 'right' ? 'M4 2l4 4-4 4' : 'M8 2L4 6l4 4'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
