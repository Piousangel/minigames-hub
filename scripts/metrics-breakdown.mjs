/**
 * AE(mg_events) 분해 집계 — 누가(distinct vid)·언제(UTC 시간)·어디서(국가·?ref= 태그·외부 referrer 호스트)·무엇을(slug×결과).
 * #390(#236 PR1, D-1202-22). daily-metrics.mjs가 SQL을 보내고, 받은 행을 여기 순수 함수로 센다.
 *
 * 사람 수 세기: SQL은 `GROUP BY …, blob4(vid)`로 vid별 행을 받고 JS에서 Set으로 센다(같은 vid는 한 번).
 * COUNT(DISTINCT)도 AE SQL에 있지만, 하루 합계·국가 비중처럼 여러 칸을 같은 행에서 일관되게 세고
 * 단위 테스트로 고정하려고 JS에서 센다.
 *
 * 개인정보: vid 원값은 메모리에서만 쓰고 출력(지표 파일)에는 개수만 남긴다. referrer는 경로·쿼리를 버리고
 * 호스트만 남긴다(경로에 개인 정보가 들어갈 수 있다). IP는 AE에 없다.
 */

/** 자기 사이트 호스트. worker/index.ts가 ref 없는 이벤트를 referer 헤더(=지금 페이지 주소)로 채우므로 외부 유입에서 뺀다. */
export const SELF_HOSTS = ['quickminigames.site', 'www.quickminigames.site']

/** 교차표 열. next_*(next_diff·next_same·next_ovl·next_seen·next_show)는 'next' 한 칸. draw는 Garden Turf 컴퓨터전 무승부(#343·#410). */
export const RESULT_EVENTS = ['view', 'win', 'lose', 'draw', 'finish', 'result_sheet', 'lb_submit']

/**
 * 감시 게임(#410, D-1203-04·12): 상위 10과 무관하게 항상 출력하고 vid 퍼널·D1을 따로 센다.
 * - start: 판 시작 이벤트(D1 분모). cols: 퍼널 표 열(distinct vid, 끝이 '*'면 그 접두 이벤트 합). publicAt: 실제 공개 시각
 *   (D-1203-12 — 이전 이벤트는 퍼널 밖). end: 완주 분자 이벤트(없으면 END_EVENTS). measureFrom: 머리를 '측정 시작 …(근거)'로 쓰고,
 *   공개 UTC일(잘린 날)을 기준선으로 표기해 '주' 합계에서 뺀다.
 * - Sprout 01:22 UTC = #413 배포, Turf 23:54 UTC = #300 머지(D-1203-12 확인한 사실).
 * - 꽃담 정원(#467, D-1204-02·D-1210-06): publicAt = #464(fg_daily_*)를 포함한 main deploy 성공 시각 T(UTC). 추정값을 미리 넣지 않고
 *   비워 둔다(null → 블록은 '측정 없음(계측 미배포)' 1줄, 꽃담 행은 전부 퍼널 밖). 꽃담 `win`은 세트·연습 판에서도 나와
 *   (`recordResult` → `sendHit('win')`) 데일리 완주가 아니므로 end = fg_daily_done.
 * - Falling Blocks 오늘의 화단(#555, D-1209-06 ④): slug·start·end는 `src/lib/games/tetris/daily.ts` DAILY_SLUG·DAILY_EVENTS와 같다
 *   (테스트가 대조). publicAt = DAILY_EPOCH 00:00Z — UTC 자정 공개라 잘린 날이 없어 measureFrom 없음. Classic `finish`는 데일리
 *   완주가 아니므로 end = blocks_daily_done. 안전판(D-1209-06 ②)으로 DAILY_EPOCH가 바뀌면 publicAt도 같은 PR에서 바꾼다(테스트가 강제).
 */
