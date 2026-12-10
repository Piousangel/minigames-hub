/**
 * 꽃담 첫 주 측정표 + E3 판정(#550, D-1209-05 ③④·D-1210-06). daily-metrics.mjs가 이미 받은 행으로만 센다 — 새 AE 조회 0.
 *   - fgRows: 감시 퍼널 조회 행(minute, slug, event, vid, n — 분 단위). fence-garden 행은 #467(WATCH_SLUGS 항목)이 들어와야 생긴다.
 *   - tagRows: 게시 태그 조인 조회 행(minute, tag, vid, n — 8일).
 *   두 행 모두 내부 점검(blob7='internal'·tag=qa vid)과 게시 전 태그 vid를 뺀 뒤 넘긴다(#391·#410).
 *
 * T = #464(fg_daily_*)를 포함한 main deploy 성공 시각. 출처는 WATCH_SLUGS fence-garden `publicAt` 하나(#467) — 비어 있으면 미배포.
 *   A ≤ 12-11 07:07 KST: 지금 날짜 그대로. B ≥ 12-14 13:07 KST: Day1(T 다음 UTC일) 기준 이동. 사이는 결정 밖, 12-16 23:59 KST 뒤는
 *   자동 이동 중지(D-1210-06 ①~③). 문턱·n·창 길이는 바꾸지 않는다.
 *
 * 개인정보: vid 원값은 메모리에서만 쓰고 출력에는 개수만 남긴다.
 */
import { postTimes, rateCell, toMs } from './metrics-breakdown.mjs'

export const FG_SLUG = 'fence-garden'
export const FG_HEAD = '## 꽃담 첫 주 측정표·E3 (#550, D-1209-05 ③④·D-1210-06, distinct vid)'
/** E3 채널 태그(#474 게시 URL `?daily=1&ref=<태그>`). */
export const E3_TAGS = ['threads-fence', 'bluesky-fence']

const H = 3_600_000
const DAY = 24 * H
/** E3 창 = 게시 시각 → +72h (D-1209-03 ④). */
export const E3_WINDOW_MS = 72 * H
/** 경보① 창 = T → +48h (D-1209-05 ③). */
export const ALARM1_MS = 48 * H
/** E3 사람 수 표본 기준(n<30 → '표본 부족', 방향만). */
export const E3_MIN_N = 30
/** daily-metrics.mjs 게시 태그·퍼널 조회 창(8일). 창 시작이 이보다 오래되면 행이 잘려 있다. */
export const LOOKBACK_MS = 8 * DAY

/** D-1210-06 ①: A ≤ 12-11 07:07 KST, B ≥ 12-14 13:07 KST, ③ 자동 이동 상한 12-16 23:59 KST. */
export const T_A_MAX = Date.parse('2026-12-10T22:07:00Z')
export const T_B_MIN = Date.parse('2026-12-14T04:07:00Z')
export const T_AUTO_MAX = Date.parse('2026-12-16T14:59:59Z')

const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10)
const addDays = (d, k) => utcDay(Date.parse(`${d}T00:00:00Z`) + k * DAY)
const hm = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ')
const tMs = (T) => (T == null || T === '' ? null : toMs(T))

/**
 * T → 날짜 묶음. null이면 null.
 * - A: D-1202-24 판정 12-17·12-24 · #594 창 12-11~28·판독 12-29 · E3 스냅숏 12-17·판정 12-20(지금 날짜 그대로).
 * - B: Day1+7·+14 · #594 [Day1, Day1+17]·판독 Day1+18 · E3는 게시 시각 ≥ T 채널만 재등록(e3 = null).
 * - D1 유효일 = Day1+1(Day1의 fg_return_d1은 배포 전 `:daily` 기록 때문에 부푼다, events.ts:79-86).
 */
export function fgSchedule(T) {
  const t = tMs(T)
  if (t == null || Number.isNaN(t)) return null
  const baseDay = utcDay(t)
  const day1 = addDays(baseDay, 1)
  const common = { T: t, baseDay, day1, d1From: addDays(day1, 1), alarmAt: t + ALARM1_MS }
  if (t <= T_A_MAX)
    return {
      ...common,
      case: 'A',
      judge: ['2026-12-17', '2026-12-24'],
      window594: ['2026-12-11', '2026-12-28'],
      read594: '2026-12-29',
      e3: { snapshot: '2026-12-17', judge: '2026-12-20' },
    }
  if (t < T_B_MIN) return { ...common, case: '사이' }
  if (t > T_AUTO_MAX) return { ...common, case: '상한 초과' }
  return {
    ...common,
    case: 'B',
    judge: [addDays(day1, 7), addDays(day1, 14)],
    window594: [day1, addDays(day1, 17)],
    read594: addDays(day1, 18),
    e3: null,
  }
}

