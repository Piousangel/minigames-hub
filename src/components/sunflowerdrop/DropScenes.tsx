'use client'

import { memo, useEffect, useRef, useState, type CSSProperties } from 'react'
import { copyText } from '@/lib/clipboard'
import { sunflowerGrid } from '@/lib/daily/habitSet'
import { DROP_SLUG } from '@/lib/games/sunflowerdrop/events'
import { sendHit } from '@/lib/hit'
import { tagShareUrl } from '@/lib/share'
import { siteConfig } from '@/lib/siteConfig'
import { SunflowerSprite } from './art'
import { sparklePath } from './artShapes'
import { spriteHref } from './mallang'
import { FINALE_DELAY_MS, finaleSummary, jumpsLabel, type BloomRecord } from './scenes'
import { C } from './theme'

/**
 * Sunflower Drop 장면(카드 761 D7): 정원 사이 전환 덮개와 5정원 마무리 장면. 판 위에 겹친 HTML 층이고(판 SVG·입력 좌표는 그대로),
 * 움직임은 HTML 요소의 transform·opacity CSS 애니메이션이라 합성기에서 돈다(판 SVG를 다시 그리지 않는다). 캔버스 0.
 * 줄인 움직임: 전환 덮개는 아예 만들지 않고(scenes.curtainFor), 마무리 장면은 움직임 없이 바로 보인다(정보는 그대로).
 */
export const SCENE_CSS = `
.dsc-curtain{position:absolute;inset:0;overflow:hidden;border-radius:.5rem;pointer-events:none;z-index:5}
.dsc-bank{position:absolute;top:-4%;bottom:-4%;width:64%;will-change:transform}
.dsc-bank-l{left:-3%;animation:dsc-part-l .64s cubic-bezier(.6,0,.3,1) .26s both}
.dsc-bank-r{right:-3%;animation:dsc-part-r .64s cubic-bezier(.6,0,.3,1) .26s both}
@keyframes dsc-part-l{from{transform:translateX(0)}to{transform:translateX(-108%)}}
@keyframes dsc-part-r{from{transform:translateX(0)}to{transform:translateX(108%)}}
.dsc-sun{position:absolute;left:50%;top:50%;width:62%;aspect-ratio:1;margin:-31% 0 0 -31%;border-radius:50%;animation:dsc-sun 1.15s ease-out both}
@keyframes dsc-sun{0%{transform:translateY(28%) scale(.8);opacity:0}25%{opacity:1}60%{transform:translateY(0) scale(1);opacity:1}100%{transform:translateY(-6%) scale(1.05);opacity:0}}
.dsc-badge{position:absolute;left:50%;top:46%;animation:dsc-badge 1.15s ease-out both}
@keyframes dsc-badge{0%{transform:translate(-50%,-50%) scale(.55);opacity:0}18%{transform:translate(-50%,-50%) scale(1.08);opacity:1}30%{transform:translate(-50%,-50%) scale(1)}68%{transform:translate(-50%,-50%) scale(1);opacity:1}100%{transform:translate(-50%,-85%) scale(.96);opacity:0}}
.dsc-finale{animation:dsc-show .5s ease-out var(--fin-delay) both}
@keyframes dsc-show{from{opacity:0;visibility:hidden}to{opacity:1;visibility:visible}}
.dsc-fin-pop{transform-box:fill-box;transform-origin:50% 100%;animation:dsc-fin-pop .55s ease-out both}
@keyframes dsc-fin-pop{0%{transform:scale(.3);opacity:0}45%{transform:scale(1.14);opacity:1}72%{transform:scale(.96)}100%{transform:scale(1);opacity:1}}
.dsc-fin-title{animation:dsc-fin-title .5s ease-out both}
@keyframes dsc-fin-title{0%{transform:translateY(-10px) scale(.8);opacity:0}60%{transform:translateY(0) scale(1.06);opacity:1}100%{transform:translateY(0) scale(1);opacity:1}}
.dsc-petal{transform-box:fill-box;transform-origin:center;animation:dsc-petal var(--dur) linear var(--delay) both}
@keyframes dsc-petal{0%{transform:translate(0px,-1px) rotate(0deg);opacity:0}10%{opacity:1}85%{opacity:1}100%{transform:translate(var(--dx),var(--fall)) rotate(var(--r));opacity:0}}
.dsc-wave{transform-box:fill-box;transform-origin:50% 100%;animation:dsc-wave .5s ease-in-out 3 alternate both}
@keyframes dsc-wave{from{transform:rotate(-4deg) scale(1,1)}to{transform:rotate(4deg) scale(1.03,.97)}}
@media (prefers-reduced-motion: reduce){
.dsc-curtain{display:none}
.dsc-finale,.dsc-fin-pop,.dsc-fin-title,.dsc-wave{animation:none}
.dsc-petal{display:none}}
`