export const WATCH_SLUGS = [
  {
    slug: 'sprout-sums',
    start: 'sprout_start',
    publicAt: '2026-12-03T01:22:00Z',
    cols: ['sprout_start', 'sprout_found', 'sprout_wilt', 'result_sheet', 'win', 'lose', 'draw', 'share_native', 'share_copy'],
  },
  {
    slug: 'garden-turf',
    start: 'turf_start',
    publicAt: '2026-12-02T23:54:00Z',
    cols: ['turf_start', 'result_sheet', 'win', 'lose', 'draw', 'finish', 'share_native', 'share_copy'],
  },
  {
    slug: 'fence-garden',
    start: 'fg_daily_start',
    end: ['fg_daily_done'],
    publicAt: null, // #464 deploy success 시각(UTC, 'YYYY-MM-DDTHH:MM:00Z') — 배포 뒤 이 1줄만 고쳐 머지(추정값 금지)
    measureFrom: '#464 배포',
    cols: ['fg_daily_start', 'fg_daily_done', 'fg_return_d1', 'fg_return_d2_7', 'fg_set_clear_*', 'share_copy', 'share_copy_fail'],
  },
  {
    slug: 'tetris',
    start: 'blocks_daily_start',
    end: ['blocks_daily_done'],
    publicAt: '2026-12-17T00:00:00Z', // = DAILY_EPOCH 00:00Z(daily.ts)
    cols: ['blocks_daily_start', 'blocks_daily_done', 'result_sheet', 'share_copy'],
  },
]
/** 완주 분자(메인 세션 #416 메모: 2인전 finish·컴퓨터전 draw 포함). */
export const END_EVENTS = ['win', 'lose', 'draw', 'finish']
/** 비율 지표 표본 기준(D-1203-16 'n<30 비율 지표'). 분모가 이보다 작으면 '표본 부족'. */
export const MIN_SAMPLE = 30

/**
 * 내부 점검 제외(#391, D-1202-22·D-1203-14 6). worker가 내부 표시 방문을 blob7='internal'로 남긴다 — 모든 AE 쿼리에 붙인다.
 * 옛 행(표시 전)은 blob7이 빈 값이라 그대로 남는다.
 */
export const INTERNAL_FILTER = "blob7 != 'internal'"
/** 라이브 점검 태그(D-1203-07 4: 점검은 `?ref=qa`). */
export const QA_TAG = 'qa'

/**
 * tag=qa를 한 번이라도 가진 vid(행: tag, vid). 빈 vid와 'anon'(저장소 막힌 브라우저 공용 값, hit.ts visitorId)은 넣지 않는다 —
 * anon을 넣으면 저장소 막힌 실방문자 전부가 7일간 빠진다. 그런 점검 행은 blob7='internal'로 이미 빠진다.
 */
export function qaVids(rows) {
  const s = new Set()
  for (const r of rows) if (r.tag === QA_TAG && r.vid && r.vid !== 'anon') s.add(String(r.vid))
  return s
}

/** 그 vid의 모든 행을 뺀다 — 점검 vid의 태그 없는 win·next_seen까지(표시 전 데이터·표시 못 단 점검 대비). */
export function excludeVids(rows, vids) {
  return vids.size ? rows.filter((r) => !(r.vid && vids.has(String(r.vid)))) : rows
}

const num = (v) => Number(v) || 0

/** 'YYYY-MM-DD HH:MM:SS'·ISO 둘 다 → 'YYYY-MM-DD HH'. */
const hourKey = (v) => String(v ?? '').replace('T', ' ').slice(0, 13)

/** rows를 key별로 묶어 { key, vids, events }. vid 빈 값은 사람으로 세지 않는다. events = SUM(n). */
function groupCount(rows, keyOf) {
  const m = new Map()
  for (const r of rows) {
    const key = keyOf(r)
    if (key == null) continue
    let g = m.get(key)
    if (!g) m.set(key, (g = { vids: new Set(), events: 0 }))
    g.events += num(r.n)
    if (r.vid) g.vids.add(String(r.vid))
  }
  return [...m].map(([key, g]) => ({ key, vids: g.vids.size, events: g.events }))
}

const byVidsDesc = (a, b) => b.vids - a.vids || b.events - a.events || String(a.key).localeCompare(String(b.key))

/** UTC 날짜별 distinct vid·이벤트(행: hour, vid, n). */
export function byDay(rows) {
  return groupCount(rows, (r) => hourKey(r.hour).slice(0, 10)).sort((a, b) => a.key.localeCompare(b.key))
}

