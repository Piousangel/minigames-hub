#!/usr/bin/env node
// 시간 경매(가제, slug `hold-bid`) G1 장난감 모형 — #420, D-1203-10·13·16. 게임 본체 코드가 아니다(src 0줄). 수치는 모두 [추정 모형].
// 규칙 v0(docs/team/specs/2026-12-03-time-auction-g1.md 3장): 4인(사람 + 그림자 친구 3) all-pay 봉인 입찰, R라운드, 1인 시간 T틱(1틱 = 0.5초),
// 최고 입찰 단독이면 봉투(꽃잎 수)를 가져가고 최고 동점이면 봉투는 시든다(--tie carry = 다음 봉투에 얹힘, 버린 안 대조용).
// 끝에 꽃잎 단독 1위 = 승. 봉투마다 꽃 종류(3종, 날짜 시드), 친구 k는 종류 k를 좋아한다(공개 성격).
// 봇 = 라운드 시작 공개 상태(라운드·자기 남은 틱·봉투 목록·공개 점수) + 날짜 시드 숨은 잡음만 보는 결정적 함수.
// 시드 = hashSeed(`${UTC날짜}:${slug}`) + mulberry32 (src/lib/today.ts와 같은 식을 복사 — 의존 0으로 node 단독 실행).
//
//   node scripts/auction-g1-model.mjs                    → 채택안 v0 364일 전수 보고(JSON 4줄: 설정·선택 지표·전략 단독 1위율·시드 분포)
//   node scripts/auction-g1-model.mjs --days 52          → 날짜 표본(CI 예산 확인용)
//   node scripts/auction-g1-model.mjs --config toy       → 회의 장난감 모형과 같은 봇 식(1..9·취향 없음·잡음 0). 섞기·시드가 달라 값은 회의 값과 다름
//   node scripts/auction-g1-model.mjs --tie carry        → 동점 이월 규칙(버린 안) 대조
//   node scripts/auction-g1-model.mjs --pay winner       → 낙찰자만 지불(봉인 1등가) 대조 — 봇 식은 그대로(all-pay용)
//   node scripts/auction-g1-model.mjs --config allpay    → v1 A안(all-pay, 7라운드, 친구마다 좋아하는 봉투 ≥1)
//   node scripts/auction-g1-model.mjs --config winner    → v1 B안(낙찰자만 지불, 6라운드, 시간 70틱 = 35초, 봇 ×1.2)
//   node scripts/auction-g1-model.mjs --config v4        → v4 현행안(D-1203-18: 봉투 {2,3,3,4,4,4}, 잡음 ±25%, u 0.85, R4·R5 정답 봉투 띠만) — 문서 0~12장. 축 kinds(꽃 종류 수)·bandOnly·bandMid
//   축 noiseRound('round' 기본 | 'floor') — 엔진 반올림 흔들기(D-1204-01)
//   import { CONFIGS, makeDay, botBid, resolve, marker, ... } — 손 테스트 HTML용(직접 실행할 때만 보고)
//   node scripts/auction-g1-model.mjs --config v3        → v3 현행안(hold·1틱 0.5초, 6라운드, 마지막 라운드 숨김, 눈금 오차 공개) — 문서 0~11장
//   축 lastMode('allin'|'hidden'|'timeBonus')·lastLo·finalBonus·bonusW·markerReserve·markerMult·tie('wilt'|'carry'|'underdog')
//   node scripts/auction-g1-model.mjs --config v2        → v2(A 고정, 6라운드·눈금·1틱 0.25초) — 기본 경로 관례 = 동점 뺀 경로(--path cheap = v0·v1 관례)
//   축 capFrac(한 번 최대 = 남은 시간 비율), tickSec(1틱 초), hShare·hMargin(사람형 예산·여유 민감도)
//   --over '{"T":120}'처럼 설정 하나를 바꿔 전체 보고(민감도)
//   설정 축: pay('all'|'winner') · boost · cap(한 번 누름 상한) · friends(2|3) · favMin1 · prizes · taste · chase · noise · noiseFrac · hT
//   node scripts/auction-g1-model.mjs --sweep '{"taste":[1,20,1000],"chase":[0,1]}' [--full]  → 축을 곱한 후보 표(--full = 전략 단독 1위율 포함)
//   node scripts/auction-g1-model.mjs --verify3 40 --over '{"hT":60}'  → 3행동 축소 = 전 행동 DP 대조(사람 시간을 줄여 못 이기는 날을 섞음)
//
// 지표 정의
// - 천장 DP: 사람이 그날 봇 입찰을 전부 안다고 둔 정확 최선응답. 행동은 {0, 최고 봇과 동점, 최고 봇 +1틱} 3개
//   (라운드 안 봇 입찰은 봉인이고 봇은 사람 남은 시간을 읽지 않음 → 같은 결과면 덜 쓰는 쪽이 지배, 이 3개로 충분. --verify3로 대조).
// - 최선 경로 = 이기는 행동 중 가장 적게 쓰는 것을 따라감(회의 모형과 같은 관례).
// - 라운드 분류(최선 경로 위): 강제(낼 수 있는 행동 1개) · 아무거나(행동 ≥2개가 모두 이김) · 결정(이기는 행동 정확히 1개)
//   · 부분(그 밖). '아무거나 비율' = 아무거나 / 이길 수 있는 날의 전체 라운드(회의 모형과 같은 분모).
// - 플레이어 정의(anyRatePlayer): 동점 행동(시간을 쓰고 봉투가 시듦)을 빼고 {쉬기, 이길 만큼} 둘 다 낼 수 있는 라운드에서 둘 다 이기면 '아무거나'.
// - 전략 단독 1위율: Normal 봇 3명 상대, 364일 전수(무작위·사람형은 날마다 고정 시드 20판 = 7,280판).

