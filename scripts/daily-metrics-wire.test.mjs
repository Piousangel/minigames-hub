// #582 미점검 순위 절을 daily-metrics.mjs에 연결(#591 크롤 절과 같은 방식 — metrics.yml 변경 0) 오답 검사.
// 오답 검사: 연결을 지우면 '순위 절이 마지막에 나온다'가 빨강 · 순위 쿼리가 500·네트워크 실패여도 앞 절들이 글자 그대로
// · 실패는 절 머리 + '측정 없음(코드)' 1줄 · 토큰 값 0.
// daily-metrics.mjs는 import하는 순간 실행되는 스크립트라 자식 프로세스로 돌리고, --import 미리 읽기로 전역 fetch·Date.now를 가짜로 바꾼다.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { unscoredRankSection } from './metrics-unscored-rank.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SCRIPT = path.join(HERE, 'daily-metrics.mjs')
const TOKEN = 'tok-SECRET-should-never-print'
const NOW = Date.UTC(2026, 11, 12, 0, 30)
const HEAD = '## 미점검 게임 14일 사람 수 순위 (#582, D-1210-01 ①)'

// 순위 쿼리(14일 창)는 FAKE_RANK에 따라 성공·500·네트워크 실패·형식 오류. 나머지(D1·AE 7/8/2일·존·크롤)는 늘 같은 가짜 응답.
const PRELOAD = `
const mode = process.env.FAKE_RANK
const NOW = Number(process.env.FAKE_NOW)
Date.now = () => NOW
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const ROW = { n: 3, k: 'minesweeper', day: '2026-12-11', visitors: 5, slug: 'minesweeper', text: 'hi', created_at: NOW - 3600000 }
const VIEW = [
  ...['v1', 'v2', 'v3', 'v4'].map((vid) => ({ slug: 'connect-four', vid, n: 1 })),
  { slug: 'nonogram', vid: 'v5', n: 2 },
]
// #642 외부 사람: 표식 vid(90일) v-int · 15일 시간×vid×이벤트 행(사람 2 + 표식 1 + 1이벤트 1). FAKE_EXT=500이면 15일 조회 실패.
const EXT = [
  { hour: '2026-12-11 20:00:00', vid: 'v-h1', event: 'pageview', n: 1, dwell: 0 },
  { hour: '2026-12-11 20:00:00', vid: 'v-h1', event: 'win', n: 1, dwell: 0 },
  { hour: '2026-12-11 22:00:00', vid: 'v-h2', event: 'pageview', n: 1, dwell: 0 },
  { hour: '2026-12-11 22:00:00', vid: 'v-h2', event: 'dwell', n: 1, dwell: 42 },
  { hour: '2026-12-11 21:00:00', vid: 'v-int', event: 'pageview', n: 1, dwell: 0 },
  { hour: '2026-12-11 21:00:00', vid: 'v-int', event: 'win', n: 3, dwell: 0 },
  { hour: '2026-12-11 23:00:00', vid: 'v-one', event: 'pageview', n: 1, dwell: 0 },
]
// 카드 248 FAKE_REFS=1: 방문 분해 refs 조회(blob3 NOT LIKE …)에 고정 referrer+slug 행 + 그 vid의 외부 사람 행. FAKE_REFS=500이면 refs 조회만 실패.
const REFS = [
  ...[1, 2, 3, 4].map((i) => ({ ref: 'https://bing.com/', slug: i <= 2 ? '2048' : 'solitaire', vid: 'v-bing-' + i, n: 1 })),
  { ref: 'https://www.bing.com/search?q=secret-query', slug: '2048', vid: 'v-www-1', n: 2 },
  { ref: 'https://chatgpt.com/', slug: 'home', vid: 'v-ai-1', n: 1 },
  { ref: 'https://l.threads.com/?u=x', slug: 'fence-garden', vid: 'v-soc-1', n: 1 },
]
const H = '2026-12-11 19:00:00'
const H_PREV = '2026-12-10 10:00:00'
const EXT_REFS = [
  ...[1, 2, 3].map((i) => ({ hour: H, vid: 'v-bing-' + i, event: 'pageview', n: 1, dwell: 0 })),
  { hour: H, vid: 'v-bing-4', event: 'pageview', n: 1, dwell: 0 },
  { hour: H, vid: 'v-bing-4', event: 'dwell', n: 1, dwell: 4 },
  { hour: H_PREV, vid: 'v-www-1', event: 'pageview', n: 1, dwell: 0 },
  { hour: H, vid: 'v-www-1', event: 'pageview', n: 1, dwell: 0 },
  { hour: H, vid: 'v-www-1', event: 'win', n: 1, dwell: 0 },
  { hour: H, vid: 'v-www-1', event: 'dwell', n: 1, dwell: 50 },
  { hour: H, vid: 'v-ai-1', event: 'pageview', n: 1, dwell: 0 },
  { hour: H, vid: 'v-ai-1', event: 'view', n: 1, dwell: 0 },
  { hour: H, vid: 'v-ai-1', event: 'dwell', n: 1, dwell: 30 },
  { hour: H, vid: 'v-soc-1', event: 'pageview', n: 1, dwell: 0 },
  { hour: H, vid: 'v-soc-1', event: 'dwell', n: 1, dwell: 5 },
]
const SLIME_S4S5 = [
  { event: 'unlock_s5', vid: 'v-sl-1', n: 1 },
  { event: 'unlock_s5', vid: 'v-sl-2', n: 1 },
  { event: 'unlock_s5', vid: 'v-sl-3', n: 1 },
  { event: 'unlock_s5', vid: 'v-sl-4', n: 1 },
  { event: 'unlock_s5', vid: 'v-int', n: 1 },
]
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  const body = typeof init.body === 'string' ? init.body : ''
  if (u.includes('/d1/database/')) return json({ success: true, result: [{ results: [ROW] }] })
  if (u.includes('/analytics_engine/sql') && body.includes("INTERVAL '90' DAY")) return json({ data: [{ vid: 'v-int', n: 4 }] })
  if (u.includes('/analytics_engine/sql') && body.includes("INTERVAL '15' DAY")) {
    if (process.env.FAKE_EXT === '500') return new Response('internal error ${TOKEN}', { status: 500 })
    return json({ data: body.includes('MAX(double1)') ? (process.env.FAKE_REFS ? [...EXT, ...EXT_REFS] : EXT) : [] })
  }
  if (u.includes('/analytics_engine/sql') && body.includes('blob3 NOT LIKE') && process.env.FAKE_REFS) {
    if (process.env.FAKE_REFS === '500') return new Response('internal error', { status: 500 })
    if (!body.includes('index1 AS slug')) return new Response('missing slug', { status: 400 })
    return json({ data: REFS })
  }
  if (u.includes('/analytics_engine/sql') && body.includes("index1 IN (") && process.env.FAKE_SLIME_FUNNEL) {
    const n = Number(process.env.FAKE_SLIME_FUNNEL)
    const rows = [
      { minute: '2026-12-13 23:00:00', slug: 'slime-slide', event: 'sl_daily_start', vid: 'v-sl-pre', n: 1 },
      { minute: '2026-12-16 01:00:00', slug: 'slime-slide', event: 'sl_daily_start', vid: 'anon', n: 2 },
      { minute: '2026-12-16 01:00:00', slug: 'slime-slide', event: 'sl_daily_start', vid: 'v-int', n: 1 },
    ]
    for (let i = 1; i <= n; i++) {
      const v = 'v-slf-' + i
      rows.push({ minute: '2026-12-16 02:00:00', slug: 'slime-slide', event: 'sl_daily_start', vid: v, n: 1 })
      if (i <= Math.floor(n * 0.6)) rows.push({ minute: '2026-12-16 02:02:00', slug: 'slime-slide', event: 'sl_win_s4', vid: v, n: 1 })
      else rows.push({ minute: '2026-12-16 02:02:00', slug: 'slime-slide', event: 'sl_f_spiked_s4', vid: v, n: 1 })
      if (i <= Math.floor(n * 0.4)) rows.push({ minute: '2026-12-16 02:04:00', slug: 'slime-slide', event: 'sl_win_s5', vid: v, n: 1 })
      else if (i <= Math.floor(n * 0.6)) rows.push({ minute: '2026-12-16 02:04:00', slug: 'slime-slide', event: 'sl_f_fell_s5', vid: v, n: 1 })
      if (i <= Math.floor(n * 0.3)) rows.push({ minute: '2026-12-16 02:05:00', slug: 'slime-slide', event: 'sl_daily_complete', vid: v, n: 1 })
      if (i <= Math.max(1, Math.floor(n * 0.2))) rows.push({ minute: '2026-12-17 02:00:00', slug: 'slime-slide', event: 'sl_return_d1', vid: v, n: 1 })
    }
    return json({ data: rows })
  }
  if (u.includes('/analytics_engine/sql') && body.includes("index1 = 'slime-slide'") && process.env.FAKE_SLIME) {
    if (process.env.FAKE_SLIME === '500') return new Response('internal error ${TOKEN}', { status: 500 })
    return json({ data: SLIME_S4S5 })
  }
  if (u.includes('/analytics_engine/sql')) {
    if (body.includes("INTERVAL '14' DAY")) {
      if (mode === 'throw') throw new TypeError('fetch failed')
      if (mode === '500') return new Response('internal error ${TOKEN}', { status: 500 })
      if (mode === 'badjson') return new Response('not json', { status: 200 })
      return json({ data: body.includes("blob1 = 'view'") ? VIEW : [] })
    }
    const maxSi = Number(process.env.FAKE_SI || 1)
    return json({ data: [{ event: 'view', slug: 'minesweeper', ref: 'x', tag: 't', n: 2, max_si: maxSi }] })
  }
  if (u.includes('/zones?name=')) return json({ success: true, errors: [], result: [{ id: 'zone-x' }] })
  if (u.endsWith('/graphql'))
    return json({
      data: { viewer: { zones: [{
        httpRequests1dGroups: [{ dimensions: { date: '2026-12-11' }, sum: { requests: 10, pageViews: 7 }, uniq: { uniques: 4 } }],
        settings: { httpRequestsAdaptiveGroups: { enabled: false } },
      }] } },
    })
  throw new Error('예상 밖 fetch ' + u)
}
`

