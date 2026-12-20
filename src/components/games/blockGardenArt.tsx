/**
 * Falling Blocks 그림(카드 800 2차 — 톤·그림). 화면에만 쓰인다: 엔진·시드·점수·저장과 무관하다.
 *
 * - 판: 종이 정원 판(GARDEN_PAPER_BOARD) 안의 나무 화단. 칸 = 밝은 갈색 흙(예전 화단과 같은 빛, 바둑판 2톤 + 조약돌·새싹·고랑·씨앗 자국).
 * - 블록 = 정원 재료 7종. 조각마다 재료가 다르고, 재료는 색만이 아니라 결·무늬로도 갈린다:
 *   자작 통나무(껍질 무늬·눈) · 이끼 바위(이끼 모자·금) · 벽돌(줄눈) · 조약돌(타원 돌) · 뗏장(풀잎 + 흙 띠) · 짚단(빗금 + 끈) · 장밋빛 화강암(점박이).
 *   색은 두 층으로 벌렸다 — 밝은 층(자작 크림·박하빛 이끼 바위·레몬 짚단)과 중간 층(살구 벽돌·청회 조약돌·풀빛 뗏장·장밋빛 화강암).
 *   층이 다르면 명도비 ≥1.5, 같은 층은 색상(hue)이 멀다. 널리 알려진 조각↔색 배정과도, 이 게임 예전(카드 339) 꽃 배정과도 한 조각도 겹치지 않는다.
 * - 떨어질 자리(고스트) = 크림 점선 + 가운데 그 재료 빛 씨앗 점. 다음 조각 = 크림 식물 이름표 위 작은 흙판.
 * - 줄 지움 꽃 7종(블루벨·해바라기·라벤더·클로버·양귀비·벚꽃·금잔화)은 이 게임의 예전 정원 그림을 그대로 옮겼다(결과 꽃밭도 같은 꽃).
 * - 이 게임의 판 그림 CSS는 여기 한 곳(<style> 한 장) — 다른 페이지 CSS에 싣지 않는다.
 *
 * 대비(판 요소 ≥3:1, 흙 2톤 기준 낮은 쪽): 재료 면 3.07(벽돌)~5.30(자작) · 고스트 크림 점선 5.15 · 조각 경계 윤곽(ink-deep)/재료 7.92~13.66.
 * 재료끼리: 명도비 ≥1.5가 21쌍 중 12쌍(밝은 층×중간 층 전부), 같은 층 9쌍은 색차 ΔE00 ≥22.8(벽돌·화강암이 가장 가깝다).
 * 흙 위 3:1을 지키면 재료 명도는 0.50~1.0 폭 안이라 일곱 모두 서로 1.5:1은 수학적으로 안 된다 — 그래서 경계는 윤곽선이 맡는다.
 * 글자(≥4.5:1, 크림 위): 옆 칸·이름표 라벨 ink-soft 5.95 · 숫자 leaf-text 5.73 · 여러 줄 이름표·'Blocked!' coral-text 5.11 · 넛지 네온 대체색 5.52~6.09.
 * blockGardenArt.test.ts가 같은 값으로 다시 잰다.
 */
import { memo, type CSSProperties } from 'react'
import { FEEL_MS, UNIT, bloomKind, crumbleDelay, dustPuffs, petals, tierLabel, type LockFx } from './blockGardenFeel'

// ---------- 색(정원 토큰 값 — data URI 안에서는 CSS 변수를 못 쓴다) ----------
export const INK = '#5b3a1e'
export const INK_DEEP = '#3a2410'
export const INK_SOFT = '#7a5636'
export const CREAM = '#fff3dc'
export const PAPER = '#fffaf0'
export const LEAF_TEXT = '#2f6b4f'
export const CORAL_TEXT = '#b3431f'

/** 화단 흙(바둑판 2톤)·흙 틈 — 예전 화단 빛(밝은 갈색) */
export const SOIL = '#8d5c32'
export const SOIL_ALT = '#845530'
export const SOIL_GAP = '#7a4c29'

/** 재료 7종 — 조각 id(1..7) 순. name은 data-piece(접근성·테스트), base는 면 빛. */
export const MATERIALS: Record<number, { name: string; base: string }> = {
  1: { name: 'log', base: '#fbf7f0' },
  2: { name: 'mossy-stone', base: '#9bffd0' },
  3: { name: 'brick', base: '#ffaa90' },
  4: { name: 'pebbles', base: '#a7c1ec' },
  5: { name: 'turf', base: '#8ed254' },
  6: { name: 'straw', base: '#ffed74' },
  7: { name: 'rose-granite', base: '#ffa3d1' },
}

