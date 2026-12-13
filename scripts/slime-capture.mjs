// 말랑 미끄럼길 재채점 캡처 72장(#472, D-1204-04 · D-1203-19 5). 12-15 03:07 품질 루틴·12-12 H3 dry-run이 같은 명령을 쓴다.
//
//   node scripts/slime-capture.mjs --dry-run                          # 브라우저 없이 매니페스트·선 예측만(72/72 확인)
//   node scripts/slime-capture.mjs --base http://localhost:4472 --out test-results/slime-capture/2026-12-14
//   node scripts/slime-capture.mjs --base https://<운영 주소> --date 2026-12-14 --time 12:00 --tz Asia/Seoul
//
// 옵션: --base URL(캡처 때 필수) · --out 폴더(기본 test-results/slime-capture/<날짜>) · --date YYYY-MM-DD(기본 2026-12-14) ·
//       --time HH:MM(기본 12:00, --tz 기준 현지 시각) · --tz(기본 Asia/Seoul) · --widths 390,1366 · --slots 1,4,5(1부터, 기본 전부) ·
//       --dry-run · --allow-pre-cutover(CUTOVER_START 전 날짜를 일부러 찍을 때만).
//
// 기존 garden-capture·hub-capture를 못 쓰는 이유(D-1204-04): 시계 2026-11-20 고정(→ planForDay가 교체 전 옛 판), dpr 1, timezoneId 없음.
// 여기서는
// - 판·테마·힌트를 저장소의 같은 소스(plan.ts `planForDay`·theme.ts `themeOf`·guide.ts·stages.ts)에서 읽는다. 페이지의 실제 판은
//   첫 실패 시도의 저장값 `sid`로 대조한다(번들 ≠ 체크아웃이면 멈춘다).
// - 폭 390은 dpr3(844 높이, 1170×2532), 1366은 dpr1(768). `timezoneId` 고정, `page.clock.install`로 시계를 멈추고 직접 넘긴다
//   (캔버스 rAF·타이틀 카드 0.9초·재생·축하 연출이 모두 가짜 시계 위 → 같은 입력이면 같은 그림). CSS 애니메이션·트랜지션은 끈다.
// - `?ref=qa` + `/api/**` 차단(live-capture-guard.test.mjs), Math.random 시드 고정.
// - 4·5단계 등 앞 칸은 통과 저장값(`slime:daily2:<날짜>`, 앞 칸 추천 길로 도착한 시도)을 주입해 연다.
// - 실패·성공 선은 추천 길 웨이포인트(waypointsToRaw)를 pointer로 긋고, 물리 재생이 끝난(Redraw가 뜬) 뒤 찍는다.
// - 390은 4:5 영역(css 360×450 = 1080×1350)을 threads/ 에 따로 저장(12-18 Threads 장면 후보, 매니페스트 72장과 별개).
//
// 장면(칸마다 6 × 6칸 × 2폭 = 72): title(타이틀 카드) · landing(첫 화면) · fail(첫 실패) · hint(두 번 실패 뒤 추천 길) ·
// success(첫 시도 도착) · result(도착 뒤 결과 — 마지막 칸은 결과 시트).
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execSync } from 'node:child_process'

export const ROUTE = '/slime-slide'
export const DEFAULT_DATE = '2026-12-14'
export const DEFAULT_TIME = '12:00'
export const DEFAULT_TZ = 'Asia/Seoul'
/** 폭 390 = 폰(dpr3, 4:5 크롭 겸용), 1366 = 노트북(dpr1). D-1203-19 5. */
export const VIEWPORTS = {
  390: { width: 390, height: 844, dpr: 3 },
  1366: { width: 1366, height: 768, dpr: 1 },
}
export const SCENES = ['title', 'landing', 'fail', 'hint', 'success', 'result']
/** 4:5 크롭(css px). dpr3이면 1080×1350. */
export const CROP_45 = { width: 360, height: 450 }
const BOARD_W = 390
const BOARD_H = 560

