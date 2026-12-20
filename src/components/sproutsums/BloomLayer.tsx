'use client'

import { memo, type CSSProperties } from 'react'
import type { BedFx, Particle } from './bloomFx'
import { BED_H, HEX_W } from './geometry'
import { FX_DEAD, FX_LEAF, FX_PETAL, FX_WATER, GOOD_TEXT, INK, PAPER, WRONG_TEXT } from './theme'

/**
 * Sprout Sums 판 위 연출 층(카드 771). 화단 위에 겹쳐 그리고 입력은 받지 않는다(pointer-events 0, 화면 읽기 숨김 — 같은 내용은 role=status 줄이 말한다).
 * 움직임은 전부 CSS 애니메이션이다(매 프레임 React 렌더 0). 판정마다 새 fx.id로 바꿔 끼워 처음부터 다시 돈다.
 * 화분 자체의 튀기·꽃 피기·마르기는 화분(Pot)이 같은 CSS 클래스로 그린다 — 이 층은 물방울·물결·입자·떠오르는 꽃·말만.
 * 줄인 움직임: 부르는 쪽이 fx를 만들지 않고(층 0), CSS도 한 번 더 막는다.
 * CSS의 px는 SVG 안에서 화단 좌표 1칸 = 1px로 읽힌다(화단 너비 = 100).
 */
export const FX_CSS = `
.ss-growa,.ss-growb{transform-origin:50% 92%;animation:ss-growa 440ms cubic-bezier(.25,.9,.35,1.2) both}
.ss-growb{animation-name:ss-growb}
@keyframes ss-growa{0%{transform:scale(.8,.74)}42%{transform:scale(1.12,1.18)}68%{transform:scale(.96,.94)}100%{transform:scale(1)}}
@keyframes ss-growb{0%{transform:scale(.8,.74)}42%{transform:scale(1.12,1.18)}68%{transform:scale(.96,.94)}100%{transform:scale(1)}}
.ss-flower{transform-origin:50% 70%;animation:ss-flower 520ms cubic-bezier(.3,1.5,.5,1) both}
@keyframes ss-flower{0%{transform:scale(0) rotate(-40deg);opacity:0}55%{transform:scale(1.25) rotate(8deg);opacity:1}80%{transform:scale(.95) rotate(-2deg)}100%{transform:scale(1) rotate(0deg);opacity:1}}
.ss-dry{animation:ss-dry 460ms ease-out both}
@keyframes ss-dry{from{opacity:0}to{opacity:1}}
.ss-p{transform-box:fill-box;transform-origin:center;animation:ss-burst var(--dur) var(--delay) both}
@keyframes ss-burst{
0%{transform:translate(0px,0px) rotate(0deg) scale(.4);opacity:0;animation-timing-function:cubic-bezier(.15,.7,.35,1)}
8%{opacity:1}
45%{transform:translate(var(--dx),var(--dy)) rotate(calc(var(--r) * .5)) scale(1);opacity:1;animation-timing-function:cubic-bezier(.5,0,.9,.7)}
100%{transform:translate(var(--dx),calc(var(--dy) + var(--fall))) rotate(var(--r)) scale(.85);opacity:0}}
.ss-drop{animation:ss-drop 380ms linear both}
@keyframes ss-drop{
0%{transform:translate(var(--x0),var(--y0)) scale(.5);opacity:0}
8%{transform:translate(var(--x0),var(--y0)) scale(1);opacity:1}
37%{transform:translate(var(--x1),var(--y1)) scale(1)}
74%{transform:translate(var(--x2),var(--y2)) scale(1);opacity:1}
100%{transform:translate(var(--x2),var(--y2)) scale(1.7);opacity:0}}
.ss-ring{transform-box:fill-box;transform-origin:center;animation:ss-ring 520ms cubic-bezier(.2,.7,.3,1) both}
@keyframes ss-ring{from{transform:scale(.15);opacity:.95}to{transform:scale(1);opacity:0}}
.ss-float{animation:ss-float 1000ms cubic-bezier(.3,.8,.4,1) 260ms both}
@keyframes ss-float{0%{transform:translate(-50%,-50%) scale(.3);opacity:0}22%{transform:translate(-50%,-50%) scale(1.2);opacity:1}40%{transform:translate(-50%,-55%) scale(1)}100%{transform:translate(-50%,-190%) scale(.55);opacity:0}}
.ss-word{animation:ss-word 1150ms ease-out both}
@keyframes ss-word{0%{transform:translate(-50%,-20%) scale(.7);opacity:0}14%{transform:translate(-50%,-50%) scale(1.08);opacity:1}28%{transform:translate(-50%,-50%) scale(1)}72%{opacity:1}100%{transform:translate(-50%,-95%) scale(1);opacity:0}}
.ss-cheer{animation:ss-cheer 1100ms cubic-bezier(.3,1.4,.5,1) 380ms both}
@keyframes ss-cheer{0%{transform:translate(-50%,-50%) scale(.3) rotate(-6deg);opacity:0}30%{transform:translate(-50%,-50%) scale(1.12) rotate(2deg);opacity:1}45%{transform:translate(-50%,-50%) scale(1) rotate(0deg)}85%{opacity:1}100%{transform:translate(-50%,-62%) scale(1);opacity:0}}
.ss-bud{animation:ss-bud 520ms cubic-bezier(.3,1.5,.5,1) 380ms both}
@keyframes ss-bud{0%{transform:scale(.3) rotate(-40deg)}60%{transform:scale(1.35) rotate(10deg)}100%{transform:scale(1) rotate(0deg)}}
.ss-pulse{animation:ss-pulse 900ms ease-in-out 420ms both}
@keyframes ss-pulse{0%,30%,60%,100%{transform:scale(1) rotate(0deg)}15%{transform:scale(1.32) rotate(-8deg)}45%{transform:scale(1.18) rotate(6deg)}}
.ss-leafdrop{transform-origin:50% 90%;animation:ss-leafdrop 620ms ease-out both}
@keyframes ss-leafdrop{0%{transform:translateY(-3px) rotate(30deg) scale(1.3)}45%{transform:translateY(2px) rotate(-18deg) scale(.95)}100%{transform:translateY(0px) rotate(0deg) scale(1)}}
@media (prefers-reduced-motion: reduce){
.ss-growa,.ss-growb,.ss-flower,.ss-dry,.ss-bud,.ss-pulse,.ss-leafdrop,.ss-word,.ss-cheer{animation:none}
.ss-p,.ss-drop,.ss-ring,.ss-float{display:none}}
`

