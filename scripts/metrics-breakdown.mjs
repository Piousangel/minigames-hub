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

/** 교차표 열. next_*(next_diff·next_same·next_ovl·next_seen·next_show)는 'next' 한 칸. */
export const RESULT_EVENTS = ['view', 'win', 'lose', 'finish', 'result_sheet', 'lb_submit']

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

/** slug×결과 교차표(행: slug, event, n) → view 많은 순 상위 limit, 같으면 합계 많은 순. */
export function crossTab(rows, limit = 10) {
  const m = new Map()
  for (const r of rows) {
    const ev = String(r.event ?? '')
    const col = ev.startsWith('next_') ? 'next' : RESULT_EVENTS.includes(ev) ? ev : null
    if (!col || !r.slug) continue
    if (!m.has(r.slug)) m.set(r.slug, Object.fromEntries([...RESULT_EVENTS, 'next'].map((c) => [c, 0])))
    m.get(r.slug)[col] += num(r.n)
  }
  const total = (c) => Object.values(c).reduce((a, b) => a + b, 0)
  return [...m]
    .sort(([a, x], [b, y]) => y.view - x.view || total(y) - total(x) || a.localeCompare(b))
    .slice(0, limit)
    .map(([slug, c]) => ({ slug, ...c }))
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
    out.push(`\n### 게임×결과 이벤트 (7일, view 상위 10, next=next_* 합)\n`)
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
  "- 한계 ③ 내부 점검은 blob7='internal' 행과 tag=qa vid를 뺀다(#391). 표시를 못 단 점검(#391 배포 전·`?ref=qa` 없이 연 실브라우저)·봇·vid 위조는 섞일 수 있다. 게시 전 태그 vid 제외는 #410. vid는 브라우저 저장소 값이라 기기·브라우저가 바뀌면 다른 사람으로 센다.",
]