/**
 * 캡처 설정의 오답 조건. 비어 있어야 찍는다.
 * 옛 스크립트(시계 2026-11-20, dpr 1)를 넣으면 둘 다 걸린다 — 교체 판을 못 찍고, 390이 1170 폭이 아니다(slime-capture.test.mjs).
 */
export function setupProblems({ date, cutoverStart, viewports, allowPreCutover = false }) {
  const out = []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) out.push(`날짜 형식이 아님: ${date}`)
  else if (date < cutoverStart && !allowPreCutover) out.push(`날짜 ${date} < CUTOVER_START ${cutoverStart} — planForDay가 교체 전 옛 판을 그린다`)
  for (const v of viewports) {
    const want = VIEWPORTS[v.width]
    if (!want) out.push(`폭 ${v.width}는 재채점 폭(390·1366)이 아님`)
    else if (v.dpr !== want.dpr || v.height !== want.height) out.push(`폭 ${v.width}: dpr ${v.dpr}·높이 ${v.height} ≠ dpr ${want.dpr}·높이 ${want.height}`)
  }
  return out
}

/** 그날 판의 교체 상태 한 줄(출력·매니페스트). 교체 칸이 비어 있으면 교체 전 판이라는 사실을 그대로 말한다. */
export function cutoverNote({ date, cutoverStart, cutoverEnd, swaps, legacyIds, planIds }) {
  const inRange = date >= cutoverStart && (cutoverEnd === null || date < cutoverEnd)
  const swapped = planIds.map((id, i) => (id !== legacyIds[i] ? i + 1 : 0)).filter(Boolean)
  if (!inRange) return { inRange, swapped, text: `날짜 ${date}는 교체 구간 [${cutoverStart}, ${cutoverEnd ?? '∞'}) 밖 → 기존 판` }
  if (swaps.length === 0) return { inRange, swapped, text: `CUTOVER_SWAPS = [] (교체 칸 없음) → ${date}도 기존 SLIME_STAGES 판이다. 교체 판은 #473 데이터 PR이 들어간 빌드에서만 찍힌다` }
  return { inRange, swapped, text: `교체 판: ${swapped.map((s) => `${s}단계 ${planIds[s - 1]}`).join(' · ')} (CUTOVER_SWAPS ${swaps.length}칸)` }
}

/** 파일 이름: 단계·판 id·테마·장면·폭. 예) s4-s-wall-b-sunset-fail-390.png */
export const shotName = ({ slot, stageId, theme, scene, width }) => `s${slot}-${stageId}-${theme}-${scene}-${width}.png`

/** 72장 매니페스트(칸 × 장면 × 폭). plan = [{ id }], themeOf(id). slots는 1부터. */
export function buildManifest({ plan, themeOf, widths = [390, 1366], slots = null, scenes = SCENES }) {
  const entries = []
  for (const width of widths) {
    plan.forEach((st, i) => {
      const slot = i + 1
      if (slots && !slots.includes(slot)) return
      for (const scene of scenes) {
        const e = { slot, stageId: st.id, theme: themeOf(st.id), scene, width, dpr: VIEWPORTS[width].dpr }
        entries.push({ ...e, file: shotName(e), crop45: width === 390 ? `threads/${shotName(e)}` : null })
      }
    })
  }
  return entries
}

/** PNG 크기(IHDR). */
export function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(12) !== 0x49484452) return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

// ───────────────────────── 저장소 소스 읽기(Node 22.18+ 타입 제거 + 확장자 없는 상대 import 해석) ─────────────────────────

