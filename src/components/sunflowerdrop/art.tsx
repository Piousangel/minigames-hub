'use client'

import { memo, type CSSProperties } from 'react'
import { H, W, type Board, type Kind, type Mat } from '@/lib/games/dusksling/engine'
import { BLOCK_INSET, BLOCK_LOOK, BLOCK_OUTLINE, cloudShapes, petalPath, POT_TOP, seedDots, skyShapes, sparklePath, stageShapes } from './artShapes'
import { ANTENNAE, decorShapes, WING, WING_SPOT } from './decor'
import { CROP_TOP } from './layout'
import { spriteHref, type Pose } from './mallang'
import { C } from './theme'

/**
 * Sunflower Drop 그림(카드 761 D6 아트 패스). 전부 코드로 그린 SVG다 — 이미지 파일 0, 캔버스 0(gardenRollout.test),
 * 블러 필터 0(그라데이션 몇 개만). 톤은 Plop Landing에 맞춘다: 갈색 외곽선, 밝은 윗면·어두운 아랫면 셀 명암, 손그림 같은 둥근 모양.
 * 층:
 * - SkyBackdrop: 하늘·별·지는 해·먼 언덕·나무·울타리. 판 SVG 뒤 별도 SVG — viewBox는 판 카메라와 같고(카드 761 D7, 땅 선이 맞게),
 *   그림(SkyArt)은 인자 없는 memo라 처음 한 번만 그린다. 카메라가 움직여도 바뀌는 건 바깥 svg의 viewBox 속성뿐이다.
 * - CloudDrift: 구름 두 겹이 다른 빠르기로 흐른다(시차). HTML 요소 transform 애니메이션이라 합성기에서 돌고 React·페인트를 건드리지 않는다.
 * - GardenStage: 정원 띠·빛기둥·땅·화분·구름 턱. 판(board)이 바뀔 때만 그린다(memo) — 점프 중 매 프레임 판을 다시 그려도 건너뛴다.
 * - BlockSprite·SunflowerSprite: 움직이는 몸. 원시값 인자만 받는 memo라 그 프레임에 안 움직인 몸은 건너뛴다.
 * 엔진 칸·충돌·판 정의는 건드리지 않는다(그림만).
 */

export const ART_CSS = `
.sfa-drift{animation:sfa-drift var(--sfa-d) linear infinite;will-change:transform}
@keyframes sfa-drift{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.sfa-bob{animation:sfa-bob 3.4s ease-in-out infinite alternate}
@keyframes sfa-bob{from{transform:translate(0,0)}to{transform:translate(.35px,-.45px)}}
.sfa-flap{transform-box:fill-box;transform-origin:left center;animation:sfa-flap .42s ease-in-out infinite alternate}
@keyframes sfa-flap{from{transform:scaleX(1)}to{transform:scaleX(.3)}}
.sfa-mote{transform-box:fill-box;transform-origin:center;animation:sfa-mote 2.8s ease-in-out infinite}
@keyframes sfa-mote{0%,100%{transform:translateY(.16px) scale(.85);opacity:.48}50%{transform:translateY(-.24px) scale(1.15);opacity:1}}
.sfa-aura{transform-box:fill-box;transform-origin:center;animation:sfa-aura 2.4s ease-in-out infinite}
@keyframes sfa-aura{0%,100%{transform:scale(.94);opacity:.2}50%{transform:scale(1.08);opacity:.38}}
@media (prefers-reduced-motion: reduce){.sfa-drift,.sfa-bob,.sfa-flap,.sfa-mote,.sfa-aura{animation:none}}
`

const OUT = BLOCK_OUTLINE