/** 구름 둑 하나(왼쪽 기준 — 오른쪽 둑은 좌우로 뒤집는다): 큰 구름 덩이 하나, 안쪽 가장자리만 몽글몽글(판의 구름 턱과 같은 외곽선·윗면 빛). */
const BANK_EDGE = [-6, 7, 20, 33, 46, 59, 72, 85, 98, 111].map((cy, i) => ({ cx: i % 2 ? 50 : 53, cy, r: i % 2 ? 10 : 12.5 }))

function CloudBank({ mirror, id }: { mirror?: boolean; id: string }) {
  const body = (
    <>
      <rect x={-20} y={-20} width={66} height={140} />
      {BANK_EDGE.map((p, i) => (
        <circle key={i} cx={p.cx} cy={p.cy} r={p.r} />
      ))}
    </>
  )
  return (
    <svg viewBox="0 0 60 100" preserveAspectRatio="xMaxYMid slice" className="h-full w-full" style={mirror ? { transform: 'scaleX(-1)' } : undefined} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.ledge} />
          <stop offset="0.6" stopColor={C.cloudFar} />
          <stop offset="1" stopColor={C.cloudNear} />
        </linearGradient>
      </defs>
      <g fill={C.outline} stroke={C.outline} strokeWidth={2.2}>
        {body}
      </g>
      <g fill={C.ledgeShade}>{body}</g>
      <g fill={`url(#${id})`}>
        <rect x={-20} y={-20} width={63} height={140} />
        {BANK_EDGE.map((p, i) => (
          <circle key={i} cx={p.cx - 1.4} cy={p.cy - 2} r={p.r - 1.6} />
        ))}
      </g>
      {BANK_EDGE.filter((_, i) => i % 2 === 0).map((p, i) => (
        <ellipse key={i} cx={p.cx - 4} cy={p.cy - 6} rx={3.2} ry={1.6} fill={C.gloss} />
      ))}
    </svg>
  )
}

/** 정원 사이 전환: 두 구름 둑이 판을 덮고 있다가 양쪽으로 걷히고, 뒤에서 해가 떠오르며 정원 번호 패가 떴다 사라진다. */
export const GardenCurtain = memo(function GardenCurtain({ garden, total, name }: { garden: number; total: number; name: string }) {
  return (
    <div className="dsc-curtain" aria-hidden="true" data-testid="drop-curtain" data-garden={garden}>
      <div className="dsc-sun" style={{ background: `radial-gradient(circle, ${C.beamCore} 0%, ${C.sunset} 38%, ${C.sunset}00 70%)` }} />
      <div className="dsc-bank dsc-bank-l">
        <CloudBank id="dsc-bank-l" />
      </div>
      <div className="dsc-bank dsc-bank-r">
        <CloudBank id="dsc-bank-r" mirror />
      </div>
      <div className="dsc-badge">
        <div className="whitespace-nowrap rounded-2xl border-2 border-border bg-surface px-5 pb-2 pt-1.5 text-center text-fg shadow-lg">
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.2em] text-fg-muted">
            Garden {garden} of {total}
          </p>
          <p className="text-4xl font-extrabold leading-none text-accent" data-testid="drop-curtain-number">
            {garden}
          </p>
          <p className="mt-1 text-sm font-semibold">{name}</p>
        </div>
      </div>
    </div>
  )
})

