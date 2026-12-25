'use client'

import { memo, type CSSProperties } from 'react'
import { H, W } from '@/lib/games/dusksling/engine'
import type { Verdict } from '@/lib/games/dusksling/engine'
import { sparklePath } from './artShapes'
import type { Cam } from './camera'
import type { Particle } from './juice'
import { C } from './theme'

/**
 * Sunflower Drop 연출 층(카드 761 D1·D3·리마스터). 판 SVG 안에 그리고, 움직임은 전부 CSS 애니메이션이라 매 프레임 React 재렌더가 없다
 * (판 본체는 점프 동안 rAF마다 다시 그린다 — 이 층은 memo라 그때도 건너뛴다). 캔버스를 쓰지 않는다: 이 게임은 SVG 판이고
 * 정원 틀 규칙(gardenRollout.test — 캔버스 게임은 따로 대비 검사 목록)이 '캔버스 0'으로 묶여 있다. 그래서 말랑 미끄럼길의
 * 캔버스 연출(slime/fx.ts)은 그대로 가져올 수 없어 같은 종류(꽃잎·빛·링·떠오르는 글자)를 SVG로 그린다.
 * CSS의 px는 SVG 안에서 판 좌표 1칸 = 1px로 읽힌다. 줄인 움직임: 부르는 쪽이 입자·튀기 클래스를 넣지 않고, CSS도 한 번 더 막는다.
 */
