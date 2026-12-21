/**
 * Garden Turf 연출 층(카드 770) — 판 SVG 안에 얹는 그림과 CSS 애니메이션. 움직임은 전부 CSS라 매 프레임 React 재렌더가 없다
 * (꽃담 정원 GardenFx와 같은 방식, 캔버스 0). SVG 안의 CSS px = 판 좌표 1단위.
 * 남아 있는 요소(말)에서 같은 움직임을 다시 시작할 때는 요소를 새로 만들지 않고(그림이 깜빡이지 않게) data-k(0/1)로 같은 모양의 다른 이름을 번갈아 건다.
 * 움직임 줄이기: 부르는 쪽(TurfBoard)이 움직임 클래스를 넣지 않고, 아래 CSS도 한 번 더 막는다. 결과 그림(칠한 땅·시든 땅·흐림·숫자)은 그대로 보인다.
 */
import type { CSSProperties } from 'react'
import { dustPuffs, petalRain } from './turfFeel'

const both = (name: string, body: string) => `@keyframes ${name}-a{${body}}@keyframes ${name}-b{${body}}`

export const TURF_FX_CSS = `
.gtx-move{animation:gtx-move-a var(--fly) cubic-bezier(.35,.1,.45,1) calc(var(--lead) + 50ms) both}
.gtx-move[data-k="1"]{animation-name:gtx-move-b}
${both('gtx-move', 'from{transform:translate(var(--hx),var(--hy))}to{transform:translate(0px,0px)}')}
.gtx-shadow{transform-box:fill-box;transform-origin:center;animation:gtx-shadow-a var(--fly) calc(var(--lead) + 50ms) both}
.gtx-shadow[data-k="1"]{animation-name:gtx-shadow-b}
${both('gtx-shadow', '0%{transform:scale(1);opacity:1}50%{transform:scale(.72);opacity:.55}100%{transform:scale(1);opacity:1}')}
.gtx-lift{animation:gtx-lift-a var(--fly) calc(var(--lead) + 50ms) both}
.gtx-lift[data-k="1"]{animation-name:gtx-lift-b}
${both('gtx-lift', '0%{transform:translateY(0px);animation-timing-function:cubic-bezier(.2,.7,.4,1)}50%{transform:translateY(var(--lift));animation-timing-function:cubic-bezier(.6,0,.8,.3)}100%{transform:translateY(0px)}')}
.gtx-squash{transform-box:fill-box;transform-origin:50% 100%;animation:gtx-crouch-a 50ms ease-out var(--lead) both,gtx-land-a 130ms ease-out calc(var(--lead) + 50ms + var(--fly)) forwards}
.gtx-squash[data-k="1"]{animation-name:gtx-crouch-b,gtx-land-b}
${both('gtx-crouch', '0%{transform:scale(1,1)}70%{transform:scale(1.14,.86)}100%{transform:scale(1,1)}')}
${both('gtx-land', '0%{transform:scale(1.22,.78)}45%{transform:scale(.94,1.07)}75%{transform:scale(1.03,.97)}100%{transform:scale(1,1)}')}
.gtx-cue{transform-box:fill-box;transform-origin:50% 100%;animation:gtx-cue-a var(--lead) ease-out both}
.gtx-cue[data-k="1"]{animation-name:gtx-cue-b}
${both('gtx-cue', '0%{transform:translateY(0px) scale(1,1)}55%{transform:translateY(-10px) scale(1.08,1.1)}100%{transform:translateY(0px) scale(1,1)}')}
.gtx-cue-ring{transform-box:fill-box;transform-origin:center;animation:gtx-cue-ring calc(var(--lead) + var(--fly) + 50ms) ease-out both}
@keyframes gtx-cue-ring{0%{opacity:0;transform:scale(.6)}25%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(1.2)}}
.gtx-grow-h .gtx-log,.gtx-grow-v .gtx-log{transform-box:fill-box;transform-origin:center;animation:gtx-grow-x 200ms cubic-bezier(.2,.8,.3,1.15) var(--d) both}
.gtx-grow-v .gtx-log{animation-name:gtx-grow-y}
@keyframes gtx-grow-x{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes gtx-grow-y{from{transform:scaleY(0)}to{transform:scaleY(1)}}
.gtx-post{transform-box:fill-box;transform-origin:50% 100%;animation:gtx-post 230ms cubic-bezier(.3,.6,.4,1.4) var(--d) both}
@keyframes gtx-post{0%{transform:translateY(-18px) scale(.8,1.2);opacity:0}55%{transform:translateY(0px) scale(1.28,.72);opacity:1}100%{transform:translateY(0px) scale(1,1);opacity:1}}
.gtx-leaf{transform-box:fill-box;transform-origin:center;animation:gtx-leaf 260ms ease-out var(--d) both}
@keyframes gtx-leaf{0%{transform:scale(0);opacity:0}70%{transform:scale(1.3);opacity:1}100%{transform:scale(1);opacity:1}}
.gtx-fade{animation:gtx-fade 180ms ease-out var(--d) both}
@keyframes gtx-fade{from{opacity:0}}
.gtx-dust{transform-box:fill-box;transform-origin:center;animation:gtx-dust 420ms ease-out var(--d) both}
@keyframes gtx-dust{0%{transform:translate(0px,0px) scale(.4);opacity:.9}100%{transform:translate(var(--dx),var(--dy)) scale(1.35);opacity:0}}
.gtx-seal,.gtx-bloom{transform-box:fill-box;transform-origin:center;animation:gtx-seal 320ms cubic-bezier(.2,.8,.3,1.3) var(--d) both}
.gtx-bloom{animation-name:gtx-bloom;animation-duration:380ms}
@keyframes gtx-seal{0%{transform:scale(.3);opacity:0}60%{transform:scale(1.06);opacity:1}100%{transform:scale(1);opacity:1}}
@keyframes gtx-bloom{0%{transform:scale(.2);opacity:0}55%{transform:scale(1.12);opacity:1}80%{transform:scale(.97)}100%{transform:scale(1);opacity:1}}
.gtx-land{animation:gtx-fade 320ms ease-out var(--d) both}
.gtx-pulse{transform-box:fill-box;transform-origin:center;animation:gtx-pulse 360ms ease-out var(--d) both}
@keyframes gtx-pulse{0%{transform:scale(1)}45%{transform:scale(1.07)}100%{transform:scale(1)}}
.gtx-pop{transform-box:fill-box;transform-origin:50% 90%;animation:gtx-pop 520ms ease-out var(--d) both}
@keyframes gtx-pop{0%{transform:scale(1)}30%{transform:scale(1.4) rotate(-8deg)}60%{transform:scale(.92) rotate(4deg)}100%{transform:scale(1) rotate(0deg)}}
.gtx-label{transform-box:fill-box;transform-origin:center;animation:gtx-label 380ms cubic-bezier(.2,.8,.3,1.3) var(--d) both}
@keyframes gtx-label{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.15);opacity:1}100%{transform:scale(1);opacity:1}}
.gtx-droop{transform-box:fill-box;transform-origin:50% 95%;animation:gtx-droop 600ms ease-in-out var(--d) both}
@keyframes gtx-droop{0%{transform:rotate(0deg) translateY(0px);opacity:1}40%{transform:rotate(-20deg) translateY(2px)}100%{transform:rotate(-15deg) translateY(3px) scale(.92);opacity:.62}}
.gtx-wilt,.gtx-dim{animation:gtx-fade 520ms ease-in var(--d) both}
.gtx-gain{transform-box:fill-box;transform-origin:center;animation:gtx-gain 1000ms ease-out var(--d) both}
@keyframes gtx-gain{0%{opacity:0;transform:translateY(8px) scale(.6)}18%{opacity:1;transform:translateY(-4px) scale(1.12)}70%{opacity:1;transform:translateY(-14px) scale(1)}100%{opacity:0;transform:translateY(-24px) scale(1)}}
.gtx-cheer{transform-box:fill-box;transform-origin:50% 100%;animation:gtx-cheer 720ms ease-in-out var(--at) both}
@keyframes gtx-cheer{0%{transform:translateY(0px) scale(1.12,.86)}18%{transform:translateY(-22px) scale(.92,1.1)}36%{transform:translateY(0px) scale(1.16,.82)}54%{transform:translateY(-12px) scale(.95,1.06)}72%{transform:translateY(0px) scale(1.08,.9)}100%{transform:translateY(0px) scale(1,1)}}
.gtx-sulk{transform-box:fill-box;transform-origin:50% 100%;animation:gtx-sulk 760ms ease-in-out var(--at) both}
@keyframes gtx-sulk{0%{transform:rotate(0deg) scale(1,1)}15%{transform:rotate(-8deg) scale(1.05,.93)}35%{transform:rotate(7deg) scale(1.05,.93)}55%{transform:rotate(-4deg) scale(1.04,.94)}75%{transform:rotate(2deg) scale(1.03,.95)}100%{transform:rotate(0deg) scale(1.03,.95)}}
.gtx-petal{transform-box:fill-box;transform-origin:center;animation:gtx-petal var(--dur) cubic-bezier(.3,.1,.6,1) var(--d) both}
@keyframes gtx-petal{0%{transform:translate(0px,0px) rotate(0deg);opacity:0}10%{opacity:1}80%{opacity:1}100%{transform:translate(var(--dx),var(--fall)) rotate(var(--rot));opacity:0}}
.gtx-rise{animation:gtx-rise 300ms cubic-bezier(.2,.9,.3,1.05) both}
@keyframes gtx-rise{from{opacity:0;transform:translate3d(0,10px,0)}to{opacity:1;transform:none}}
.gt-land{animation:gt-land-in .32s ease-out both}
@keyframes gt-land-in{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){
.gtx-move,.gtx-shadow,.gtx-lift,.gtx-squash,.gtx-cue,.gtx-grow-h .gtx-log,.gtx-grow-v .gtx-log,.gtx-post,.gtx-leaf,.gtx-fade,.gtx-seal,.gtx-bloom,.gtx-land,.gtx-pulse,.gtx-pop,.gtx-label,.gtx-droop,.gtx-wilt,.gtx-dim,.gtx-cheer,.gtx-sulk,.gtx-rise,.gt-land{animation:none}
.gtx-dust,.gtx-petal,.gtx-gain,.gtx-cue-ring{display:none}}
`