let dir
let preloadUrl
const tmpScripts = []

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'dm-wire-'))
  const p = path.join(dir, 'preload.mjs')
  writeFileSync(p, PRELOAD)
  preloadUrl = pathToFileURL(p).href
})

afterAll(() => {
  for (const f of tmpScripts) rmSync(f, { force: true })
  if (dir) rmSync(dir, { recursive: true, force: true })
})

function run(mode, script = SCRIPT, extra = {}) {
  const r = spawnSync(process.execPath, ['--import', preloadUrl, script], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH, CF_ACCOUNT_ID: 'acct-x', CF_API_TOKEN: TOKEN, FAKE_RANK: mode, FAKE_NOW: String(NOW), ...extra },
    timeout: 30_000,
  })
  return { status: r.status, out: r.stdout, err: r.stderr }
}

/** 순위 절 머리 앞까지(= 기존 절들) / 머리부터. 머리가 없으면 rank = null. */
function split(out) {
  const i = out.indexOf(`\n${HEAD}`)
  return i < 0 ? { before: out, rank: null } : { before: out.slice(0, i), rank: out.slice(i) }
}

/** 연결 2곳(import 줄·맨 끝 호출 블록)을 지운 daily-metrics.mjs — 연결 전 출력의 기준선. scripts/ 안에 둬야 상대 import가 맞다. */
function writeUnwired() {
  const src = readFileSync(SCRIPT, 'utf8')
  const importLine = /^import \{[^}]*unscoredRankSection[^}]*\} from '\.\/metrics-unscored-rank\.mjs'\n/m
  const callAt = src.indexOf('\n// 미점검 게임 14일 사람 수 순위 — #582')
  expect(src).toMatch(importLine)
  expect(callAt).toBeGreaterThan(0)
  const unwired = src.slice(0, callAt).replace(importLine, '') + '\n'
  expect(unwired).not.toContain('unscoredRank')
  const f = path.join(HERE, `.daily-metrics-unwired-${process.pid}.tmp.mjs`)
  writeFileSync(f, unwired)
  tmpScripts.push(f)
  return f
}