/** 시간(UTC 1시간)×국가(행: hour, country, vid, n) → 시간 오름차순, 시간 안 국가는 vid 많은 순. */
export function byHourCountry(rows) {
  const hours = new Map()
  for (const r of rows) {
    const h = hourKey(r.hour)
    if (!hours.has(h)) hours.set(h, [])
    hours.get(h).push(r)
  }
  return [...hours.keys()].sort().map((hour) => {
    const rs = hours.get(hour)
    const [all] = groupCount(rs, () => hour)
    return { hour, vids: all.vids, events: all.events, countries: groupCount(rs, (r) => r.country || 'XX').sort(byVidsDesc) }
  })
}

/** 기간 전체에서 그 나라로 온 distinct vid / 전체 distinct vid. */
export function countryShare(rows, country) {
  const all = new Set()
  const hit = new Set()
  for (const r of rows) {
    if (!r.vid) continue
    all.add(String(r.vid))
    if (r.country === country) hit.add(String(r.vid))
  }
  return { vids: hit.size, total: all.size }
}

/** ?ref= 태그별(행: tag, vid, n) 상위 limit. */
export function byTag(rows, limit = 20) {
  return groupCount(rows, (r) => r.tag || null).sort(byVidsDesc).slice(0, limit)
}

/** referrer 문자열 → 외부 호스트. 자기 호스트·빈 값·URL 아님은 null. */
export function refHost(ref) {
  if (!ref) return null
  let host
  try {
    host = new URL(String(ref)).host.toLowerCase()
  } catch {
    return null
  }
  if (!host || SELF_HOSTS.includes(host)) return null
  return host
}

/** 외부 referrer 호스트별(행: ref, vid, n) 상위 limit. */
export function externalHosts(rows, limit = 10) {
  return groupCount(rows, (r) => refHost(r.ref)).sort(byVidsDesc).slice(0, limit)
}

/** 상위 limit 뒤에 거기 없는 감시 slug 항목을 붙인다(목록에 아예 없으면 붙이지 않는다 — 0행 보장은 crossTab이 한다). */
export function withWatched(list, limit, keyOf, watch = WATCH_SLUGS.map((w) => w.slug)) {
  const top = list.slice(0, limit)
  const seen = new Set(top.map(keyOf))
  return [...top, ...list.slice(limit).filter((x) => watch.includes(keyOf(x)) && !seen.has(keyOf(x)))]
}

/**
 * slug×결과 교차표(행: slug, event, n) → view 많은 순 상위 limit, 같으면 합계 많은 순.
 * 감시 slug(watch)는 상위 밖이어도 뒤에 붙고, 행이 없으면 0으로 남는다(D-1203-12 ①).
 */
export function crossTab(rows, limit = 10, watch = WATCH_SLUGS.map((w) => w.slug)) {
  const m = new Map()
  for (const r of rows) {
    const ev = String(r.event ?? '')
    const col = ev.startsWith('next_') ? 'next' : RESULT_EVENTS.includes(ev) ? ev : null
    if (!col || !r.slug) continue
    if (!m.has(r.slug)) m.set(r.slug, Object.fromEntries([...RESULT_EVENTS, 'next'].map((c) => [c, 0])))
    m.get(r.slug)[col] += num(r.n)
  }
  const total = (c) => Object.values(c).reduce((a, b) => a + b, 0)
  for (const w of watch) if (!m.has(w)) m.set(w, Object.fromEntries([...RESULT_EVENTS, 'next'].map((c) => [c, 0])))
  const sorted = [...m].sort(([a, x], [b, y]) => y.view - x.view || total(y) - total(x) || a.localeCompare(b))
  return withWatched(sorted, limit, ([slug]) => slug, watch).map(([slug, c]) => ({ slug, ...c }))
}

const list = (gs) => gs.map((g) => `${g.key}=${g.vids}명/${g.events}`).join(' · ') || '없음'
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—')

/**
 * 지표 파일용 마크다운. 블록마다 따로 부를 수 있게 키가 없는 블록은 건너뛴다.
 * @param {{hourly?: object[], tags?: object[], refs?: object[], cross?: object[]}} data
 */