// 마무리 장면 그림(판과 같은 15:14 좌표)
const FIN_W = 15
const FIN_H = 14
const FIN_BASE = 9.9
const FIN_XS = [2, 4.75, 7.5, 10.25, 13]
const FIN_SCALE = 1.8
const PETALS = Array.from({ length: 14 }, (_, i) => ({
  x: 0.6 + ((i * 7.3) % 13.8),
  y: -0.6 - (i % 3) * 0.5,
  dx: ((i % 5) - 2) * 0.45,
  fall: 9 + (i % 4) * 1.3,
  r: (i % 2 ? 1 : -1) * (160 + i * 25),
  dur: 2200 + (i % 4) * 260,
  delay: 300 + i * 110,
}))

export interface FinaleProps {
  record: BloomRecord
  reduced: boolean
  onReplay: () => void
}

/**
 * 5정원 마무리: 새벽 하늘·떠오르는 해 앞 꽃밭에 다섯 해바라기(정원 번호·피운 점프 수 패), 손 흔드는 말랑이, 결과 한 줄, Play again.
 * 움직임 켬이면 마지막 핌 연출 뒤(FINALE_DELAY_MS) 떠서 꽃이 하나씩 피고 꽃잎이 날린다. 그 전엔 visibility: hidden이라 누를 수 없다.
 */