/** 하늘·먼 정원(정적) 그림 — 처음 한 번만 그린다 */
const SkyArt = memo(function SkyArt() {
  const s = skyShapes()
  return (
    <>
      <defs>
        {/* 색 띠는 예전 화면(CROP_TOP−1 ~ H+1)에 고정 — 비행 카메라가 위로 물러나도 그 위는 맨 위 색이 이어진다 */}
        <linearGradient id="sf-sky" gradientUnits="userSpaceOnUse" x1="0" y1={CROP_TOP - 1} x2="0" y2={H + 1}>
          <stop offset="0" stopColor={C.skyTop} />
          <stop offset="0.55" stopColor={C.skyMid} />
          <stop offset="1" stopColor={C.skyLow} />
        </linearGradient>
        <radialGradient id="sf-sun">
          <stop offset="0" stopColor={C.sunset} stopOpacity={0.6} />
          <stop offset="1" stopColor={C.sunset} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={-2} y={-2} width={W + 4} height={H + 4} fill="url(#sf-sky)" />
      <g fill={C.star}>
        {s.stars.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={p.r} opacity={p.o} />
        ))}
        {s.sparkles.map((d, i) => (
          <path key={i} d={d} opacity={0.75} />
        ))}
      </g>
      <circle cx={s.sun.cx} cy={s.sun.cy} r={s.sun.glow} fill="url(#sf-sun)" />
      <circle cx={s.sun.cx} cy={s.sun.cy} r={s.sun.r} fill={C.sunset} opacity={0.7} />
      <path d={s.farRidge} fill={C.hillFar} />
      <path d={s.farRim} fill="none" stroke={C.hillRim} strokeWidth={0.05} opacity={0.55} />
      <g fill={C.tree}>
        {s.trees.map((t) =>
          t.kind === 'tall' ? (
            <g key={t.x}>
              <rect x={t.x - 0.04} y={t.base - 0.3} width={0.08} height={0.3} />
              <ellipse cx={t.x} cy={t.base - 0.3 - t.r * 1.3} rx={t.r * 0.62} ry={t.r * 1.4} />
            </g>
          ) : (
            <g key={t.x}>
              <rect x={t.x - 0.05} y={t.base - 0.38} width={0.1} height={0.38} />
              <circle cx={t.x - t.r * 0.45} cy={t.base - 0.38 - t.r * 0.55} r={t.r * 0.7} />
              <circle cx={t.x + t.r * 0.4} cy={t.base - 0.38 - t.r * 0.6} r={t.r * 0.72} />
              <circle cx={t.x} cy={t.base - 0.38 - t.r * 1.05} r={t.r * 0.8} />
            </g>
          ),
        )}
      </g>
      <path d={s.nearRidge} fill={C.hillNear} />
      <path d={s.fence} fill={C.fence} opacity={0.9} />
    </>
  )
})

/** 하늘·먼 정원 층. 판 SVG와 같은 viewBox(카메라)로 판 뒤에 깐다 — 먼 언덕·울타리 밑동이 판 땅 선과 맞는다. */
export const SkyBackdrop = memo(function SkyBackdrop({ viewBox }: { viewBox: string }) {
  return (
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full rounded-lg" data-layer="sky">
      <SkyArt />
    </svg>
  )
})

/** 가까운 배경 그림(정원마다 — 판이 바뀔 때만 다시 그린다) */
const DecorArt = memo(function DecorArt({ board, garden }: { board: Board; garden: number }) {
  const s = decorShapes(board, garden)
  return (
    <>
      {s.hills.map((h, i) => (
        <g key={i} data-decor="hill" data-hill={h.layer}>
          <path d={h.d} fill={h.layer === 'back' ? C.hillNear : C.hillMid} />
          <path d={h.rim} fill="none" stroke={C.hillMidRim} strokeWidth={0.05} strokeLinecap="round" opacity={h.layer === 'back' ? 0.5 : 0.8} />
        </g>
      ))}
      {s.trees.map((t) =>
        t.kind === 'round' ? (
          <g key={t.x} data-decor="tree">
            <path d={`M${t.x - 0.09} ${t.base}L${t.x - 0.06} ${t.base - 0.62}L${t.x + 0.06} ${t.base - 0.62}L${t.x + 0.1} ${t.base}Z`} fill={C.trunk} />
            <g fill={C.treeMid}>
              <circle cx={t.x - t.r * 0.55} cy={t.base - 0.5 - t.r * 0.62} r={t.r * 0.7} />
              <circle cx={t.x + t.r * 0.55} cy={t.base - 0.5 - t.r * 0.66} r={t.r * 0.72} />
              <circle cx={t.x} cy={t.base - 0.5 - t.r * 1.08} r={t.r * 0.82} />
            </g>
            <circle cx={t.x - t.r * 0.25} cy={t.base - 0.5 - t.r * 1.3} r={t.r * 0.36} fill={C.bushLight} />
          </g>
        ) : (
          <g key={t.x} data-decor="tree">
            <rect x={t.x - 0.05} y={t.base - 0.4} width={0.1} height={0.4} fill={C.trunk} />
            <ellipse cx={t.x} cy={t.base - 0.35 - t.r * 1.5} rx={t.r} ry={t.r * 1.6} fill={C.treeMid} />
            <rect x={t.x + t.r * 0.95} y={t.base - 0.3} width={0.08} height={0.3} fill={C.trunk} />
            <ellipse cx={t.x + t.r * 1.0} cy={t.base - 0.28 - t.r * 1.05} rx={t.r * 0.62} ry={t.r * 1.05} fill={C.treeMid} />
            <ellipse cx={t.x - t.r * 0.3} cy={t.base - 0.35 - t.r * 2.2} rx={t.r * 0.32} ry={t.r * 0.62} fill={C.bushLight} />
          </g>
        ),
      )}
      {s.bushes.map((b, i) => (
        <g key={i} data-decor="bush">
          <g fill={C.bush}>
            {b.puffs.map((p, k) => (
              <circle key={k} cx={p.cx} cy={p.cy} r={p.r} />
            ))}
          </g>
          <circle cx={b.puffs[2].cx - b.puffs[2].r * 0.3} cy={b.puffs[2].cy - b.puffs[2].r * 0.35} r={b.puffs[2].r * 0.42} fill={C.bushLight} />
        </g>
      ))}
      {s.flowers.map((fl, i) => (
        <g key={i} data-decor="flower">
          <path d={`M${fl.x} ${fl.y}V${f3(fl.y - fl.stem)}`} stroke={C.bush} strokeWidth={0.035} />
          <circle cx={fl.x} cy={fl.y - fl.stem} r={0.085} fill={fl.tone === 'gold' ? C.flowerGold : C.flowerRose} />
        </g>
      ))}
      {s.flies.map((fl, i) => (
        <g key={i} data-decor="butterfly" transform={`translate(${fl.x} ${fl.y}) scale(${fl.s})`}>
          <g className="sfa-bob" style={{ animationDelay: `${-fl.delay}s` }}>
            {[1, -1].map((side) => (
              <g key={side} transform={side < 0 ? 'scale(-1 1)' : undefined}>
                <g className="sfa-flap" style={{ animationDelay: `${-fl.delay}s` }}>
                  <path d={WING} fill={fl.tone === 'rose' ? C.wingRose : C.wingAmber} />
                  <circle cx={WING_SPOT.cx} cy={WING_SPOT.cy} r={WING_SPOT.r} fill={C.flyBody} opacity={0.55} />
                </g>
              </g>
            ))}
            <path d={ANTENNAE} fill="none" stroke={C.flyBody} strokeWidth={0.05} strokeLinecap="round" />
            <ellipse cx={0} cy={0.05} rx={0.08} ry={0.36} fill={C.flyBody} />
          </g>
        </g>
      ))}
    </>
  )
})
const f3 = (n: number) => +n.toFixed(3)