export const FX_CSS = `
.dfx-p{transform-box:fill-box;transform-origin:center;animation:dfx-burst var(--dur) var(--delay) both}
@keyframes dfx-burst{
0%{transform:translate(0px,0px) rotate(0deg) scale(.4);opacity:1;animation-timing-function:cubic-bezier(.15,.7,.35,1)}
45%{transform:translate(var(--dx),var(--dy)) rotate(calc(var(--r) * .5)) scale(1);opacity:1;animation-timing-function:cubic-bezier(.5,0,.9,.7)}
100%{transform:translate(var(--dx),calc(var(--dy) + var(--fall))) rotate(var(--r)) scale(.8);opacity:0}}
.dfx-ring{transform-box:fill-box;transform-origin:center;animation:dfx-ring .68s cubic-bezier(.18,.72,.28,1) both}
@keyframes dfx-ring{from{transform:scale(.12);opacity:.95}to{transform:scale(1);opacity:0}}
.dfx-flash{animation:dfx-flash .78s ease-out both}
@keyframes dfx-flash{0%{opacity:0}12%{opacity:.95}100%{opacity:0}}
.dfx-beam-flare{transform-box:fill-box;transform-origin:50% 100%;animation:dfx-beam-flare .9s cubic-bezier(.16,.8,.3,1) both}
@keyframes dfx-beam-flare{0%{transform:scaleX(.6) scaleY(.7);opacity:0}16%{transform:scaleX(1.38) scaleY(1.06);opacity:.85}100%{transform:scaleX(1.1) scaleY(1);opacity:0}}
.dfx-sunburst{transform-box:fill-box;transform-origin:center;animation:dfx-sunburst .95s cubic-bezier(.18,.75,.28,1) both}
@keyframes dfx-sunburst{0%{transform:scale(.2) rotate(-18deg);opacity:0}22%{transform:scale(1.15) rotate(8deg);opacity:.9}100%{transform:scale(1.35) rotate(26deg);opacity:0}}
.dfx-pop{transform-box:fill-box;transform-origin:50% 100%;animation:dfx-pop .64s cubic-bezier(.22,.8,.32,1) both}
@keyframes dfx-pop{0%{transform:scale(.4,.32)}28%{transform:scale(1.26,1.22)}54%{transform:scale(.92,1.08)}78%{transform:scale(1.04,.98)}100%{transform:scale(1,1)}}
.dfx-hop{transform-box:fill-box;transform-origin:50% 100%;animation:dfx-hop .95s ease-in-out .05s both}
@keyframes dfx-hop{
0%{transform:translate(0px,0px) scale(1.12,.86)}
16%{transform:translate(0px,-.75px) scale(.94,1.08)}
32%{transform:translate(0px,0px) scale(1.12,.86)}
48%{transform:translate(0px,-.5px) scale(.96,1.05)}
64%{transform:translate(0px,0px) scale(1.08,.9)}
80%{transform:translate(0px,-.25px) scale(.98,1.02)}
100%{transform:translate(0px,0px) scale(1,1)}}
.dfx-wilt{transform-box:fill-box;transform-origin:50% 100%;animation:dfx-bow 1.1s ease-in-out both}
@keyframes dfx-bow{from{transform:rotate(0deg)}to{transform:rotate(35deg)}}
.dfx-wilt .dfx-petal{animation:dfx-fade-petal 1.1s ease-in both}
@keyframes dfx-fade-petal{from{fill:${C.sunPetal}}to{fill:${C.wilt}}}
.dfx-land{transform-box:fill-box;transform-origin:50% 100%;animation:dfx-land .28s ease-out both}
@keyframes dfx-land{0%{transform:scale(1.1,.8)}45%{transform:scale(.96,1.05)}100%{transform:scale(1,1)}}
.dfx-cheer{transform-box:fill-box;transform-origin:center;animation:dfx-cheer .56s cubic-bezier(.2,.8,.28,1) .08s both}
@keyframes dfx-cheer{0%{transform:scale(.3);opacity:0}55%{transform:scale(1.12);opacity:1}100%{transform:scale(1);opacity:1}}
.dfx-ribbon{transform-box:fill-box;transform-origin:center;animation:dfx-cheer .56s cubic-bezier(.2,.8,.28,1) .06s both}
.dfx-word{animation:dfx-word 1.75s ease-out both}
@keyframes dfx-word{0%{transform:translate(0px,.35px);opacity:0}12%{transform:translate(0px,0px);opacity:1}72%{opacity:1}100%{transform:translate(0px,-.8px);opacity:0}}
.dfx-calm{animation:dfx-calm 1.75s linear both}
@keyframes dfx-calm{0%{opacity:0}10%{opacity:1}80%{opacity:1}100%{opacity:0}}
.dfx-impact-ring{transform-box:fill-box;transform-origin:center;animation:dfx-impact-ring .28s ease-out both}
@keyframes dfx-impact-ring{from{transform:scale(.2);opacity:.95}to{transform:scale(1.25);opacity:0}}
.dfx-impact-star{transform-box:fill-box;transform-origin:center;animation:dfx-impact-star .24s ease-out both}
@keyframes dfx-impact-star{0%{transform:scale(.35) rotate(0deg);opacity:1}40%{transform:scale(1.15) rotate(18deg);opacity:1}100%{transform:scale(.5) rotate(36deg);opacity:0}}
.dfx-grab-cue{transform-box:fill-box;transform-origin:center;animation:dfx-grab-cue 2.2s ease-in-out infinite}
@keyframes dfx-grab-cue{0%,100%{transform:scale(.94);opacity:.28}50%{transform:scale(1.12);opacity:.62}}
.dfx-result-in{animation:dfx-result-in .32s ease-out .34s both}
@keyframes dfx-result-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
@media (prefers-reduced-motion: reduce){
.dfx-p,.dfx-ring,.dfx-flash,.dfx-beam-flare,.dfx-sunburst,.dfx-impact-ring,.dfx-impact-star,.dfx-grab-cue{display:none}
.dfx-pop,.dfx-hop,.dfx-wilt,.dfx-wilt .dfx-petal,.dfx-land,.dfx-cheer,.dfx-ribbon,.dfx-result-in{animation:none}
.dfx-word{animation:dfx-calm 1.75s linear both}}
`

/** 블록 충돌 순간 맞은 지점의 쇼크웨이브 링·스타버스트(히트스톱 동안 터진다). */
export const ImpactBurst = memo(function ImpactBurst({ x, y, big, color }: { x: number; y: number; big: boolean; color: string }) {
  const r = big ? 0.95 : 0.68
  const s = big ? 0.44 : 0.32
  return (
    <g aria-hidden="true" pointerEvents="none" data-testid="drop-impact">
      <circle cx={x} cy={y} r={r} fill="none" stroke={C.impactRing} strokeWidth={2.4} vectorEffect="non-scaling-stroke" className="dfx-impact-ring" />
      <path d={sparklePath(x, y, s)} fill={C.shine} stroke={color} strokeWidth={0.04} className="dfx-impact-star" />
    </g>
  )
})