export function formatBreakdown({ hourly, tags, refs, cross }) {
  const out = []
  if (hourly) {
    const kr = countryShare(hourly, 'KR')
    out.push(`\n### 시간(UTC)×국가 사람 수 — pageview, 48시간`)
    out.push(`일별 distinct vid: ${list(byDay(hourly))} · KR 비중 ${kr.vids}/${kr.total}명 (${pct(kr.vids, kr.total)})\n`)
    out.push('| 시각(UTC) | 사람(vid) | 이벤트 | 국가(사람/이벤트, 상위 5) |\n|---|---:|---:|---|')
    for (const h of byHourCountry(hourly))
      out.push(`| ${h.hour}:00 | ${h.vids} | ${h.events} | ${list(h.countries.slice(0, 5))} |`)
    if (!hourly.length) out.push('| 없음 | 0 | 0 | |')
  }
  if (tags) out.push(`\n유입 태그별 사람(?ref=, pageview·view, 7일, 사람/이벤트): ${list(byTag(tags, 20))}`)
  if (refs) out.push(`외부 referrer 호스트 상위(진입 이벤트, 자기 호스트 제외, 7일, 사람/이벤트): ${list(externalHosts(refs, 10))}`)
  if (cross) {
    const cols = [...RESULT_EVENTS, 'next']
    out.push(`\n### 게임×결과 이벤트 (7일, view 상위 10 + 감시 ${WATCH_SLUGS.map((w) => w.slug).join('·')}, next=next_* 합)\n`)
    out.push(`| 게임 | ${cols.join(' | ')} |\n|---|${cols.map(() => '---:').join('|')}|`)
    const t = crossTab(cross, 10)
    for (const r of t) out.push(`| ${r.slug} | ${cols.map((c) => r[c]).join(' | ')} |`)
    if (!t.length) out.push(`| 없음 |${cols.map(() => ' 0 ').join('|')}|`)
  }
  return out.join('\n')
}

/** 지표 파일 한계 3줄(카드 #390 수락 기준). */
export const BREAKDOWN_LIMITS = [
  '- 한계 ① 날짜·시각은 모두 UTC다(KST = UTC+9).',
  '- 한계 ② AE는 표본을 쓴다: 이벤트 수는 SUM(_sample_interval) 근사, 사람 수는 표본에 남은 vid만 센 근사(하한)다.',
  "- 한계 ③ 내부 점검은 blob7='internal' 행과 tag=qa vid를 뺀다(#391). 게시 채널 태그를 게시 시각(posted.json `at`) 전에 연 vid도 모든 표에서 뺀다(#410, 8일 창 안에서만 보임). 표시를 못 단 점검(#391 배포 전·`?ref=qa` 없이 연 실브라우저)·봇·vid 위조는 섞일 수 있다. vid는 브라우저 저장소 값이라 기기·브라우저가 바뀌면 다른 사람으로 센다.",
]

// ───────────────────────── #410 감시 게임 퍼널·D1·게시 시각 기준선 ─────────────────────────