/** 꽃담 행 → day → event → Map(vid → 첫 분 ms). T 전 행·다른 slug·빈 vid는 버린다. */
function index(fgRows, t) {
  const days = new Map()
  for (const r of fgRows ?? []) {
    if (r.slug !== FG_SLUG || !r.vid) continue
    const m = toMs(r.minute)
    if (!(m >= t)) continue
    const d = utcDay(m)
    if (!days.has(d)) days.set(d, new Map())
    const evs = days.get(d)
    const ev = String(r.event)
    if (!evs.has(ev)) evs.set(ev, new Map())
    const vids = evs.get(ev)
    const v = String(r.vid)
    if (!vids.has(v) || m < vids.get(v)) vids.set(v, m)
  }
  return days
}

const median = (xs) => {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const k = s.length >> 1
  return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2
}

/**
 * UTC 일별 표(T의 UTC일 ~ asOf의 UTC일, 행 없는 날도 0).
 * - view·start·done·share_copy·share_copy_fail = 그날 distinct vid. done은 fg_daily_done만(꽃담 win은 세트·연습 판도 냄).
 * - d1 = d일 fg_return_d1 vid ÷ d−1일 fg_daily_done vid(D-1202-24, 부분집합 아님). 기준선 날은 전날이 T 전이라 null.
 * - medianMin = 같은 UTC일 첫 start → 첫 done(분), done이 더 이르면 뺀다. doneSameDay = start ∩ done(경보 ③ 비율 분자).
 * - heroNew = 그날 tag=hero-new vid(보조 — 12-10~16 KST 히어로 New 칸 = 꽃담, #557).
 * - 경보 ② start ≥3·done 0 · ③ (start ≥10 ∧ doneSameDay/start <30%) ∨ share_copy_fail > share_copy.
 */
export function fgDays(fgRows, { T, asOf = Date.now(), tagRows = [] } = {}) {
  const t = tMs(T)
  if (t == null || Number.isNaN(t)) return []
  const days = index(fgRows, t)
  const get = (d, ev) => days.get(d)?.get(ev) ?? new Map()
  const hero = new Map()
  for (const r of tagRows ?? []) {
    if (r.tag !== 'hero-new' || !r.vid) continue
    const m = toMs(r.minute)
    if (!(m >= t)) continue
    const d = utcDay(m)
    if (!hero.has(d)) hero.set(d, new Set())
    hero.get(d).add(String(r.vid))
  }
  const baseDay = utcDay(t)
  const today = utcDay(asOf)
  const out = []
  for (let d = baseDay; d <= today; d = addDays(d, 1)) {
    const start = get(d, 'fg_daily_start')
    const done = get(d, 'fg_daily_done')
    const copy = get(d, 'share_copy').size
    const fail = get(d, 'share_copy_fail').size
    const gaps = []
    let doneSameDay = 0
    for (const [v, s] of start) {
      if (!done.has(v)) continue
      doneSameDay++
      if (done.get(v) >= s) gaps.push((done.get(v) - s) / 60_000)
    }
    const alarms = []
    if (start.size >= 3 && done.size === 0) alarms.push('② #334 진단표')
    if ((start.size >= 10 && doneSameDay / start.size < 0.3) || fail > copy) alarms.push('③ fencegarden 핫픽스 검토')
    out.push({
      day: d,
      note: d === baseDay ? '잘린 날·기준선' : d === addDays(baseDay, 1) ? 'D1 부풀림(events.ts:79-86)' : d === today ? '진행 중' : '',
      view: get(d, 'view').size,
      start: start.size,
      done: done.size,
      doneSameDay,
      d1: d === baseDay ? null : { num: get(d, 'fg_return_d1').size, den: get(addDays(d, -1), 'fg_daily_done').size },
      medianMin: median(gaps),
      medianN: gaps.length,
      copy,
      fail,
      heroNew: hero.get(d)?.size ?? 0,
      alarms,
    })
  }
  return out
}