const SLUG = 'hold-bid'
const START = typeof process !== 'undefined' && process.argv && process.argv.includes('--start') ? process.argv[process.argv.indexOf('--start') + 1] : '2026-12-21' // 출시 칸부터 364일(--start로 다른 연도 구간)
const argv = typeof process !== 'undefined' && process.argv ? process.argv.slice(2) : [] // 브라우저 import(손 테스트 HTML)에서도 동작
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d }
const DAYS = +arg('--days', 364)

export function hashSeed(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) } return h >>> 0 }
export function mulberry32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
export const dayStr = (i) => new Date(Date.parse(START + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10)

// ── 설정 ────────────────────────────────────────────────────────────────
// prizes: 그날 섞을 상품 다중집합(꽃잎 수). 조건: 최대 < (합 − 최대)/3 → '첫 판 올인'으로 최대 상품을 가져도 남은 꽃잎을
// 봇 셋이 나누면 누군가 더 많다(동점 소멸이 없을 때. 소멸까지 포함한 실제 값은 '첫 판 올인' 전략 측정으로 확인).
export const CONFIGS = {
  toy: { R: 9, T: 120, prizes: [1, 2, 3, 4, 5, 6, 7, 8, 9], mult: [1.0, 1.15, 1.3], noise: 0, reserve: 0.25, late: 3, taste: 1, chase: 'vsHuman' }, // 회의 모형 식: 사람보다 뒤면 +1틱
  // 채택안 v0(문서 3·7장): 8라운드·꽃잎 2,2,3,3,4,4,5,5·친구마다 좋아하는 꽃(taste 1000 = 사실상 그 꽃에만 시간을 씀)·추격 끔·잡음 ±2틱 + 입찰의 ±20%
  // v1 두 안(문서 7장 비교표): 같은 봇 골격(취향 ×1000·친구마다 좋아하는 봉투 ≥1·비례 잡음 ±20%)
  // v2: A 고정 — 아래 v2 후보는 문서 14장
  // v2 채택(문서 14장): A(all-pay) 고정, 6라운드 {2,3,4,5,6,6}, 성격 1.15/1.30/1.45, 해시계 눈금, 1틱 0.25초·탭 시작/탭 멈춤
  // v3(문서 0~11장 현행안): 결정(D-1203-13 ②)대로 hold·1틱 0.5초. v2 + 마지막 라운드 숨김(친구 = 쓸 수 있는 시간 × 0.7~1.0). 눈금은 예비·성격 미반영 + 오차 띠 공개
  v3: { R: 6, T: 120, prizes: [2, 3, 4, 5, 6, 6], mult: [1.15, 1.3, 1.45], noise: 2, noiseFrac: 0.2, reserve: 0.25, late: 3, taste: 1000, chase: 0, favMin1: true, pay: 'all', tickSec: 0.5, lastMode: 'hidden', lastLo: 0.7 },
  // v4(D-1203-18): v3 + 비례 잡음 ±25%·마지막 라운드 u 0.85~1.0·R4·R5 '정답 눈금'은 띠만·봉투 {2,3,3,4,4,4}(합 20, 4 < 5.33 ✓, 1,768개 분포 탐색에서 엄격 정의 중앙 3·3구간 통과)
  v4: { R: 6, T: 120, prizes: [2, 3, 3, 4, 4, 4], mult: [1.15, 1.3, 1.45], noise: 2, noiseFrac: 0.25, reserve: 0.25, late: 3, taste: 1000, chase: 0, favMin1: true, pay: 'all', tickSec: 0.5, lastMode: 'hidden', lastLo: 0.85, bandOnly: true },
  v2: { R: 6, T: 120, prizes: [2, 3, 4, 5, 6, 6], mult: [1.15, 1.3, 1.45], noise: 2, noiseFrac: 0.2, reserve: 0.25, late: 3, taste: 1000, chase: 0, favMin1: true, pay: 'all', tickSec: 0.25 },
  allpay: { R: 7, T: 120, prizes: [2, 3, 3, 4, 5, 5, 6], mult: [1.0, 1.15, 1.3], noise: 2, noiseFrac: 0.2, reserve: 0.25, late: 3, taste: 1000, chase: 0, favMin1: true, pay: 'all' },
  winner: { R: 6, T: 70, prizes: [2, 3, 4, 5, 6, 6], mult: [1.0, 1.15, 1.3], noise: 2, noiseFrac: 0.2, reserve: 0.25, late: 3, taste: 1000, chase: 0, favMin1: true, pay: 'winner', boost: 1.2 },
  v0: { R: 8, T: 120, prizes: [2, 2, 3, 3, 4, 4, 5, 5], mult: [1.0, 1.15, 1.3], noise: 2, noiseFrac: 0.2, reserve: 0.25, late: 3, taste: 1000, chase: 0 },
}

export function makeDay(cfg, d) {
  const date = dayStr(d)
  const g = mulberry32(hashSeed(`${date}:${SLUG}`))
  const vals = cfg.prizes.slice()
  for (let i = vals.length - 1; i > 0; i--) { const j = Math.floor(g() * (i + 1)); [vals[i], vals[j]] = [vals[j], vals[i]] } // Fisher–Yates
  // 숨은 잡음: 라운드×봇마다 정수 −noise..+noise, 날짜 시드에서 미리 뽑음(사람 행동과 무관, 벽시계 0)
  const noise = [...Array(cfg.R)].map(() => [0, 1, 2].map(() => cfg.noise ? Math.floor(g() * (2 * cfg.noise + 1)) - cfg.noise : 0))
  // 비례 잡음(noiseFrac>0): 공식 입찰 × noiseFrac × u, u∈[−1,1] — 큰 입찰일수록 크게 흔들려 공식 역산(+k틱 저격)을 막는다
  const unoise = [...Array(cfg.R)].map(() => [0, 1, 2].map(() => 2 * g() - 1))
  // 꽃 종류(0·1·2): 라운드마다 날짜 시드로. 봇 k는 종류 k를 좋아한다(공개 성격) — taste배로 쳐 준다.
  const F = cfg.friends || 3
  const K = cfg.kinds || F // 꽃 종류 수(kinds 4 = 아무 친구도 좋아하지 않는 꽃 1종)
  let kinds = vals.map(() => Math.floor(g() * K))
  // favMin1: 친구마다 좋아하는 봉투 ≥1개가 될 때까지 같은 시드 흐름에서 다시 뽑는다(열린 질문 4)
  for (let tries = 0; cfg.favMin1 && tries < 100 && [...Array(F).keys()].some((k) => !kinds.includes(k)); tries++) kinds = vals.map(() => Math.floor(g() * K))
  // lastMode 'hidden': 마지막 라운드 친구 입찰 = 쓸 수 있는 시간 × u, u ∈ [lastLo, 1] (날짜 시드) — 마지막 봉투에도 숨은 정보를 남긴다
  const lastU = [0, 1, 2].map(() => (cfg.lastLo ?? 0.6) + (1 - (cfg.lastLo ?? 0.6)) * g())
  return { date, vals, noise, unoise, kinds, lastU }
}

// 봇 k의 봉인 입찰. 입력 = 라운드 r·자기 남은 틱 t·상품 목록·공개 점수 sc[0..3](sc[0] = 사람) + 잡음. 사람 진행 상태 읽기 0.
export function botBid(cfg, day, k, r, t, sc, useNoise = true) {
  const { R, T } = cfg
  if (k >= (cfg.friends || 3)) return 0 // friends 2: 셋째 자리는 비어 있음(입찰 0)
  const reserve = r < R - cfg.late ? Math.ceil(T * cfg.reserve) : 0 // 마지막 late 라운드용 예비 ≥25%
  const spend = Math.max(0, t - reserve)
  const w = (i) => day.vals[i] * (day.kinds[i] === k ? cfg.taste || 1 : 1) // 좋아하는 꽃은 taste배로 본다
  let left = sc[4] + (cfg.bank ? spend / cfg.bank : 0) // bank: 남은 틱도 꽃잎(아끼는 값)
  for (let i = r; i < R; i++) left += w(i)
  if (cfg.lastMode === 'timeBonus') left += cfg.finalBonus * (cfg.bonusW ?? 1) // 끝 정산 봉투(남은 시간 1등)를 봉투 하나로 보고 시간을 남겨 둔다
  const lead = Math.max(sc[0], sc[1], sc[2], sc[3])
  const chase = cfg.chase === 'vsHuman' ? (sc[k + 1] < sc[0] ? 1 : 0) : cfg.chase && sc[k + 1] < lead ? Math.max(1, Math.floor(cfg.chase * (lead - sc[k + 1]))) : 0 // 1등과의 꽃잎 차 × chase틱(chase 0이면 끔)
  const base = Math.floor((spend * (w(r) + sc[4]) / left) * cfg.mult[k] * (cfg.boost || 1)) + chase // boost: 낙찰자만 지불일 때 지는 입찰은 공짜라 더 세게
  // useNoise=false(봇 식을 아는 계획자·공식 학습자)는 숨긴 u를 모르고 기대값(구간 가운데)만 안다 — v3 리뷰 [중] 5 누출 수정
  if (cfg.lastMode === 'hidden' && r === R - 1) { const u = useNoise ? day.lastU[k] : (1 + (cfg.lastLo ?? 0.6)) / 2; return Math.max(0, Math.min(t, spend, Math.floor(spend * u))) }
  let b = base + (useNoise ? day.noise[r][k] + (cfg.noiseRound === 'floor' ? Math.floor : Math.round)(base * (cfg.noiseFrac || 0) * day.unoise[r][k]) : 0)
  return Math.max(0, Math.min(t, spend, cfg.cap || Infinity, capOf(cfg, t), b))
}
// capFrac: 한 번에 낼 수 있는 최대 = 자기 남은 시간 × capFrac(올림) — 사람·친구 같은 규칙, 남은 시간이 달라 상한 동점이 드묾
function capOf(cfg, t) { return cfg.capFrac ? Math.max(1, Math.ceil(t * cfg.capFrac)) : Infinity }

// sc = [사람, 봇1, 봇2, 봇3, 이월 꽃잎]. 최고 동점(0 동점 포함): tie='wilt'면 시듦, 'carry'면 다음 라운드 상품에 얹힘(마지막 라운드면 시듦).
let TIE = arg('--tie', 'wilt')
const PATH = arg('--path', 'notie') // v2부터 기본 = 동점 뺀 경로(v0·v1 문서 수치는 --path cheap)
const ARG_PAY = arg('--pay', 'all'); let PAY = ARG_PAY
const ARG_TIE = TIE
export const applyPay = (cfg) => { PAY = cfg.pay || ARG_PAY; TIE = cfg.tie || ARG_TIE } // 설정별 지불 규칙(cfg.pay가 있으면 우선) // all = all-pay(채택) · winner = 낙찰자만 지불(버린 안 D 대조)
// 지불액: all-pay면 낸 만큼, winner면 단독 1위만 낸다
const paid = (bids, i) => { if (PAY === 'all') return bids[i]; const mx = Math.max(...bids); const ws = bids.filter((x) => x === mx).length; return ws === 1 && bids[i] === mx && mx > 0 ? bids[i] : 0 }
export function resolve(bids, v, sc, last = false) {
  const mx = Math.max(...bids); let ws = bids.flatMap((x, i) => (x === mx ? [i] : []))
  // tie 'underdog': 최고 동점이면 꽃잎이 가장 적은 쪽이 가져감(그것도 같으면 시듦) — 상한(cap)과 함께 쓰는 동점 깨기
  if (TIE === 'underdog' && ws.length > 1 && mx > 0) { const lo = Math.min(...ws.map((i) => sc[i])); ws = ws.filter((i) => sc[i] === lo) }
  const ns = sc.slice(); const pot = v + sc[4]
  if (ws.length === 1 && mx > 0) { ns[ws[0]] += pot; ns[4] = 0 } else ns[4] = TIE === 'carry' && !last ? pot : 0
  return { ns, winner: ws.length === 1 && mx > 0 ? ws[0] : -1 }
}
export const soleFirst = (sc) => sc[0] > Math.max(sc[1], sc[2], sc[3])
// 끝 점수: 꽃잎 + (bank>0이면) 남은 틱 bank개마다 꽃잎 1 — '남은 햇빛도 꽃이 된다'
export const finalSc = (cfg, sc, me, bt) => {
  let out = cfg.bank ? [me, ...bt].map((t, i) => sc[i] + Math.floor(t / cfg.bank)) : sc.slice()
  // lastMode 'timeBonus': 마지막 경매 뒤 '해 질 녘 봉투'(finalBonus 꽃잎)를 남은 시간이 단독 1등인 사람이 가져감(동점이면 시듦) — 기다림 없는 꽃잎 정산
  if (cfg.lastMode === 'timeBonus') { const ts = [me, ...bt]; const mx = Math.max(...ts); if (ts.filter((x) => x === mx).length === 1) { out = out.slice(); out[ts.indexOf(mx)] += cfg.finalBonus } }
  return out
}

// ── 천장 DP(완전 정보) + 선택 지표 ───────────────────────────────────────
function ceilingDay(cfg, day, fullActions = false) {
  applyPay(cfg); const cap = cfg.cap || Infinity
  const memo = new Map()
  const bots = (r, bt, sc) => [0, 1, 2].map((k) => botBid(cfg, day, k, r, bt[k], sc))
  const acts = (r, me, bt, sc) => { const bb = bots(r, bt, sc); const top = Math.max(...bb); const cm = Math.min(cap, capOf(cfg, me)); return { bb, as: fullActions ? [...Array(Math.min(me, cm) + 1).keys()] : [...new Set([0, top, top + 1])].filter((x) => x <= me && x <= cm) } }
  const step = (r, me, bt, sc, b, bb) => { const all = [b, ...bb]; const { ns } = resolve(all, day.vals[r], sc, r === cfg.R - 1); return [me - paid(all, 0), bt.map((x, k) => x - paid(all, k + 1)), ns] }
  function best(r, me, bt, sc) {
    if (r === cfg.R) return soleFirst(finalSc(cfg, sc, me, bt)) ? 1 : 0
    const key = r + '|' + me + '|' + bt + '|' + sc; const c = memo.get(key); if (c !== undefined) return c
    const { bb, as } = acts(r, me, bt, sc); let res = 0
    for (const b of as) { if (best(r + 1, ...step(r, me, bt, sc, b, bb))) { res = 1; break } }
    memo.set(key, res); return res
  }
  let st = [cfg.hT || cfg.T, [cfg.T, cfg.T, cfg.T], [0, 0, 0, 0, 0]]
  if (!best(0, ...st)) return { winnable: false, states: memo.size }
  const cls = { forced: 0, any: 0, decisive: 0, partial: 0, any2: 0, dec2: 0, dec2s: 0 }
  for (let r = 0; r < cfg.R; r++) {
    const { bb, as } = acts(r, ...st)
    const good = as.filter((b) => best(r + 1, ...step(r, ...st, b, bb)))
    if (as.length === 1) cls.forced++
    else if (good.length === as.length) cls.any++
    else if (good.length === 1) cls.decisive++
    else cls.partial++
    // 플레이어 정의(동점 행동 뺌): {쉬기, 이길 만큼} 둘 다 낼 수 있고 둘 다 이기면 any2, 하나만 이기면 dec2
    const top = Math.max(...bb); const pa = [0, top + 1].filter((x) => x <= st[0] && x <= Math.min(cap, capOf(cfg, st[0])))
    if (pa.length === 2) { const pg = pa.filter((b) => good.includes(b)).length; if (pg === 2) cls.any2++; else if (pg === 1) { cls.dec2++; if (r < cfg.R - 1) cls.dec2s++ } } // dec2s = 엄격 정의(마지막 라운드 = 지배된 '전부 누르기' 제외, D-1203-18 3)
    // 최선 경로 관례: 기본 = 가장 싼 이기는 행동(동점 포함), --path notie = 동점을 뺀 가장 싼 이기는 행동(사람은 봉인 입찰이라 동점을 노릴 수 없음)
    const pick = PATH === 'notie' ? (good.filter((b) => b !== top || b === 0)[0] ?? good[0]) : good[0]
    st = step(r, ...st, pick, bb)
  }
  return { winnable: true, cls, states: memo.size }
}

// ── 정책 시뮬(한 판) ─────────────────────────────────────────────────────
// policy(ctx) → 사람 입찰. ctx = { r, me, bt, sc, day, cfg, prevTop, rng, peek }. peek = 공개 규칙 가정에서만 쓰는 '봇이 언제 뗐나'(= 봇 입찰).
function playDay(cfg, day, policy, rng) {
  applyPay(cfg); const hist = []
  let me = cfg.hT || cfg.T, bt = [cfg.T, cfg.T, cfg.T], sc = [0, 0, 0, 0, 0], prevTop = 0, ties = 0
  for (let r = 0; r < cfg.R; r++) {
    const bb = [0, 1, 2].map((k) => botBid(cfg, day, k, r, bt[k], sc))
    let b = Math.max(0, Math.min(me, cfg.cap || Infinity, capOf(cfg, me), Math.floor(policy({ r, me, bt, sc, day, cfg, prevTop, rng, peek: bb, hist }))))
    const all = [b, ...bb]; const mx = Math.max(...all)
    if (mx > 0 && all.filter((x) => x === mx).length > 1) ties++
    sc = resolve(all, day.vals[r], sc, r === cfg.R - 1).ns
    hist.push({ r, bb, bt: bt.slice(), mine: b })
    me -= paid(all, 0); bt = bt.map((x, k) => x - paid(all, k + 1)); prevTop = Math.max(...bb)
  }
  return { win: soleFirst(finalSc(cfg, sc, me, bt)), ties, sc, spent: (cfg.hT || cfg.T) - me, pressed: hist.reduce((a, h) => a + h.mine, 0), maxPress: Math.max(0, ...hist.map((h) => h.mine)) }
}

// 눈금: 노리는 친구가 낼 법한 길이 = (그 친구 남은 시간 − 공개된 예비 규칙) × 꽃잎 ÷ 그 친구 남은 좋아하는 꽃잎 (markerReserve면 예비 반영, 끝 정산 봉투가 있으면 그 몫도 뺌)
export const marker = (c) => {
  const { r, day, bt, cfg } = c; const k = day.kinds[r]
  let favLeft = day.vals.slice(r).filter((_, j) => day.kinds[r + j] === k).reduce((a, b) => a + b, 0)
  if (cfg.lastMode === 'timeBonus' && cfg.markerReserve) favLeft += cfg.finalBonus * (cfg.bonusW ?? 1)
  const res = cfg.markerReserve && r < cfg.R - cfg.late ? Math.ceil(cfg.T * cfg.reserve) : 0
  const m = Math.ceil(((Math.max(0, bt[k] - res) * day.vals[r]) / favLeft) * (cfg.markerMult ? cfg.mult[k] : 1)) // markerMult: 공개 성격(느긋·보통·급함) 배수도 반영
  // bandOnly(D-1203-18 5): R4·R5(예비 없는 라운드, 마지막 라운드 제외)에서 이 봉투가 친구의 마지막 좋아하는 봉투면 눈금 = 친구 남은 시간 전부 = 정답 → 실선을 빼고 띠만 그림. 띠만 보는 사람은 띠 가운데(bandMid)를 본다
  const lastFav = !day.kinds.slice(r + 1).includes(k)
  if (cfg.bandOnly && r >= cfg.R - cfg.late && r < cfg.R - 1 && lastFav) return Math.ceil(m * (cfg.bandMid ?? 0.75))
  return cfg.lastMode === 'hidden' && r === cfg.R - 1 ? Math.ceil(m * (1 + (cfg.lastLo ?? 0.6)) / 2) : m // 숨은 마지막 라운드는 기대값(구간 가운데)
}
const leftVals = (c) => c.day.vals.slice(c.r).reduce((a, b) => a + b, 0)
const roundsLeft = (c) => c.cfg.R - c.r
const POLICIES = {
  rest: () => 0,
  allInFirst: (c) => (c.r === 0 ? c.me : 0),
  random: (c) => Math.floor(c.rng() * (Math.floor((2 * c.me) / roundsLeft(c)) + 1)), // 평균 = 균등 분배
  even: (c) => c.me / roundsLeft(c),
  valueGreedy: (c) => (c.me * c.day.vals[c.r]) / leftVals(c),
  maxDump: (c) => { const mxv = Math.max(...c.day.vals); return c.day.vals[c.r] === mxv && c.day.vals.indexOf(mxv) === c.r ? c.me : 0 },
  lateHold: (c) => (c.r < c.cfg.R - c.cfg.late ? 0 : c.me / roundsLeft(c)),
  snipePrev: (c) => (c.r === 0 ? c.me / roundsLeft(c) : c.prevTop + 1), // 비공개 규칙: 직전 라운드 공개 최고 +1틱
  snipePublic: (c) => { const top = Math.max(...c.peek); return top + 1 <= c.me ? top + 1 : 0 }, // 가정: 손 뗌 공개 → 마지막 해제 +1틱
  // 사람형: 가치 비례 × 0.7~1.3 흔들림, 가장 큰 남은 상품엔 +2틱
  // 사람형(목표 30~60%): 공개 정보만 쓴다 — 그림자 친구 취향(공개)·남은 시간(공개)·남은 상품. '이 꽃을 좋아하는 친구는
  // 남은 시간(예비 25% 뺌)을 남은 좋아하는 봉투에 고르게 쓸 것'이라고 어림하고, 그보다 1.1~1.5배를 내되 내 몫(가치 비례 ×2.5)을 넘으면 쉰다.
  humanLike: (c) => {
    const { r, day, cfg, bt, me } = c; const v = day.vals[r]; const k = day.kinds[r]
    const favLeft = day.vals.slice(r).filter((_, i) => day.kinds[r + i] === k).reduce((a, b) => a + b, 0)
    const rivalSpend = c.knowReserve ? Math.max(0, bt[k] - (r < cfg.R - cfg.late ? Math.ceil(cfg.T * cfg.reserve) : 0)) : bt[k] // 기본: 예비 규칙을 모름(공개 정보만)
    const est = (rivalSpend * v) / favLeft
    const bid = Math.ceil(est * (1.1 + 0.4 * c.rng()))
    const myShare = ((me * v) / leftVals(c)) * (cfg.hShare || 2.5)
    return bid <= myShare ? bid : 0
  },
  humanLikeReserve: (c) => POLICIES.humanLike({ ...c, knowReserve: true }), // 참고: 봇 예비 30틱을 안다고 둔 사람형
  // 화면 힌트형: '이 친구는 아직 n초'만 보고 남은 시간 ÷ 그 친구의 남은 좋아하는 봉투 수 × 1.3을 내고, 내 몫(가치 비례 ×2.5)을 넘으면 쉼
  hintFollower: (c) => { const { r, day, bt, me } = c; const k = day.kinds[r]; const n = day.kinds.slice(r).filter((x) => x === k).length; const bid = Math.ceil((bt[k] / n) * 1.3); return bid <= ((me * day.vals[r]) / leftVals(c)) * (c.cfg.hShare || 2.5) ? bid : 0 },
  // 관찰형(공개 정보 + 이번 판 공개된 입찰만): 노리는 친구가 앞 라운드 좋아하는 봉투에 낸 입찰 ÷ 그때 '남은 시간 × 꽃잎 ÷ 남은 좋아하는 꽃잎'
  // 비율(처음엔 1)을 배워 이번 예측에 곱하고 ×1.15 + 1틱을 낸다. 내 몫(가치 비례 ×2.5)을 넘으면 쉰다. 규칙(all-pay·1등가)과 무관하게 같은 식.
  observer: (c) => {
    const { r, day, bt, me, hist } = c; const k = day.kinds[r]; const v = day.vals[r]
    const favLeftAt = (i) => day.vals.slice(i).filter((_, j) => day.kinds[i + j] === k).reduce((a, b) => a + b, 0)
    const ratios = hist.filter((h) => day.kinds[h.r] === k && h.bt[k] > 0).map((h) => h.bb[k] / ((h.bt[k] * day.vals[h.r]) / favLeftAt(h.r)))
    const ratio = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 1
    const bid = Math.ceil(((ratio * bt[k] * v) / favLeftAt(r)) * (c.cfg.hMargin || 1.15)) + 1
    return bid <= ((me * v) / leftVals(c)) * (c.cfg.hShare || 2.5) ? bid : 0
  },
  // v2 해시계 눈금(첫 판 절벽 대책): 봉투마다 '노리는 친구가 낼 법한 길이' 눈금을 공개 정보로 그린다 = 그 친구 남은 시간 × 꽃잎 ÷ 그 친구 남은 좋아하는 꽃잎(예비 규칙 모름).
  // 눈금을 따르는 순진형: 눈금 × 0.8~1.4(감으로 넘김), 남은 시간 안이면 낸다(예산 판단 없음)
  naiveMarker: (c) => { const m = marker(c); return m * (0.8 + 0.6 * c.rng()) },
  // 눈금 +2틱 고정(퇴화 후보 — 눈금이 공짜 해법이 되는지)
  markerFollower: (c) => marker(c) + 2,
  // 눈금 계열(v2 리뷰): 예산 없는 눈금×X+c, 예산 있는 '눈금×1.2+3, 내 몫(가치 비례 ×2.5) 넘으면 쉼'
  mkX1_0: (c) => marker(c), mkX1_2p1: (c) => Math.ceil(marker(c) * 1.2) + 1, mkX1_5p2: (c) => Math.ceil(marker(c) * 1.5) + 2,
  mkBudget: (c) => { const b = Math.ceil(marker(c) * 1.2) + 3; return b <= ((c.me * c.day.vals[c.r]) / leftVals(c)) * 2.5 ? b : 0 },
  mkBudget2: (c) => { const b = Math.ceil(marker(c) * 1.1) + 1; return b <= ((c.me * c.day.vals[c.r]) / leftVals(c)) * 2.5 ? b : 0 },
  // 순진한 사람형: 친구 취향을 안 보고 가치 비례 × 0.7~1.3 흔들림, 가장 큰 남은 상품엔 +2틱
  naiveHuman: (c) => { const v = c.day.vals[c.r]; const top = Math.max(...c.day.vals.slice(c.r)); return ((c.me * v) / leftVals(c)) * (0.7 + 0.6 * c.rng()) + (v === top ? 2 : 0) },
}

// 천장 근사: 봇 공식은 알지만 잡음은 모름 → 잡음 0 예측으로 남은 판을 DP(완전 정보 가정)로 계획하고,
// 이번 라운드 '이기기'는 예측 최고 + 잡음 상한 + 1틱(확실히 이김), '포기'는 0. 라운드마다 공개된 실제 상태로 다시 계획.
function evCeilingPolicy(c) {
  const { cfg, day } = c; const margin = (top) => cfg.noise + Math.ceil(top * (cfg.noiseFrac || 0)) + 1 // 잡음 상한(±2틱 + 입찰 비례)을 넘는 확실한 승리
  const cap = cfg.cap || Infinity
  const memo = new Map()
  function best(r, me, bt, sc) {
    if (r === cfg.R) return soleFirst(finalSc(cfg, sc, me, bt)) ? 1 : 0
    const key = r + '|' + me + '|' + bt + '|' + sc; const m = memo.get(key); if (m !== undefined) return m
    const bb = [0, 1, 2].map((k) => botBid(cfg, day, k, r, bt[k], sc, false))
    const top = Math.max(...bb); let res = 0
    for (const b of [0, top + margin(top)].filter((x) => x <= me && x <= Math.min(cap, capOf(cfg, me)))) { // 미래 라운드도 같은 여유분(잡음 상한)을 낸다고 계획
      const all = [b, ...bb]; const { ns } = resolve(all, day.vals[r], sc, r === cfg.R - 1)
      if (best(r + 1, me - paid(all, 0), bt.map((x, k) => x - paid(all, k + 1)), ns)) { res = 1; break }
    }
    memo.set(key, res); return res
  }
  const bb = [0, 1, 2].map((k) => botBid(cfg, day, k, c.r, c.bt[k], c.sc, false))
  const win = Math.max(...bb) + margin(Math.max(...bb))
  if (win <= c.me && win <= Math.min(cap, capOf(cfg, c.me))) { const all = [win, ...bb]; const { ns } = resolve(all, day.vals[c.r], c.sc, c.r === cfg.R - 1); if (best(c.r + 1, c.me - paid(all, 0), c.bt.map((x, k) => x - paid(all, k + 1)), ns)) return win }
  { const all = [0, ...bb]; if (best(c.r + 1, c.me, c.bt.map((x, k) => x - paid(all, k + 1)), resolve(all, day.vals[c.r], c.sc, c.r === cfg.R - 1).ns)) return 0 }
  return win <= c.me && c.day.vals[c.r] >= 4 ? win : c.me / roundsLeft(c) // 계획상 못 이기는 날: 큰 상품만 노림
}
POLICIES.evCeiling = evCeilingPolicy
// 세게 부르는 탐욕(v1 리뷰 A [상] 1): 가치 비례 × X, X = 1.3·1.6·2.0 — 취향을 안 읽고 세게만 부르는 사람
for (const X of [1.3, 1.6, 2.0]) POLICIES[`greedyX${X}`] = (c) => ((c.me * c.day.vals[c.r]) / leftVals(c)) * X
// 공식 학습자(게임 고유 꼼수, 리뷰 [상] 3): 연습 판에서 친구 공식을 익혀 잡음 없는 예측 최고 +3틱을 꽃잎 3 이상 봉투에만 낸다
POLICIES.formulaScaled = (c) => { if (c.day.vals[c.r] < 2) return 0; const bb = [0, 1, 2].map((k) => botBid(c.cfg, c.day, k, c.r, c.bt[k], c.sc, false)); const b = Math.ceil(Math.max(...bb) * 1.15) + 3; return b <= c.me ? b : 0 } // 2차 리뷰 한 줄 규칙
POLICIES.formulaPlus3 = (c) => { if (c.day.vals[c.r] < 3) return 0; const bb = [0, 1, 2].map((k) => botBid(c.cfg, c.day, k, c.r, c.bt[k], c.sc, false)); const b = Math.max(...bb) + 3; return b <= c.me ? b : 0 }

const pct = (a, b) => Math.round((1000 * a) / b) / 10
const q = (xs, p) => { const s = xs.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }

function choiceMetrics(cfg, days) {
  const t0 = Date.now(); let win = 0, rounds = 0, states = 0
  const cls = { forced: 0, any: 0, decisive: 0, partial: 0, any2: 0, dec2: 0 }; const crit = []; const crit2 = []; const crit2s = []; const anyPerDay = []
  for (let d = 0; d < days; d++) {
    const res = ceilingDay(cfg, makeDay(cfg, d)); states += res.states
    if (!res.winnable) continue
    win++; rounds += cfg.R
    for (const k in cls) cls[k] += res.cls[k]
    crit.push(res.cls.decisive); crit2.push(res.cls.dec2); crit2s.push(res.cls.dec2s); anyPerDay.push(res.cls.any)
  }
  const hist = {}; for (const x of crit) hist[x] = (hist[x] || 0) + 1
  return { winnableDays: `${win}/${days}`, anyRate: pct(cls.any, rounds), anyRatePlayer: pct(cls.any2, rounds), decisivePlayerPerDay: { median: q(crit2, 0.5), in3to5: pct(crit2.filter((x) => x >= 3 && x <= 5).length, crit2.length) }, decisiveStrictPerDay: { median: q(crit2s, 0.5), in3to5: pct(crit2s.filter((x) => x >= 3 && x <= 5).length, crit2s.length) }, ...(argv.includes('--perday') ? { strictCounts: crit2s } : {}), // --perday: 날짜별 엄격 결정 라운드 수(52일 창 경보 분석용) decisiveRate: pct(cls.decisive, rounds), forcedRate: pct(cls.forced, rounds), partialRate: pct(cls.partial, rounds),
    decisivePerDay: { p10: q(crit, 0.1), median: q(crit, 0.5), p90: q(crit, 0.9), min: q(crit, 0), max: q(crit, 1), in3to5: pct(crit.filter((x) => x >= 3 && x <= 5).length, crit.length) }, decisiveHist: hist,
    anyPerDayMedian: q(anyPerDay, 0.5), dpStates: states, ms: Date.now() - t0 }
}

function strategyRates(cfg, days) {
  applyPay(cfg)
  const out = {}; const t0 = Date.now()
  for (const [name, pol] of Object.entries(POLICIES)) {
    const N = name === 'random' || name.startsWith('humanLike') || name === 'naiveHuman' || name === 'hintFollower' || name === 'observer' || name === 'naiveMarker' || name.startsWith('mk') ? 20 : 1
    let w = 0, n = 0, ties = 0, rounds = 0; const spent = [], press = [], pressed = []
    for (let d = 0; d < days; d++) {
      const day = makeDay(cfg, d)
      for (let i = 0; i < N; i++) { const r = playDay(cfg, day, pol, mulberry32(hashSeed(`${name}:${d}:${i}`))); w += r.win; n++; ties += r.ties; rounds += cfg.R; spent.push(r.spent); press.push(r.maxPress); pressed.push(r.pressed) }
    }
    out[name] = { soleFirst: pct(w, n), n, tieRate: pct(ties, rounds) }
    // 판 길이 어림(사람형만): 누른 시간(틱×0.5초) + 라운드마다 봉투 소개 1.5초 + 그림자 공개 2.5초
    // 판 길이 = 실제로 누른 시간(모든 라운드 입찰 합 × 0.5초, 낙찰자만 지불에서 돌려받은 시간 포함) + 라운드마다 봉투 확대 0.5 + 생각 3 + 봉인 0.5 + 공개 2 = 6초 [추정 연출 예산]
    const TS = cfg.tickSec || 0.5 // 1틱 길이(초). v2 후보: 0.25초
    if (['observer', 'humanLike', 'hintFollower', 'naiveHuman', 'naiveMarker', 'markerFollower', 'mkBudget', 'evCeiling'].includes(name)) { out[name].longestPressSec = { p50: q(press, 0.5) * TS, p90: q(press, 0.9) * TS }; out[name].longestTicks = { p90: q(press, 0.9), p90share: Math.round(100 * q(press, 0.9) / cfg.T) } } // 한 판에서 가장 긴 한 번 누름(초)
    if (['observer', 'humanLike', 'hintFollower', 'naiveHuman', 'naiveMarker', 'markerFollower'].includes(name)) out[name].secPlay = { p50: q(pressed, 0.5) * TS + cfg.R * 6, p90: q(pressed, 0.9) * TS + cfg.R * 6, max: q(pressed, 1) * TS + cfg.R * 6 }
  }
  out.ms = Date.now() - t0
  return out
}

function seedDistribution(cfg, days) {
  applyPay(cfg)
  const mErr = [...Array(cfg.R)].map(() => []); const bandOnlyN = Array(cfg.R).fill(0); const maxPos = Array(cfg.R).fill(0); const botBotTies = []; const uniqOrders = new Set(); const kindCount = [[], [], []]
  for (let d = 0; d < days; d++) {
    const day = makeDay(cfg, d); uniqOrders.add(day.vals.join(',') + '|' + day.kinds.join(''))
    const mxv = Math.max(...day.vals); day.vals.forEach((v, i) => { if (v === mxv) maxPos[i]++ })
    for (let k = 0; k < 3; k++) kindCount[k].push(day.kinds.filter((x) => x === k).length)
    // 사람이 매번 쉬는 판에서 봇끼리 최고 동점이 난 라운드 수(상품 시듦 빈도의 하한 감각)
    let bt = [cfg.T, cfg.T, cfg.T], sc = [0, 0, 0, 0, 0], t = 0
    for (let r = 0; r < cfg.R; r++) { const bb = [0, 1, 2].map((k) => botBid(cfg, day, k, r, bt[k], sc)); { const m = marker({ r, day, bt, cfg }); if (m > 0) mErr[r].push(bb[day.kinds[r]] / m); const k = day.kinds[r]; if (k < 3 && r >= cfg.R - cfg.late && r < cfg.R - 1 && !day.kinds.slice(r + 1).includes(k)) bandOnlyN[r]++ } const mx = Math.max(...bb); if (mx > 0 && bb.filter((x) => x === mx).length > 1) t++; const all = [0, ...bb]; sc = resolve(all, day.vals[r], sc, r === cfg.R - 1).ns; bt = bt.map((x, k) => x - paid(all, k + 1)) }
    botBotTies.push(t)
  }
  const tieHist = {}; for (const x of botBotTies) tieHist[x] = (tieHist[x] || 0) + 1
  const favHist = {}; for (const xs of kindCount) for (const x of xs) favHist[x] = (favHist[x] || 0) + 1
  // 눈금 오차: 사람이 쉬는 판에서 '노리는 친구 실제 입찰 ÷ 눈금'의 라운드별 p10/중앙/p90
  const markerErr = mErr.map((xs) => [q(xs, 0.1), q(xs, 0.5), q(xs, 0.9)].map((x) => Math.round(x * 100) / 100))
  return { markerErr, bandOnlyDays: bandOnlyN, days, firstDate: dayStr(0), lastDate: dayStr(days - 1), distinctDays: uniqOrders.size, maxPrizeRoundHist: maxPos, favPacketsPerFriendHist: favHist, botBotTieRoundsPerDayHist: tieHist }
}

function guard(cfg) {
  const mx = Math.max(...cfg.prizes), sum = cfg.prizes.reduce((a, b) => a + b, 0)
  return { sum, max: mx, allInBound: `${mx} < ${((sum - mx) / 3).toFixed(2)}`, ok: mx < (sum - mx) / 3 }
}

// node로 직접 실행할 때만 보고를 돈다(손 테스트 HTML이 import할 때는 함수만 씀)
const IS_MAIN = typeof process !== 'undefined' && process.argv && process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())
if (!IS_MAIN) { /* import 전용 */ } else if (argv.includes('--verify3')) {
  // 3행동 축소 대조: 전 행동(0..남은 틱) DP와 3행동 DP의 '이길 수 있나'가 날마다 같은가
  // --over '{"hT":70}'처럼 사람 시간을 줄이면 못 이기는 날이 섞여 대조가 의미 있어진다
  const cfg = { ...CONFIGS[arg('--config', 'v0')], ...JSON.parse(arg('--over', '{}')) }; const n = +arg('--verify3', 30); let same = 0, wins = 0; const t0 = Date.now()
  for (let d = 0; d < n; d++) { const day = makeDay(cfg, d); const a = ceilingDay(cfg, day, true).winnable; if (a === ceilingDay(cfg, day).winnable) same++; wins += a }
  console.log(JSON.stringify({ over: JSON.parse(arg('--over', '{}')), verify3: `${same}/${n}`, winnableFull: wins, ms: Date.now() - t0 }))
} else if (argv.includes('--sweep')) {
  // --sweep '{"prizes":[[1,2,3,4,5,6,7,8]],"taste":[1,3,5],...}' → 기준(--config, 기본 v0)에 각 축을 곱해 선택 지표만 한 줄씩
  const grid = JSON.parse(arg('--sweep', '{}') || '{}')
  let combos = [{}]
  for (const [k, vs] of Object.entries(grid)) combos = combos.flatMap((c) => vs.map((v) => ({ ...c, [k]: v })))
  for (const over of combos) {
    const cfg = { ...CONFIGS[arg('--config', 'v0')], ...over }; cfg.R = cfg.prizes.length
    const m = choiceMetrics(cfg, DAYS)
    const st = argv.includes('--full') ? Object.fromEntries(Object.entries(strategyRates(cfg, DAYS)).filter(([k]) => k !== 'ms').flatMap(([k, x]) => [[k, x.soleFirst], ...(x.longestTicks ? [[k + '_lt', x.longestTicks.p90]] : [])])) : undefined
    console.log(JSON.stringify({ ...over, tie: TIE, st, guard: guard(cfg).ok, winnable: m.winnableDays, anyRate: m.anyRate, anyP: m.anyRatePlayer, decP: m.decisivePlayerPerDay.median, decP35: m.decisivePlayerPerDay.in3to5, decS: m.decisiveStrictPerDay.median, decS35: m.decisiveStrictPerDay.in3to5, decisiveMedian: m.decisivePerDay.median, decisiveP10P90: [m.decisivePerDay.p10, m.decisivePerDay.p90], in3to5: m.decisivePerDay.in3to5, ms: m.ms }))
  }
} else {
  const name = arg('--config', 'v0'); const cfg = { ...CONFIGS[name], ...JSON.parse(arg('--over', '{}')) } // --over로 축 하나를 바꿔 전체 보고
  console.log(JSON.stringify({ config: name, ...cfg, days: DAYS, guard: guard(cfg) }))
  console.log(JSON.stringify({ choice: choiceMetrics(cfg, DAYS) }))
  console.log(JSON.stringify({ strategies: strategyRates(cfg, DAYS) }))
  console.log(JSON.stringify({ seeds: seedDistribution(cfg, DAYS) }))
}