export async function loadLib(root) {
  const { registerHooks } = await import('node:module')
  const warn = process.emitWarning
  process.emitWarning = (w, ...rest) => (/MODULE_TYPELESS_PACKAGE_JSON|^Module type of file/.test(String(w?.message ?? w)) ? undefined : warn.call(process, w, ...rest)) // src/*.ts를 ESM으로 다시 읽는다는 안내뿐
  registerHooks({
    resolve(spec, ctx, next) {
      if (/^\.\.?\//.test(spec) && !/\.[cm]?[jt]sx?$/.test(spec) && ctx.parentURL?.endsWith('.ts')) {
        const u = new URL(`${spec}.ts`, ctx.parentURL)
        if (existsSync(fileURLToPath(u))) return next(u.href, ctx)
      }
      return next(spec, ctx)
    },
  })
  const lib = (f) => import(pathToFileURL(join(root, 'src/lib/games/slime', f)).href)
  const [plan, theme, guide, stages, solver, stroke, engine, daily, types] = await Promise.all(
    ['plan.ts', 'theme.ts', 'guide.ts', 'stages.ts', 'solver.ts', 'strokePipeline.ts', 'engine.ts', 'daily.ts', 'types.ts'].map(lib),
  )
  return { plan, theme, guide, stages, solver, stroke, engine, daily, types }
}

/** 손으로 긋는 것과 같은 필터(SlimeProto onDown/onMove): 스폰 금지 원·잉크 한도. 페이지가 받을 raw를 그대로 흉내 낸다. */
function uiRaw(L, stage, pts) {
  const { CONST } = L.types
  if (L.stroke.dist(pts[0], stage.spawn) < CONST.SPAWN_BAN_R) return null
  const raw = [pts[0]]
  for (const p of pts.slice(1)) {
    if (L.stroke.segmentHitsSpawnBan(raw[raw.length - 1], p, stage.spawn)) continue
    if (L.stroke.polyLength(raw) >= stage.ink) break
    raw.push(p)
  }
  return raw
}

/** raw → 페이지와 같은 선(playerLine)·결과 예측. */
function predict(L, stage, pts) {
  const raw = uiRaw(L, stage, pts)
  const line = raw && L.stroke.playerLine(raw, stage)
  if (!line) return null
  const trace = []
  const res = L.engine.simulate(stage, [line], L.types.DEFAULT_PHYSICS, trace)
  return { pts, line, outcome: res.outcome, acorns: res.acorns, traceLen: trace.length }
}

/** 칸마다 성공 선(보여 주는 추천 길)과 실패 선(후보 중 처음으로 도착 못 하는 것). */
export function stageLines(L, stage) {
  const wp = L.guide.SHOWN_HINT_OVERRIDES[stage.id] ?? L.stages.STAGE_HINTS[stage.id]
  if (!wp) throw new Error(`${stage.id}: 추천 길(STAGE_HINTS) 없음 — 데이터 PR이 힌트를 같이 넣어야 한다`)
  const success = predict(L, stage, L.solver.waypointsToRaw(wp))
  if (!success || success.outcome !== 'nest') throw new Error(`${stage.id}: 추천 길로 도착 못 함(${success?.outcome ?? '무효 선'})`)
  const s = stage.spawn
  const cands = [
    ['hint-short', wp.length >= 3 ? wp.slice(0, -1) : null],
    ['hint-down60', wp.map((p) => ({ x: p.x, y: Math.min(BOARD_H - 40, p.y + 60) }))],
    ['hint-first-seg', wp.slice(0, 2)],
    ['flat-under-spawn', [{ x: Math.max(24, s.x - 20), y: s.y + 60 }, { x: Math.min(BOARD_W - 24, s.x + 90), y: s.y + 60 }]],
    ['mirror-x', wp.map((p) => ({ x: BOARD_W - p.x, y: p.y }))],
    ['hint-up60', wp.map((p) => ({ x: p.x, y: Math.max(60, p.y - 60) }))],
    ['uphill-right', [{ x: Math.min(BOARD_W - 60, s.x + 50), y: s.y + 50 }, { x: Math.min(BOARD_W - 24, s.x + 120), y: s.y - 10 }]],
  ]
  for (const [kind, w] of cands) {
    if (!w || w.length < 2) continue
    const f = predict(L, stage, L.solver.waypointsToRaw(w))
    if (f && f.outcome !== 'nest') return { success, fail: { ...f, kind } }
  }
  throw new Error(`${stage.id}: 실패 선 후보가 모두 도착하거나 무효`)
}

