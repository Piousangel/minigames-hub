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
 * - 노을 새총 시제품(#654, D-1212-03): 비공개 /tools 페이지라 게임 이벤트가 없고 RecordPageView의 pageview·dwell만 온다(slug = pageKey).
 *   publicAt = #539 deploy 성공 시각(공개 아님). D1 열 = pageview → 다음 UTC일 pageview(태그·dwell 문턱 없음 — 사람 테스트 판정은 #421 코멘트).
 * - Sunflower Drop(#655, D-1212-03 — #421 시제품의 공개판): 계측과 공개를 같은 배포로(#464 교훈). slug·start는 src/lib/games/sunflowerdrop/events.ts와
 *   같다(테스트가 대조). 끝 = END_EVENTS(win·lose), 재시도 = sunflower_retry. publicAt은 공개 머지 deploy 성공 시각을 그 뒤에 1줄로 넣는다.
 * - Moss Isle(#680, D-1214-01 — 신작 2번째): 계측과 공개를 같은 배포로. slug·start·열은 src/lib/games/mossisle/events.ts와 같다(테스트가 대조).
 *   끝 = END_EVENTS의 finish(고리 끝·가득 참·완주 모두 finish 1회). publicAt은 12-19 공개 머지 deploy 성공 시각을 그 뒤에 1줄로 넣는다(그 전 null).
 * - Slime Slide(카드 598, D-1210-04 ⑥): 12-14 교체 판(#577 CUTOVER_SWAPS) 포함 7일 창 사람 수 퍼널(sl_daily_start → 4·5단계 win/fail →
 *   sl_daily_complete → sl_return_d1). 판정에 쓰지 않고 12-29 판독에 첨부.
 * - 리마스터 3게임(#484, D-1204-05·D-1210-07): minesweeper(#874)·yahtzee(#873)·reversi(#675) 각 리마스터 PR의 실제 deploy.yml 성공 분 칸
 *   (분 내림 UTC)을 publicAt으로 고정. 3게임 모두 별도 판 시작 이벤트가 없어 start = 'view', 끝 = END_EVENTS(win·lose·finish).
 *   reversi는 D-1210-07에 따라 rv_diff_*·rv_end_* 열과 무승부(tie) lose 혼입 해설 1줄을 붙인다.
 */
export const SLIME_CUTOVER_AT = '2026-12-14T00:00:00Z'
/** 말랑 계측 주의사항 3건(카드 598, D-1210-04 ⑥): 판정 미사용·12-29 판독 첨부. */
export const SLIME_FUNNEL_CAVEATS =
  "주의(판정 미사용·12-29 판독 첨부): 한 번 로드에 view 2건(RecordPlay.tsx:41 · GameSlimeSlide.tsx:128) · sl_view 단계마다 재발사 · '유입 경로 상위'는 blob3 referrer(착지 아님)"
/** Reversi tie 집계 해설(#484, D-1210-07): 무승부도 recordResult({ won: false })로 lose에 섞인다. */
export const REVERSI_TIE_NOTE =
  '해설(D-1210-07): 무승부(tie)도 recordResult({ won: false })로 lose에 섞인다(GameReversi.tsx:251, 구 :143) — 승·패·무 구분은 rv_end_*로 확인'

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
  { slug: 'tools/dusk-sling-proto', start: 'pageview', publicAt: '2026-12-08T17:22:00Z', cols: ['pageview', 'dwell'] },
  {
    slug: 'sunflower-drop',
    start: 'sunflower_start',
    // 공개 머지 e7666e8(#665)의 deploy 성공 분 칸 — Actions run 49192989206 `pnpm run deploy` 스텝 성공 01:43:19Z(분 내림).
    publicAt: '2026-12-14T01:43:00Z',
    measureFrom: '#655 공개 배포',
    cols: ['sunflower_start', 'win', 'lose', 'sunflower_retry'],
  },
  {
    slug: 'moss-isle',
    start: 'moss_start',
    // TODO(#680): 12-19 공개 머지의 deploy 성공 시각(UTC 'YYYY-MM-DDTHH:MM:00Z')으로 바꾼다 — 공개 전·추정값 금지라 지금은 null(블록 = '측정 없음' 1줄).
    publicAt: null,
    measureFrom: '#680 공개 배포',
    cols: ['moss_start', 'moss_first_merge', 'finish', 'result_sheet', 'share_copy'],
  },
  {
    slug: 'slime-slide',
    start: 'sl_daily_start',
    end: ['sl_daily_complete'],
    publicAt: SLIME_CUTOVER_AT,
    cols: ['sl_daily_start', 'sl_win_s4', 'sl_f_*_s4', 'sl_win_s5', 'sl_f_*_s5', 'sl_daily_complete', 'sl_return_d1'],
    note: SLIME_FUNNEL_CAVEATS,
  },
  {
    slug: 'minesweeper',
    start: 'view',
    // 리마스터 머지 c51dd330(#874, 크림 종이 판·타일/숫자 리디자인) deploy 성공 분 칸 — Actions run 50840409510 `pnpm run deploy` 스텝 성공 16:08:18Z(분 내림).
    publicAt: '2026-12-21T16:08:00Z',
    cols: ['view', 'win', 'lose', 'share_copy'],
  },
  {
    slug: 'yahtzee',
    start: 'view',
    // 리마스터 머지 bfec4334(#873, Yacht Dice 정원 리마스터 Ha·Hb·Hc) deploy 성공 분 칸 — Actions run 50829204905 `pnpm run deploy` 스텝 성공 15:11:09Z(분 내림).
    publicAt: '2026-12-21T15:11:00Z',
    cols: ['view', 'finish', 'lb_submit', 'share_copy'],
  },
  {
    slug: 'reversi',
    start: 'view',
    // 리마스터 머지 324c778d(#675, 정원 리마스터·결과 덮개·난이도 이벤트) deploy 성공 분 칸 — Actions run 49537031884 `pnpm run deploy` 스텝 성공 12:18:03Z(분 내림).
    publicAt: '2026-12-15T12:18:00Z',
    cols: ['view', 'win', 'lose', 'rv_diff_*', 'rv_end_*', 'share_copy'],
    note: REVERSI_TIE_NOTE,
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
  "- 한계 ③ 내부 점검은 blob7='internal' 행과, 90일 안 한 번이라도 내부 표식·tag=qa·봇 UA(blob8='bot')가 붙은 vid의 모든 행을 뺀다(#391·#642). 게시 채널 태그를 게시 시각(posted.json `at`) 전에 연 vid도 모든 표에서 뺀다(#410, 8일 창 안에서만 보임). 표시를 못 단 점검(`?internal=1`·`?ref=qa` 없이 연 실브라우저)·UA를 숨긴 봇·vid 위조는 섞일 수 있다. vid는 브라우저 저장소 값이라 기기·브라우저가 바뀌면 다른 사람으로 센다.",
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
    if (!r.vid || r.vid === 'anon') continue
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
      if (r.slug !== w.slug || !r.vid || r.vid === 'anon') continue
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
      const star = ev.indexOf('*')
      if (star < 0) return evs.get(ev) ?? new Set()
      const pre = ev.slice(0, star)
      const suf = ev.slice(star + 1)
      return new Set([...evs].filter(([e]) => e.startsWith(pre) && e.endsWith(suf) && e.length > pre.length + suf.length).flatMap(([, s]) => [...s]))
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
      ...(w.note ? { note: w.note } : {}),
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
      if (f.note) out.push(`- ${f.note}\n`)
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

// ───────────────────────── #642 외부 사람·GSC 오너 입력 (D-1212-01 북극성 후보 '주간 외부 사람 + Google 노출') ─────────────────────────

/**
 * 기기 단위 표식 창(일, AE 보존 약 3개월 안). 이 창 안에서 한 번이라도 내부 표식(blob7='internal' — `?internal=1` 기기·`?ref=qa` 탭),
 * tag=qa, 봇 UA(blob8='bot', worker isBotUA)가 붙은 vid는 표식 전·뒤 모든 이벤트를 '외부 사람'과 방문 분해에서 뺀다.
 */
export const MARK_LOOKBACK_DAYS = 90
/** 행 단위 제외(SQL). 표식이 없던 옛 행은 blob7·blob8이 빈 값이라 남는다. */
export const EXTERNAL_ROW_FILTER = "blob7 != 'internal' AND blob8 != 'bot'"

/** 표식 vid 집합(행: vid). 빈 vid·'anon'(저장소 막힌 브라우저 공용 값)은 넣지 않는다 — qaVids와 같은 이유. */
export function markedVids(rows) {
  const s = new Set()
  for (const r of rows ?? []) if (r.vid && r.vid !== 'anon') s.add(String(r.vid))
  return s
}

/**
 * 사람 손 없이 로드·노출·체류만으로 나가는 이벤트. 이 밖의 이벤트(클릭·판 시작·결과·공유·반응 등)는 상호작용이다.
 * game_error(#731)는 게임이 깨져 대체 화면이 뜬 것 — 상호작용으로 세면 깨진 쪽에서 그냥 나간 방문이 외부 사람에 오르고 첫 화면 이탈에서 빠진다.
 */
export const PASSIVE_EVENTS = ['pageview', 'view', 'dwell', 'game_error']
/** 노출류 이름(sl_view·lb_board_view·next_seen·next_show·lb_rank_shown·sl_hint_seen_s2 …)도 수동으로 본다. */
const PASSIVE_RE = /(^|_)(view|seen|show|shown)(_|$)/
export function isInteraction(event) {
  const e = String(event ?? '')
  return e !== '' && !PASSIVE_EVENTS.includes(e) && !PASSIVE_RE.test(e)
}
/** 체류 문턱(초, dwell 이벤트 한 건의 최댓값). */
export const DWELL_MIN = 10
/** 하루 이벤트 하한 — 1이벤트 세션(매시간 US 1명/1이벤트 같은 자동화) 제외. */
export const MIN_DAY_EVENTS = 2

/**
 * 외부 사람(#642): 행(hour, vid, event, n, dwell — 시간 칸 × vid × 이벤트) 중 시간 칸 시작이 [from, to)인 것만 UTC 일별로 묶어,
 * 그날 ① drop(표식 vid·게시 전 태그 vid)·빈 vid·'anon'이 아니고 ② 이벤트 합(n) ≥ MIN_DAY_EVENTS이고
 * ③ 상호작용 이벤트 1건 이상 또는 dwell 최댓값 ≥ DWELL_MIN초인 vid. 반환 Map(UTC 날짜 → Set(vid)) — 출력에는 개수만 쓴다.
 */
export function externalByDay(rows, { drop = new Set(), from = -Infinity, to = Infinity } = {}) {
  const out = new Map()
  for (const [day, vids] of dayStats(rows, { from, to }))
    out.set(day, new Set([...vids].filter(([v, g]) => !drop.has(v) && qualifies(g)).map(([v]) => v)))
  return out
}

const qualifies = (g) => g.n >= MIN_DAY_EVENTS && (g.act || g.dwell >= DWELL_MIN)

/** UTC 날짜 → vid → {n, act, dwell}([from, to) 시간 칸, 빈 vid·'anon' 제외, 날짜 오름차순). */
function dayStats(rows, { from = -Infinity, to = Infinity } = {}) {
  const per = new Map()
  for (const r of rows ?? []) {
    const vid = r.vid ? String(r.vid) : ''
    if (!vid || vid === 'anon') continue
    const t = toMs(r.hour)
    if (!(t >= from && t < to)) continue
    const day = dayOf(r.hour)
    if (!per.has(day)) per.set(day, new Map())
    const vids = per.get(day)
    if (!vids.has(vid)) vids.set(vid, { n: 0, act: false, dwell: 0 })
    const g = vids.get(vid)
    g.n += num(r.n)
    if (isInteraction(r.event)) g.act = true
    if (String(r.event) === 'dwell') g.dwell = Math.max(g.dwell, num(r.dwell))
  }
  return new Map([...per].sort(([a], [b]) => a.localeCompare(b)))
}

/**
 * 걸러진 내역([from, to)): 전체 vid → 표식(drop) → 1이벤트뿐(모든 날 이벤트 < MIN_DAY_EVENTS) → 수동만(상호작용·체류 문턱 없음) → 외부.
 * 한 vid는 한 칸에만 들어간다(앞 칸 우선). all = marked + oneEvent + passive + external.
 */
export function externalFunnel(rows, { drop = new Set(), from = -Infinity, to = Infinity } = {}) {
  const by = new Map() // vid → {maxN, ok}
  for (const vids of dayStats(rows, { from, to }).values())
    for (const [v, g] of vids) {
      const x = by.get(v) ?? { maxN: 0, ok: false }
      x.maxN = Math.max(x.maxN, g.n)
      x.ok ||= qualifies(g)
      by.set(v, x)
    }
  const f = { all: by.size, marked: 0, oneEvent: 0, passive: 0, external: 0 }
  for (const [v, x] of by) {
    if (drop.has(v)) f.marked++
    else if (x.ok) f.external++
    else if (x.maxN < MIN_DAY_EVENTS) f.oneEvent++
    else f.passive++
  }
  return f
}

const unionOf = (byDayMap) => new Set([...byDayMap.values()].flatMap((s) => [...s]))

/**
 * 외부 사람 요약: 24h·7일(시간 칸 시작 기준 롤링, 그 안에서 UTC일마다 판정한 vid의 합집합) · 직전 7일 · 재방문(7일 안 2일 이상 외부 사람, #236 보조)
 * · 완결 UTC일 14일 일별 + 오늘(진행 중). rows는 15일 창이어야 14일 일별이 다 찬다.
 */
export function externalSummary(rows, { drop = new Set(), asOf = Date.now(), days = 14 } = {}) {
  const DAY = 86_400_000
  const d7 = externalByDay(rows, { drop, from: asOf - 7 * DAY })
  const perDay = externalByDay(rows, { drop })
  const today = new Date(asOf).toISOString().slice(0, 10)
  const series = []
  for (let i = days; i >= 1; i--) {
    const d = new Date(Date.parse(`${today}T00:00:00Z`) - i * DAY).toISOString().slice(0, 10)
    series.push({ day: d, n: perDay.get(d)?.size ?? 0 })
  }
  const seen = new Map()
  for (const s of d7.values()) for (const v of s) seen.set(v, (seen.get(v) ?? 0) + 1)
  return {
    funnel7: externalFunnel(rows, { drop, from: asOf - 7 * DAY }),
    h24: unionOf(externalByDay(rows, { drop, from: asOf - DAY })).size,
    d7: unionOf(d7).size,
    prev7: unionOf(externalByDay(rows, { drop, from: asOf - 14 * DAY, to: asOf - 7 * DAY })).size,
    revisit: [...seen.values()].filter((k) => k >= 2).length,
    days: series,
    today: { day: today, n: perDay.get(today)?.size ?? 0 },
  }
}

/** 외부 사람 표 줄(맨 위 표 첫 줄) + 아래 줄들(주간·일별·정의). */
export function formatExternal(s) {
  const diff = s.prev7 ? ` (${s.d7 >= s.prev7 ? '+' : ''}${Math.round(((s.d7 - s.prev7) / s.prev7) * 100)}%)` : ''
  return {
    row: `| 외부 사람(#642) | ${s.h24} | ${s.d7} |`,
    lines: [
      `주간 외부 사람(최근 7일 distinct, #642): ${s.d7}명 · 직전 7일 ${s.prev7}명${diff} · 그중 2일 이상 온 사람 ${s.revisit}명(재방문 보조, #236)`,
      `외부 사람 일별(UTC, 완결 ${s.days.length}일): ${s.days.map((d) => `${d.day.slice(5)}=${d.n}`).join(' · ')} · 오늘 ${s.today.day.slice(5)}(진행 중)=${s.today.n}`,
      EXTERNAL_DEFINITION,
      ...(s.funnel7
        ? [`- 7일 걸러진 vid: 전체 ${s.funnel7.all}명 → 표식(내부·qa·봇·게시 전 태그) −${s.funnel7.marked} · 1이벤트뿐 −${s.funnel7.oneEvent} · 수동만(상호작용·dwell 문턱 없음) −${s.funnel7.passive} → 외부 ${s.funnel7.external}명`]
        : []),
    ],
  }
}

/** 지표 파일에 매번 남기는 정의 1줄. */
export const EXTERNAL_DEFINITION = `- 외부 사람 = 표식 vid(${MARK_LOOKBACK_DAYS}일 안 한 번이라도 blob7='internal'·?ref=qa·봇 UA → 그 vid의 모든 이벤트)·게시 전 태그 vid·'anon'을 뺀 vid 중, 같은 UTC일에 이벤트 ≥${MIN_DAY_EVENTS}건 + (상호작용 ≥1건 또는 dwell ≥${DWELL_MIN}초). 24h·7일은 시간 칸 시작 기준 롤링, AE 표본 근사(하한).`

/** GSC 주간 값 오너 입력 파일(저장소 루트 기준). 맨 아래 줄이 최신. */
export const GSC_INPUT = 'docs/daily/seo/gsc.md'
const GSC_LABEL = 'GSC 색인·노출(오너 입력, 주 1회)'
/** 입력이 이 날수보다 오래되면 이번 주 입력 없음으로 본다. */
export const GSC_STALE_DAYS = 7

/** gsc.md 표 칸 수(입력일 뒤) — 색인 · sitemap URL · 노출(7일) · 노출>0 일수(7일) · 클릭(7일) · 메모 */
export const GSC_CELLS = 6

/**
 * GSC 오너 입력 표(gsc.md 본문, 없으면 null) → 날짜 줄 전부(날짜 오름차순) [{ date, cells, index, sitemap, impressions, impressionDays, clicks }].
 * cells = 입력일 뒤 칸 수(끝 `|` 뒤 빈칸 제외 — 온전한 줄은 GSC_CELLS). 숫자 칸은 모르는 칸 `-`·빈칸 = null.
 * 숫자 칸만 읽고 메모 등 글자는 읽지 않는다(사용자 입력은 데이터). check:ready G1·G2(D-1212-01 ③)가 줄마다 입력 오류를 가린다.
 */
export function gscRows(text) {
  return String(text ?? '')
    .split('\n')
    .map((l) => /^\|\s*(\d{4}-\d{2}-\d{2})\s*\|(.*)$/.exec(l.trim()))
    .filter(Boolean)
    .map((m) => {
      const parts = m[2].split('|').map((c) => c.trim())
      if (parts.length > 1 && parts[parts.length - 1] === '' && m[2].trimEnd().endsWith('|')) parts.pop()
      const n = (i) => {
        const v = (parts[i] ?? '').replace(/,/g, '')
        return /^\d+$/.test(v) ? Number(v) : null
      }
      const [index, sitemap, impressions, impressionDays, clicks] = [0, 1, 2, 3, 4].map(n)
      return { date: m[1], cells: parts.length, index, sitemap, impressions, impressionDays, clicks }
    })
    .filter((r) => !Number.isNaN(Date.parse(`${r.date}T00:00:00Z`)))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** gscRows의 맨 늦은 줄 { date, index, sitemap, impressions, impressionDays, clicks } 또는 null — gscLine(지표 1줄)이 쓴다 */
export function gscLatest(text) {
  const rows = gscRows(text)
  if (!rows.length) return null
  const { date, index, sitemap, impressions, impressionDays, clicks } = rows[rows.length - 1]
  return { date, index, sitemap, impressions, impressionDays, clicks }
}

/**
 * GSC 오너 입력 1줄. text = gsc.md 본문(없으면 null). 표 줄 `| YYYY-MM-DD | 색인 | sitemap URL | 노출(7일) | 노출>0 일수 | 클릭(7일) | 메모 |`
 * 중 날짜가 가장 늦은 줄을 쓴다. 숫자 칸만 옮기고 메모 등 글자는 옮기지 않는다(사용자 입력은 데이터).
 */
export function gscLine(text, { asOf = Date.now() } = {}) {
  const last = gscLatest(text)
  if (!last) return `${GSC_LABEL}: 오너 입력 없음 — ${GSC_INPUT}에 한 줄`
  const { index: idx, sitemap: sm, impressions: imp, impressionDays: impDays, clicks: clk } = last
  const show = (v) => (v == null ? '—' : String(v))
  const ratio = idx != null && sm ? ` (${Math.round((idx / sm) * 100)}%)` : ''
  const value = `색인 ${show(idx)}/${show(sm)} sitemap URL${ratio} · 노출(7일) ${show(imp)} · 노출>0 ${show(impDays)}/7일 · 클릭(7일) ${show(clk)} — ${last.date} 입력`
  const age = Math.floor((asOf - Date.parse(`${last.date}T00:00:00Z`)) / 86_400_000)
  return age > GSC_STALE_DAYS ? `${GSC_LABEL}: 오너 입력 없음(이번 주) · 마지막 ${value}` : `${GSC_LABEL}: ${value}`
}

// ───────────────────────── #248 유입 출처 분류 · 첫 화면 이탈 · Bing 판정 (D-1125-04 측정 1단계, D-1210-02 ⑤) ─────────────────────────
// 새 조회 0: daily-metrics.mjs가 이미 받는 refs 행(ref, vid, n — 외부 referrer 진입 이벤트, 7일)과 외부 사람 15일 행(hour, vid, event, n, dwell)을 다시 쓴다.

/** 출처 칸(출력 순서). */
export const SOURCE_KINDS = ['search', 'ai', 'social', 'direct', 'other']
const SOURCE_LABELS = { search: '검색', ai: 'AI', social: '소셜', direct: '직접', other: '기타' }
const SOURCE_HEAD = '유입 출처(7일)'

/** 호스트 규칙: 문자열 = 그 도메인과 하위 도메인(점 경계 — box.com은 x.com이 아니다), RegExp = 호스트 전체. */
const AI_RULES = [
  'chatgpt.com', 'chat.openai.com', 'perplexity.ai', 'claude.ai', 'gemini.google.com', 'bard.google.com', 'copilot.microsoft.com',
  'chat.deepseek.com', 'grok.com', 'you.com', 'poe.com', 'meta.ai', 'chat.mistral.ai',
]
const SEARCH_RULES = [
  /^(www\.|m\.)?google(\.[a-z]{2,3}){1,2}$/, // google.com·www.google.co.kr·google.com.ph — news.google.com 등 다른 서비스는 아님
  'com.google.android.googlequicksearchbox', // 안드로이드 구글 앱(android-app:// referrer)
  'bing.com', // bing.com·www.bing.com 분리는 호스트 내역·이탈 표에서(D-1210-02 ⑤)
  'search.naver.com', /^(www\.|m\.)?naver\.com$/, // blog·cafe.naver.com은 검색이 아니다(기타)
  'search.daum.net', /^(www\.|m\.)?daum\.net$/,
  'duckduckgo.com', 'search.yahoo.com', 'search.yahoo.co.jp', 'ecosia.org',
]
const SOCIAL_RULES = [
  'bsky.app', 'threads.net', 'threads.com', 'x.com', 't.co', 'twitter.com', 'reddit.com', 'youtube.com', 'youtu.be',
  'facebook.com', 'instagram.com', // 카드 목록 밖이지만 지표에 실제로 온다(m.facebook.com 등)
]
const matchHost = (host, rule) => (typeof rule === 'string' ? host === rule || host.endsWith(`.${rule}`) : rule.test(host))
const anyRule = (host, rules) => rules.some((r) => matchHost(host, r))

/**
 * referrer 문자열 → 'search' | 'ai' | 'social' | 'direct' | 'other'.
 * 빈 값·자기 주소(worker가 referrer 없는 진입을 referer 헤더 = 지금 페이지 주소로 채운다)는 직접. `utm_source`가 AI 도메인이면
 * 어느 주소든 AI(AI 앱은 링크에 utm_source=chatgpt.com을 붙인다). AI를 검색보다 먼저 본다(gemini.google.com). 주소가 아니면 기타.
 */
export function classifySource(ref) {
  const s = String(ref ?? '').trim()
  if (!s) return 'direct'
  let u
  try {
    u = new URL(s)
  } catch {
    return 'other'
  }
  const utm = (u.searchParams.get('utm_source') ?? '').trim().toLowerCase()
  if (utm && anyRule(utm, AI_RULES)) return 'ai'
  const host = u.hostname.toLowerCase().replace(/\.$/, '')
  if (!host || SELF_HOSTS.includes(host)) return 'direct'
  if (anyRule(host, AI_RULES)) return 'ai'
  if (anyRule(host, SEARCH_RULES)) return 'search'
  if (anyRule(host, SOCIAL_RULES)) return 'social'
  return 'other'
}

const hostOf = (ref) => {
  try {
    return new URL(String(ref ?? '').trim()).hostname.toLowerCase() || '(호스트 없음)'
  } catch {
    return '(주소 아님)'
  }
}

/**
 * 외부 사람 행(hour, vid, event, n, dwell) 중 시간 칸 시작이 [from, to)인 것 → vid → {pv, view, other, dwellN, dwellMax, days}.
 * other = pageview·view·dwell 밖 모든 이벤트 수(PASSIVE_EVENTS의 game_error는 빼고 — 깨진 쪽에서 그냥 나가면 첫 화면 이탈). dwellMax는 dwell 이벤트 행의 값만 본다.
 * days = 기간 안 distinct UTC 날짜 수(카드 248, 회의 29 재방문 ≥2일 판정).
 */
export function entryStats(rows, { from = -Infinity, to = Infinity } = {}) {
  const m = new Map()
  for (const r of rows ?? []) {
    const vid = r.vid ? String(r.vid) : ''
    const t = toMs(r.hour)
    if (!vid || !(t >= from && t < to)) continue
    let g = m.get(vid)
    if (!g) m.set(vid, (g = { pv: 0, view: 0, other: 0, dwellN: 0, dwellMax: 0, _days: new Set() }))
    const d = dayOf(r.hour)
    if (d) g._days.add(d)
    const e = String(r.event ?? '')
    if (e === 'pageview') g.pv += num(r.n)
    else if (e === 'view') g.view += num(r.n)
    else if (e === 'dwell') {
      g.dwellN += num(r.n)
      g.dwellMax = Math.max(g.dwellMax, num(r.dwell))
    } else if (!PASSIVE_EVENTS.includes(e)) g.other += num(r.n)
  }
  const out = new Map()
  for (const [vid, g] of m) out.set(vid, { pv: g.pv, view: g.view, other: g.other, dwellN: g.dwellN, dwellMax: g.dwellMax, days: g._days.size })
  return out
}

/** 외부 referrer 호스트 × 착지 slug(행: ref, slug, vid, n) — distinct vid 많은 순 상위 limit(카드 248, D-1209-07 ⑨·회의 29). */
export function externalHostSlugs(rows, limit = 15) {
  const m = new Map()
  for (const r of rows ?? []) {
    const host = refHost(r.ref)
    if (!host) continue
    const slug = String(r.slug ?? '').trim() || '(없음)'
    const key = `${host}\0${slug}`
    let g = m.get(key)
    if (!g) m.set(key, (g = { host, slug, vids: new Set(), events: 0 }))
    g.events += num(r.n)
    if (r.vid) g.vids.add(String(r.vid))
  }
  return [...m.values()]
    .map((g) => ({ host: g.host, slug: g.slug, vids: g.vids.size, events: g.events }))
    .sort((a, b) => b.vids - a.vids || b.events - a.events || a.host.localeCompare(b.host) || a.slug.localeCompare(b.slug))
    .slice(0, limit)
}

/**
 * 첫 화면 이탈(한 vid, 7일): pageview 1건(같은 착지 게임 페이지의 view 1건까지 진입으로 본다)·다른 이벤트 0일 때
 * dwell 이벤트가 없으면 'none', 있고 최댓값 < DWELL_MIN이면 'short'(0초도 short). 다른 slug로 옮기면 pageview·view가 2건 이상이라 null.
 * 외부 사람 행이 없으면 'missing'.
 */
export function exitKind(g) {
  if (!g) return 'missing'
  if (g.pv !== 1 || g.view > 1 || g.other > 0) return null
  if (!g.dwellN) return 'none'
  return g.dwellMax < DWELL_MIN ? 'short' : null
}

/**
 * refs 행 → 출처별 distinct vid(vids)·이벤트(events), 검색·AI 호스트 내역(hosts), 출처·호스트별 vid 집합(sets·hostSets — 이탈 표용).
 * entry(entryStats 결과)가 있으면 직접 = (진입 vid ∪ 자기 주소 refs vid) 중 외부 출처 행이 하나도 없는 vid, 없으면 null(측정 없음).
 * 한 vid가 두 출처로 오면 두 칸에 다 센다.
 */
export function sourceSplit(refRows, { entry = null } = {}) {
  const sets = Object.fromEntries(SOURCE_KINDS.map((k) => [k, new Set()]))
  const events = Object.fromEntries(SOURCE_KINDS.map((k) => [k, 0]))
  const byKind = Object.fromEntries(SOURCE_KINDS.map((k) => [k, []]))
  for (const r of refRows ?? []) {
    const kind = classifySource(r.ref)
    events[kind] += num(r.n)
    if (r.vid) sets[kind].add(String(r.vid))
    byKind[kind].push(r)
  }
  const hostSets = new Map()
  for (const kind of ['search', 'ai'])
    for (const r of byKind[kind]) {
      if (!r.vid) continue
      const key = `${kind} ${hostOf(r.ref)}`
      if (!hostSets.has(key)) hostSets.set(key, new Set())
      hostSets.get(key).add(String(r.vid))
    }
  const external = new Set(['search', 'ai', 'social', 'other'].flatMap((k) => [...sets[k]]))
  let direct = null
  if (entry) {
    const cand = new Set(sets.direct)
    for (const [v, g] of entry) if (g.pv + g.view > 0) cand.add(v)
    direct = [...cand].filter((v) => !external.has(v)).length
  }
  const vids = Object.fromEntries(SOURCE_KINDS.map((k) => [k, sets[k].size]))
  vids.direct = direct
  const detail = (kind) => groupCount(byKind[kind], (r) => hostOf(r.ref)).sort(byVidsDesc)
  return { vids, events, hosts: { search: detail('search'), ai: detail('ai') }, sets, hostSets }
}

/** Bing 판정 문턱(%, D-1210-02 ⑤ 사전 등록): bing.com vid 중 이 비율 이상이 'dwell 없음' 이탈이면 봇성. 정수 비교(소수 오차 0). */
export const BING_BOT_PCT = 70
const BING_HEAD = `Bing 판정(D-1210-02 ⑤ 사전 등록 — bing.com vid의 ≥${BING_BOT_PCT}%가 pageview 1건·dwell 없음·다른 이벤트 0이면 봇성)`
const NO_EXT = '측정 없음(외부 사람 행 없음)'

function exitCounts(vids, stats) {
  const c = { n: vids.size, missing: 0, none: 0, short: 0, revisit: 0 }
  for (const v of vids) {
    const g = stats.get(v)
    const k = exitKind(g)
    if (k) c[k]++
    if (g && (g.days ?? 0) >= 2) c.revisit++
  }
  return c
}

function bingLine(s, stats) {
  const bing = s.hostSets.get('search bing.com') ?? new Set()
  const www = s.hostSets.get('search www.bing.com') ?? new Set()
  let den = 0
  let bot = 0
  let strict = 0
  for (const v of bing) {
    const g = stats.get(v)
    if (!g) continue
    den++
    if (exitKind(g) === 'none') bot++
    if (g.pv === 1 && g.view === 0 && g.other === 0 && !g.dwellN) strict++
  }
  if (!den) return `${BING_HEAD}: bing.com 진입 vid ${bing.size}명${bing.size ? '(외부 사람 행 없음)' : ''} — 판정 없음`
  const missing = bing.size - den ? ` (행 없음 ${bing.size - den}명 뺌)` : ''
  const share = `${bot}/${den} (${Math.round((bot / den) * 100)}%${den < MIN_SAMPLE ? ', 표본 부족' : ''})${missing}`
  if (bot * 100 >= den * BING_BOT_PCT) {
    const otherSearch = new Set([...s.hostSets].filter(([k]) => k.startsWith('search ') && k !== 'search bing.com').flatMap(([, vs]) => [...vs]))
    const bingOnly = [...bing].filter((v) => !otherSearch.has(v)).length
    return `${BING_HEAD}: ${share} → 봇성: Bing 사람 기준선은 www.bing.com만(${www.size}명) · 검색 사람 기준 ${s.vids.search - bingOnly}명(bing.com으로만 온 vid 뺌) · 엄격 셈(view까지 0) ${strict}/${den}`
  }
  return `${BING_HEAD}: ${share} → 봇성 기준 미달: bing.com도 사람 기준선에 남는다 · 엄격 셈(view까지 0) ${strict}/${den}`
}

/**
 * 지표 파일 절(#248): 유입 출처 줄 · 검색/AI 호스트 내역 · 정의 → 첫 화면 이탈 표(검색·AI는 호스트별 + 출처 합) · Bing 판정 · 정의.
 * refRows = refs 행(표식·게시 전 태그 vid를 뺀 것, 조회 실패면 null) · extRows = 외부 사람 15일 행(표식·게시 전 태그 vid를 뺀 것, 없으면 null).
 * 자기 실패는 '측정 없음' 1줄(throw 0). AI는 0이어도 줄·행을 찍는다(기준선). vid·경로 원값은 쓰지 않는다(호스트만).
 */
export function sourceSection(refRows, { extRows = null, asOf = Date.now(), err = '' } = {}) {
  try {
    if (!refRows) return `${SOURCE_HEAD}: 측정 없음(${err || '외부 referrer 행 없음'})`
    const stats = extRows ? entryStats(extRows, { from: asOf - 7 * 86_400_000 }) : null
    const s = sourceSplit(refRows, { entry: stats })
    const cell = (k) => (s.vids[k] == null ? `${SOURCE_LABELS[k]} 측정 없음` : `${SOURCE_LABELS[k]} ${s.vids[k]}`)
    const landings = externalHostSlugs(refRows, 15)
    const landingList = landings.map((x) => `${x.host}→${x.slug}=${x.vids}명/${x.events}`).join(' · ') || '없음'
    const out = [
      `${SOURCE_HEAD}: ${SOURCE_KINDS.map(cell).join(' · ')}`,
      `검색 내역(7일, 사람/이벤트): ${list(s.hosts.search.slice(0, 10))}`,
      `AI 내역(7일, 사람/이벤트): ${list(s.hosts.ai.slice(0, 10))}`,
      `외부 referrer 호스트 × 착지 slug(7일, 사람/이벤트): ${landingList}`,
      `- 유입 출처 = 위 외부 referrer 행의 distinct vid(한 사람이 두 출처면 두 칸). 직접 = 같은 7일 외부 사람 행(#642)의 진입(pageview·view) vid 중 외부 referrer가 한 번도 없는 vid. 자기 주소 착지의 utm_source=chatgpt.com은 refs 조회가 자기 주소를 빼서 지금은 직접에 남는다.`,
    ]
    if (!stats) {
      out.push(`첫 화면 이탈: ${NO_EXT}`, `${BING_HEAD}: ${NO_EXT}`)
      return out.join('\n')
    }
    out.push(`\n### 첫 화면 이탈 — 외부 referrer 진입 vid, 7일 (#248, D-1210-02 ⑤)\n`)
    out.push('| 출처 | 사람(vid) | 행 없음 | 이탈: dwell 없음 | 이탈: dwell <10초 | 이탈 비율 | 재방문(≥2일) |\n|---|---:|---:|---:|---:|---|---|')
    const row = (label, vids) => {
      const c = exitCounts(vids, stats)
      const den = c.n - c.missing
      return `| ${label} | ${c.n} | ${c.missing} | ${c.none} | ${c.short} | ${rateCell(ratio(c.none + c.short, den))} | ${rateCell(ratio(c.revisit, den))} |`
    }
    for (const kind of ['search', 'ai', 'social', 'other']) {
      if (s.hosts[kind]) for (const h of s.hosts[kind].slice(0, 10)) out.push(row(`${SOURCE_LABELS[kind]} · ${h.key}`, s.hostSets.get(`${kind} ${h.key}`) ?? new Set()))
      out.push(row(`${SOURCE_LABELS[kind]} 합`, s.sets[kind]))
    }
    out.push('', bingLine(s, stats))
    out.push(
      `- 첫 화면 이탈 = 7일 안 pageview 1건(같은 착지 게임 페이지의 view 1건까지 진입)·다른 이벤트 0. dwell 이벤트가 없으면 'dwell 없음', 있고 최댓값 <${DWELL_MIN}초면 'dwell <${DWELL_MIN}초'. 다른 slug로 옮기면 pageview·view가 2건 이상이라 이탈이 아니다. 재방문(≥2일) = 7일 안 외부 사람 행에 distinct UTC 날짜 ≥2일 등장한 vid. 외부 사람 행에 없는 vid는 '행 없음'으로 따로 세고 비율 분모에서 뺀다.`,
    )
    return out.join('\n')
  } catch (e) {
    return `${SOURCE_HEAD}: 측정 없음(${e?.name ?? 'Error'})`
  }
}

/** AE 표본 배수 MAX(_sample_interval) 1줄(카드 248, 회의 29 — E3 n 1~2명 판정 표본 왜곡 확인용). */
export function sampleIntervalLine(rows) {
  const head = 'AE 표본 배수 MAX(_sample_interval, 7일)'
  if (!Array.isArray(rows)) return `${head}: 측정 없음`
  if (!rows.length) return `${head}: 0건(행 없음)`
  let max = 0
  for (const r of rows) {
    const v = Number(r?.max_si ?? r?._sample_interval)
    if (Number.isFinite(v) && v > max) max = v
  }
  if (!max) return `${head}: 측정 없음`
  return max === 1
    ? `${head}: 1 (비표본 — n 1~2명 판정 표본 왜곡 없음)`
    : `${head}: ${max} (표본 개입 — n 1~2명 판정 표본 왜곡 주의)`
}

/** 말랑 s4·s5 사람 vid 대조(카드 248, 회의 29 — sl_win_s4 vs unlock_s5 불일치 확인). */
export function slimeS4S5Stats(rows) {
  const evs = ['sl_win_s4', 'unlock_s5', 'sl_win_s5', 'unlock_s4']
  const sets = Object.fromEntries(evs.map((e) => [e, new Set()]))
  const events = Object.fromEntries(evs.map((e) => [e, 0]))
  for (const r of rows ?? []) {
    const e = String(r?.event ?? '')
    if (!(e in sets)) continue
    events[e] += num(r.n)
    if (r.vid && r.vid !== 'anon') sets[e].add(String(r.vid))
  }
  const unlockOnlyVids = [...sets.unlock_s5].filter((v) => !sets.sl_win_s4.has(v)).length
  return {
    winS4: { vids: sets.sl_win_s4.size, events: events.sl_win_s4 },
    unlockS5: { vids: sets.unlock_s5.size, events: events.unlock_s5 },
    winS5: { vids: sets.sl_win_s5.size, events: events.sl_win_s5 },
    unlockS4: { vids: sets.unlock_s4.size, events: events.unlock_s4 },
    unlockOnlyVids,
  }
}

/** 말랑 s4·s5 사람 vid 대조 1줄(카드 248, 회의 29). vid 원값 미출력, 분모 <30 표본 부족 표기. */
export function slimeS4S5Line(rows, { err = '' } = {}) {
  const head = '말랑 s4·s5 사람 대조(7일, distinct vid)'
  if (!rows) return `${head}: 측정 없음(${err || '조회 실패'})`
  const s = slimeS4S5Stats(rows)
  return `${head}: sl_win_s4 ${s.winS4.vids}명/${s.winS4.events} · unlock_s5 ${s.unlockS5.vids}명/${s.unlockS5.events} · sl_win_s5 ${s.winS5.vids}명/${s.winS5.events} · unlock_s5만(sl_win_s4 없음) ${s.unlockOnlyVids}명 (${rateCell(ratio(s.unlockOnlyVids, s.unlockS5.vids))})`
}

/**
 * 말랑 사람 수 퍼널 7일 요약(카드 598, D-1210-04 ⑥): sl_daily_start vid → 4·5단계 win/fail → sl_daily_complete → sl_return_d1.
 * - 표식·게시 전 태그(drop), 빈 vid·'anon', 12-14 교체 시각(publicAt) 전 및 fromDay 이전 행을 뺀다.
 * - vid 원값은 반환하지 않는다(개수·비율만). 판정 미사용(12-29 판독 첨부용).
 */
export function slimeFunnel(rows, { drop = new Set(), fromDay = '', publicAt = SLIME_CUTOVER_AT } = {}) {
  const pub = toMs(publicAt)
  const sets = {
    start: new Set(),
    s4Win: new Set(),
    s4Fail: new Set(),
    s5Win: new Set(),
    s5Fail: new Set(),
    complete: new Set(),
    returnD1: new Set(),
  }
  const before = { vids: new Set(), events: 0 }
  for (const r of rows ?? []) {
    if (r.slug !== undefined && r.slug !== 'slime-slide') continue
    const vid = r.vid ? String(r.vid) : ''
    if (!vid || vid === 'anon' || drop.has(vid)) continue
    const t = toMs(r.minute)
    if (Number.isNaN(t)) continue
    if (t < pub) {
      before.vids.add(vid)
      before.events += num(r.n)
      continue
    }
    if (fromDay && dayOf(r.minute) < fromDay) continue
    const ev = String(r.event ?? '')
    if (ev === 'sl_daily_start') sets.start.add(vid)
    else if (ev === 'sl_win_s4') sets.s4Win.add(vid)
    else if (/^sl_f_.+_s4$/.test(ev)) sets.s4Fail.add(vid)
    else if (ev === 'sl_win_s5') sets.s5Win.add(vid)
    else if (/^sl_f_.+_s5$/.test(ev)) sets.s5Fail.add(vid)
    else if (ev === 'sl_daily_complete') sets.complete.add(vid)
    else if (ev === 'sl_return_d1') sets.returnD1.add(vid)
  }
  const den = sets.start.size
  return {
    start: den,
    s4Win: ratio(inter(sets.start, sets.s4Win), den),
    s4Fail: ratio(inter(sets.start, sets.s4Fail), den),
    s5Win: ratio(inter(sets.start, sets.s5Win), den),
    s5Fail: ratio(inter(sets.start, sets.s5Fail), den),
    complete: ratio(inter(sets.start, sets.complete), den),
    returnD1: ratio(inter(sets.start, sets.returnD1), den),
    beforePublic: { vids: before.vids.size, events: before.events },
  }
}

/** 말랑 사람 수 퍼널 7일 요약 + 주의사항 3건(카드 598, D-1210-04 ⑥). 자동 판정 문구 0, vid 원값 0. */
export function formatSlimeFunnel(summary) {
  const head = '말랑 사람 수 퍼널(7일, distinct vid, 12-14 교체 판 포함 · 판정 미사용)'
  if (!summary) return `${head}: 측정 없음`
  return [
    `${head}: sl_daily_start ${summary.start}명 → 4단계 승 ${rateCell(summary.s4Win)} · 패 ${rateCell(summary.s4Fail)} → 5단계 승 ${rateCell(summary.s5Win)} · 패 ${rateCell(summary.s5Fail)} → sl_daily_complete ${rateCell(summary.complete)} → sl_return_d1 ${rateCell(summary.returnD1)}`,
    `- ${SLIME_FUNNEL_CAVEATS}`,
  ].join('\n')
}