/** 가까운 배경 층(카드 761 D8): 구름과 판 사이. 판정 없음 — 판 SVG와 같은 viewBox(카메라). */
export const GardenDecor = memo(function GardenDecor({ board, garden, viewBox }: { board: Board; garden: number; viewBox: string }) {
  return (
    <svg viewBox={viewBox} preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full rounded-lg" data-layer="decor">
      <DecorArt board={board} garden={garden} />
    </svg>
  )
})

function Cloud({ c }: { c: ReturnType<typeof cloudShapes>['far'][number] }) {
  return (
    <>
      <rect x={c.base.x} y={c.base.y} width={c.base.w} height={c.base.h} rx={c.base.rx} />
      {c.puffs.map((p, i) => (
        <circle key={i} cx={p.cx} cy={p.cy} r={p.r} />
      ))}
    </>
  )
}

/** 구름 두 겹(먼 겹 느리게 · 가까운 겹 빠르게). 줄인 움직임이면 멈춘 채로. */
export const CloudDrift = memo(function CloudDrift({ still }: { still: boolean }) {
  const s = cloudShapes()
  const layer = (list: typeof s.far, color: string, opacity: number, secs: number) => (
    <svg
      viewBox={`0 ${CROP_TOP} ${W * 2} ${H - CROP_TOP}`}
      preserveAspectRatio="none"
      className={still ? undefined : 'sfa-drift'}
      style={{ position: 'absolute', left: 0, top: 0, width: '200%', height: '100%', '--sfa-d': `${secs}s` } as CSSProperties}
    >
      <g fill={color} opacity={opacity}>
        {list.map((c, i) => (
          <Cloud key={i} c={c} />
        ))}
      </g>
    </svg>
  )
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg" data-layer="clouds">
      {layer(s.far, C.cloudFar, 0.16, 150)}
      {layer(s.near, C.cloudNear, 0.22, 85)}
    </div>
  )
})

/** 테라코타 화분(테두리·흙·명암·띠 무늬). 윗면은 땅보다 조금 솟는다. */
function Pot({ px }: { px: number }) {
  const t = POT_TOP
  return (
    <g data-pot-art={px}>
      <path d={`M${px + 0.1} ${t + 0.2}L${px + 0.9} ${t + 0.2}L${px + 0.8} 17.86Q${px + 0.5} 17.93 ${px + 0.2} 17.86Z`} fill={C.pot} stroke={C.outline} strokeWidth={0.05} strokeLinejoin="round" />
      <path d={`M${px + 0.6} ${t + 0.26}L${px + 0.85} ${t + 0.26}L${px + 0.78} 17.8L${px + 0.56} 17.84Z`} fill={C.potRim} opacity={0.5} />
      <path d={`M${px + 0.19} ${t + 0.3}L${px + 0.29} ${t + 0.3}L${px + 0.31} 17.74L${px + 0.25} 17.76Z`} fill={C.potLight} opacity={0.75} />
      <path d={`M${px + 0.15} 17.36H${px + 0.85}`} stroke={C.potRim} strokeWidth={0.05} opacity={0.7} />
      <rect x={px + 0.02} y={t} width={0.96} height={0.27} rx={0.07} fill={C.pot} stroke={C.outline} strokeWidth={0.05} />
      <rect x={px + 0.09} y={t + 0.05} width={0.46} height={0.05} rx={0.025} fill={C.potLight} />
      <ellipse cx={px + 0.5} cy={t + 0.02} rx={0.37} ry={0.05} fill={C.potSoil} />
    </g>
  )
}