/** AE 시각('YYYY-MM-DD HH:MM:SS' UTC·ISO·epoch ms) → epoch ms. 못 읽으면 NaN. */
export function toMs(v) {
  if (typeof v === 'number') return v
  const s = String(v ?? '').trim().replace(' ', 'T')
  return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : `${s}Z`)
}
const dayOf = (v) => hourKey(v).slice(0, 10)
const nextDay = (d) => new Date(Date.parse(`${d}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
const inter = (a, b) => {
  let k = 0
  for (const v of a) if (b.has(v)) k++
  return k
}
const ratio = (num, den) => ({ num, den })

/**
 * 감시 게임 slug별 퍼널(행: minute, slug, event, vid, n — 분 단위 시각). 사람 수는 distinct vid(빈 vid 제외).
 * - 공개 시각(publicAt) 전 분 칸의 행은 퍼널 밖(beforePublic에 사람·이벤트 수만). 분 칸 시작 ≥ publicAt이면 공개 뒤.
 * - 완주 = 같은 날 start vid ∩ (win ∪ lose ∪ draw ∪ finish) vid ÷ start vid, 보조(sheet) = start ∩ result_sheet.
 * - D1 = d일 start vid 중 d+1일 start vid(주), d+1일 사이트 아무 이벤트(보조, active 행: day, vid). d+1이 asOf의 UTC 오늘
 *   이후(아직 안 끝남)면 null.
 * - fromDay 앞 날(조회 창 시작에서 잘린 날)은 표·주 합계에서 뺀다.
 * - week: 열은 표에 나온 날 전체 distinct vid, 비율은 날별 분자·분모 합(vid×날 기준) — 관측된 날이 없으면 null.
 * - end가 있는 항목(꽃담)은 완주 분자를 그 이벤트로만 센다. publicAt이 비면(미배포) 행은 전부 beforePublic, days = [], pending = true.
 * - measureFrom 항목은 공개 UTC일(잘린 날)을 표에 남기되(baseline) week 합계에서 뺀다(판정 창은 다음 UTC일부터).
 * 반환값에 vid 원값은 없다(개수만).
 */
export function funnelBySlug(rows, { active = [], asOf = Date.now(), fromDay = '', watch = WATCH_SLUGS } = {}) {
  const today = new Date(asOf).toISOString().slice(0, 10)
  const activeBy = new Map()
  for (const r of active) {
    if (!r.vid) continue
    const d = dayOf(r.day)
    if (!activeBy.has(d)) activeBy.set(d, new Set())
    activeBy.get(d).add(String(r.vid))
  }
  return watch.map((w) => {
    const pending = w.publicAt == null || w.publicAt === ''
    const pub = pending ? Infinity : toMs(w.publicAt)
    const ends = w.end ?? END_EVENTS
    const before = { vids: new Set(), events: 0 }
    const days = new Map() // day → Map(event → Set(vid))
    for (const r of rows) {
      if (r.slug !== w.slug || !r.vid) continue
      const t = toMs(r.minute)
      if (t < pub) {
        before.vids.add(String(r.vid))
        before.events += num(r.n)
        continue
      }
      const d = dayOf(r.minute)
      if (!days.has(d)) days.set(d, new Map())
      const evs = days.get(d)
      const ev = String(r.event)
      if (!evs.has(ev)) evs.set(ev, new Set())
      evs.get(ev).add(String(r.vid))
    }
    const get = (d, ev) => {
      const evs = days.get(d)
      if (!evs) return new Set()
      if (!ev.endsWith('*')) return evs.get(ev) ?? new Set()
      const pre = ev.slice(0, -1)
      return new Set([...evs].filter(([e]) => e.startsWith(pre) && e.length > pre.length).flatMap(([, s]) => [...s]))
    }
    const shown = [...days.keys()].filter((d) => d >= fromDay).sort()
    const baseDay = w.measureFrom && !pending ? new Date(pub).toISOString().slice(0, 10) : null
    const out = shown.map((day) => {
      const start = get(day, w.start)
      const ended = new Set(ends.flatMap((e) => [...get(day, e)]))
      const nd = nextDay(day)
      const observed = nd < today
      return {
        day,
        ...(day === baseDay ? { baseline: true } : {}),
        counts: Object.fromEntries(w.cols.map((c) => [c, get(day, c).size])),
        done: ratio(inter(start, ended), start.size),
        sheet: ratio(inter(start, get(day, 'result_sheet')), start.size),
        d1: observed ? ratio(inter(start, get(nd, w.start)), start.size) : null,
        d1any: observed ? ratio(inter(start, activeBy.get(nd) ?? new Set()), start.size) : null,
      }
    })
    const weekDays = out.filter((x) => !x.baseline)
    const sum = (k) => {
      const xs = weekDays.map((x) => x[k]).filter(Boolean)
      if (!xs.length) return null // 관측된 날이 없다(D1: 모든 d+1이 아직 안 끝남)
      return ratio(xs.reduce((a, x) => a + x.num, 0), xs.reduce((a, x) => a + x.den, 0))
    }
    const weekCounts = Object.fromEntries(
      w.cols.map((c) => [c, new Set(weekDays.flatMap((x) => [...get(x.day, c)])).size]),
    )
    return {
      slug: w.slug,
      publicAt: pending ? null : w.publicAt,
      ...(pending ? { pending: true } : {}),
      ...(w.end ? { end: w.end, start: w.start } : {}),
      ...(w.measureFrom ? { measureFrom: w.measureFrom, start: w.start, baseDay } : {}),
      cols: w.cols,
      beforePublic: { vids: before.vids.size, events: before.events },
      days: out,
      week: { counts: weekCounts, done: sum('done'), sheet: sum('sheet'), d1: sum('d1'), d1any: sum('d1any') },
    }
  })
}

/** Garden Turf 컴퓨터전 모드별 판 수(행: minute, slug, event, n; 공개 뒤만). 승률 = win ÷ (win+lose+draw). */
export function turfModes(rows, watch = WATCH_SLUGS) {
  const w = watch.find((x) => x.slug === 'garden-turf')
  const pub = toMs(w?.publicAt)
  const out = {}
  for (const r of rows) {
    if (r.slug !== 'garden-turf' || toMs(r.minute) < pub) continue
    const m = /^turf_cpu_([a-z]+)_(win|lose|draw)$/.exec(String(r.event))
    if (!m) continue
    out[m[1]] ??= { win: 0, lose: 0, draw: 0 }
    out[m[1]][m[2]] += num(r.n)
  }
  return out
}

/** 비율 칸: '분자/분모 (xx%)', 분모 <30이면 ', 표본 부족', null이면 관측 전. */
export function rateCell(r) {
  if (!r) return '— (관측 전)'
  if (!r.den) return '0/0'
  return `${r.num}/${r.den} (${Math.round((r.num / r.den) * 100)}%${r.den < MIN_SAMPLE ? ', 표본 부족' : ''})`
}

/** 퍼널 마크다운(감시 게임마다 표 하나 — 행이 없어도 출력). */
export function formatFunnel(funnels, { asOf = Date.now() } = {}) {
  const out = [
    `\n### 감시 게임 vid 퍼널 (#410, UTC 일별, distinct vid — ${new Date(asOf).toISOString().slice(0, 16).replace('T', ' ')} UTC 기준)\n`,
    `- 완주 = 같은 날 start ∩ (${END_EVENTS.join('∪')}) ÷ start · 완주(시트) = start ∩ result_sheet ÷ start · D1 = d일 start 중 d+1일 start(주)·d+1일 사이트 아무 이벤트(보조), d+1이 안 끝났으면 관측 전 · 분모 <${MIN_SAMPLE}이면 표본 부족 · '주' 행: 열은 기간 distinct vid, 비율은 날별 분자·분모 합(vid×날)`,
  ]
  const hm = (iso) => iso.slice(0, 16).replace('T', ' ')
  for (const f of funnels) {
    const head = [...f.cols, '완주', '완주(시트)', 'D1', 'D1(아무 이벤트)']
    if (f.pending) {
      // 미배포(#467 publicAt 비움): 표 대신 1줄. 이 slug의 이벤트(세트·연습 판 win 등)는 퍼널에 넣지 않는다(D-1210-06 ⑥).
      out.push(
        `\n**${f.slug}** — 측정 없음(계측 미배포 — publicAt 미기입, ${f.measureFrom ?? '공개'} 전) · 퍼널 밖 ${f.beforePublic.vids}명/${f.beforePublic.events}`,
      )
      continue
    }
    if (f.measureFrom) {
      out.push(`\n**${f.slug}** — 측정 시작 ${hm(f.publicAt)} UTC(${f.measureFrom}), 측정 전 제외 ${f.beforePublic.vids}명/${f.beforePublic.events}\n`)
      out.push(
        `- 완주 = 같은 날 ${f.start} ∩ ${(f.end ?? END_EVENTS).join('∪')} ÷ ${f.start} · ${f.baseDay} UTC는 잘린 날·기준선, 판정 창은 ${nextDay(f.baseDay)} UTC부터('주' 합계에서 뺌) · 판정 D1 = d일 fg_return_d1 vid ÷ d−1일 fg_daily_done vid(D-1202-24), 아래 D1 열은 퍼널 보조(start → 다음 날 start)\n`,
      )
    } else {
      out.push(`\n**${f.slug}** — 공개 ${hm(f.publicAt)} UTC, 공개 전 제외 ${f.beforePublic.vids}명/${f.beforePublic.events}\n`)
      // 끝 이벤트가 따로 있는 항목(#555 tetris)은 위 공통 머리의 완주 정의가 맞지 않아 1줄로 바로잡는다. Sprout·Turf(end 없음)는 출력 그대로.
      if (f.end) out.push(`- 완주 = 같은 날 ${f.start} ∩ ${f.end.join('∪')} ÷ ${f.start}\n`)
    }
    out.push(`| 날짜(UTC) | ${head.join(' | ')} |\n|---|${head.map(() => '---:').join('|')}|`)
    const line = (label, x) =>
      `| ${label} | ${f.cols.map((c) => x.counts[c]).join(' | ')} | ${[x.done, x.sheet, x.d1, x.d1any].map(rateCell).join(' | ')} |`
    for (const d of f.days) out.push(line(d.baseline ? `${d.day} (잘린 날·기준선)` : d.day, d))
    if (!f.days.length) out.push(`| 없음 | ${head.map(() => '0').join(' | ')} |`)
    else out.push(line(f.measureFrom ? '주(기준선 제외)' : '주', f.week))
  }
  return out.join('\n')
}