function Shape({ p }: { p: Particle }) {
  if (p.shape === 'dot') return <circle r={p.size} fill={p.color} />
  if (p.shape === 'leaf') return <ellipse rx={p.size} ry={p.size * 0.45} fill={p.color} stroke={C.ink} strokeOpacity={0.35} strokeWidth={0.03} />
  return <ellipse rx={p.size} ry={p.size * 0.5} fill={p.color} stroke={C.ink} strokeOpacity={0.3} strokeWidth={0.03} />
}

/** 입자 묶음. list가 같은 배열이면(memo) 판이 매 프레임 다시 그려져도 건드리지 않는다. */
export const Particles = memo(function Particles({ list }: { list: readonly Particle[] }) {
  if (list.length === 0) return null
  return (
    <g aria-hidden="true" pointerEvents="none">
      {list.map((p, i) => (
        <g key={i} transform={`translate(${p.x} ${p.y})`}>
          <g
            className="dfx-p"
            style={
              {
                '--dx': `${p.dx}px`,
                '--dy': `${p.dy}px`,
                '--fall': `${p.fall}px`,
                '--r': `${p.rot}deg`,
                '--dur': `${Math.round(p.dur)}ms`,
                '--delay': `${Math.round(p.delay)}ms`,
              } as CSSProperties
            }
          >
            <Shape p={p} />
          </g>
        </g>
      ))}
    </g>
  )
})

/** 한 번의 점프가 끝나 판이 멈춘 뒤의 연출(판정마다). key가 바뀌면 다시 붙어 CSS 애니메이션이 처음부터 돈다. */
export interface SettleFxProps {
  verdict: Verdict
  /** 큰 글자(핌) — 없으면 null */
  cheer: string | null
  /** 짧은 말(빗나감·시듦 등) — 없으면 null */
  word: string | null
  /** 말을 띄울 자리(판 좌표) */
  wordAt: { x: number; y: number }
  /** 핀 화분 열(번쩍임·링) — 핌이 아니면 null */
  pot: { x: number; top: number; cx: number; cy: number } | null
  particles: readonly Particle[]
  reduced: boolean
  /** 지금 화면(쉬는 카메라, 카드 761 D7) — 큰 글자·짧은 말은 이 안에, 화면 크기 그대로(카메라 배율만큼 줄여) 그린다 */
  cam: Cam
}