export type Vars = CSSProperties & Record<`--${string}`, string>

/** 울타리 흙먼지(판 좌표의 변 양끝·가운데). key로 다시 만든다 — 원뿐이라 깜빡임 없음. */
export function Dust({ seg, at }: { seg: { x1: number; y1: number; x2: number; y2: number }; at: number }) {
  return (
    <g aria-hidden pointerEvents="none" data-fx="dust">
      {dustPuffs(seg).map((p, i) => (
        <circle key={i} className="gtx-dust" cx={p.x} cy={p.y} r={p.r} fill="#c9a56a" fillOpacity={0.8} style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--d': `${at + p.delay}ms` } as Vars} />
      ))}
    </g>
  )
}

/** 이김 꽃잎: 판 위에서 떨어진다(움직임 줄이기면 그리지 않는다). */
export function Petals({ seed, size, at }: { seed: number; size: number; at: number }) {
  return (
    <g aria-hidden pointerEvents="none" data-fx="petals">
      {petalRain(16, seed, size).map((p, i) => (
        <ellipse
          key={i}
          className="gtx-petal"
          cx={p.x}
          cy={p.y0}
          rx={p.r}
          ry={p.r * 0.55}
          fill={p.color}
          stroke="#5b3a1e"
          strokeOpacity={0.35}
          strokeWidth={1}
          style={{ '--dx': `${p.drift}px`, '--fall': `${p.fall}px`, '--rot': `${p.rot}deg`, '--d': `${at + p.delay}ms`, '--dur': `${p.dur}ms` } as Vars}
        />
      ))}
    </g>
  )
}