/** 게시 채널(태그 '<채널>-<글>'의 앞부분). posted.json channel 값도 더한다. */
export const POST_CHANNELS = ['threads', 'bluesky', 'reddit', 'x']

/** posted.json → 게시 태그별 가장 이른 게시 시각(ms). status='posted'이고 url에 ?ref=가 있는 항목만. */
export function postTimes(posted) {
  const m = new Map()
  for (const p of posted ?? []) {
    if (p?.status !== 'posted' || !p.url || !p.at) continue
    let tag
    try {
      tag = new URL(String(p.url)).searchParams.get('ref')
    } catch {
      continue
    }
    const at = toMs(p.at)
    if (!tag || Number.isNaN(at)) continue
    if (!m.has(tag) || at < m.get(tag)) m.set(tag, at)
  }
  return m
}

/**
 * 게시 태그 vid를 게시 시각 전/뒤로 가른다(행: minute, tag, vid, n — 분 단위 시각, D-1203-14 ⑤).
 * - 게시 태그 = 앞부분이 게시 채널인 태그. 원장에 게시가 없으면(at=null) 그 태그 vid는 전부 게시 전.
 * - 게시 전 = 분 칸 시작 < at(게시 분과 같은 분 칸도 게시 전 — 늦게 빼는 쪽보다 일찍 빼는 쪽이 안전).
 * - prePost = 어느 게시 태그든 게시 전에 연 vid('anon'·빈 vid 제외) — qa vid처럼 모든 표에서 뺀다.
 * - rows: 태그별 all(전체 vid) · pre(게시 전 vid) · post(게시 뒤에 왔고 prePost가 아닌 vid).
 */