const svg = (body: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>${body}</svg>`)}")`
const rot = (n: number, step: number, start: number, f: (a: number) => string) => Array.from({ length: n }, (_, i) => f(start + i * step)).join('')

// ---------- 재료 결(24×24, 칸 하나) ----------
const TEXTURE: Record<number, string> = {
  // 자작 통나무: 위 빛줄 + 옅은 결 + 짙은 껍질 무늬(가로 토막) + 눈 하나
  1: svg(
    `<path d='M0 3.4h24' stroke='#ffffff' stroke-width='1.4'/>` +
      `<path d='M0 10.2c6-.9 12 .7 24-.2M0 16.4c8 .7 16-.7 24 .2' fill='none' stroke='#d8ccb6' stroke-width='1'/>` +
      `<path d='M2.4 7.2h5.2M12.6 6.6h6.6M4.6 13.2h3.4M15 12.8h5.6M1.6 19h6M12.8 19.6h4.4' stroke='#4a3626' stroke-width='1.6' stroke-linecap='round'/>` +
      `<path d='M17.2 16.2q2.1-1.7 4.2 0q-2.1 1.5-4.2 0z' fill='#4a3626'/>`,
  ),
  // 이끼 바위: 왼위 짙은 이끼 모자 + 금 + 점박이 + 오른위 빛
  2: svg(
    `<path d='M0 0h13.6c-.4 2.6-2.6 4.2-5 4-1.4 1.6-4 2.4-6 1.6L0 7.2z' fill='#3f9a5a' stroke='#256b3c' stroke-width='1' stroke-linejoin='round'/>` +
      `<circle cx='4' cy='2.8' r='1.1' fill='#a8e88a'/><circle cx='8.6' cy='1.8' r='.8' fill='#a8e88a'/>` +
      `<path d='M13 10.4l2.8 2.4-.9 3.1 3 2.3' fill='none' stroke='#2f8a62' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round'/>` +
      `<circle cx='6.6' cy='15' r='1.2' fill='#4fbf8a'/><circle cx='19.4' cy='7' r='1' fill='#4fbf8a'/><circle cx='5.4' cy='20.2' r='.9' fill='#4fbf8a'/><circle cx='12' cy='20.6' r='.7' fill='#4fbf8a'/>` +
      `<path d='M18.4 3.8c1.5.2 2.6 1.1 3 2.4' stroke='#ffffff' stroke-width='1.2' fill='none' stroke-linecap='round'/>`,
  ),
  // 벽돌: 엇갈린 줄눈(크림) + 줄눈 아래 그늘 + 작은 흠
  3: svg(
    `<path d='M0 7.6h24M0 16h24' stroke='#d9603f' stroke-width='1' transform='translate(0 1.2)'/>` +
      `<path d='M0 7.6h24M0 16h24M12 0v7.6M5 7.6V16M19 7.6V16M12 16v8' stroke='#fff0e4' stroke-width='1.5'/>` +
      `<circle cx='16.4' cy='3.8' r='.8' fill='#d9603f'/><circle cx='7.6' cy='20.4' r='.8' fill='#d9603f'/><circle cx='12.6' cy='11.6' r='.7' fill='#d9603f'/>`,
  ),
  // 조약돌: 둥근 돌 셋(윤곽 + 빛)
  4: svg(
    `<ellipse cx='7' cy='7.4' rx='4.7' ry='3.4' fill='#dde7fa' stroke='#3d5796' stroke-width='1.2'/>` +
      `<ellipse cx='17' cy='12.6' rx='4.8' ry='3.5' fill='#cbd9f4' stroke='#3d5796' stroke-width='1.2'/>` +
      `<ellipse cx='8' cy='18.6' rx='3.9' ry='2.9' fill='#dde7fa' stroke='#3d5796' stroke-width='1.2'/>` +
      `<path d='M4.4 6.4c.8-1 1.8-1.4 2.9-1.4M14.4 11.6c.8-1 1.9-1.5 3-1.5' stroke='#fff' stroke-width='1.1' fill='none' stroke-linecap='round'/>`,
  ),
  // 뗏장: 아래 얇은 흙 띠 + 풀잎 다섯(짙은 잎·밝은 잎)
  5: svg(
    `<path d='M0 19.4h24V24H0z' fill='#8a5b33'/><path d='M0 19.4h24' stroke='#5b3a1e' stroke-width='.9' stroke-opacity='.55'/>` +
      `<circle cx='5' cy='21.8' r='.8' fill='#6b4224'/><circle cx='15' cy='22.2' r='.7' fill='#6b4224'/><circle cx='20.4' cy='21.4' r='.6' fill='#b98a5a'/>` +
      `<path d='M3 19.6c-.4-3 .2-5.6 1.4-8M7 19.6c0-2.6.8-4.6 2.2-6.2M11.4 19.6c-.2-3.4.6-6.4 2-9M16 19.6c.2-2.4 1-4.4 2.4-5.8M20.4 19.6c-.4-3 .3-5.4 1.6-7.4' stroke='#2f6a2a' stroke-width='1.5' fill='none' stroke-linecap='round'/>` +
      `<path d='M5 19.2c0-2 .5-3.6 1.4-5M13.6 19.2c.1-2 .7-3.8 1.6-5' stroke='#e6ffc6' stroke-width='1' fill='none' stroke-linecap='round'/>`,
  ),
  // 짚단: 빗금 짚 + 가운데 끈
  6: svg(
    `<path d='M-2 6 6-2M-2 14 14-2M-2 22 22-2M4 26 26 4M12 26 26 12M20 26l6-6' stroke='#d9a520' stroke-width='1.3'/>` +
      `<path d='M2 2.5 7 -2.5M10 10.5 18 2.5' stroke='#fffbe0' stroke-width='.9'/>` +
      `<path d='M0 11.6h24' stroke='#8d6526' stroke-width='2.2'/><path d='M0 10.4h24' stroke='#fff3b8' stroke-width='.8'/>`,
  ),
  // 장밋빛 화강암: 짙은·흰·중간 점박이
  7: svg(
    `<g fill='#8a2f5c'><circle cx='4' cy='5' r='1'/><circle cx='15' cy='3.6' r='.8'/><circle cx='9' cy='11' r='1.1'/><circle cx='19.6' cy='10' r='.9'/><circle cx='5.6' cy='17.4' r='.8'/><circle cx='13.4' cy='19.4' r='1'/><circle cx='20' cy='18.6' r='.7'/></g>` +
      `<g fill='#fff5fa'><circle cx='10.4' cy='4.6' r='.9'/><circle cx='3.6' cy='11.6' r='.8'/><circle cx='16' cy='14' r='.9'/><circle cx='9.6' cy='21' r='.7'/></g>` +
      `<g fill='#e0609e'><circle cx='19' cy='4.4' r='1.4'/><circle cx='12.6' cy='14.6' r='1.3'/><circle cx='3.8' cy='21' r='1.2'/></g>`,
  ),
}

// ---------- 흙 칸 자국 ----------
const MARK: Record<string, string> = {
  a: svg(`<ellipse cx='15.5' cy='16' rx='3.2' ry='2.3' fill='#c9a77a' stroke='#3a2410' stroke-opacity='.6' stroke-width='1'/><path d='M13.7 15.2q1.4-1 3-.6' fill='none' stroke='#f0dcb8' stroke-width='.9' stroke-linecap='round'/>`),
  b: svg(
    `<path d='M12 19v-3.6' stroke='#6fa451' stroke-width='1.3' stroke-linecap='round'/><path d='M12 15.6c-.6-2-2.4-2.8-4-2.4.3 1.8 1.9 2.8 4 2.4zM12 15.2c.6-2 2.4-3 4.1-2.6-.3 1.9-2 2.9-4.1 2.6z' fill='#8fcf6a' stroke='#3f7a3a' stroke-width='.9' stroke-linejoin='round'/>`,
  ),
  c: svg(`<path d='M4 9q4-2 8 0t8 0M6 16q3-1.4 6 0' fill='none' stroke='#5e3b1d' stroke-opacity='.5' stroke-width='1.2' stroke-linecap='round'/>`),
  d: svg(`<ellipse cx='12' cy='13' rx='2' ry='1.3' transform='rotate(-30 12 13)' fill='#d9b27a' stroke='#3a2410' stroke-opacity='.5' stroke-width='.8'/><circle cx='6' cy='7' r='.8' fill='#3e2613' fill-opacity='.6'/>`),
}

// ---------- 꽃 7종(줄 지움·결과 꽃밭) — 이 게임 예전 정원 그림 그대로 ----------
const FLOWER: Record<number, string> = {
  1: svg(
    `<path d='M12 4.6V2.2c0-.8 1.2-1.2 3-.9' fill='none' stroke='#5b3a1e' stroke-width='1.3' stroke-linecap='round'/><path d='M15 1.4c2.2-.6 4 .2 4.6 1.8-2 .8-3.8.3-4.6-1.8z' fill='#6fb555' stroke='#5b3a1e' stroke-width='1' stroke-linejoin='round'/><path d='M6.6 13.6V9.8C6.6 6.7 9 4.5 12 4.5s5.4 2.2 5.4 5.3v3.8l2.2 3c-1.2 1.3-2.4 1.3-3.5.3-1.3 1.4-2.8 1.4-4.1 0-1.3 1.4-2.8 1.4-4.1 0-1.1 1-2.3 1-3.5-.3z' fill='#f2f8ff' stroke='#5b3a1e' stroke-width='1.3' stroke-linejoin='round'/><path d='M9 13.5c0-2 0-4 .6-5.6' fill='none' stroke='#8fb8e8' stroke-width='1.1' stroke-linecap='round'/><path d='M9.4 7.6c.6-1 1.5-1.6 2.6-1.8' fill='none' stroke='#ffffff' stroke-width='1.3' stroke-linecap='round'/><circle cx='12' cy='19.4' r='1.9' fill='#ffd966' stroke='#5b3a1e' stroke-width='1.1'/>`,
  ),
  2: svg(
    rot(12, 30, 0, (a) => `<ellipse cx='12' cy='5.1' rx='2.2' ry='3.9' transform='rotate(${a} 12 12)' fill='#ff9a00' stroke='#5b3a1e' stroke-width='.9'/>`) +
      `<circle cx='12' cy='12' r='4.7' fill='#7a4a22' stroke='#5b3a1e' stroke-width='1.2'/><circle cx='10.5' cy='10.8' r='.9' fill='#c08850'/><circle cx='13.4' cy='11.6' r='.9' fill='#c08850'/><circle cx='11.4' cy='13.7' r='.8' fill='#c08850'/>`,
  ),
  3: svg(
    `<path d='M12 22.5V5' stroke='#3f7a3a' stroke-width='1.6' stroke-linecap='round'/><path d='M12 21c-2.4-.6-4.2-2.4-4.8-4.8 2.6.2 4.2 2 4.8 4.8zM12 21c2.4-.6 4.2-2.4 4.8-4.8-2.6.2-4.2 2-4.8 4.8z' fill='#6fb555' stroke='#5b3a1e' stroke-width='1' stroke-linejoin='round'/>` +
      [[12, 3.4, 1.9, 2.4, 0], [9.7, 6.6, 2, 2.4, 1], [14.3, 6.6, 2, 2.4, 0], [12, 8.8, 2, 2.3, 1], [9.5, 11.4, 2.1, 2.4, 0], [14.5, 11.4, 2.1, 2.4, 1], [12, 13.8, 1.9, 2.1, 0]]
        .map(([x, y, rx, ry, d]) => `<ellipse cx='${x}' cy='${y}' rx='${rx}' ry='${ry}' fill='${d ? '#6a3cc0' : '#f3eaff'}' stroke='#5b3a1e' stroke-width='1'/>`)
        .join(''),
  ),
  4: svg(
    `<path d='M12.6 13c.6 3.4 2 6 4.6 8.6' fill='none' stroke='#3f7a3a' stroke-width='1.5' stroke-linecap='round'/>` +
      rot(
        3,
        120,
        0,
        (a) =>
          `<g transform='rotate(${a} 12 12)'><path d='M12 12C7.4 9.2 6.6 3.8 9.6 3.2c1.4-.3 2.4.8 2.4 1.8 0-1 1-2.1 2.4-1.8 3 .6 2.2 6-2.4 8.8z' fill='#2f8f3e' stroke='#5b3a1e' stroke-width='1.2' stroke-linejoin='round'/><path d='M10.3 6.6 12 9.2l1.7-2.6' fill='none' stroke='#e2f6cf' stroke-width='1' stroke-linecap='round' stroke-linejoin='round'/></g>`,
      ) +
      `<circle cx='12' cy='12' r='1.1' fill='#3f7a3a'/>`,
  ),
  5: svg(
    rot(4, 90, 45, (a) => `<circle cx='12' cy='6.8' r='5.2' transform='rotate(${a} 12 12)' fill='#ff8c7a' stroke='#5b3a1e' stroke-width='1.2'/>`) +
      rot(4, 90, 45, (a) => `<path d='M12 9.2V3.4' transform='rotate(${a} 12 12)' stroke='#d8301f' stroke-width='1' stroke-linecap='round'/>`) +
      `<circle cx='12' cy='12' r='3.3' fill='#2e1d10' stroke='#5b3a1e' stroke-width='1'/>` +
      rot(8, 45, 0, (a) => `<circle cx='12' cy='7.9' r='.7' transform='rotate(${a} 12 12)' fill='#2e1d10'/>`) +
      `<circle cx='12' cy='12' r='1.2' fill='#7f9a3a'/>`,
  ),
  6: svg(
    rot(5, 72, 0, (a) => `<path d='M12 11.4C9.4 9.6 8 7.2 8.6 4.6c.4-1.6 1.6-2.5 2.6-2.4l.8 1.6.8-1.6c1 0 2.2.8 2.6 2.4.6 2.6-.8 5-3.4 6.8z' transform='rotate(${a} 12 12)' fill='#fff2f7' stroke='#5b3a1e' stroke-width='1.1' stroke-linejoin='round'/>`) +
      rot(5, 72, 0, (a) => `<path d='M12 10.6V6.4' transform='rotate(${a} 12 12)' stroke='#f27aa6' stroke-width='1' stroke-linecap='round'/>`) +
      `<circle cx='12' cy='12' r='2.3' fill='#ff5c93' stroke='#5b3a1e' stroke-width='.9'/>` +
      rot(5, 72, 36, (a) => `<circle cx='12' cy='8.6' r='.75' transform='rotate(${a} 12 12)' fill='#ffd23f' stroke='#5b3a1e' stroke-width='.5'/>`),
  ),
  7: svg(
    rot(14, 360 / 14, 0, (a) => `<circle cx='12' cy='4.6' r='2.7' transform='rotate(${a} 12 12)' fill='#ffc46b' stroke='#5b3a1e' stroke-width='.9'/>`) +
      `<circle cx='12' cy='12' r='6.4' fill='#ffc46b'/>` +
      rot(9, 40, 20, (a) => `<circle cx='12' cy='8' r='2.3' transform='rotate(${a} 12 12)' fill='#ffe2a6' stroke='#c25a0e' stroke-width='.8'/>`) +
      `<circle cx='12' cy='12' r='2.4' fill='#c25a0e' stroke='#5b3a1e' stroke-width='.9'/><circle cx='11.3' cy='11.3' r='.7' fill='#ffd28a'/>`,
  ),
}

/** 막힌 칸 X(끝 장면) */
const CROSS = svg(`<path d='M6 6l12 12M18 6 6 18' stroke='${CORAL_TEXT}' stroke-width='3.2' stroke-linecap='round'/>`)

/** 꽃잎 색(알갱이 k = 0..4): 분홍·크림·살구·라벤더·해바라기 */
const PETAL = ['#ffc6e0', CREAM, '#ffb27a', '#c9b6f2', '#ffd966']
const DUST = ['#f0dcb8', '#e0c093', '#fbecd0']

/**
 * 종이 판 위 공용 칸(넛지·점수 제출·리더보드 줄)의 네온 글자색 → 크림에서 읽히는 정원 색(이 게임 fb-root 안에서만).
 * 밤 판 기준 밝은 네온(#ffd966·#8fd3ff 등)이 크림 위에서 1.2~1.5:1이던 것. 모두 크림·종이 위 4.5:1 이상(blockGardenArt.test.ts).
 */
export const NEON_ON_PAPER: Record<string, string> = {
  cyan: '#1d6a86',
  magenta: '#a2386a',
  lime: LEAF_TEXT,
  amber: '#875300',
  purple: '#6a4aa5',
  blue: '#3a57b0',
  red: CORAL_TEXT,
  green: LEAF_TEXT,
}

const kf = (name: string, body: string) => `@keyframes ${name}-a{${body}}@keyframes ${name}-b{${body}}`

/**
 * 이 게임 판 그림 CSS(판 안 <style> 한 장). 움직임 줄이기면 연출 클래스를 아예 붙이지 않고(GameTetris), 여기서도 한 번 더 끈다.
 * 공용 시작·멈춤 판(GatePanel)은 종이 판 기준 반투명(bg 60%)이라 짙은 흙 위에선 안내 글자가 3.9:1 — 이 화단 안에서만 크림 90%로
 * (ink-soft 5.27:1 이상), 다시 시작 숫자(accent 산호색)는 흙 위 크림 글자로.
 */
export const FB_CSS = `
.fb-root{--fb-board-w:min(60vw,260px,max(180px,calc(50svh - 166px)));${Object.entries(NEON_ON_PAPER).map(([k, v]) => `--neon-${k}:${v}`).join(';')}}
.fb-root .text-xs,main[data-world=garden]:has(.fb-root) [data-testid=objective] .font-pixel,main[data-world=garden]:has(.fb-root) [data-testid=next-rail] .text-xs,main[data-world=garden]:has(.fb-root) [data-testid=next-rail] [data-testid=next-rail-today]>span>span:first-child{font-size:13px;line-height:1.15rem}
@media (min-width:1024px){.fb-root{--fb-board-w:min(60vw,260px,max(180px,calc(50svh - 128px)))}.fb-root>.fb-shell{max-width:520px;display:grid;grid-template-columns:7.5rem auto;column-gap:.75rem;justify-content:center;align-items:start}.fb-root [data-testid=game-shell-header]{grid-column:1;grid-row:1;margin-bottom:0;flex-direction:column;align-items:stretch;gap:.5rem}.fb-root [data-testid=game-shell-stats],.fb-root [data-testid=game-shell-stats]>div{width:100%}.fb-root [data-testid=game-shell-header]>div:last-child{flex-direction:column;align-items:stretch;gap:.5rem}.fb-root [data-testid=game-shell-header]>div:last-child>span[aria-hidden=true]{display:none}.fb-root .fb-stage{grid-column:2;grid-row:1}.fb-root>.fb-shell>:not([data-testid=game-shell-header]):not(.fb-stage){grid-column:1/-1}}
.fb-bed{background:transparent;border-color:transparent;box-shadow:none}
.fb-bed:not(:has([data-testid=tetris-result-seat])) .fb-vines{z-index:11}
.fb-bed::before{content:'';position:absolute;inset:-3px;z-index:0;pointer-events:none;border-radius:inherit;border:3px solid ${INK};box-shadow:0 4px 0 ${INK_DEEP};background-color:#a8723f;background-image:repeating-linear-gradient(180deg,rgb(91 58 30/.16) 0 1px,transparent 1px 7px),linear-gradient(180deg,#d09b60 0%,#a56f3e 100%)}
.fb-press-a::before{animation:fb-bed-press-a ${FEEL_MS.press}ms cubic-bezier(.2,.8,.3,1)}
.fb-press-b::before{animation:fb-bed-press-b ${FEEL_MS.press}ms cubic-bezier(.2,.8,.3,1)}
.fb-press-a .fb-vines{animation:fb-vines-press-a ${FEEL_MS.press}ms cubic-bezier(.2,.8,.3,1)}
.fb-press-b .fb-vines{animation:fb-vines-press-b ${FEEL_MS.press}ms cubic-bezier(.2,.8,.3,1)}
${kf('fb-bed-press', `0%{transform:translateY(2px);box-shadow:0 2px 0 ${INK_DEEP}}55%{transform:translateY(1.4px);box-shadow:0 2.6px 0 ${INK_DEEP}}100%{transform:none;box-shadow:0 4px 0 ${INK_DEEP}}`)}
${kf('fb-vines-press', '0%{transform:translateY(2px)}55%{transform:translateY(1.4px)}100%{transform:none}')}
.fb-grid{background:${SOIL_GAP};box-shadow:0 0 0 1.5px ${INK_DEEP},inset 0 3px 0 rgb(0 0 0/.22)}
.fb-soil{background-color:${SOIL};background-repeat:no-repeat;background-size:100% 100%;box-shadow:inset 0 1.5px 0 rgb(30 18 8/.35),inset 0 -1px 0 rgb(255 226 180/.07)}
.fb-soil-alt{background-color:${SOIL_ALT}}
${Object.entries(MARK).map(([k, u]) => `.fb-mark-${k}{background-image:${u}}`).join('\n')}
.fb-tile{--fb-hi:rgb(255 250 235/.55);--fb-lip:rgb(58 36 16/.38);position:relative;border:2px solid ${INK_DEEP};border-radius:4px;background-repeat:no-repeat;background-size:100% 100%;box-shadow:inset 0 2px 0 var(--fb-hi),inset 0 -3px 0 var(--fb-lip);transform-origin:50% 100%}
${Object.entries(MATERIALS).map(([id, m]) => `.fb-m${id}{background-color:${m.base};background-image:${TEXTURE[Number(id)]}}`).join('\n')}
.fb-jr{border-top-right-radius:0;border-bottom-right-radius:0}
.fb-jl{border-top-left-radius:0;border-bottom-left-radius:0}
.fb-jb{--fb-lip:transparent;border-bottom-left-radius:0;border-bottom-right-radius:0}
.fb-jt{--fb-hi:transparent;border-top-left-radius:0;border-top-right-radius:0}
.fb-jr::after,.fb-jb::before{content:'';position:absolute;z-index:1;background-color:inherit}
.fb-jr::after{top:0;bottom:0;right:-5px;width:5px;box-shadow:inset 0 2px 0 var(--fb-hi),inset 0 -3px 0 var(--fb-lip)}
.fb-jb::before{left:0;right:0;bottom:-5px;height:5px}
.fb-jb.fb-jc::before{right:-5px}
.fb-ghost{border:2px dashed ${CREAM};border-radius:4px;background:radial-gradient(circle at 50% 50%,var(--fb-seed) 0 17%,${INK_DEEP} 18% 24%,transparent 25%),rgb(255 243 220/.13)}
${Object.entries(MATERIALS).map(([id, m]) => `.fb-g${id}{--fb-seed:${m.base}}`).join('\n')}
.fb-f{background-repeat:no-repeat;background-position:center;background-size:contain}
${Object.entries(FLOWER).map(([id, u]) => `.fb-f${id}{background-image:${u}}`).join('\n')}
.fb-wilt{filter:saturate(.72);transition:filter .6s ease-out}
.fb-tag{position:relative;border:2px solid ${INK};border-radius:12px 12px 8px 8px;background:linear-gradient(180deg,${PAPER},${CREAM});color:${INK_SOFT};box-shadow:0 2px 0 ${INK_DEEP}}
.fb-tag::before{content:'';position:absolute;left:7px;top:7px;width:7px;height:7px;border-radius:50%;border:1.5px solid ${INK};background:#f3d9aa}
.fb-patch{background:${SOIL};border-radius:6px;box-shadow:inset 0 2px 0 rgb(0 0 0/.25),0 0 0 1.5px ${INK_DEEP}}
.fb-stat{border:2px solid ${INK};background:${CREAM};color:${INK_SOFT};box-shadow:0 2px 0 ${INK_DEEP}}
.fb-stat-num{color:${LEAF_TEXT}}
.fb-pad{border:2px solid ${INK};background:linear-gradient(180deg,${PAPER} 0%,#f3dfb8 100%);color:${INK};box-shadow:0 3px 0 ${INK_DEEP}}
.fb-pad:hover{background:${PAPER}}
.fb-pad:active{box-shadow:0 1px 0 ${INK_DEEP}}
.fb-pad:focus-visible{outline:3px solid ${CORAL_TEXT};outline-offset:2px}
.fb-chip{border-color:${INK};background:${CREAM};color:${INK}}
.fb-harvest{border-color:${INK};background:${CREAM}}
.fb-bed [data-testid=gate-ready],.fb-bed [data-testid=gate-paused]{background-color:rgb(255 250 240/.9)}
.fb-bed [data-testid=gate-countdown] span{color:${CREAM}}
.fb-blocked-cell{border:2px solid ${CORAL_TEXT};background:rgb(255 243 220/.8) ${CROSS} center/78% 78% no-repeat;box-shadow:0 0 0 2px ${INK_DEEP}}
.fb-blocked-label{background:${CREAM};color:${CORAL_TEXT}}
.fb-blocked-in{animation:fb-blocked .5s ease-out both}
.fb-blocked-label-in{animation:fb-blocked-label .35s ease-out .15s both}
@keyframes fb-blocked{0%{transform:scale(1.8);opacity:0}100%{transform:none;opacity:1}}
@keyframes fb-blocked-label{0%{translate:-50% -8px;opacity:0}100%{translate:-50% 0;opacity:1}}
.fb-land-a{animation:fb-land-a ${FEEL_MS.land}ms cubic-bezier(.3,.7,.4,1)}
.fb-land-b{animation:fb-land-b ${FEEL_MS.land}ms cubic-bezier(.3,.7,.4,1)}
${kf('fb-land', '0%{transform:translateY(-14%)}45%{transform:translateY(7%) scaleX(1.04)}75%{transform:translateY(-2%)}100%{transform:none}')}
.fb-slam-a{animation:fb-slam-a ${FEEL_MS.land}ms cubic-bezier(.2,.8,.3,1)}
.fb-slam-b{animation:fb-slam-b ${FEEL_MS.land}ms cubic-bezier(.2,.8,.3,1)}
${kf('fb-slam', '0%{transform:translateY(-38%)}35%{transform:translateY(12%) scaleX(1.07)}65%{transform:translateY(-4%) scaleX(.99)}100%{transform:none}')}
.fb-nudge-a{animation:fb-nudge-a ${FEEL_MS.nudge}ms ease-out}
.fb-nudge-b{animation:fb-nudge-b ${FEEL_MS.nudge}ms ease-out}
${kf('fb-nudge', '0%,100%{transform:none}20%{transform:translateX(-14%) rotate(-5deg)}45%{transform:translateX(11%) rotate(4deg)}70%{transform:translateX(-5%)}')}
.fb-fx{pointer-events:none;position:absolute;inset:0;overflow:visible}
.fb-fx svg *{transform-box:fill-box;transform-origin:center}
.fb-dust{animation:fb-dust ${FEEL_MS.dust}ms ease-out both}
@keyframes fb-dust{0%{transform:translate(0,0) scale(.5);opacity:.95}100%{transform:translate(var(--dx),var(--dy)) scale(1.7);opacity:0}}
.fb-fx .fb-trail{transform-origin:50% 100%;animation:fb-trail ${FEEL_MS.trail}ms ease-out both}
@keyframes fb-trail{0%{opacity:.85;transform:none}100%{opacity:0;transform:scaleY(.25)}}
.fb-petal{animation:fb-petal ${FEEL_MS.clear}ms cubic-bezier(.2,.7,.4,1) both}
@keyframes fb-petal{0%{transform:translate(0,0) rotate(0) scale(.3);opacity:0}15%{opacity:1;transform:translate(0,0) scale(1)}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--rot)) scale(.8);opacity:0}}
.fb-rain{animation:fb-rain ${FEEL_MS.clear + 420}ms linear both}
@keyframes fb-rain{0%{transform:translate(0,0) rotate(0);opacity:0}12%{opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--rot));opacity:0}}
.fb-band{background:linear-gradient(90deg,transparent,rgb(255 243 220/.85) 12%,rgb(255 243 220/.85) 88%,transparent);animation:fb-band ${FEEL_MS.clear}ms ease-out both}
@keyframes fb-band{0%{opacity:1}55%{opacity:.8}100%{opacity:0}}
/* 지운 줄 재료 칸: .fb-tile(position:relative)과 같은 층(층 없는 <style>)에서 자리를 잡는다 — Tailwind absolute(@layer utilities)는 여기서 진다 */
.fb-tile.fb-crumble{position:absolute;inset:0;display:block}
.fb-crumble{animation:fb-crumble ${Math.round(FEEL_MS.clear * 0.6)}ms cubic-bezier(.5,0,.8,.4) both}
@keyframes fb-crumble{0%{transform:none;opacity:1}35%{transform:scale(1.08);opacity:1}100%{transform:scale(.1) rotate(25deg);opacity:0}}
.fb-sprout{animation:fb-sprout ${FEEL_MS.clear}ms cubic-bezier(.34,1.56,.64,1) both}
@keyframes fb-sprout{0%{transform:translateY(30%) scale(0);opacity:0}35%{transform:translateY(0) scale(1.25);opacity:1}70%{transform:translateY(-25%) scale(1);opacity:1}100%{transform:translateY(-95%) scale(.9);opacity:0}}
.fb-tier{border:2px solid ${INK};background:${CREAM};color:${CORAL_TEXT};box-shadow:0 3px 0 ${INK_DEEP};animation:fb-tier ${FEEL_MS.label}ms ease-out both}
@keyframes fb-tier{0%{transform:translate(-50%,-50%) scale(1.8) rotate(-6deg);opacity:0}22%{transform:translate(-50%,-50%) scale(.94) rotate(-3deg);opacity:1}36%{transform:translate(-50%,-50%) scale(1.05) rotate(-3deg)}50%{transform:translate(-50%,-50%) scale(1) rotate(-3deg)}82%{opacity:1}100%{transform:translate(-50%,-90%) rotate(-3deg);opacity:0}}
.fb-points{border:2px solid ${INK};background:${CREAM};color:${LEAF_TEXT};animation:fb-points ${FEEL_MS.label}ms ease-out both}
@keyframes fb-points{0%{transform:translate(-50%,-20%) scale(.7);opacity:0}18%{transform:translate(-50%,-70%) scale(1.08);opacity:1}75%{opacity:1}100%{transform:translate(-50%,-190%) scale(1);opacity:0}}
.fb-quiet{animation:fb-quiet ${FEEL_MS.label}ms steps(1,end) both}
@keyframes fb-quiet{0%{opacity:1}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){.fb-land-a,.fb-land-b,.fb-slam-a,.fb-slam-b,.fb-nudge-a,.fb-nudge-b,.fb-press-a::before,.fb-press-b::before,.fb-press-a .fb-vines,.fb-press-b .fb-vines,.fb-blocked-in,.fb-blocked-label-in{animation:none!important}.fb-wilt{transition:none}}
`

/** 판 안 <style> 한 장 */
export function BlockGardenStyle() {
  return <style>{FB_CSS}</style>
}

// ---------- 조작 버튼 그림(글꼴 대체 글자 대신 직접 그린 아이콘 — 종이 판 글꼴에 없는 ⟳·⤓를 찾느라 첫 그리기가 늦지 않게) ----------
export type PadKind = 'left' | 'right' | 'rotate' | 'soft' | 'hard'
const PAD_PATH: Record<PadKind, string> = {
  left: 'M15.5 5.5 8 12l7.5 6.5z',
  right: 'M8.5 5.5 16 12l-7.5 6.5z',
  soft: 'M6 9.5h12L12 17z',
  rotate: '',
  hard: '',
}

export function PadIcon({ kind }: { kind: PadKind }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" className="mx-auto block">
      {kind === 'rotate' ? (
        <>
          <path d="M18.2 13.4A6.4 6.4 0 1 1 15.6 6.6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M13.2 3.6 18.6 5.4 15.6 10z" fill="currentColor" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
        </>
      ) : kind === 'hard' ? (
        <>
          <path d="M12 3.5v10.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M6.8 10.4 12 15.8l5.2-5.4" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4.5 19.6h15" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </>
      ) : (
        <path d={PAD_PATH[kind]} fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      )}
    </svg>
  )
}