/** 판마다 다른 정적 무대(정원 띠·빛기둥·땅·화분·구름 턱). 판이 바뀔 때만 다시 그린다. */
export const GardenStage = memo(function GardenStage({ board }: { board: Board }) {
  const s = stageShapes(board)
  return (
    <g data-layer="stage">
      <defs>
        <linearGradient id="sf-band" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.haze} stopOpacity={0} />
          <stop offset="0.25" stopColor={C.haze} stopOpacity={0.12} />
          <stop offset="1" stopColor={C.haze} stopOpacity={0.16} />
        </linearGradient>
        <linearGradient id="sf-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.beam} stopOpacity={0.05} />
          <stop offset="0.35" stopColor={C.beam} stopOpacity={0.3} />
          <stop offset="1" stopColor={C.beam} stopOpacity={0.62} />
        </linearGradient>
        <linearGradient id="sf-core" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.beamCore} stopOpacity={0} />
          <stop offset="1" stopColor={C.beamCore} stopOpacity={0.7} />
        </linearGradient>
      </defs>
      <rect x={-1} y={s.bandTop} width={W + 2} height={H - 1 - s.bandTop} fill="url(#sf-band)" />
      {s.beams.map((b) => (
        <g key={b.px} data-pot={b.px}>
          <polygon points={b.outer} fill="url(#sf-beam)" />
          <polygon points={b.core} fill="url(#sf-core)" />
          <ellipse cx={b.px + 0.5} cy={POT_TOP + 0.04} rx={0.82} ry={0.22} fill={C.beam} opacity={0.5} />
          <ellipse cx={b.px + 0.5} cy={POT_TOP + 0.02} rx={0.54} ry={0.11} fill={C.beamCore} opacity={0.62} />
          {b.sparkles.map((d, i) => (
            <path key={i} d={d} fill={C.spark} opacity={0.9} className="sfa-mote" style={{ animationDelay: `${i * 0.7}s` }} />
          ))}
        </g>
      ))}
      {/* 땅: 흙(줄무늬·자갈) 위에 풀(잎끝·아래 물결·밝은 윗줄) */}
      <rect x={-1} y={17.1} width={W + 2} height={1.5} fill={C.soil} />
      <path d={s.ground.strata} fill={C.soilDeep} opacity={0.7} />
      {s.ground.pebbles.map((p, i) => (
        <ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={C.pebble} />
      ))}
      <path d={s.ground.grass} fill={C.grass} stroke={C.outline} strokeWidth={0.05} strokeLinejoin="round" />
      <path d={`M-1 17.06H${W + 1}`} stroke={C.grassLight} strokeWidth={0.07} opacity={0.8} />
      <path d={`M-1 17.24H${W + 1}`} stroke={C.grassDeep} strokeWidth={0.06} opacity={0.6} />
      {board.pots.map((px) => (
        <Pot key={px} px={px} />
      ))}
      {s.ledges.map((l) => (
        <g key={l.key} data-ledge={l.key}>
          {/* 외곽선 → 아랫면 그림자 → 윗면(조금 위·작게) 순서로 겹쳐 구름 하나의 외곽선과 명암을 만든다 */}
          <g fill={C.outline} stroke={C.outline} strokeWidth={0.1}>
            <rect x={l.base.x} y={l.base.y} width={l.base.w} height={l.base.h} rx={l.base.rx} />
            {l.puffs.map((p, i) => (
              <circle key={i} cx={p.cx} cy={p.cy} r={p.r} />
            ))}
          </g>
          <g fill={C.ledgeShade}>
            <rect x={l.base.x} y={l.base.y} width={l.base.w} height={l.base.h} rx={l.base.rx} />
            {l.puffs.map((p, i) => (
              <circle key={i} cx={p.cx} cy={p.cy} r={p.r} />
            ))}
          </g>
          <g fill={C.ledge}>
            <rect x={l.base.x + 0.04} y={l.base.y} width={l.base.w - 0.08} height={l.base.h - 0.16} rx={l.base.rx - 0.04} />
            {l.puffs.map((p, i) => (
              <circle key={i} cx={p.cx} cy={p.cy - 0.05} r={p.r - 0.045} />
            ))}
          </g>
          {l.glints.map((g, i) => (
            <ellipse key={i} cx={g.cx} cy={g.cy} rx={0.08} ry={0.04} fill={C.gloss} />
          ))}
        </g>
      ))}
    </g>
  )
})

export interface BlockSpriteProps {
  mat: Mat
  kind: Kind
  /** 몸 상자(판 SVG 좌표): 왼쪽 위 x·y, 폭·높이 */
  x: number
  y: number
  w: number
  h: number
  alpha: number
  /** 맞음 찌그러짐(부르는 쪽이 만든 transform 문자열) */
  transform?: string
  /** 맞은 블록 번쩍임 0~1 */
  flash: number
  cls?: string
}

