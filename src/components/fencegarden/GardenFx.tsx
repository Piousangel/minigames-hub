/**
 * 꽃담 정원 연출 층(카드 768) — 판 SVG 안에 얹는 그림과 CSS 애니메이션. 움직임은 전부 CSS라 매 프레임 React 재렌더가 없다
 * (Sunflower Drop DropFx와 같은 방식, 캔버스 0). SVG 안의 CSS px = 판 좌표 1단위.
 * 같은 애니메이션을 다시 시작할 때는 요소를 새로 만들지 않고(말랑 그림이 깜빡이지 않게) data-k(0/1)로 같은 모양의 다른 이름을 번갈아 건다.
 * 움직임 줄이기: 부르는 쪽(GardenBoard)이 큰 움직임 클래스를 넣지 않고, 아래 CSS도 한 번 더 막는다. 결과 그림(칠한 영역·새는 길·모자란 변·최소 턴 리본)은 그대로 보인다.
 */
import type { CSSProperties } from 'react'
import { dustPuffs, petalRain } from './fenceFeel'

const both = (name: string, body: string) => `@keyframes ${name}-a{${body}}@keyframes ${name}-b{${body}}`

export const FENCE_FX_CSS = `
.fgx-move{animation:fgx-move-a var(--fly) linear 50ms both}
.fgx-move[data-k="1"]{animation-name:fgx-move-b}
${both('fgx-move', 'from{transform:translate(var(--hx),var(--hy))}to{transform:translate(0px,0px)}')}
.fgx-shadow{transform-box:fill-box;transform-origin:center;animation:fgx-shadow-a var(--fly) 50ms both}
.fgx-shadow[data-k="1"]{animation-name:fgx-shadow-b}
${both('fgx-shadow', '0%{transform:scale(1);opacity:1}50%{transform:scale(.6);opacity:.45}100%{transform:scale(1);opacity:1}')}
.fgx-lift{transform-box:fill-box;transform-origin:50% 100%;animation:fgx-lift-a var(--fly) 50ms both}
.fgx-lift[data-k="1"]{animation-name:fgx-lift-b}
${both('fgx-lift', '0%{transform:translateY(0px) scale(.9,1.12);animation-timing-function:cubic-bezier(.2,.7,.4,1)}50%{transform:translateY(var(--lift)) scale(.96,1.05);animation-timing-function:cubic-bezier(.6,0,.8,.3)}100%{transform:translateY(0px) scale(1,1)}')}
.fgx-squash{transform-box:fill-box;transform-origin:50% 100%;animation:fgx-crouch-a 50ms ease-out both,fgx-land-a 130ms ease-out calc(50ms + var(--fly)) forwards}
.fgx-squash[data-k="1"]{animation-name:fgx-crouch-b,fgx-land-b}
${both('fgx-crouch', '0%{transform:scale(1,1)}70%{transform:scale(1.14,.86)}100%{transform:scale(1,1)}')}
${both('fgx-land', '0%{transform:scale(1.24,.76)}45%{transform:scale(.94,1.07)}75%{transform:scale(1.03,.97)}100%{transform:scale(1,1)}')}
.fgx-bump{transform-box:fill-box;transform-origin:50% 100%;animation:fgx-bump-a 220ms ease-out both}
.fgx-bump[data-k="1"]{animation-name:fgx-bump-b}
${both('fgx-bump', '0%{transform:translate(0px,0px)}25%{transform:translate(var(--bx),var(--by)) scale(.94,1.05)}50%{transform:translate(calc(var(--bx) * -.45),calc(var(--by) * -.45))}75%{transform:translate(calc(var(--bx) * .2),calc(var(--by) * .2))}100%{transform:translate(0px,0px)}')}
.fgx-flash{animation:fgx-flash-a 300ms ease-out both}
.fgx-flash[data-k="1"]{animation-name:fgx-flash-b}
${both('fgx-flash', '0%{opacity:0}25%{opacity:1}100%{opacity:0}')}
.fgx-cheer{transform-box:fill-box;transform-origin:50% 100%;animation:fgx-cheer 720ms ease-in-out var(--at) both}
@keyframes fgx-cheer{0%{transform:translateY(0px) scale(1.12,.86)}18%{transform:translateY(-24px) scale(.92,1.1)}36%{transform:translateY(0px) scale(1.16,.82)}54%{transform:translateY(-14px) scale(.95,1.06)}72%{transform:translateY(0px) scale(1.08,.9)}100%{transform:translateY(0px) scale(1,1)}}
.fgx-sulk{transform-box:fill-box;transform-origin:50% 100%;animation:fgx-sulk 760ms ease-in-out var(--at) both}
@keyframes fgx-sulk{0%{transform:rotate(0deg) scale(1,1)}15%{transform:rotate(-8deg) scale(1.05,.93)}35%{transform:rotate(7deg) scale(1.05,.93)}55%{transform:rotate(-4deg) scale(1.04,.94)}75%{transform:rotate(2deg) scale(1.03,.95)}100%{transform:rotate(0deg) scale(1.03,.95)}}
.fgx-grow-h .fgx-log,.fgx-grow-v .fgx-log{transform-box:fill-box;transform-origin:center;animation:fgx-grow-x 200ms cubic-bezier(.2,.8,.3,1.15) both}
.fgx-grow-v .fgx-log{animation-name:fgx-grow-y}
@keyframes fgx-grow-x{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes fgx-grow-y{from{transform:scaleY(0)}to{transform:scaleY(1)}}
.fgx-post{transform-box:fill-box;transform-origin:50% 100%;animation:fgx-post 230ms cubic-bezier(.3,.6,.4,1.4) both}
@keyframes fgx-post{0%{transform:translateY(-20px) scale(.8,1.2);opacity:0}55%{transform:translateY(0px) scale(1.28,.72);opacity:1}100%{transform:translateY(0px) scale(1,1);opacity:1}}
.fgx-leaf{transform-box:fill-box;transform-origin:center;animation:fgx-leaf 260ms ease-out var(--d) both}
@keyframes fgx-leaf{0%{transform:scale(0);opacity:0}70%{transform:scale(1.3);opacity:1}100%{transform:scale(1);opacity:1}}
.fgx-dust{transform-box:fill-box;transform-origin:center;animation:fgx-dust 440ms ease-out var(--d) both}
@keyframes fgx-dust{0%{transform:translate(0px,0px) scale(.4);opacity:.9}100%{transform:translate(var(--dx),var(--dy)) scale(1.35);opacity:0}}
.fgx-wave{transform-box:fill-box;transform-origin:center;animation:fgx-wave 340ms cubic-bezier(.2,.8,.3,1.3) var(--d) both}
@keyframes fgx-wave{0%{transform:scale(.3);opacity:0}60%{transform:scale(1.07);opacity:1}100%{transform:scale(1);opacity:1}}
.fgx-pop{transform-box:fill-box;transform-origin:50% 90%;animation:fgx-pop 520ms ease-out var(--d) both}
@keyframes fgx-pop{0%{transform:scale(1)}30%{transform:scale(1.38) rotate(-8deg)}60%{transform:scale(.92) rotate(4deg)}100%{transform:scale(1) rotate(0deg)}}
.fgx-petal{transform-box:fill-box;transform-origin:center;animation:fgx-petal var(--dur) cubic-bezier(.3,.1,.6,1) var(--d) both}
@keyframes fgx-petal{0%{transform:translate(0px,0px) rotate(0deg);opacity:0}10%{opacity:1}80%{opacity:1}100%{transform:translate(var(--dx),var(--fall)) rotate(var(--rot));opacity:0}}
.fgx-ring{transform-box:fill-box;transform-origin:center;animation:fgx-ring 680ms cubic-bezier(.2,.7,.3,1) var(--d) both}
@keyframes fgx-ring{from{transform:scale(.2);opacity:.95}to{transform:scale(1);opacity:0}}
.fgx-ribbon{transform-box:fill-box;transform-origin:center;animation:fgx-ribbon 520ms cubic-bezier(.2,.9,.3,1.3) var(--d) both}
@keyframes fgx-ribbon{0%{transform:translateY(-22px);opacity:0}55%{transform:translateY(4px);opacity:1}75%{transform:translateY(-2px);opacity:1}100%{transform:translateY(0px);opacity:1}}
.fgx-leak{animation:fgx-leak 380ms linear var(--d) 3 both}
@keyframes fgx-leak{from{stroke-dashoffset:0}to{stroke-dashoffset:-36}}
.fgx-blink{animation:fgx-blink 320ms ease-in-out var(--d) 3 both}
@keyframes fgx-blink{0%,100%{opacity:1}50%{opacity:.15}}
.fgx-open-in{transform-box:fill-box;transform-origin:center;animation:fgx-open-in 170ms cubic-bezier(.2,.9,.3,1.2) 150ms both}
@keyframes fgx-open-in{0%{opacity:0;transform:scale(.55)}100%{opacity:1;transform:scale(1)}}
.fgx-open-line{animation:fgx-open-line 170ms ease-out 150ms both}
@keyframes fgx-open-line{0%{opacity:0}100%{opacity:.55}}
.fgx-preview-glow{animation:fgx-preview-glow 900ms ease-in-out infinite}
@keyframes fgx-preview-glow{0%,100%{stroke-opacity:.38}50%{stroke-opacity:.78}}
.fgx-win-thump{transform-box:view-box;transform-origin:center;animation:fgx-win-thump 220ms ease-out 40ms both}
@keyframes fgx-win-thump{0%{transform:translateY(0px)}35%{transform:translateY(2px)}72%{transform:translateY(-1px)}100%{transform:translateY(0px)}}
.fgx-idle-bob{transform-box:fill-box;transform-origin:50% 100%;animation:fgx-idle-bob 2.6s ease-in-out infinite}
@keyframes fgx-idle-bob{0%,100%{transform:translateY(0px) scale(1,1)}50%{transform:translateY(-2px) scale(1.025,.975)}}
.fgx-sway{transform-box:fill-box;transform-origin:50% 92%;animation:fgx-sway 3.4s ease-in-out var(--d,0ms) infinite}
@keyframes fgx-sway{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}
.fgx-bramble{transform-box:fill-box;transform-origin:center;animation:fgx-bramble 4s ease-in-out var(--d,0ms) infinite}
@keyframes fgx-bramble{0%,100%{transform:scale(1)}50%{transform:scale(1.035)}}
.fgx-finger-ring{transform-box:fill-box;transform-origin:center;animation:fgx-finger-ring 1.6s cubic-bezier(.2,.7,.3,1) infinite}
@keyframes fgx-finger-ring{0%{transform:scale(1);opacity:.85}80%,100%{transform:scale(2.35);opacity:0}}
.fgx-finger-tap{transform-box:fill-box;transform-origin:center;animation:fgx-finger-tap 1.6s ease-in-out infinite}
@keyframes fgx-finger-tap{0%,100%{transform:translateY(0px) scale(1)}18%{transform:translateY(4px) scale(.94)}36%{transform:translateY(0px) scale(1)}}
.fgx-finger-drag{animation:fgx-finger-drag 1.9s ease-in-out infinite}
@keyframes fgx-finger-drag{0%,10%{transform:translate(0px,0px);opacity:.95}55%,75%{transform:translate(var(--fx),var(--fy));opacity:1}90%{transform:translate(var(--fx),var(--fy));opacity:0}95%{transform:translate(0px,0px);opacity:0}100%{transform:translate(0px,0px);opacity:.95}}
[data-reach]{cursor:pointer;transition:fill-opacity 120ms ease,filter 120ms ease}
[data-dot]{cursor:pointer;transform-box:fill-box;transform-origin:center;transition:transform 120ms ease,fill 120ms ease,filter 120ms ease}
@media (hover:hover) and (pointer:fine){[data-reach]:hover{fill-opacity:1;filter:brightness(1.06)}[data-dot]:hover{transform:scale(1.22);fill:#ffe58a;filter:brightness(1.05)}}
.fg-sheet-in{animation:fg-sheet-up 300ms cubic-bezier(.2,.9,.3,1.05) both}
@keyframes fg-sheet-up{from{transform:translate3d(0,100%,0)}to{transform:none}}
@media (min-width:768px){.fg-sheet-in{animation-name:fg-sheet-pop}}
@keyframes fg-sheet-pop{from{opacity:0;transform:translate3d(0,14px,0) scale(.97)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){
.fgx-move,.fgx-shadow,.fgx-lift,.fgx-squash,.fgx-bump,.fgx-cheer,.fgx-sulk,.fgx-grow-h .fgx-log,.fgx-grow-v .fgx-log,.fgx-post,.fgx-leaf,.fgx-wave,.fgx-pop,.fgx-ribbon,.fgx-leak,.fgx-open-in,.fgx-open-line,.fgx-preview-glow,.fgx-win-thump,.fgx-idle-bob,.fgx-sway,.fgx-bramble,.fgx-finger-ring,.fgx-finger-tap,.fgx-finger-drag,.fg-sheet-in{animation:none}
.fgx-dust,.fgx-petal,.fgx-ring{display:none}}
`