/** 연출 클래스 이름(화분·머리 줄이 쓴다). 같은 화분이 연달아 튈 때 이름을 바꿔 애니메이션을 처음부터 다시 돌린다. */
export const growClass = (fxId: number) => (fxId % 2 ? 'ss-growa' : 'ss-growb')

const COLOR: Record<Particle['shape'], string> = { leaf: FX_LEAF, petal: FX_PETAL, dead: FX_DEAD }

function Shape({ p }: { p: Particle }) {
  if (p.shape === 'dead') return <path d={`M${-p.size} ${p.size * 0.5}c${p.size * 0.4}-${p.size * 1.6} ${p.size * 1.2}-${p.size * 1.9} ${p.size * 2}-${p.size * 1.9}c-${p.size * 0.2} ${p.size * 1.3}-${p.size} ${p.size * 1.9}-${p.size * 2} ${p.size * 1.9}z`} fill={COLOR.dead} stroke={INK} strokeWidth={0.25} strokeLinejoin="round" />
  return <ellipse rx={p.size} ry={p.size * (p.shape === 'leaf' ? 0.45 : 0.55)} fill={COLOR[p.shape]} stroke={INK} strokeOpacity={0.45} strokeWidth={0.22} />
}

const pct = (y: number) => `${(y / BED_H) * 100}%`

/** 판 위 연출 한 묶음. fx가 null이면 아무것도 그리지 않는다. */
export const BloomLayer = memo(function BloomLayer({ fx }: { fx: BedFx | null }) {
  if (!fx) return null
  const [p0, p1, p2] = fx.water
  return (
    // key = fx.id: 판정마다 층을 통째로 새로 만든다. 같은 노드를 다시 쓰면 이미 끝난(fill both) CSS 애니메이션이 다시 돌지 않는다.
    <div key={fx.id} className="pointer-events-none absolute inset-0" aria-hidden="true" data-testid="sprout-fx" data-fx={fx.kind}>
      <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 100 ${BED_H}`}>
        {fx.water.map((p, i) => (
          <circle key={`r${i}`} className="ss-ring" cx={p.x} cy={p.y} r={9} fill="none" stroke={FX_WATER} strokeWidth={1.2} style={{ animationDelay: `${i * 140}ms` }} />
        ))}
        {p0 && p2 && (
          <g
            className="ss-drop"
            style={{ '--x0': `${p0.x}px`, '--y0': `${p0.y}px`, '--x1': `${(p1 ?? p0).x}px`, '--y1': `${(p1 ?? p0).y}px`, '--x2': `${p2.x}px`, '--y2': `${p2.y}px` } as CSSProperties}
          >
            <path d="M0 -3.4C-1.2 -1.2 -2.4 0 -2.4 1.2a2.4 2.4 0 0 0 4.8 0C2.4 0 1.2 -1.2 0 -3.4z" fill={FX_WATER} stroke={PAPER} strokeWidth={0.5} />
          </g>
        )}
        {fx.particles.map((p, i) => (
          <g key={i} transform={`translate(${p.x} ${p.y})`}>
            <g
              className="ss-p"
              style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--fall': `${p.fall}px`, '--r': `${p.rot}deg`, '--dur': `${Math.round(p.dur)}ms`, '--delay': `${Math.round(p.delay)}ms` } as CSSProperties}
            >
              <Shape p={p} />
            </g>
          </g>
        ))}
      </svg>
      {fx.floatFlower && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/art/sprout-sums/sprout-bloom.webp"
          alt=""
          width={64}
          height={64}
          className="ss-float absolute"
          style={{ left: `${fx.floatFlower.x}%`, top: pct(fx.floatFlower.y), width: `${HEX_W * 0.5}%`, height: 'auto' }}
          data-testid="sprout-fx-flower"
        />
      )}
      {fx.word && (
        <span
          className={`${fx.word.big ? 'ss-cheer text-[clamp(28px,8vw,40px)]' : 'ss-word text-[clamp(18px,5vw,22px)]'} absolute whitespace-nowrap rounded-full border-[2.5px] px-3 py-0.5 font-black leading-tight`}
          style={{ left: `${fx.word.x}%`, top: pct(fx.word.y), color: fx.word.tone === 'good' ? GOOD_TEXT : WRONG_TEXT, background: PAPER, borderColor: INK, boxShadow: `0 3px 0 ${INK}` }}
          data-testid="sprout-fx-word"
        >
          {fx.word.text}
        </span>
      )}
    </div>
  )
})