export function postTagSplit(tagRows, posted, { channels = POST_CHANNELS } = {}) {
  const times = postTimes(posted)
  const chans = new Set([...channels, ...(posted ?? []).map((p) => p?.channel).filter(Boolean)])
  const isPostTag = (t) => chans.has(String(t).split('-')[0]) && String(t).includes('-')
  const per = new Map()
  const prePost = new Set()
  for (const r of tagRows) {
    if (!r.tag || !isPostTag(r.tag) || !r.vid || r.vid === 'anon') continue
    const tag = String(r.tag)
    const vid = String(r.vid)
    if (!per.has(tag)) per.set(tag, { all: new Set(), pre: new Set(), after: new Set() })
    const g = per.get(tag)
    g.all.add(vid)
    const at = times.get(tag)
    if (at === undefined || toMs(r.minute) < at) {
      g.pre.add(vid)
      prePost.add(vid)
    } else g.after.add(vid)
  }
  const rows = [...per]
    .map(([tag, g]) => ({
      tag,
      at: times.get(tag) ?? null,
      all: g.all.size,
      pre: g.pre.size,
      post: [...g.after].filter((v) => !prePost.has(v)).length,
    }))
    .sort((a, b) => b.all - a.all || a.tag.localeCompare(b.tag))
  return { prePost, rows }
}

/** 게시 태그 기준선 표(제외 전 전체 · 게시 전 · 게시 뒤). */
export function formatPostTags(rows) {
  const out = [
    `\n### 게시 태그 기준선 (#410, posted.json at 조인, 8일, distinct vid)\n`,
    '| 태그 | 게시(UTC) | 전체 | 게시 전(제외) | 게시 뒤 |\n|---|---|---:|---:|---:|',
  ]
  for (const r of rows)
    out.push(`| ${r.tag} | ${r.at == null ? '게시 없음' : new Date(r.at).toISOString().slice(0, 16).replace('T', ' ')} | ${r.all} | ${r.pre} | ${r.post} |`)
  if (!rows.length) out.push('| 없음 | | 0 | 0 | 0 |')
  return out.join('\n')
}