type Vars = CSSProperties & Record<`--${string}`, string>

/** 울타리 흙먼지(판 좌표의 변 양끝·가운데, #b8844c + #fff3dc 2톤 대비). key로 다시 만든다 — 원뿐이라 깜빡임 없음. */
export function Dust({ seg }: { seg: { x1: number; y1: number; x2: number; y2: number } }) {
  return (
    <g aria-hidden pointerEvents="none" data-fx="dust">
      {dustPuffs(seg).map((p, i) => (
        <g key={i} className="fgx-dust" style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--d': `${p.delay}ms` } as Vars}>
          <circle
            cx={p.x}
            cy={p.y}
            r={p.r + 0.8}
            fill={i % 2 === 0 ? '#b8844c' : '#fff3dc'}
            stroke={i % 2 === 0 ? '#fff3dc' : '#b8844c'}
            strokeWidth={1.5}
            fillOpacity={0.95}
          />
        </g>
      ))}
    </g>
  )
}

/** 성공 꽃잎: 판 위에서 떨어진다(움직임 줄이기면 그리지 않는다). */
export function Petals({ seed, size, at }: { seed: number; size: number; at: number }) {
  return (
    <g aria-hidden pointerEvents="none" data-fx="petals">
      {petalRain(14, seed, size).map((p, i) => (
        <ellipse
          key={i}
          className="fgx-petal"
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

/** 말랑이 둘레 고리(성공 순간, 최소 턴이면 금색 두 겹). */
export function Ring({ x, y, at, gold }: { x: number; y: number; at: number; gold: boolean }) {
  return (
    <g aria-hidden pointerEvents="none" data-fx="ring">
      <circle className="fgx-ring" cx={x} cy={y} r={58} fill="none" stroke={gold ? '#ffc933' : '#fff3dc'} strokeWidth={6} style={{ '--d': `${at}ms` } as Vars} />
      {gold && <circle className="fgx-ring" cx={x} cy={y} r={84} fill="none" stroke="#ffe58a" strokeWidth={4} style={{ '--d': `${at + 120}ms` } as Vars} />}
    </g>
  )
}

/** 최소 턴 리본: 판 위 담장에 걸친 'FEWEST!'(판 밖으로 반쯤 — 윗줄 칸을 거의 가리지 않는다). 정보라 움직임 줄이기에도 보인다 — 튀어나오는 움직임만 뺀다. */
export function FewestRibbon({ cx, at, calm }: { cx: number; at: number; calm: boolean }) {
  const w = 156
  const h = 28
  const x = cx - w / 2
  const y = -12
  return (
    <g aria-hidden pointerEvents="none" data-fx="fewest" className={calm ? undefined : 'fgx-ribbon'} style={calm ? undefined : ({ '--d': `${at}ms` } as Vars)}>
      <path d={`M${x - 12} ${y + 6} L${x + 4} ${y + 6} L${x + 4} ${y + h + 4} L${x - 12} ${y + h + 4} L${x - 4} ${y + h / 2 + 5}Z`} fill="#e0a200" stroke="#5b3a1e" strokeWidth={2} />
      <path d={`M${x + w + 12} ${y + 6} L${x + w - 4} ${y + 6} L${x + w - 4} ${y + h + 4} L${x + w + 12} ${y + h + 4} L${x + w + 4} ${y + h / 2 + 5}Z`} fill="#e0a200" stroke="#5b3a1e" strokeWidth={2} />
      <rect x={x} y={y} width={w} height={h} rx={9} fill="#ffc933" stroke="#5b3a1e" strokeWidth={2.5} />
      {/* 별은 글자(✦) 대신 그림 — 웹 글꼴에 없는 글자는 대체 글꼴 찾기로 판 끝 프레임을 길게 만든다 */}
      {[x + 16, x + w - 16].map((sx) => (
        <path key={sx} d={`M${sx} ${y + h / 2 - 7} Q${sx + 1.2} ${y + h / 2 - 1.2} ${sx + 7} ${y + h / 2} Q${sx + 1.2} ${y + h / 2 + 1.2} ${sx} ${y + h / 2 + 7} Q${sx - 1.2} ${y + h / 2 + 1.2} ${sx - 7} ${y + h / 2} Q${sx - 1.2} ${y + h / 2 - 1.2} ${sx} ${y + h / 2 - 7}Z`} fill="#5b3a1e" />
      ))}
      <text x={cx} y={y + h / 2 + 6} textAnchor="middle" fontSize={17} fontWeight={900} fill="#5b3a1e" letterSpacing={1}>
        FEWEST!
      </text>
    </g>
  )
}