/** 블록 무늬: 젤리 = 칸마다 가운데 꽃, 나무 = 긴 방향 판자 이음·물결 나뭇결·옹이, 돌 = 칸마다 어긋난 벽돌 줄눈·티 */
function Marks({ mat, x, y, w, h }: { mat: Mat; x: number; y: number; w: number; h: number }) {
  const L = BLOCK_LOOK[mat]
  const nx = Math.max(1, Math.round(w))
  const ny = Math.max(1, Math.round(h))
  const cw = w / nx
  const ch = h / ny
  const cells: [number, number][] = []
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) cells.push([x + i * cw, y + j * ch])
  if (L.pattern === 'flower') {
    return (
      <g data-pattern="flower">
        {cells.map(([cx0, cy0], k) => {
          const cx = cx0 + cw / 2
          const cy = cy0 + ch * 0.47
          return (
            <g key={k}>
              {[0, 72, 144, 216, 288].map((a) => (
                <path key={a} d={petalPath(cx, cy, a - 90, 0.04, 0.24, 0.17)} fill={L.mark} />
              ))}
              <circle cx={cx} cy={cy} r={0.055} fill={L.light} />
            </g>
          )
        })}
        <ellipse cx={x + 0.3} cy={y + 0.3} rx={0.1} ry={0.06} fill={C.gloss} transform={`rotate(-35 ${x + 0.3} ${y + 0.3})`} />
        <circle cx={x + 0.45} cy={y + 0.22} r={0.03} fill={C.gloss} />
      </g>
    )
  }
  if (L.pattern === 'grain') {
    // 판자는 몸의 긴 방향으로 눕는다(기둥은 세로, 블록·누운 기둥은 가로)
    const tall = h > w + 0.01
    const seams = tall ? [0.36, 0.66] : [0.3, 0.58]
    const grains = tall ? [0.18, 0.51, 0.83] : [0.15, 0.44, 0.71]
    return (
      <g data-pattern="grain" fill="none" strokeLinecap="round">
        {seams.map((t) =>
          tall ? (
            <path key={t} d={`M${x + w * t} ${y + 0.1}V${y + h - 0.16}`} stroke={L.mark} strokeWidth={0.045} />
          ) : (
            <path key={t} d={`M${x + 0.1} ${y + h * t}H${x + w - 0.1}`} stroke={L.mark} strokeWidth={0.045} />
          ),
        )}
        {cells.map(([cx0, cy0], k) =>
          grains.map((t, gi) =>
            tall ? (
              <path key={`${k}${gi}`} d={`M${cx0 + cw * t} ${cy0 + 0.2}q-0.05 0.12 0 0.24t0 0.24`} stroke={C.woodGrain} strokeWidth={0.028} />
            ) : (
              <path key={`${k}${gi}`} d={`M${cx0 + 0.2} ${cy0 + ch * t}q0.12 -0.05 0.24 0t0.24 0`} stroke={C.woodGrain} strokeWidth={0.028} />
            ),
          ),
        )}
        {cells.map(([cx0, cy0], k) => (
          <ellipse key={`k${k}`} cx={cx0 + cw * (k % 2 ? 0.3 : 0.72)} cy={cy0 + ch * (tall ? 0.5 : 0.44)} rx={0.07} ry={0.045} fill={L.deep} stroke={L.mark} strokeWidth={0.025} />
        ))}
        {[
          [x + 0.14, y + 0.15],
          [x + w - 0.14, y + 0.15],
        ].map(([nx0, ny0]) => (
          <circle key={nx0} cx={nx0} cy={ny0} r={0.035} fill={C.outline} opacity={0.7} />
        ))}
      </g>
    )
  }
  return (
    <g data-pattern="brick" stroke={L.mark} strokeWidth={0.045} strokeLinecap="round" fill="none">
      {cells.map(([cx0, cy0], k) => {
        const mid = cy0 + ch * 0.45
        return (
          <g key={k}>
            <path d={`M${cx0 + 0.08} ${mid}H${cx0 + cw - 0.08}M${cx0 + cw * 0.5} ${cy0 + 0.12}V${mid}M${cx0 + cw * 0.24} ${mid}V${cy0 + ch - 0.17}M${cx0 + cw * 0.76} ${mid}V${cy0 + ch - 0.17}`} opacity={0.9} />
            <circle cx={cx0 + cw * 0.28} cy={cy0 + ch * 0.27} r={0.03} fill={L.deep} stroke="none" />
            <circle cx={cx0 + cw * 0.62} cy={cy0 + ch * 0.66} r={0.028} fill={L.deep} stroke="none" />
          </g>
        )
      })}
    </g>
  )
}

/**
 * 두께감 있는 블록: 외곽선 몸(어두운 색 = 아랫면 두께·그림자) 위에 앞면, 그 위 밝은 윗줄(하이라이트), 재질 무늬.
 * 원시값 인자만 받는 memo — 그 프레임에 안 움직인 블록은 다시 그리지 않는다.
 */