/** 경보①: [T, T+48h) 안 꽃담 view vid ≥1인데 fg_daily_start vid 0 → P0. asOf < T+48h면 '잠정 Nh · …'. */
export function alarmOne(fgRows, { T, asOf = Date.now() } = {}) {
  const t = tMs(T)
  if (t == null || Number.isNaN(t)) return '판정 불가(미배포)'
  const end = t + ALARM1_MS
  const view = new Set()
  const start = new Set()
  for (const r of fgRows ?? []) {
    if (r.slug !== FG_SLUG || !r.vid) continue
    const m = toMs(r.minute)
    if (!(m >= t && m < end)) continue
    if (r.event === 'view') view.add(String(r.vid))
    if (r.event === 'fg_daily_start') start.add(String(r.vid))
  }
  const status =
    start.size >= 1
      ? '정상(start ≥1명)'
      : view.size >= 1
        ? `P0 계측 고장(48h 안 view ${view.size}명·fg_daily_start 0명) — 오너 #474 보류 지원 요청`
        : '판정 불가(view 0명)'
  if (asOf < end) return `잠정 ${Math.floor((asOf - t) / H)}h · ${status.replace(/^P0 /, 'P0 후보 ')}`
  return status
}

/**
 * E3 채널별 판정(D-1209-05 ④·D-1210-06 ②). 창 = [게시 시각, +72h), 분 칸 시작 기준(게시 분 칸은 게시 전 — postTagSplit과 같다).
 * - landed = 창 안 태그 착지 vid · done = 창 안 fg_daily_done vid · ret = 창 안 fg_return_d1 vid(보조, 따로 센 수)
 * - hit = landed ∩ done(주 판정, ≥1명 통과). landed <30이면 '표본 부족(n<30, 방향만)'.
 * - T 없음 → 계측 미배포 · 게시 없음 → 미게시 · 게시 < T → 측정 없음(재등록 대상) · 창 시작이 8일 조회 밖 → 측정 없음
 *   · tagRows = null(게시 태그 조회 실패) → 측정 없음(착지 0명으로 '미달'을 내지 않는다).
 */
export function e3Judge({ tagRows = [], fgRows = [], posted = [], T, asOf = Date.now(), tags = E3_TAGS } = {}) {
  const t = tMs(T)
  const times = postTimes(posted)
  return tags.map((tag) => {
    const at = times.get(tag) ?? null
    const row = { tag, at, landed: 0, done: 0, ret: 0, hit: 0 }
    if (t == null || Number.isNaN(t)) return { ...row, verdict: '측정 없음(계측 미배포)' }
    if (at == null) return { ...row, verdict: '측정 없음(미게시)' }
    if (at < t) return { ...row, verdict: '측정 없음(게시 시각 < T — D-1210-06 ②)' }
    if (at < asOf - LOOKBACK_MS) return { ...row, verdict: '측정 없음(창 시작이 8일 조회 밖)' }
    if (tagRows == null) return { ...row, verdict: '측정 없음(게시 태그 조회 실패)' }
    const end = at + E3_WINDOW_MS
    const inWin = (r) => {
      const m = toMs(r.minute)
      return m >= at && m < end
    }
    const landed = new Set(tagRows.filter((r) => r.tag === tag && r.vid && inWin(r)).map((r) => String(r.vid)))
    const ofEvent = (ev) =>
      new Set(fgRows.filter((r) => r.slug === FG_SLUG && r.event === ev && r.vid && inWin(r)).map((r) => String(r.vid)))
    const done = ofEvent('fg_daily_done')
    const ret = ofEvent('fg_return_d1')
    const hit = [...landed].filter((v) => done.has(v)).length
    const small = landed.size < E3_MIN_N ? ' · 표본 부족(n<30, 방향만)' : ''
    const verdict =
      asOf < end
        ? `잠정 ${Math.floor((asOf - at) / H)}h/72h · 지금 ${hit}명${small}`
        : `${hit >= 1 ? '통과(≥1명)' : '미달(0명)'}${small}`
    return { ...row, landed: landed.size, done: done.size, ret: ret.size, hit, verdict }
  })
}

/** 실패·미측정 1줄 절. */
export function formatUnavailable(code) {
  return `\n${FG_HEAD}\n측정 없음(${code})`
}