// ---------- 고정 연출 층(착지 흙먼지·내려찍기 자국·줄 지움 꽃·꽃잎·여러 줄 이름표) ----------

const pct = (v: number, of: number) => `${(v / of) * 100}%`

/**
 * 판 격자 위에 겹치는 연출 층. 격자 칸의 자리·크기는 건드리지 않는다(그 위에 그릴 뿐).
 * 움직임 줄이기면 알갱이·오므라듦·꽃 없이 점수와 여러 줄 이름표만 제자리에 잠깐(fb-quiet) 보인다.
 * fx가 바뀔 때만 다시 그린다(memo — 중력 한 칸마다 다시 그리지 않음). 부르는 쪽이 key={fx.seq}로 고정마다 새로 붙여
 * 먼지·자국·꽃잎·이름표 노드가 재사용되지 않게 한다(같은 노드면 CSS 애니메이션이 다시 돌지 않는다).
 */
export const LockFxLayer = memo(function LockFxLayer({ fx, reduced, height }: { fx: LockFx; reduced: boolean; height: number }) {
  const label = tierLabel(fx.tier)
  const mid = fx.rows.length ? fx.rows.reduce((a, r) => a + r, 0) / fx.rows.length + 0.5 : 0
  const tag =
    fx.rows.length > 0 ? (
      <>
        {label && (
          <span
            data-testid="fb-tier"
            className={`absolute left-1/2 whitespace-nowrap rounded-full px-3 py-0.5 text-[15px] font-extrabold leading-5 ${reduced ? 'fb-quiet -translate-x-1/2 -translate-y-1/2 border-2 border-garden-ink bg-garden-cream text-garden-coral-text' : 'fb-tier'}`}
            style={{ top: pct(Math.max(1.5, mid - 1.6), height) }}
          >
            {label}
          </span>
        )}
        {fx.points > 0 && (
          <span
            data-testid="fb-points"
            className={`absolute left-1/2 whitespace-nowrap rounded-full px-2 text-[13px] font-bold leading-5 tabular-nums ${reduced ? 'fb-quiet -translate-x-1/2 -translate-y-1/2 border-2 border-garden-ink bg-garden-cream text-garden-leaf-text' : 'fb-points'}`}
            style={{ top: pct(Math.min(height - 0.5, mid + (label ? 0.9 : 0)), height) }}
          >
            +{fx.points}
          </span>
        )}
      </>
    ) : null
  if (reduced) return <div className="fb-fx" data-testid="fb-fx" data-fx-seq={fx.seq} aria-hidden="true">{tag}</div>

  const dust = dustPuffs(fx)
  const leaves = petals(fx)
  return (
    <div className="fb-fx" data-testid="fb-fx" data-fx-seq={fx.seq} aria-hidden="true">
      {/* 줄 지움: 지운 줄 자리(지우기 전 좌표)에 크림 띠 + 그 줄 재료 칸이 가운데부터 오므라들고 칸마다 꽃이 핀다 */}
      {fx.rows.map((r, ri) => (
        <div
          key={`${fx.seq}-${r}`}
          data-testid="tetris-bloom-row"
          className="fb-band absolute inset-x-0 grid gap-px"
          style={{ top: pct(r, height), height: pct(1, height), gridTemplateColumns: `repeat(${fx.rowTiles[ri]?.length ?? 10}, minmax(0, 1fr))` }}
        >
          {(fx.rowTiles[ri] ?? []).map((m, c) => (
            <span key={c} className="relative">
              {m > 0 && <span className={`fb-tile fb-m${m} fb-crumble`} style={{ animationDelay: `${crumbleDelay(c, fx.rowTiles[ri].length)}ms` }} />}
              <span
                className={`fb-f fb-f${bloomKind(r, c)} fb-sprout absolute left-1/2 top-1/2 -ml-[85%] -mt-[85%] block h-[170%] w-[170%]`}
                style={{ animationDelay: `${60 + crumbleDelay(c, fx.rowTiles[ri].length)}ms` }}
              />
            </span>
          ))}
        </div>
      ))}
      <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 ${10 * UNIT} ${height * UNIT}`} preserveAspectRatio="none">
        {fx.trail?.map((t) => (
          <rect
            key={`t${t.c}`}
            className="fb-trail"
            x={t.c * UNIT + 2.5}
            y={t.from * UNIT}
            width={UNIT - 5}
            height={(t.to - t.from) * UNIT}
            rx={2}
            fill="url(#fb-trail-fill)"
          />
        ))}
        {dust.map((p, i) => (
          <circle
            key={`d${i}`}
            className="fb-dust"
            cx={p.x}
            cy={p.y}
            r={p.r}
            fill={DUST[p.k]}
            style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, animationDelay: `${p.delay}ms` } as CSSProperties}
          />
        ))}
        {leaves.map((p, i) => (
          <ellipse
            key={`p${i}`}
            className={p.dy > 0 ? 'fb-rain' : 'fb-petal'}
            cx={p.x}
            cy={p.y}
            rx={p.r}
            ry={p.r * 0.62}
            fill={PETAL[p.k]}
            stroke={INK}
            strokeWidth={0.5}
            style={{ '--dx': `${p.dx}px`, '--dy': `${p.dy}px`, '--rot': `${(i % 2 ? 1 : -1) * (120 + i * 17)}deg`, animationDelay: `${p.delay}ms` } as CSSProperties}
          />
        ))}
        <defs>
          <linearGradient id="fb-trail-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#f0dcb8" stopOpacity="0" />
            <stop offset=".45" stopColor="#f0dcb8" stopOpacity=".24" />
            <stop offset="1" stopColor={CREAM} stopOpacity=".5" />
          </linearGradient>
        </defs>
      </svg>
      {tag}
    </div>
  )
})