const sh = (cmd) => {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return null
  }
}

// ───────────────────────── 브라우저 ─────────────────────────

const FREEZE = `*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** 가짜 시계 ms만큼 진행 → React 커밋(실시간, MessageChannel) 대기 → 한 프레임 더(커밋된 상태로 캔버스를 그림). */
async function tick(page, ms) {
  if (ms > 0) await page.clock.runFor(ms)
  await sleep(60)
  await page.clock.runFor(17)
  await sleep(30)
}

async function canvasRect(page) {
  return page.evaluate(() => {
    const r = document.querySelector('[data-testid=slime-canvas]').getBoundingClientRect()
    return { x: r.left, y: r.top, width: r.width, height: r.height, vh: innerHeight }
  })
}

/** 보드 좌표 선을 pointer로 긋는다(누름 → 점마다 이동 → 0.6초 뒤 놓기). 보드가 뷰포트 밖이면 최소한만 스크롤. */
async function drawLine(page, pts) {
  let r = await canvasRect(page)
  const lo = Math.min(...pts.map((p) => r.y + (p.y * r.height) / BOARD_H))
  const hi = Math.max(...pts.map((p) => r.y + (p.y * r.height) / BOARD_H))
  let scrolled = 0
  if (hi > r.vh - 4 || lo < 4) {
    scrolled = Math.round(hi > r.vh - 4 ? hi - r.vh + 16 : lo - 16)
    await page.evaluate((dy) => scrollBy(0, dy), scrolled)
    r = await canvasRect(page)
  }
  const at = (p) => [r.x + (p.x * r.width) / BOARD_W, r.y + (p.y * r.height) / BOARD_H]
  await page.mouse.move(...at(pts[0]))
  await page.mouse.down()
  for (const p of pts.slice(1)) await page.mouse.move(...at(p))
  await page.clock.runFor(600)
  await page.mouse.up()
  return scrolled
}

const readAttempts = (page, key, slot) => page.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k) ?? '[]')[i] ?? [], [key, slot - 1])

/** 재생이 끝났나: 실패면 Redraw 버튼, 도착이면 일일 머리줄이 'Stage N cleared ✓'(마지막 칸은 'All stages cleared!'). */
const runEnded = (page) => page.evaluate(() => !!document.querySelector('[data-testid=slime-redraw]') || /cleared ✓|All stages cleared!|Done for today/.test(document.body.innerText))

/** 재생 끝까지: 예측 트레이스 길이로 한 번에 넘긴다(재생 220ms + 50ms × 칸). 안 끝났으면 조금씩 더. */
async function runToEnd(page, traceLen) {
  await tick(page, 220 + 50 * traceLen + 200)
  for (let i = 0; i < 40 && !(await runEnded(page)); i++) await tick(page, 250)
  if (!(await runEnded(page))) throw new Error('재생이 끝나지 않음')
}

async function openStage(browser, o, vp, slot, seedAttempts) {
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.dpr,
    timezoneId: o.tz,
    locale: 'en-US',
  })
  await ctx.addInitScript(
    ([key, value, css]) => {
      let s = 42
      Math.random = () => {
        s = (s * 16807) % 2147483647
        return (s - 1) / 2147483646
      }
      try {
        if (value) localStorage.setItem(key, value)
        localStorage.setItem('slime:muted', '1')
      } catch {
        /* 저장소 없음 */
      }
      document.addEventListener('DOMContentLoaded', () => {
        const st = document.createElement('style')
        st.textContent = css
        document.head.appendChild(st)
      })
    },
    [o.dayKey, seedAttempts.length ? JSON.stringify(seedAttempts) : null, FREEZE],
  )
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(String(e?.message ?? e)))
  await page.route('**/api/**', (r) => r.fulfill({ status: 404, body: '' })) // 분석 비콘·리더보드 차단(live-capture-guard)
  await page.clock.install({ time: o.t0 })
  await page.clock.pauseAt(o.t0 + 1000)
  await page.goto(`${o.base}${ROUTE}?ref=qa`, { waitUntil: 'load' })
  await page.waitForLoadState('networkidle')
  // 시계가 멈춘 채로 청크까지 받은 뒤, 100ms씩 넘기며 보드가 붙는 순간을 잡는다(React Suspense 공개 타이머가 가짜 시계 위)
  let mounted = false
  for (let i = 0; i < 60 && !mounted; i++) {
    await page.clock.runFor(100)
    for (let k = 0; k < 10 && !mounted; k++) {
      await sleep(50)
      mounted = !!(await page.$('[data-testid=slime-canvas]'))
    }
  }
  if (!mounted) throw new Error('보드가 뜨지 않음')
  await page.waitForLoadState('networkidle') // 마운트 때 만드는 그림(하늘·말랑이·꽃·별) 도착
  // 보드가 쓰는 그림(/art/*)을 모두 디코드까지 끝낸 뒤 그린다 — 덜 온 그림이면 하늘이 폴백으로 그려져 실행마다 달라진다
  await page.evaluate(async () => {
    await document.fonts.ready
    const urls = [...new Set(performance.getEntriesByType('resource').map((e) => e.name).filter((u) => /\/art\//.test(u)))]
    await Promise.all(urls.map((u) => Object.assign(new Image(), { src: u }).decode().catch(() => {})))
  })
  await sleep(150)
  await tick(page, 300) // 타이틀 카드(0.9초) 안, 크기 맞춤(ResizeObserver)·하늘 캐시가 자리 잡은 뒤
  return { ctx, page, errors }
}

async function shoot(page, o, entry, results) {
  const path = join(o.out, entry.file)
  await page.screenshot({ path, animations: 'disabled', caret: 'hide' })
  const buf = readFileSync(path)
  const row = { ...entry, size: pngSize(buf), sha256: createHash('sha256').update(buf).digest('hex').slice(0, 16) }
  if (entry.crop45) {
    const r = await canvasRect(page)
    const x = Math.max(0, Math.min(entry.width - CROP_45.width, Math.round(r.x + r.width / 2 - CROP_45.width / 2)))
    const y = Math.max(0, Math.min(VIEWPORTS[entry.width].height - CROP_45.height, Math.round(r.y + r.height / 2 - CROP_45.height / 2)))
    await page.screenshot({ path: join(o.out, entry.crop45), clip: { x, y, ...CROP_45 }, animations: 'disabled', caret: 'hide' })
    row.crop45Size = pngSize(readFileSync(join(o.out, entry.crop45)))
  }
  results.push(row)
  console.log(`  ${entry.file}  ${row.size.width}×${row.size.height}`)
}

async function capture(L, o, manifest, lines, plan) {
  const { chromium } = await import('@playwright/test')
  mkdirSync(join(o.out, 'threads'), { recursive: true })
  const browser = await chromium.launch()
  const results = []
  const checks = []
  const pageErrors = []
  const byKey = new Map(manifest.map((e) => [`${e.slot}:${e.scene}:${e.width}`, e]))
  const want = (slot, scene, width) => byKey.get(`${slot}:${scene}:${width}`)
  // 앞 칸 통과 저장값: 앞 칸 추천 길로 도착한 시도 1개씩(sid = 그날 판 id, 선은 다음 칸 기억 고스트)
  const cleared = plan.map((st, i) => {
    const s = lines[i].success
    const ink = L.stroke.polyLength(s.line)
    return [{ outcome: 'nest', stars: s.acorns, score: L.daily.attemptScore('nest', s.acorns, ink, st.ink, false), hint: false, line: s.line.map((p) => [Math.round(p.x * 2), Math.round(p.y * 2)]), sid: st.id }]
  })
  const seedFor = (slot) => cleared.slice(0, slot - 1)
  try {
    for (const width of o.widths) {
      const vp = VIEWPORTS[width]
      for (let slot = 1; slot <= plan.length; slot++) {
        if (o.slots && !o.slots.includes(slot)) continue
        const st = plan[slot - 1]
        const { fail, success } = lines[slot - 1]
        console.log(`${width} · ${slot}단계 ${st.id} (${L.theme.themeOf(st.id)})`)
        // A: 타이틀 → 첫 화면 → 실패 → (한 번 더 실패) → 추천 길
        {
          const { ctx, page, errors } = await openStage(browser, o, vp, slot, seedFor(slot))
          const card = await page.$eval('[data-testid=slime-title-card]', (el) => el.textContent).catch(() => null)
          checks.push({ slot, width, check: 'title-card', ok: !!card && card.includes(L.theme.stageName(slot - 1, st.id)), got: card })
          await shoot(page, o, want(slot, 'title', width), results)
          await tick(page, 1000)
          await shoot(page, o, want(slot, 'landing', width), results)
          for (let k = 1; k <= 2; k++) {
            if (k === 2) {
              await page.click('[data-testid=slime-redraw]')
              await tick(page, 300)
            }
            await drawLine(page, fail.pts)
            await runToEnd(page, fail.traceLen)
            const att = await readAttempts(page, o.dayKey, slot)
            const last = att[att.length - 1]
            checks.push({ slot, width, check: `fail#${k}`, ok: att.length === k && last?.outcome !== 'nest' && last?.sid === st.id, got: last ? { outcome: last.outcome, sid: last.sid, n: att.length } : null })
            if (k === 1) {
              await tick(page, 700) // 흔들림(0.35초) 끝, ✕·말풍선은 2.4초까지
              await shoot(page, o, want(slot, 'fail', width), results)
            }
          }
          await tick(page, 2500)
          await page.click('[data-testid=slime-redraw]')
          await tick(page, 600)
          await shoot(page, o, want(slot, 'hint', width), results)
          pageErrors.push(...errors.map((e) => ({ slot, width, flow: 'A', error: e })))
          await ctx.close()
        }
        // B: 첫 시도 성공 → 결과
        {
          const { ctx, page, errors } = await openStage(browser, o, vp, slot, seedFor(slot))
          await tick(page, 1200)
          await drawLine(page, success.pts)
          await runToEnd(page, success.traceLen)
          const att = await readAttempts(page, o.dayKey, slot)
          const last = att[att.length - 1]
          checks.push({ slot, width, check: 'success', ok: att.length === 1 && last?.outcome === 'nest' && last?.sid === st.id, got: last ? { outcome: last.outcome, stars: last.stars, sid: last.sid } : null })
          await tick(page, 900)
          await shoot(page, o, want(slot, 'success', width), results)
          for (let k = 0; k < 4; k++) await tick(page, 100) // settled → 시트 예약(마지막 칸)
          await tick(page, 1000) // 도착 뒤 약 2.4초: 마지막 칸 결과 시트(1.8초)는 떴고 자동 다음 칸(3.2초)은 아직
          const sheet = await page.$('[role=dialog]')
          if (!sheet) await page.evaluate(() => document.querySelector('section[aria-label="Today\'s result"]')?.scrollIntoView({ block: 'end' }))
          await tick(page, 0)
          checks.push({ slot, width, check: 'result-view', ok: slot < plan.length || !!sheet, got: sheet ? 'sheet' : 'section' })
          await shoot(page, o, want(slot, 'result', width), results)
          pageErrors.push(...errors.map((e) => ({ slot, width, flow: 'B', error: e })))
          await ctx.close()
        }
      }
    }
  } finally {
    await browser.close()
  }
  // 실패·성공 픽셀이 다른가(같은 해시면 선이 안 그어졌거나 재생이 안 끝난 것)
  for (const width of o.widths)
    for (let slot = 1; slot <= plan.length; slot++) {
      const f = results.find((r) => r.slot === slot && r.width === width && r.scene === 'fail')
      const s = results.find((r) => r.slot === slot && r.width === width && r.scene === 'success')
      if (f && s) checks.push({ slot, width, check: 'fail≠success', ok: f.sha256 !== s.sha256 })
    }
  return { results, checks, pageErrors }
}