const kst = (ms) => hm(ms + 9 * H)

/** 절 마크다운. T 없음 또는 T 뒤 fg_* 이벤트 0건이면 머리 + 측정 없음 1줄. */
export function fgWeekSection({ fgRows, tagRows = [], posted = [], T, asOf = Date.now() } = {}) {
  const s = fgSchedule(T)
  if (!s) return formatUnavailable('계측 미배포 — T 미기입: WATCH_SLUGS fence-garden publicAt, #467) · 경보① 판정 불가(미배포) · E3 측정 없음(계측 미배포')
  const elapsed = Math.floor((asOf - s.T) / H)
  const a1 = alarmOne(fgRows, { T: s.T, asOf })
  const anyFg = (fgRows ?? []).some((r) => r.slug === FG_SLUG && r.vid && String(r.event).startsWith('fg_') && toMs(r.minute) >= s.T)
  if (!anyFg) return formatUnavailable(`T 뒤 fg_* 이벤트 0건, T+${elapsed}h) · 경보① ${a1} · E3 측정 없음(계측 0건`)

  const out = [`\n${FG_HEAD}\n`]
  out.push(`- T = ${hm(s.T)} UTC(${kst(s.T)} KST) · ${s.case} · T+${elapsed}h · 출처 WATCH_SLUGS fence-garden publicAt(#467)`)
  if (s.case === 'A' || s.case === 'B') {
    const e3 = s.e3 ? `E3 스냅숏 ${s.e3.snapshot}·판정 ${s.e3.judge}` : 'E3 게시 시각 ≥ T 채널만 재등록(창 +72h·문턱 그대로)'
    out.push(
      `- 날짜: D-1202-24 판정 ${s.judge.join('·')} · #594 창 ${s.window594.join('~')}·판독 ${s.read594} · ${e3} · D1 유효 ${s.d1From}부터`,
    )
  } else if (s.case === '사이') out.push('- 날짜: T가 A·B 사이 — D-1210-06 ① 밖(사이 머지 0), 날짜 자동 이동 없음 → 회의 안건')
  else out.push('- 날짜: T가 12-16 23:59 KST 뒤 — 자동 이동 중지(D-1210-06 ③) → 회의 안건')
  out.push(`- 경보①: ${a1}`)
  out.push(
    '- 판정 단위 distinct vid, 이벤트 수는 진단만. done = fg_daily_done(꽃담 win은 세트·연습 판 포함이라 안 씀). 판정 D1 = d일 fg_return_d1 ÷ d−1일 fg_daily_done(부분집합 아님, >100% 가능). 경보 ② start ≥3·done 0 → #334 진단표 · ③ (start ≥10 ∧ 같은 날 start∩done/start <30%) ∨ share_copy_fail > share_copy → fencegarden만 핫픽스 검토. hero-new는 보조(12-10~16 KST 히어로 = 꽃담).\n',
  )
  const head = ['날짜(UTC)', '비고', 'view', 'fg_daily_start', 'fg_daily_done', 'D1(판정)', 'start→done 중앙값(분)', 'share_copy', 'share_copy_fail', 'hero-new 착지(보조)', '경보']
  out.push(`| ${head.join(' | ')} |\n|---|---|${head.slice(2).map(() => '---:').join('|')}|`)
  for (const d of fgDays(fgRows, { T: s.T, asOf, tagRows })) {
    const med = d.medianMin == null ? '—' : `${Math.round(d.medianMin)} (n=${d.medianN})`
    const cells = [d.day, d.note, d.view, d.start, d.done, d.d1 ? rateCell(d.d1) : '—', med, d.copy, d.fail, d.heroNew, d.alarms.join(', ') || '—']
    out.push(`| ${cells.join(' | ')} |`)
  }
  out.push('\n| E3 태그 | 게시(UTC) | 태그 착지 vid | fg_daily_done vid | fg_return_d1 vid | 착지∩done(판정) | 판정 |\n|---|---|---:|---:|---:|---:|---|')
  for (const r of e3Judge({ tagRows, fgRows, posted, T: s.T, asOf }))
    out.push(`| ${r.tag} | ${r.at == null ? '게시 없음' : hm(r.at)} | ${r.landed} | ${r.done} | ${r.ret} | ${r.hit} | ${r.verdict} |`)
  return out.join('\n')
}