describe('daily-metrics.mjs 연결(자식 프로세스, 가짜 fetch)', () => {
  it('순위 절이 크롤·유입 절 다음, 마지막 절로 나온다(가짜 view 행 → 1위 connect-four 4명)', () => {
    const { status, out, err } = run('ok')
    expect(status).toBe(0)
    expect(err).toBe('')
    const { before, rank } = split(out)
    expect(rank).not.toBeNull()
    // 기존 절 순서(문서화한 순서 그대로) 뒤에 순위 절.
    const marks = ['# Quick MiniGames 지표', '방문자(UTC', '## 사용자 댓글', 'AE 이벤트 (7일)', '## 방문 분해 (AE, #390)', '존 트래픽 quickminigames.site', '크롤·유입(존, 7일, #574)']
    const at = marks.map((m) => before.indexOf(m))
    expect(at.every((i) => i >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(rank).toContain('| 1 | connect-four | 4 | 4 |')
    expect(rank).toContain('| 2 | nonogram | 1 | 2 |')
    expect(rank).toContain('판정: 1위 connect-four — 1위 connect-four 4명 · 2위 nonogram 1명, 차이 3 > 2')
    expect(rank).not.toContain('크롤·유입') // 크롤 절과 섞이지 않음
    expect(out).not.toContain(TOKEN)
  })

  it('#550 꽃담 첫 주 절: 감시 퍼널 다음·존 트래픽 앞, T 미기입이면 머리 + 측정 없음 1줄(새 AE 조회 0)', () => {
    const { status, out } = run('ok')
    expect(status).toBe(0)
    const head = '## 꽃담 첫 주 측정표·E3 (#550'
    const at = out.indexOf(head)
    expect(at).toBeGreaterThan(out.indexOf('### 감시 게임 vid 퍼널'))
    expect(at).toBeLessThan(out.indexOf('존 트래픽 quickminigames.site'))
    const sec = out.slice(at, out.indexOf('존 트래픽 quickminigames.site')).trim().split('\n').filter(Boolean)
    expect(sec).toHaveLength(2)
    expect(sec[1]).toMatch(/^측정 없음\(계측 미배포 — T 미기입/)
  })

  it('기존 출력 불변: 연결을 지운 스크립트의 출력 + 순위 절 = 연결한 스크립트의 출력', () => {
    const unwired = writeUnwired()
    const base = run('ok', unwired)
    // 임시 파일은 scripts/ 안에 있어 같은 폴더를 읽는 live-capture-guard 테스트와 겹칠 수 있다 — 쓰자마자 지운다(afterAll은 예비)
    rmSync(unwired, { force: true })
    expect(base.status).toBe(0)
    expect(base.out).not.toContain(HEAD)
    const wired = run('ok')
    const { before, rank } = split(wired.out)
    expect(rank).not.toBeNull()
    expect(before).toBe(base.out)
    expect(wired.out).toBe(base.out + rank)
  })

  for (const [mode, code] of [
    ['500', 'AE 500'],
    ['throw', 'AE 네트워크'],
    ['badjson', 'AE 응답 형식'],
  ]) {
    it(`순위 쿼리 실패(${mode}) → 앞 절 글자 그대로, 순위 절은 '측정 없음(${code})' 1줄, exit 0, 토큰 0`, () => {
      const ok = run('ok')
      const bad = run(mode)
      expect(bad.status).toBe(0)
      const a = split(ok.out)
      const b = split(bad.out)
      expect(b.before).toBe(a.before)
      expect(b.rank.trim().split('\n').filter(Boolean)).toEqual([HEAD, `측정 없음(${code})`])
      expect(bad.out).not.toContain(TOKEN)
    })
  }
})

// #642 오답 검사: 외부 사람 줄이 맨 위 표 첫 줄에 있고 표식 vid(v-int)·1이벤트 vid(v-one)는 빠진다(2명). 조회가 실패해도 D1 줄·뒤 절은 그대로.
describe('daily-metrics.mjs 외부 사람·GSC 줄(#642)', () => {
  const TABLE = '| 지표 | 24h | 7일 |\n|---|---:|---:|\n'
  it('맨 위 표 첫 줄 = 외부 사람 2·2, 아래 주간·일별·GSC 줄, 방문 분해도 같은 표식 vid 1명을 뺀다, vid 원값·토큰 0', () => {
    const { status, out, err } = run('ok')
    expect(status).toBe(0)
    expect(err).toBe('')
    expect(out).toContain(`${TABLE}| 외부 사람(#642) | 2 | 2 |\n| 점수 등록 | 3 | 3 |`)
    expect(out).toContain('주간 외부 사람(최근 7일 distinct, #642): 2명 · 직전 7일 0명 · 그중 2일 이상 온 사람 0명(재방문 보조, #236)')
    expect(out).toContain('12-11=2 · 오늘 12-12(진행 중)=0')
    expect(out).toContain('GSC 색인·노출(오너 입력, 주 1회): 오너 입력 없음 — docs/daily/seo/gsc.md에 한 줄')
    expect(out).toContain('- 7일 걸러진 vid: 전체 4명 → 표식(내부·qa·봇·게시 전 태그) −1 · 1이벤트뿐 −1 · 수동만(상호작용·dwell 문턱 없음) −0 → 외부 2명')
    expect(out.indexOf('GSC 색인·노출')).toBeLessThan(out.indexOf('방문자(UTC'))
    expect(out).toContain("- 내부 점검 제외: blob7='internal' 행 전부 + 90일 안 내부 표식·tag=qa·봇 UA vid 1명(그 vid의 모든 이벤트, #642)")
    expect(out).not.toMatch(/v-(h1|h2|int|one)/)
    expect(out).not.toContain(TOKEN)
  })

  it('15일 조회 실패 → 외부 사람 줄은 실패, D1 줄·방문자 절은 그대로, exit 0, 토큰 0', () => {
    const ok = run('ok')
    const bad = run('ok', SCRIPT, { FAKE_EXT: '500' })
    expect(bad.status).toBe(0)
    expect(bad.out).toMatch(/\| 외부 사람\(#642\) \| 실패 \| AE 500/)
    expect(bad.out).toContain('주간 외부 사람(#642): 측정 없음(AE 500')
    expect(bad.out).toContain('| 점수 등록 | 3 | 3 |')
    // #248 블록(유입 출처 ~ 게임×결과 앞)만 15일 행을 다시 써서(직접·첫 화면 이탈) 달라진다 — 그 블록은 따로 '측정 없음'을 확인하고,
    // 나머지 방문자 절 이하는 글자 그대로여야 한다.
    const cut = (o) => {
      const a = o.indexOf('\n유입 출처(7일)')
      const b = o.indexOf('\n\n### 게임×결과 이벤트')
      expect(a).toBeGreaterThan(0)
      expect(b).toBeGreaterThan(a)
      return { rest: o.slice(0, a) + o.slice(b), block: o.slice(a + 1, b) }
    }
    const after = (o) => o.slice(o.indexOf('방문자(UTC'))
    expect(cut(after(bad.out)).rest).toBe(cut(after(ok.out)).rest)
    const block = cut(bad.out).block.split('\n')
    expect(block[0]).toBe('유입 출처(7일): 검색 0 · AI 0 · 소셜 0 · 직접 측정 없음 · 기타 0')
    expect(block).toContain('첫 화면 이탈: 측정 없음(외부 사람 행 없음)')
    expect(block.at(-1)).toMatch(/^Bing 판정\(D-1210-02 ⑤ 사전 등록 — .*\): 측정 없음\(외부 사람 행 없음\)$/)
    expect(bad.out).not.toContain(TOKEN)
  })
})

describe('unscoredRankSection(가짜 fetch) — throw 0, 실패는 1줄', () => {
  const LEDGER = `| slug | 상태 |\n|---|---|\n| connect-four | 미점검 |\n| nonogram | 미점검 |\n| minesweeper | 21 |\n`
  const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
  const fake = (handler) => {
    const calls = []
    const fn = async (url, init) => {
      calls.push({ url, sql: init?.body ?? '', auth: init?.headers?.authorization })
      return handler(init?.body ?? '')
    }
    fn.calls = calls
    return fn
  }
  const base = { accountId: 'acct-x', token: TOKEN, now: NOW, ledgerText: LEDGER, postedText: '[]' }

  it('성공: 절 머리·판정·순위표, 쿼리는 14일 창·대상 slug만, 토큰은 헤더에만', async () => {
    const f = fake((sql) => res(200, { data: sql.includes("blob1 = 'view'") ? [{ slug: 'nonogram', vid: 'a', n: 1 }] : [] }))
    const out = await unscoredRankSection({ ...base, fetchImpl: f })
    expect(out).toContain(HEAD)
    expect(out).toContain('| 1 | nonogram | 1 | 1 |')
    expect(out).toContain('| 2 | connect-four | 0 | 0 |')
    expect(out).not.toContain('minesweeper')
    expect(out).not.toContain(TOKEN)
    expect(f.calls).toHaveLength(3)
    expect(f.calls.every((c) => c.sql.includes("INTERVAL '14' DAY"))).toBe(true)
    expect(f.calls[2].sql).toContain("index1 IN ('connect-four', 'nonogram')")
    expect(f.calls.every((c) => c.auth === `Bearer ${TOKEN}` && c.url.includes('/accounts/acct-x/analytics_engine/sql'))).toBe(true)
  })

  it('자격 증명 없음 → 쿼리 0, 1줄', async () => {
    const f = fake(() => res(200, { data: [] }))
    const out = await unscoredRankSection({ ...base, token: '', fetchImpl: f })
    expect(out.trim().split('\n').filter(Boolean)).toEqual([HEAD, '측정 없음(CF_ACCOUNT_ID·CF_API_TOKEN 없음)'])
    expect(f.calls).toHaveLength(0)
  })

  it('403 → 측정 없음(AE 403), 응답 본문·토큰 미출력', async () => {
    const out = await unscoredRankSection({ ...base, fetchImpl: fake(() => res(403, { errors: [{ message: `bad ${TOKEN}` }] })) })
    expect(out.trim().split('\n').filter(Boolean)).toEqual([HEAD, '측정 없음(AE 403)'])
  })

  it('예상 밖 예외(posted.json 깨짐)도 throw 대신 1줄', async () => {
    const out = await unscoredRankSection({ ...base, postedText: '{깨짐', fetchImpl: fake(() => res(200, { data: [] })) })
    expect(out.trim().split('\n').filter(Boolean)).toEqual([HEAD, '측정 없음(SyntaxError)'])
  })
})

// #248 오답 검사: 유입 출처 줄이 외부 referrer 호스트 줄 바로 뒤에 나오고 AI 0이어도 찍힌다 · bing.com·www.bing.com 분리 · dwell 없음/<10초 분리
// · refs 조회가 실패해도 '측정 없음(코드)' 1줄이고 뒤 절(게임×결과)은 그대로 · vid·경로 원값·토큰 0. 수집 쿼리는 그대로(새 조회 0).
describe('daily-metrics.mjs 유입 출처·첫 화면 이탈·Bing 판정(#248)', () => {
  const REFS_LINE = '외부 referrer 호스트 상위(진입 이벤트, 자기 호스트 제외, 7일, 사람/이벤트): '
  const lineAfter = (out, head) => {
    const lines = out.split('\n')
    const i = lines.findIndex((l) => l.startsWith(head))
    return i < 0 ? null : lines[i + 1]
  }

  it('기본 가짜 응답(외부 referrer 사람 0) → AI 0이어도 유입 출처 줄이 refs 줄 바로 뒤, 직접 = 외부 사람 행의 진입 vid 3명', () => {
    const { status, out, err } = run('ok')
    expect(status).toBe(0)
    expect(err).toBe('')
    expect(lineAfter(out, REFS_LINE)).toBe('유입 출처(7일): 검색 0 · AI 0 · 소셜 0 · 직접 3 · 기타 0')
    expect(out).toContain('AI 내역(7일, 사람/이벤트): 없음')
    expect(out).toContain('| AI 합 | 0 | 0 | 0 | 0 | 0/0 |')
    expect(out).toContain('bing.com 진입 vid 0명 — 판정 없음')
    expect(out).not.toContain(TOKEN)
  })

  it('고정 referrer 행 → 새 줄·이탈 표·Bing 판정, 게임×결과 절 앞, vid·검색어·토큰 0', () => {
    const { status, out, err } = run('ok', SCRIPT, { FAKE_REFS: '1' })
    expect(status).toBe(0)
    expect(err).toBe('')
    expect(lineAfter(out, REFS_LINE)).toBe('유입 출처(7일): 검색 5 · AI 1 · 소셜 1 · 직접 3 · 기타 0')
    expect(out).toContain(`${REFS_LINE}bing.com=4명/4 · www.bing.com=1명/2 · chatgpt.com=1명/1 · l.threads.com=1명/1`)
    expect(out).toContain('검색 내역(7일, 사람/이벤트): bing.com=4명/4 · www.bing.com=1명/2')
    expect(out).toContain('AI 내역(7일, 사람/이벤트): chatgpt.com=1명/1')
    expect(out).toContain('외부 referrer 호스트 × 착지 slug(7일, 사람/이벤트): bing.com→2048=2명/2 · bing.com→solitaire=2명/2 · www.bing.com→2048=1명/2 · chatgpt.com→home=1명/1 · l.threads.com→fence-garden=1명/1')
    expect(out).toContain('| 검색 · bing.com | 4 | 0 | 3 | 1 | 4/4 (100%, 표본 부족) | 0/4 (0%, 표본 부족) |')
    expect(out).toContain('| 검색 · www.bing.com | 1 | 0 | 0 | 0 | 0/1 (0%, 표본 부족) | 1/1 (100%, 표본 부족) |')
    expect(out).toContain('| 소셜 합 | 1 | 0 | 0 | 1 | 1/1 (100%, 표본 부족) | 0/1 (0%, 표본 부족) |')
    expect(out).toContain('AE 표본 배수 MAX(_sample_interval, 7일): 1 (비표본 — n 1~2명 판정 표본 왜곡 없음)')
    expect(out).toContain('): 3/4 (75%, 표본 부족) → 봇성: Bing 사람 기준선은 www.bing.com만(1명) · 검색 사람 기준 1명(bing.com으로만 온 vid 뺌) · 엄격 셈(view까지 0) 3/4')
    expect(out.indexOf('### 첫 화면 이탈')).toBeLessThan(out.indexOf('### 게임×결과 이벤트'))
    expect(out.indexOf('### 첫 화면 이탈')).toBeGreaterThan(out.indexOf(REFS_LINE))
    expect(out).not.toMatch(/v-(bing|www|ai|soc)-/)
    expect(out).not.toContain('secret-query')
    expect(out).not.toContain(TOKEN)
  })

  it("refs 조회 실패 → 호스트 줄은 기존 실패 줄, 유입 출처는 '측정 없음(AE 500)' 1줄, 게임×결과 절은 그대로, exit 0", () => {
    const ok = run('ok')
    const bad = run('ok', SCRIPT, { FAKE_REFS: '500' })
    expect(bad.status).toBe(0)
    expect(lineAfter(bad.out, '외부 referrer 호스트: 실패')).toBe('유입 출처(7일): 측정 없음(AE 500)')
    expect(bad.out).not.toContain('### 첫 화면 이탈')
    const tail = (o) => o.slice(o.indexOf('### 게임×결과 이벤트'))
    expect(tail(bad.out)).toBe(tail(ok.out))
    expect(bad.out).not.toContain(TOKEN)
  })

  it('카드 248 회의 29: MAX(_sample_interval) 표본 개입 표기 · 말랑 s4·s5 사람 vid 대조(표식 vid 제외 · 실패 시 측정 없음 1줄)', () => {
    const res = run('ok', SCRIPT, { FAKE_SI: '4', FAKE_SLIME: '1' })
    expect(res.status).toBe(0)
    expect(res.out).toContain('AE 표본 배수 MAX(_sample_interval, 7일): 4 (표본 개입 — n 1~2명 판정 표본 왜곡 주의)')
    // v-int는 표식 vid라 제외되고 4명만 남는다
    expect(res.out).toContain('말랑 s4·s5 사람 대조(7일, distinct vid): sl_win_s4 0명/0 · unlock_s5 4명/4 · sl_win_s5 0명/0 · unlock_s5만(sl_win_s4 없음) 4명 (4/4 (100%, 표본 부족))')
    expect(res.out).not.toMatch(/v-sl-/)

    const bad = run('ok', SCRIPT, { FAKE_SLIME: '500' })
    expect(bad.status).toBe(0)
    expect(bad.out).toContain('말랑 s4·s5 사람 대조(7일, distinct vid): 측정 없음(AE 500)')
    expect(bad.out).toContain('## 꽃담 첫 주 측정표·E3 (#550')
    expect(bad.out).not.toContain(TOKEN)
  })

  it('카드 598: slime-slide 감시 퍼널·7일 요약(n<30 표본 부족 / n>=30 생략)·주의사항 3건·표식/anon 제외·vid 원값 0', () => {
    const now18 = String(Date.UTC(2026, 11, 18, 12, 0))
    const small = run('ok', SCRIPT, { FAKE_NOW: now18, FAKE_SLIME_FUNNEL: '5' })
    expect(small.status).toBe(0)
    expect(small.out).toContain('**slime-slide** — 공개 2026-12-14 00:00 UTC, 공개 전 제외 1명/1')
    expect(small.out).toContain('말랑 사람 수 퍼널(7일, distinct vid, 12-14 교체 판 포함 · 판정 미사용): sl_daily_start 5명 → 4단계 승 3/5 (60%, 표본 부족) · 패 2/5 (40%, 표본 부족) → 5단계 승 2/5 (40%, 표본 부족) · 패 1/5 (20%, 표본 부족) → sl_daily_complete 1/5 (20%, 표본 부족) → sl_return_d1 1/5 (20%, 표본 부족)')
    expect(small.out).toContain("주의(판정 미사용·12-29 판독 첨부): 한 번 로드에 view 2건(RecordPlay.tsx:41 · GameSlimeSlide.tsx:128) · sl_view 단계마다 재발사 · '유입 경로 상위'는 blob3 referrer(착지 아님)")
    expect(small.out).not.toMatch(/v-slf-|v-sl-pre|v-int/)
    expect(small.out).not.toContain(TOKEN)

    const large = run('ok', SCRIPT, { FAKE_NOW: now18, FAKE_SLIME_FUNNEL: '30' })
    expect(large.status).toBe(0)
    expect(large.out).toContain('말랑 사람 수 퍼널(7일, distinct vid, 12-14 교체 판 포함 · 판정 미사용): sl_daily_start 30명 → 4단계 승 18/30 (60%) · 패 12/30 (40%) → 5단계 승 12/30 (40%) · 패 6/30 (20%) → sl_daily_complete 9/30 (30%) → sl_return_d1 6/30 (20%)')
    expect(large.out).not.toMatch(/v-slf-|v-sl-pre|v-int/)
  })
})