// ───────────────────────── CLI ─────────────────────────

function parseArgs(argv) {
  const has = (n) => argv.includes(`--${n}`)
  const opt = (n, d) => {
    const i = argv.indexOf(`--${n}`)
    return i >= 0 ? argv[i + 1] : d
  }
  const date = opt('date', DEFAULT_DATE)
  return {
    dryRun: has('dry-run'),
    allowPreCutover: has('allow-pre-cutover'),
    base: opt('base', null)?.replace(/\/$/, '') ?? null,
    date,
    time: opt('time', DEFAULT_TIME),
    tz: opt('tz', DEFAULT_TZ),
    out: resolve(opt('out', `test-results/slime-capture/${date}`)),
    widths: opt('widths', '390,1366').split(',').map(Number),
    slots: opt('slots', null)?.split(',').map(Number) ?? null,
  }
}

/** --tz의 현지 'date time'이 되는 UTC ms(서머타임 없는 시간대 기준 근사 후 한 번 보정). */
function zonedTime(date, time, tz) {
  const guess = Date.parse(`${date}T${time}:00Z`)
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const p = Object.fromEntries(f.formatToParts(new Date(guess)).map((x) => [x.type, x.value]))
  const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`)
  return guess - (shown - guess)
}

async function main() {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
  const o = parseArgs(process.argv.slice(2))
  const L = await loadLib(root)
  const plan = L.plan.planForDay(o.date)
  const viewports = o.widths.map((w) => ({ width: w, ...(VIEWPORTS[w] ?? { height: 0, dpr: 0 }) }))
  const problems = setupProblems({ date: o.date, cutoverStart: L.plan.CUTOVER_START, viewports, allowPreCutover: o.allowPreCutover })
  const note = cutoverNote({ date: o.date, cutoverStart: L.plan.CUTOVER_START, cutoverEnd: L.plan.CUTOVER_END, swaps: L.plan.CUTOVER_SWAPS, legacyIds: L.plan.LEGACY_V2_PLAN.map((s) => s.id), planIds: plan.map((s) => s.id) })
  const lines = plan.map((st) => stageLines(L, st))
  const manifest = buildManifest({ plan, themeOf: L.theme.themeOf, widths: o.widths, slots: o.slots })
  o.t0 = zonedTime(o.date, o.time, o.tz)
  o.dayKey = L.daily.slimeDayKey(o.date)
  const local = new Intl.DateTimeFormat('en-CA', { timeZone: o.tz, dateStyle: 'short' }).format(new Date(o.t0))
  if (local !== o.date) problems.push(`시계 ${new Date(o.t0).toISOString()}의 ${o.tz} 현지 날짜 ${local} ≠ ${o.date}`)
  const expected = (o.slots?.length ?? plan.length) * SCENES.length * o.widths.length

  console.log(`말랑 재채점 캡처 — ${o.date} ${o.time} ${o.tz} (${new Date(o.t0).toISOString()}) · git ${sh('git rev-parse --short HEAD') ?? '?'}`)
  console.log(`판: ${plan.map((s, i) => `${i + 1}:${s.id}/${L.theme.themeOf(s.id)}`).join(' ')}`)
  console.log(`${note.swapped.length || !note.inRange ? '' : '⚠ '}${note.text}`)
  for (const [i, st] of plan.entries()) {
    const { success: s, fail: f } = lines[i]
    console.log(`  ${i + 1}단계 ${st.id}: 성공 선 ${s.outcome}·별 ${s.acorns}·트레이스 ${s.traceLen} | 실패 선(${f.kind}) ${f.outcome}`)
  }
  console.log(`매니페스트 ${manifest.length}/${expected}장 · 폭 ${o.widths.map((w) => `${w}(dpr${VIEWPORTS[w]?.dpr})`).join('·')}`)
  if (problems.length) {
    for (const p of problems) console.error(`✗ ${p}`)
    process.exit(1)
  }
  const meta = {
    card: '#472',
    date: o.date,
    time: o.time,
    tz: o.tz,
    clockUtc: new Date(o.t0).toISOString(),
    gitSha: sh('git rev-parse HEAD'),
    base: o.base,
    url: o.base ? `${o.base}${ROUTE}?ref=qa` : null,
    viewports: o.widths.map((w) => ({ width: w, ...VIEWPORTS[w] })),
    cutover: { start: L.plan.CUTOVER_START, end: L.plan.CUTOVER_END, swaps: L.plan.CUTOVER_SWAPS.map((s) => ({ slot: s.slot + 1, id: s.stage.id })), ...note },
    plan: plan.map((s, i) => ({ slot: i + 1, id: s.id, theme: L.theme.themeOf(s.id), name: L.theme.stageName(i, s.id) })),
    lines: plan.map((s, i) => ({ slot: i + 1, success: { outcome: lines[i].success.outcome, stars: lines[i].success.acorns }, fail: { kind: lines[i].fail.kind, outcome: lines[i].fail.outcome } })),
  }
  if (o.dryRun) {
    const ok = manifest.length === expected && new Set(manifest.map((e) => e.file)).size === manifest.length
    console.log(`dry-run ${ok ? '✓' : '✗'} ${manifest.length}/${expected} (브라우저 안 엶)`)
    for (const e of manifest) console.log(`  ${e.file}`)
    process.exit(ok ? 0 : 1)
  }
  if (!o.base) {
    console.error('--base URL이 필요하다(또는 --dry-run)')
    process.exit(1)
  }
  mkdirSync(o.out, { recursive: true })
  const { results, checks, pageErrors } = await capture(L, o, manifest, lines, plan)
  const sizeOk = (r) => r.size && r.size.width === r.width * r.dpr && r.size.height === VIEWPORTS[r.width].height * r.dpr
  const cropOk = (r) => !r.crop45 || (r.crop45Size?.width === CROP_45.width * r.dpr && r.crop45Size?.height === CROP_45.height * r.dpr)
  const bad = [
    ...results.filter((r) => !sizeOk(r) || !cropOk(r)).map((r) => `크기 ${r.file} ${r.size?.width}×${r.size?.height}`),
    ...checks.filter((c) => !c.ok).map((c) => `${c.slot}단계 ${c.width} ${c.check}: ${JSON.stringify(c.got ?? null)}`),
    ...pageErrors.map((e) => `pageerror ${e.slot}단계 ${e.width}: ${e.error}`),
  ]
  if (results.length !== expected) bad.push(`파일 ${results.length}/${expected}`)
  const summary = { files: results.length, expected, pageErrors: pageErrors.length, failedChecks: checks.filter((c) => !c.ok).length, ok: bad.length === 0 }
  writeFileSync(join(o.out, 'manifest.json'), JSON.stringify({ meta, summary, entries: results, checks, pageErrors }, null, 2) + '\n')
  console.log(`${summary.ok ? '✓' : '✗'} ${results.length}/${expected}장 · pageerror ${pageErrors.length} · 검사 실패 ${summary.failedChecks} → ${join(o.out, 'manifest.json')}`)
  if (!note.swapped.length && note.inRange) console.log(`⚠ ${note.text}`)
  for (const b of bad) console.error(`✗ ${b}`)
  process.exit(summary.ok ? 0 : 1)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main()