export function GardenFinale({ record, reduced, onReplay }: FinaleProps) {
  const { total, perfect, gardens } = finaleSummary(record)
  const anim = !reduced
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [manualCopy, setManualCopy] = useState('')
  const copyTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(copyTimer.current), [])
  const grid = sunflowerGrid(record)
  return (
    <section
      aria-labelledby="drop-finale-title"
      data-testid="drop-finale"
      className={`absolute inset-0 z-[4] overflow-hidden rounded-lg ${anim ? 'dsc-finale' : ''}`}
      style={anim ? ({ '--fin-delay': `${FINALE_DELAY_MS}ms` } as CSSProperties) : undefined}
    >
      <svg viewBox={`0 0 ${FIN_W} ${FIN_H}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id="sf-dawn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={C.skyTop} />
            <stop offset="0.45" stopColor={C.skyMid} />
            <stop offset="0.8" stopColor={C.skyLow} />
          </linearGradient>
          <radialGradient id="sf-dawn-sun">
            <stop offset="0" stopColor={C.beamCore} stopOpacity={0.95} />
            <stop offset="0.35" stopColor={C.sunset} stopOpacity={0.85} />
            <stop offset="1" stopColor={C.sunset} stopOpacity={0} />
          </radialGradient>
        </defs>
        <rect x={-1} y={-1} width={FIN_W + 2} height={FIN_H + 2} fill="url(#sf-dawn)" />
        <circle cx={7.5} cy={FIN_BASE - 0.4} r={4.6} fill="url(#sf-dawn-sun)" />
        <circle cx={7.5} cy={FIN_BASE - 0.4} r={1.9} fill={C.sunset} opacity={0.9} />
        <path d={`M-1 ${FIN_BASE - 0.2}Q2.5 ${FIN_BASE - 1.5} 6 ${FIN_BASE - 0.5}T13 ${FIN_BASE - 0.9}T16 ${FIN_BASE - 0.4}V${FIN_H + 1}H-1Z`} fill={C.hillFar} />
        <rect x={-1} y={FIN_BASE + 0.35} width={FIN_W + 2} height={FIN_H} fill={C.soil} />
        <path d={`M-1 ${FIN_BASE + 0.5}V${FIN_BASE}Q3.75 ${FIN_BASE - 0.35} 7.5 ${FIN_BASE}T16 ${FIN_BASE}V${FIN_BASE + 0.5}Z`} fill={C.grass} stroke={C.outline} strokeWidth={0.06} />
        {FIN_XS.map((x, i) => (
          <g key={i} data-finale-garden={i + 1}>
            <g transform={`translate(${x} ${FIN_BASE + 0.1}) scale(${FIN_SCALE})`}>
              <g className={anim ? 'dsc-fin-pop' : undefined} style={anim ? { animationDelay: `${FINALE_DELAY_MS + 300 + i * 140}ms` } : undefined}>
                <SunflowerSprite x={-0.5} top={-1} stage="bloom" alpha={1} />
              </g>
            </g>
            <circle cx={x} cy={FIN_BASE + 0.95} r={0.42} fill={C.ledge} stroke={C.outline} strokeWidth={0.06} />
            <text x={x} y={FIN_BASE + 0.98} textAnchor="middle" dominantBaseline="middle" fontSize={0.5} fontWeight={800} fill={C.ink}>
              {i + 1}
            </text>
            <text x={x} y={FIN_BASE + 1.85} textAnchor="middle" dominantBaseline="middle" fontSize={0.42} fontWeight={800} fill={C.word} stroke={C.ink} strokeWidth={0.1} paintOrder="stroke">
              {jumpsLabel(record[i])}
            </text>
          </g>
        ))}
        <g transform={`translate(7.5 ${FIN_H + 0.2})`}>
          <g className={anim ? 'dsc-wave' : undefined} style={anim ? { animationDelay: `${FINALE_DELAY_MS + 900}ms` } : undefined}>
            <image href={spriteHref('wave')} x={-1.05} y={-2.1} width={2.1} height={2.1} />
          </g>
        </g>
        {[
          [5.7, FIN_H - 1.0, 0.18],
          [9.3, FIN_H - 1.3, 0.15],
          [6.2, FIN_H - 0.35, 0.11],
        ].map(([x, y, s], i) => (
          <path key={i} d={sparklePath(x, y, s)} fill={C.spark} />
        ))}
        {anim &&
          PETALS.map((p, i) => (
            <ellipse
              key={i}
              className="dsc-petal"
              cx={p.x}
              cy={p.y}
              rx={0.17}
              ry={0.09}
              fill={i % 3 ? C.sunPetal : C.sunPetalDeep}
              style={{ '--dx': `${p.dx}px`, '--fall': `${p.fall}px`, '--r': `${p.r}deg`, '--dur': `${p.dur}ms`, '--delay': `${FINALE_DELAY_MS + 200 + p.delay}ms` } as CSSProperties}
            />
          ))}
      </svg>
      <div className="relative flex h-full flex-col items-center px-3 pt-3 text-center" style={{ color: C.word, textShadow: `0 1px 0 ${C.ink}, 0 0 6px ${C.ink}` }}>
        <h3 id="drop-finale-title" className={`text-xl font-extrabold leading-tight lg:text-2xl ${anim ? 'dsc-fin-title' : ''}`} style={anim ? { animationDelay: `${FINALE_DELAY_MS + 100}ms` } : undefined}>
          All {gardens} gardens in bloom!
        </h3>
        <p className="mt-0.5 text-sm font-semibold" data-testid="drop-finale-result">
          {jumpsLabel(total)} in all · {perfect} of {gardens} in one jump
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2" style={{ textShadow: 'none' }}>
          <button type="button" onClick={onReplay} className="min-h-11 whitespace-nowrap rounded-md bg-accent px-4 text-sm font-semibold text-bg shadow-md">
            Play again
          </button>
          <button
            type="button"
            data-testid="drop-finale-share"
            onClick={async () => {
              const shareUrl = tagShareUrl(`${siteConfig.url}/sunflower-drop`, 'copy')
              const summary = `🌻 Sunflower Drop — All ${gardens} gardens bloomed!\n${grid} · ${jumpsLabel(total)} (${perfect} perfect)\n${shareUrl}`
              sendHit(DROP_SLUG, 'share_copy')
              const ok = await copyText(summary)
              setCopyState(ok ? 'copied' : 'failed')
              setManualCopy(ok ? '' : summary)
              window.clearTimeout(copyTimer.current)
              copyTimer.current = window.setTimeout(() => setCopyState('idle'), 3000)
            }}
            className="min-h-11 whitespace-nowrap rounded-md border-2 border-border bg-surface px-3 text-sm font-semibold text-fg shadow-md"
          >
            {copyState === 'copied' ? 'Copied ✓' : copyState === 'failed' ? 'Copy failed' : 'Copy 5-garden card'}
          </button>
        </div>
        {manualCopy && (
          <textarea
            readOnly
            rows={3}
            value={manualCopy}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
            aria-label="5-garden card to copy"
            data-testid="drop-finale-manual"
            className="mt-1.5 w-full max-w-xs resize-none rounded-md border-2 border-border bg-surface px-2 py-1 text-[16px] text-fg shadow-md"
            style={{ textShadow: 'none' }}
          />
        )}
        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {copyState === 'copied' ? '5-garden card copied to clipboard.' : copyState === 'failed' ? 'Clipboard blocked. Copy the card below.' : ''}
        </span>
      </div>
    </section>
  )
}