/** 새 땅에서 얻은 꽃 '+N'(말 위로 떠올랐다 사라짐). 글자는 시스템 글꼴 숫자만 — 웹 글꼴에 없는 글자는 대체 글꼴 찾기로 긴 프레임을 만든다. */
export function GainTag({ x: cx, y: cy, n, stroke, at, size }: { x: number; y: number; n: number; stroke: string; at: number; size: number }) {
  // 말 위 34px — 윗줄 말이면 판 밖으로 잘리니 아래로, 좌우는 판 안으로
  const x = Math.min(size - 28, Math.max(28, cx))
  const y = cy - 34 - 14 < 2 ? cy + 34 : cy - 34
  return (
    <g aria-hidden pointerEvents="none" data-fx="gain" className="gtx-gain" style={{ '--d': `${at}ms` } as Vars}>
      <rect x={x - 25} y={y - 14} width={50} height={26} rx={13} fill="#fffaf0" stroke={stroke} strokeWidth={2.5} />
      <image href="/art/plop-flower.webp" x={x - 21} y={y - 11} width={18} height={19.4} />
      <text x={x + 9} y={y} dy="0.36em" textAnchor="middle" fontSize={17} fontWeight={900} fill="#3a2410" fontFamily="system-ui, sans-serif">
        +{n}
      </text>
    </g>
  )
}