export const BlockSprite = memo(function BlockSprite({ mat, kind, x, y, w, h, alpha, transform, flash, cls }: BlockSpriteProps) {
  const L = BLOCK_LOOK[mat]
  // 카드 761 D8: 0.05 → 0.03 — 외곽선까지 칸을 꽉 채운다(이웃 블록과는 외곽선 두 줄로 나뉨). 충돌 칸과 그림 크기가 같아진다
  const i = BLOCK_INSET
  const bx = x + i
  const by = y + i
  const bw = w - 2 * i
  const bh = h - 2 * i
  const r = Math.min(L.radius, bw / 2, bh / 2)
  return (
    <g opacity={alpha} transform={transform} className={cls} data-kind={kind} data-look={L.look}>
      <rect x={bx} y={by} width={bw} height={bh} rx={r} fill={L.deep} stroke={C.outline} strokeWidth={OUT} />
      <rect x={bx + 0.04} y={by + 0.035} width={bw - 0.08} height={bh - 0.17} rx={Math.max(0, r - 0.04)} fill={L.fill} />
      <rect x={bx + 0.13} y={by + 0.075} width={bw - 0.26} height={0.085} rx={0.04} fill={L.light} />
      <Marks mat={mat} x={bx} y={by} w={bw} h={bh} />
      {flash > 0 && <rect x={bx} y={by} width={bw} height={bh} rx={r} fill={C.shine} opacity={flash * 0.85} />}
    </g>
  )
})

export type SunStage = 'bud' | 'bloom' | 'wilt'
export interface SunflowerSpriteProps {
  /** 해바라기 칸 왼쪽 x·위 y(판 SVG 좌표) */
  x: number
  top: number
  stage: SunStage
  alpha: number
  transform?: string
  cls?: string
}

const STEM_W = 0.085

/** 줄기(외곽선 겹) */
function Stem({ d, color }: { d: string; color: string }) {
  return (
    <>
      <path d={d} fill="none" stroke={C.outline} strokeWidth={STEM_W + 0.09} strokeLinecap="round" />
      <path d={d} fill="none" stroke={color} strokeWidth={STEM_W} strokeLinecap="round" />
    </>
  )
}

/** 잎(잎맥 포함) */
function Leaf({ cx, cy, a, len, w }: { cx: number; cy: number; a: number; len: number; w: number }) {
  const rad = (a * Math.PI) / 180
  return (
    <>
      <path d={petalPath(cx, cy, a, 0, len, w)} fill={C.leaf} stroke={C.outline} strokeWidth={0.045} strokeLinejoin="round" />
      <path d={`M${cx} ${cy}L${cx + Math.cos(rad) * len * 0.72} ${cy + Math.sin(rad) * len * 0.72}`} stroke={C.stem} strokeWidth={0.03} strokeLinecap="round" />
    </>
  )
}

/**
 * 해바라기 세 모습 — 피기 전과 핀 뒤가 한눈에 다르다:
 * - bud(피기 전): 초록 꽃받침 컵에서 노란 꽃잎 끝만 부채꼴로 삐죽, 짧은 줄기·작은 잎.
 * - bloom(핀 뒤): 꽃잎 두 겹(뒤 주황·앞 노랑 12장씩), 씨앗 나선 무늬 갈색 원반, 화분 흙까지 내려오는 줄기와 잎 두 장.
 * - wilt(시듦): 바랜 꽃잎 한 겹과 어두운 원반, 고개는 부르는 쪽 CSS(dfx-wilt)나 고정 기울기로 숙인다.
 * 꽃잎에는 dfx-petal을 붙여 둔다 — 시듦 CSS가 노랑 → 바랜 색으로 칠한다.
 */