export const SettleFx = memo(function SettleFx({ verdict, cheer, word, wordAt, pot, particles, reduced, cam }: SettleFxProps) {
  // k = 카메라 1칸이 예전 화면 몇 칸인가(확대하면 1보다 작다) — 글자는 예전과 같은 화면 크기
  const k = cam.w / W
  const top = cam.y
  // 큰 글자 가운데 — 오른쪽 위 음소거 버튼(44px ≈ 예전 판 1.5~1.9칸)을 비켜 화면 가운데보다 조금 왼쪽
  const cheerX = cam.x + (cam.w - 1.6 * k) / 2
  const cheerY = top + 1.32 * k
  const cheerW = cheer ? Math.min(cam.w - 2.4 * k, Math.max(6.8, cheer.length * 0.48 + 1.4) * k) : 0
  const cheerH = 1.48 * k
  const wx = Math.min(cam.x + cam.w - 2.4 * k, Math.max(cam.x + 2.4 * k, wordAt.x))
  const wy = Math.min(cam.y + cam.h - 1.2 * k, Math.max(top + 1 * k, wordAt.y))
  const wordW = word ? Math.min(cam.w - 1.2 * k, Math.max(3.2, word.length * 0.39 + 1.05) * k) : 0
  const wordH = 1.15 * k
  const warnWord = verdict === 'wilt' || verdict === 'lost'
  return (
    <g aria-hidden="true" pointerEvents="none" data-testid="drop-fx" data-verdict={verdict}>
      {pot && (
        <g>
          {/* 화분 칸 번쩍임(줄인 움직임에서는 은은히 켜 둔다 — 정보는 남긴다) */}
          <rect x={pot.x + 0.02} y={pot.top} width={0.96} height={H - pot.top} fill={C.flash} className={reduced ? undefined : 'dfx-flash'} opacity={reduced ? 0.35 : undefined} />
          {!reduced && (
            <>
              {/* 개화 빛기둥 플레어 + 해바라기 뒤 8갈래 금빛 선버스트 */}
              <polygon
                points={`${pot.x - 0.1},${pot.top} ${pot.x + 1.1},${pot.top} ${pot.x + 1.35},${H - 0.25} ${pot.x - 0.35},${H - 0.25}`}
                fill={C.beamCore}
                className="dfx-beam-flare"
              />
              <g className="dfx-sunburst" stroke={C.ring} strokeWidth={0.1} strokeLinecap="round">
                {Array.from({ length: 8 }, (_, i) => {
                  const a = (i * Math.PI) / 4
                  return (
                    <line
                      key={i}
                      x1={(pot.cx + Math.cos(a) * 0.65).toFixed(3)}
                      y1={(pot.cy + Math.sin(a) * 0.65).toFixed(3)}
                      x2={(pot.cx + Math.cos(a) * 1.65).toFixed(3)}
                      y2={(pot.cy + Math.sin(a) * 1.65).toFixed(3)}
                    />
                  )
                })}
              </g>
              <circle cx={pot.cx} cy={pot.cy} r={2.2} fill="none" stroke={C.ring} strokeWidth={3} vectorEffect="non-scaling-stroke" className="dfx-ring" />
              <circle cx={pot.cx} cy={pot.cy} r={1.3} fill="none" stroke={C.spark} strokeWidth={2} vectorEffect="non-scaling-stroke" className="dfx-ring" style={{ animationDelay: '120ms' }} />
            </>
          )}
        </g>
      )}
      {!reduced && <Particles list={particles} />}
      {cheer && (
        <g>
          <g className={reduced ? undefined : 'dfx-ribbon'}>
            <rect
              x={cheerX - cheerW / 2}
              y={cheerY - cheerH / 2}
              width={cheerW}
              height={cheerH}
              rx={cheerH / 2}
              fill={C.ribbonBg}
              stroke={C.ribbonBorder}
              strokeWidth={0.09 * k}
            />
            <path d={sparklePath(cheerX - cheerW / 2 + 0.45 * k, cheerY, 0.2 * k)} fill={C.spark} />
            <path d={sparklePath(cheerX + cheerW / 2 - 0.45 * k, cheerY, 0.2 * k)} fill={C.spark} />
          </g>
          <text
            x={cheerX}
            y={cheerY}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={0.9 * k}
            fontWeight={800}
            fill={C.sunPetal}
            stroke={C.ink}
            strokeWidth={0.18 * k}
            paintOrder="stroke"
            strokeLinejoin="round"
            className={reduced ? undefined : 'dfx-cheer'}
            data-testid="drop-cheer"
          >
            {cheer}
          </text>
        </g>
      )}
      {word && (
        <g className={reduced ? 'dfx-calm' : 'dfx-word'}>
          <rect
            x={wx - wordW / 2}
            y={wy - wordH / 2}
            width={wordW}
            height={wordH}
            rx={wordH / 2}
            fill={warnWord ? C.wordWarnBg : C.wordBg}
            stroke={warnWord ? C.arrowHigh : C.ledge}
            strokeOpacity={0.7}
            strokeWidth={0.06 * k}
          />
          <text
            x={wx}
            y={wy}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={0.68 * k}
            fontWeight={800}
            fill={C.word}
            stroke={C.ink}
            strokeWidth={0.14 * k}
            paintOrder="stroke"
            strokeLinejoin="round"
            data-testid="drop-word"
          >
            {word}
          </text>
        </g>
      )}
    </g>
  )
})