export const SunflowerSprite = memo(function SunflowerSprite({ x, top, stage, alpha, transform, cls }: SunflowerSpriteProps) {
  const cx = x + 0.5
  const bottom = top + 1
  if (stage === 'bloom') {
    // 핀 꽃은 줄기·잎이 보이게 반 칸 위로 그리고 머리도 키운다(표시만 — 엔진 칸은 그대로). 줄기는 화분 흙(POT_TOP)까지.
    const cy = bottom - 0.82
    const r = 0.6
    const soil = Math.min(bottom - 0.02, POT_TOP + 0.02)
    return (
      <g opacity={alpha} transform={transform} className={cls} data-kind="sun" data-verdict="bloom" data-stage="bloom">
        <Stem d={`M${cx} ${cy + 0.3}Q${cx + 0.05} ${(cy + soil) / 2} ${cx} ${soil}`} color={C.stem} />
        <Leaf cx={cx - 0.02} cy={bottom - 0.47} a={-150} len={0.46} w={0.2} />
        <Leaf cx={cx + 0.03} cy={bottom - 0.38} a={-28} len={0.44} w={0.19} />
        <g stroke={C.outline} strokeWidth={0.04} strokeLinejoin="round">
          {Array.from({ length: 12 }, (_, k) => (
            <path key={`b${k}`} d={petalPath(cx, cy, k * 30 + 15, r * 0.3, r * 1.04, r * 0.36)} fill={C.sunPetalDeep} />
          ))}
          {Array.from({ length: 12 }, (_, k) => (
            <path key={`f${k}`} className="dfx-petal" d={petalPath(cx, cy, k * 30, r * 0.3, r * 0.9, r * 0.34)} fill={C.sunPetal} />
          ))}
        </g>
        <circle cx={cx} cy={cy} r={r * 0.42} fill={C.sunCore} stroke={C.outline} strokeWidth={0.05} />
        <circle cx={cx} cy={cy} r={r * 0.3} fill={C.sunDisc} />
        {seedDots(cx, cy, r * 0.36, 14).map((p, k) => (
          <circle key={k} cx={p.x} cy={p.y} r={0.024} fill={C.sunSeedLight} />
        ))}
        <path d={`M${cx - r * 0.3} ${cy - r * 0.12}A${r * 0.32} ${r * 0.32} 0 0 1 ${cx - r * 0.05} ${cy - r * 0.32}`} fill="none" stroke={C.sunSeedLight} strokeWidth={0.04} strokeLinecap="round" />
      </g>
    )
  }
  if (stage === 'wilt') {
    const cy = top + 0.5
    const r = 0.47
    // 줄기는 땅에 그대로 두고 머리만 숙인다: 움직임 켬이면 CSS(dfx-wilt — 머리 아래쪽을 축으로 천천히),
    // 줄인 움직임(cls 없음)이면 머리 가운데를 축으로 바로 35° — 둘 다 예전과 같은 머리 기울기다.
    return (
      <g opacity={alpha} transform={transform} data-kind="sun" data-verdict="wilt" data-stage="wilt">
        <Stem d={`M${cx} ${cy + 0.2}Q${cx - 0.08} ${bottom - 0.2} ${cx + 0.04} ${bottom - 0.04}`} color={C.wiltStem} />
        <g className={cls} transform={cls ? undefined : `rotate(35 ${cx} ${cy})`} data-part="head">
          <g stroke={C.outline} strokeWidth={0.04} strokeLinejoin="round">
            {Array.from({ length: 10 }, (_, k) => (
              <path key={k} className="dfx-petal" d={petalPath(cx, cy + (k > 2 && k < 7 ? 0.04 : 0), k * 36 + 8, r * 0.32, r * (k % 2 ? 0.86 : 0.96), r * 0.36)} fill={C.wilt} />
            ))}
          </g>
          <circle cx={cx} cy={cy} r={r * 0.4} fill={C.wiltCore} stroke={C.outline} strokeWidth={0.045} />
          {seedDots(cx, cy, r * 0.3, 7).map((p, k) => (
            <circle key={k} cx={p.x} cy={p.y} r={0.022} fill={C.sunSeed} />
          ))}
        </g>
      </g>
    )
  }
  // 피기 전 봉오리 (배경 빛무리 타원 — circle 0 유지로 art.test 계약 준수)
  const hy = top + 0.46
  return (
    <g opacity={alpha} transform={transform} className={cls} data-kind="sun" data-stage="bud">
      <ellipse cx={cx} cy={hy + 0.02} rx={0.64} ry={0.58} fill={C.beam} opacity={0.24} className="sfa-aura" />
      <Stem d={`M${cx} ${hy + 0.28}L${cx} ${bottom - 0.05}`} color={C.stem} />
      <Leaf cx={cx + 0.03} cy={bottom - 0.12} a={-20} len={0.32} w={0.14} />
      <g stroke={C.outline} strokeWidth={0.04} strokeLinejoin="round">
        {[-147, -109, -71, -33].map((a) => (
          <path key={`d${a}`} d={petalPath(cx, hy + 0.06, a, 0.04, 0.47, 0.29)} fill={C.sunPetalDeep} />
        ))}
        {[-166, -128, -90, -52, -14].map((a) => (
          <path key={`p${a}`} className="dfx-petal" d={petalPath(cx, hy + 0.06, a, 0.04, a === -90 ? 0.52 : 0.46, 0.31)} fill={C.sunPetal} />
        ))}
        <path
          d={`M${cx - 0.3} ${hy + 0.02}C${cx - 0.31} ${hy + 0.28} ${cx - 0.1} ${hy + 0.32} ${cx} ${hy + 0.32}C${cx + 0.1} ${hy + 0.32} ${cx + 0.31} ${hy + 0.28} ${cx + 0.3} ${hy + 0.02}L${cx + 0.2} ${hy + 0.1}L${cx + 0.11} ${hy - 0.04}L${cx} ${hy + 0.09}L${cx - 0.11} ${hy - 0.04}L${cx - 0.2} ${hy + 0.1}Z`}
          fill={C.leaf}
        />
      </g>
      <path d={`M${cx - 0.2} ${hy + 0.14}Q${cx - 0.18} ${hy + 0.24} ${cx - 0.07} ${hy + 0.26}`} fill="none" stroke={C.leafLight} strokeWidth={0.04} strokeLinecap="round" />
    </g>
  )
})

/** 덧그림 좌표: 스프라이트 상자(1×1, 발 가운데가 원점, 위가 −)에서. 눈썹은 평소 얼굴(idle)의 두 눈 위에 맞췄다. */
const BROWS = 'M-0.03 -0.79L0.09 -0.752M0.19 -0.757L0.31 -0.8'
const SWEAT = 'M0.41 -1.03Q0.5 -0.92 0.47 -0.88Q0.41 -0.83 0.36 -0.89Q0.34 -0.93 0.41 -1.03Z'
const SPARKLES = [
  [-0.62, -1.02, 0.11],
  [0.6, -1.1, 0.14],
  [-0.72, -0.42, 0.09],
  [0.7, -0.5, 0.1],
] as const

function starPath(x: number, y: number, r: number): string {
  let d = ''
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5
    const rr = k % 2 ? r * 0.45 : r
    d += `${k ? 'L' : 'M'}${(x + Math.cos(a) * rr).toFixed(3)} ${(y + Math.sin(a) * rr).toFixed(3)}`
  }
  return `${d}Z`
}

export interface MallangFigureProps {
  pose: Pose
  /** 발 가운데(anchor feet) 또는 몸 가운데(anchor center), 판 좌표 */
  x: number
  y: number
  size: number
  anchor: 'feet' | 'center'
  alpha?: number
  /** 통통 뛰기 등 CSS 클래스(바깥 g) — key는 부르는 쪽 */
  cls?: string
  testId?: string
}

/**
 * 말랑이(카드 761 D7): 기존 webp 스프라이트 + 변형(기울기·좌우 뒤집기·찌그러짐·띄움) + SVG 덧그림. 덧그림은 스프라이트와 같은
 * 변형 안이라 눌리고 뒤집혀도 얼굴에 붙어 있다. 속도선만 판 좌표(비행 반대쪽)로 그린다.
 */
export function MallangFigure({ pose, x, y, size, anchor, alpha = 1, cls, testId }: MallangFigureProps) {
  const fx = pose.flip ? -pose.sx : pose.sx
  const shift = anchor === 'center' ? 0.5 : 0
  const has = (e: string) => pose.extras.includes(e as never)
  const ph = pose.phase
  return (
    <g opacity={alpha < 1 ? alpha : undefined} transform={`translate(${x.toFixed(3)} ${(y - pose.lift).toFixed(3)})`} data-testid={testId} data-moment={pose.moment} data-sprite={pose.sprite}>
      {has('speed') && pose.dir && (
        <g stroke={C.trail} strokeWidth={0.05} strokeLinecap="round" aria-hidden="true">
          {[-0.2, 0, 0.2].map((o) => {
            const [ux, uy] = pose.dir!
            const px = -uy * o
            const py = ux * o
            const a = size * (0.55 + Math.abs(o))
            const b = a + size * 0.38
            return <line key={o} x1={(-ux * a + px).toFixed(3)} y1={(-uy * a + py).toFixed(3)} x2={(-ux * b + px).toFixed(3)} y2={(-uy * b + py).toFixed(3)} />
          })}
        </g>
      )}
      <g className={cls}>
        <g transform={`rotate(${pose.rot.toFixed(2)}) scale(${fx.toFixed(3)} ${pose.sy.toFixed(3)}) scale(${size}) translate(0 ${shift})`}>
          <image href={spriteHref(pose.sprite)} x={-0.5} y={-1} width={1} height={1} />
          {has('brows') && <path d={BROWS} fill="none" stroke={C.ink} strokeWidth={0.042} strokeLinecap="round" data-extra="brows" />}
          {has('sweat') && <path d={SWEAT} fill={C.sweat} stroke={C.outline} strokeWidth={0.018} data-extra="sweat" />}
          {has('stars') && (
            <g fill={C.sunPetal} stroke={C.outline} strokeWidth={0.02} data-extra="stars">
              {[0, 1, 2].map((k) => {
                const a = ph * Math.PI * 3 + (k * Math.PI * 2) / 3
                return <path key={k} d={starPath(Math.cos(a) * 0.42, -1.02 + Math.sin(a) * 0.1, 0.1)} />
              })}
            </g>
          )}
          {has('sparkles') && (
            <g fill={C.spark} stroke={C.sunPetalDeep} strokeWidth={0.015} data-extra="sparkles">
              {SPARKLES.map(([sx0, sy0, r], k) => (
                <path key={k} d={sparklePath(sx0, sy0, r)} />
              ))}
            </g>
          )}
          {has('dust') && (
            <g fill={C.haze} opacity={0.75 * (1 - ph)} data-extra="dust">
              {[-1, 1].map((k) => (
                <circle key={k} cx={k * (0.36 + 0.3 * ph)} cy={-0.06 - 0.06 * ph} r={0.08 + 0.08 * ph} />
              ))}
            </g>
          )}
        </g>
      </g>
    </g>
  )
}
