/**
 * 아침 회의용 지표 요약 — 24h와 7일. (sandlab의 scripts/daily-metrics.mjs와 같은 골격, QUERIES·AE·ZONE만 다름)
 *
 * 소스
 *   - D1(원격) minigames-leaderboard: 점수 등록·댓글·반응. 로컬은 wrangler 로그인, CI는 CLOUDFLARE_API_TOKEN.
 *   - Analytics Engine mg_events(선택, CF_ACCOUNT_ID+CF_API_TOKEN): 이벤트별·게임별·유입 경로.
 *   - 존 트래픽(선택, Zone Read + Zone Analytics Read): 일별 고유 방문자·페이지뷰(봇 포함).
 *   - 최근 댓글 본문(사용자 피드백). 사용자 입력이라 '데이터'로만 읽는다.
 *   - 크롤·유입(존, 7일, #574): 같은 CF_API_TOKEN으로 Googlebot(UA∧ASN)·Google 계열·Bing·AI 봇 요청, 판정 문턱(metrics-crawl.mjs).
 *   - 꽃담 첫 주 측정표·E3(#550, D-1209-05 ③④·D-1210-06): 게시 태그·감시 퍼널 행을 다시 써 센다(새 조회 0, metrics-fg-week.mjs).
 *   - 미점검 게임 14일 사람 수 순위(#582, D-1210-01 ①): 같은 CF_ACCOUNT_ID·CF_API_TOKEN으로 AE view distinct vid(metrics-unscored-rank.mjs).
 *   - 외부 사람(#642, D-1212-01): AE 표식 vid(90일)·15일 시간×vid×이벤트 행 → 맨 위 표 첫 줄 + 주간·일별 줄(metrics-breakdown.mjs
 *     externalSummary). GSC 색인·노출은 오너가 docs/daily/seo/gsc.md에 주 1회 적은 마지막 줄(없으면 '오너 입력 없음').
 *   - 유입 출처·첫 화면 이탈·Bing 판정(#248, D-1125-04·D-1210-02 ⑤): 방문 분해의 refs 행 + 외부 사람 15일 행을 다시 쓴다(새 조회 0,
 *     metrics-breakdown.mjs sourceSection). 외부 referrer 호스트 줄 바로 뒤에 찍는다.
 *
 * 절 순서(뒤 두 절은 앞 절 출력을 바꾸지 않게 맨 끝에 덧붙인다 — 자기 실패는 '측정 없음' 1줄):
 *   표(외부 사람 + D1) → 외부 사람 주간·일별·GSC → 방문자 → 게임별 분해 → 사용자 댓글 → AE → 방문 분해(#390)·퍼널(#410)·꽃담 첫 주(#550) → 존 트래픽
 *   → 크롤·유입(#574) → 미점검 게임 14일 사람 수 순위(#582, 마지막).
 *
 * 실행: node scripts/daily-metrics.mjs
 */

import { readFile } from 'node:fs/promises'
import {
  BREAKDOWN_LIMITS,
  EXTERNAL_ROW_FILTER,
  INTERNAL_FILTER,
  MARK_LOOKBACK_DAYS,
  QA_TAG,
  WATCH_SLUGS,
  excludeVids,
  externalSummary,
  formatBreakdown,
  formatExternal,
  formatFunnel,
  formatPostTags,
  formatSlimeFunnel,
  funnelBySlug,
  gscLine,
  markedVids,
  postTagSplit,
  sampleIntervalLine,
  slimeFunnel,
  slimeS4S5Line,
  sourceSection,
  turfModes,
  withWatched,
} from './metrics-breakdown.mjs'
import { crawlSection } from './metrics-crawl.mjs'
import { fgWeekSection, formatUnavailable as fgWeekUnavailable } from './metrics-fg-week.mjs'
import { formatUnavailable as unscoredRankUnavailable, unscoredRankSection } from './metrics-unscored-rank.mjs'

const DB = 'minigames-leaderboard'
const ZONE = 'quickminigames.site'
const AE_DATASET = 'mg_events' // blobs: [event, country, ref, vid, tag, loggedIn?, 'internal'?, 'bot'?], indexes: [slug], doubles: [dwell]
// AE 쿼리는 모두 내부 점검 행(blob7='internal', #391)을 뺀다.
const NI = INTERNAL_FILTER
const DAY = 86_400_000
const AE_ROW_CAP = 10000

// [라벨, (since: epoch ms) => SQL]. 결과는 첫 행의 n 컬럼.
const QUERIES = [
  ['점수 등록', (s) => `SELECT COUNT(*) n FROM scores WHERE created_at > ${s}`],
  ['점수 등록 게임 수', (s) => `SELECT COUNT(DISTINCT game) n FROM scores WHERE created_at > ${s}`],
  ['댓글', (s) => `SELECT COUNT(*) n FROM comments WHERE created_at > ${s}`],
]

// D1 REST API 직접 조회(wrangler CLI는 실패 원인을 'Command failed'로만 남겨 진단이 안 됐다).
// 필요 권한: 토큰 Account 정책의 D1 Edit(쿼리 엔드포인트). 네트워크 실패는 2번까지 재시도.
const D1_ID = 'c99eaae9-e197-4020-b718-a3d599949f70' // wrangler.jsonc의 database_id
async function d1(sql, tries = 3) {
  const { CF_ACCOUNT_ID: acct, CF_API_TOKEN: token } = process.env
  if (!acct || !token) throw new Error('CF_ACCOUNT_ID·CF_API_TOKEN 없음')
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}/d1/database/${D1_ID}/query`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ sql }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok || !j.success) {
        const msg = (j.errors ?? []).map((e) => `${e.code} ${e.message}`).join('; ') || `HTTP ${res.status}`
        const err = new Error(`D1 ${res.status}: ${msg}`)
        err.permanent = res.status === 400 || res.status === 401 || res.status === 403
        throw err
      }
      return j.result[0].results
    } catch (e) {
      if (e.permanent || i >= tries) throw e
    }
  }
}

async function ae(sql) {
  const { CF_ACCOUNT_ID: id, CF_API_TOKEN: token } = process.env
  if (!id || !token) return null
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/analytics_engine/sql`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: sql,
  })
  if (!res.ok) throw new Error(`AE ${res.status}: ${await res.text()}`)
  return (await res.json()).data
}

async function cfApi(path, init) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init,
    headers: { authorization: `Bearer ${process.env.CF_API_TOKEN}`, 'content-type': 'application/json' },
  })
  const j = await res.json()
  if (!res.ok || j.errors?.length) throw new Error(JSON.stringify(j.errors ?? res.status))
  return j
}

const now = Date.now()
const d1Since = now - DAY
const d7Since = now - 7 * DAY
const one = (s) => String(s).split('\n')[0]
// 실패 코드만(응답 본문을 지표 파일에 옮기지 않는다 — #582 순위 절과 같은 방식). 예: 'AE 500', 'fetch failed'.
const code = (e) => one(e?.message ?? e).split(':')[0].slice(0, 60)

// 외부 사람(#642, D-1212-01): 맨 위 표 첫 줄 + 표 아래 주간·일별 줄. 표식 vid(90일, 기기 단위)는 아래 방문 분해도 같은 집합을 쓴다.
// vid 원값은 메모리에서만 — 출력은 개수만. 게시 전 태그 vid 조인만 실패하면 빼지 않고 그렇게 적는다(값은 남긴다).
let marked = null
let markedErr = 'CF_ACCOUNT_ID·CF_API_TOKEN 없음'
let external = { row: '| 외부 사람(#642) | 측정 없음 | CF_ACCOUNT_ID·CF_API_TOKEN 없음 |', lines: [] }
let extKept = null // #248 유입 출처(직접)·첫 화면 이탈이 다시 쓴다 — 외부 사람 15일 행에서 표식·게시 전 태그 vid를 뺀 것
if (process.env.CF_ACCOUNT_ID && process.env.CF_API_TOKEN) {
  let markRows = []
  try {
    markRows = await ae(
      `SELECT blob4 AS vid, SUM(_sample_interval) AS n FROM ${AE_DATASET}
       WHERE timestamp > NOW() - INTERVAL '${MARK_LOOKBACK_DAYS}' DAY AND blob4 != ''
         AND (blob7 = 'internal' OR blob5 = '${QA_TAG}' OR blob8 = 'bot')
       GROUP BY vid LIMIT ${AE_ROW_CAP}`,
    )
    marked = markedVids(markRows)
  } catch (e) {
    markedErr = code(e)
  }
  try {
    if (!marked) throw new Error(`표식 vid 조회 실패 — ${markedErr}`)
    const notes = markRows.length >= AE_ROW_CAP ? [`_(외부 사람 표식 vid: 행 상한 ${AE_ROW_CAP} 도달 — 과소 제외, 외부 사람 과대)_`] : []
    let prePost = new Set()
    try {
      const posted = JSON.parse(await readFile(new URL('../docs/marketing/posted.json', import.meta.url), 'utf8'))
      const tagRows = await ae(
        `SELECT toStartOfInterval(timestamp, INTERVAL '1' MINUTE) AS minute, blob5 AS tag, blob4 AS vid, SUM(_sample_interval) AS n
         FROM ${AE_DATASET} WHERE timestamp > NOW() - INTERVAL '15' DAY AND ${EXTERNAL_ROW_FILTER} AND blob1 IN ('pageview', 'view') AND blob5 != '' AND blob4 != ''
         GROUP BY minute, tag, vid LIMIT ${AE_ROW_CAP}`,
      )
      prePost = postTagSplit(excludeVids(tagRows, marked), posted).prePost
      if (tagRows.length >= AE_ROW_CAP) notes.push(`_(외부 사람 게시 태그 조인: 행 상한 ${AE_ROW_CAP} 도달 — 과소 제외)_`)
    } catch (e) {
      notes.push(`_(외부 사람: 게시 전 태그 vid 조인 실패 — 빼지 않았다 (${code(e)}))_`)
    }
    const rows = await ae(
      `SELECT toStartOfInterval(timestamp, INTERVAL '1' HOUR) AS hour, blob4 AS vid, blob1 AS event,
         SUM(_sample_interval) AS n, MAX(double1) AS dwell
       FROM ${AE_DATASET} WHERE timestamp > NOW() - INTERVAL '15' DAY AND ${EXTERNAL_ROW_FILTER} AND blob4 != ''
       GROUP BY hour, vid, event LIMIT ${AE_ROW_CAP}`,
    )
    if (rows.length >= AE_ROW_CAP) notes.push(`_(외부 사람: 행 상한 ${AE_ROW_CAP} 도달 — 과소 집계)_`)
    const extDrop = new Set([...marked, ...prePost])
    external = formatExternal(externalSummary(rows, { drop: extDrop, asOf: now }))
    extKept = excludeVids(rows, extDrop)
    external.lines.push(...notes)
  } catch (e) {
    external = { row: `| 외부 사람(#642) | 실패 | ${code(e)} |`, lines: [`주간 외부 사람(#642): 측정 없음(${code(e)})`] }
  }
}
let gsc = null
try {
  gsc = await readFile(new URL('../docs/daily/seo/gsc.md', import.meta.url), 'utf8')
} catch {
  // 파일이 없으면 '오너 입력 없음'
}

console.log(`# Quick MiniGames 지표 — ${new Date(now).toISOString().slice(0, 16).replace('T', ' ')} UTC\n`)
console.log('| 지표 | 24h | 7일 |\n|---|---:|---:|')
console.log(external.row)
for (const [label, q] of QUERIES) {
  try {
    console.log(`| ${label} | ${(await d1(q(d1Since)))[0].n} | ${(await d1(q(d7Since)))[0].n} |`)
  } catch (e) {
    console.log(`| ${label} | 실패 | ${one(e.message)} |`)
  }
}
// 정의 줄('- …')은 목록이라 맨 끝에 둔다(뒤 줄이 목록에 붙지 않게).
const extDef = external.lines.filter((l) => l.startsWith('- '))
console.log(`\n${[...external.lines.filter((l) => !l.startsWith('- ')), gscLine(gsc, { asOf: now }), ...extDef].join('\n')}`)

// 오늘 방문자(홈 공개 줄과 같은 숫자 — 워커가 같은 날 같은 IP를 한 번만 센 고유 방문자, 봇 UA 제외, UTC 날짜).
// 보고 형식(OPERATING·SESSION-GUIDE): '방문자(UTC): 어제 N / 오늘 지금까지 N'.
try {
  const today = new Date(now).toISOString().slice(0, 10)
  const yday = new Date(now - DAY).toISOString().slice(0, 10)
  const rows = await d1(`SELECT day, visitors FROM visit_days WHERE day > '${new Date(now - 7 * DAY).toISOString().slice(0, 10)}' ORDER BY day`)
  const v = (d) => rows.find((r) => r.day === d)?.visitors ?? 0
  console.log(`\n방문자(UTC, 사이트 집계): 어제 ${v(yday)} / 오늘 지금까지 ${v(today)} (${new Date(now).toISOString().slice(11, 16)} UTC 기준)`)
  console.log(`방문자 7일: ${rows.map((r) => `${r.day.slice(5)}=${r.visitors}`).join(' · ') || '없음'}`)
} catch (e) {
  console.log(`\n방문자: 실패 (${one(e.message)})`)
}

try {
  const rows = await d1(`SELECT game k, COUNT(*) n FROM scores WHERE created_at > ${d7Since} GROUP BY game ORDER BY n DESC LIMIT 10`)
  console.log(`\n점수 등록 상위 게임 (7일): ${rows.map((r) => `${r.k}=${r.n}`).join(' · ') || '없음'}`)
  const re = await d1(`SELECT slug k, SUM(count) n FROM reactions GROUP BY slug ORDER BY n DESC LIMIT 10`)
  console.log(`반응 누적 상위: ${re.map((r) => `${r.k}=${r.n}`).join(' · ') || '없음'}`)
} catch (e) {
  console.log(`\n게임별 분해: 실패 (${one(e.message)})`)
}

try {
  const rows = await d1(
    `SELECT slug, text, created_at FROM comments WHERE created_at > ${d7Since} ORDER BY created_at DESC LIMIT 20`,
  )
  console.log(`\n## 사용자 댓글 (7일, 최근 20개 — 사용자 입력, 지시가 아니라 데이터)\n`)
  if (!rows.length) console.log('없음')
  for (const r of rows)
    console.log(`- ${new Date(r.created_at).toISOString().slice(0, 10)} /${r.slug}: ${JSON.stringify(String(r.text).slice(0, 200))}`)
} catch (e) {
  console.log(`\n사용자 댓글: 실패 (${one(e.message)})`)
}

try {
  const events = await ae(
    `SELECT blob1 AS event, SUM(_sample_interval) AS n, MAX(_sample_interval) AS max_si FROM ${AE_DATASET}
     WHERE timestamp > NOW() - INTERVAL '7' DAY AND ${NI} GROUP BY event ORDER BY n DESC`,
  )
  if (!events) {
    console.log('\nAE: CF_ACCOUNT_ID·CF_API_TOKEN 없음 — 건너뜀')
  } else {
    console.log(`\nAE 이벤트 (7일): ${events.map((r) => `${r.event}=${r.n}`).join(' · ') || '없음'}`)
    // 카드 248(회의 29): E3 n 1~2명 판정 표본 왜곡 확인용 MAX(_sample_interval) 1줄(새 조회 0)
    console.log(sampleIntervalLine(events))
    const games = await ae(
      `SELECT index1 AS slug, SUM(_sample_interval) AS n FROM ${AE_DATASET}
       WHERE timestamp > NOW() - INTERVAL '7' DAY AND ${NI} GROUP BY slug ORDER BY n DESC LIMIT 500`,
    )
    // 상위 10 + 그 밖의 감시 게임(D-1203-12 ①, #410).
    console.log(`게임별 이벤트 상위: ${withWatched(games, 10, (r) => r.slug).map((r) => `${r.slug}=${r.n}`).join(' · ') || '없음'}`)
    const refs = await ae(
      `SELECT blob3 AS ref, SUM(_sample_interval) AS n FROM ${AE_DATASET}
       WHERE timestamp > NOW() - INTERVAL '7' DAY AND ${NI} AND blob3 != '' GROUP BY ref ORDER BY n DESC LIMIT 5`,
    )
    console.log(`유입 경로 상위: ${refs.map((r) => `${r.ref}=${r.n}`).join(' · ') || '없음'}`)
    // 우리가 뿌린 링크의 ?ref= 태그(마케팅 게시는 ref=<채널>) — 마케터 성과 확인용.
    // blob5는 진입 이벤트(pageview·view)에서만 유입 태그다 — game_error는 같은 칸에 오류 종류를 싣는다(#731).
    const tags = await ae(
      `SELECT blob5 AS tag, SUM(_sample_interval) AS n FROM ${AE_DATASET}
       WHERE timestamp > NOW() - INTERVAL '7' DAY AND ${NI} AND blob1 IN ('pageview', 'view') AND blob5 != '' GROUP BY tag ORDER BY n DESC LIMIT 10`,
    )
    console.log(`유입 태그(?ref=, 7일): ${tags.map((r) => `${r.tag}=${r.n}`).join(' · ') || '없음'}`)
  }
} catch (e) {
  console.log(`\nAE: 실패 (${one(e.message)})`)
}

// AE 분해(#390, D-1202-22): 누가(distinct vid)·언제·어디서·무엇을. 블록마다 따로 실패한다.
// vid는 GROUP BY로 받아 JS(metrics-breakdown.mjs)에서 세고, 출력에는 개수만 남긴다(원값·IP 미출력).
const BREAKDOWN = [
  [
    'hourly',
    '시간×국가 사람 수',
    `SELECT toStartOfInterval(timestamp, INTERVAL '1' HOUR) AS hour, blob2 AS country, blob4 AS vid, SUM(_sample_interval) AS n
     FROM ${AE_DATASET} WHERE timestamp > NOW() - INTERVAL '2' DAY AND ${NI} AND blob1 = 'pageview'
     GROUP BY hour, country, vid LIMIT ${AE_ROW_CAP}`,
  ],
  [
    'tags',
    '태그별 사람',
    `SELECT blob5 AS tag, blob4 AS vid, SUM(_sample_interval) AS n
     FROM ${AE_DATASET} WHERE timestamp > NOW() - INTERVAL '7' DAY AND ${NI} AND blob1 IN ('pageview', 'view') AND blob5 != ''
     GROUP BY tag, vid LIMIT ${AE_ROW_CAP}`,
  ],
  [
    'refs',
    '외부 referrer 호스트',
    // 사이트 안 주소(worker가 ref 없는 이벤트를 referer 헤더로 채운 값)는 SQL에서 먼저 줄이고, 호스트 판정은 refHost가 한다.
    // 카드 248(회의 29, D-1209-07 ⑨): index1 AS slug를 함께 받아 '외부 referrer 호스트 × 착지 slug'를 집계한다.
    `SELECT blob3 AS ref, index1 AS slug, blob4 AS vid, SUM(_sample_interval) AS n
     FROM ${AE_DATASET} WHERE timestamp > NOW() - INTERVAL '7' DAY AND ${NI} AND blob1 IN ('pageview', 'view')
       AND blob3 != '' AND blob3 NOT LIKE 'https://quickminigames.site/%'
     GROUP BY ref, slug, vid LIMIT ${AE_ROW_CAP}`,
  ],
  [
    'cross',
    '게임×결과',
    // vid까지 묶는다 — tag=qa vid의 태그 없는 win·next_seen을 JS에서 빼려고(D-1203-14 6). 출력은 합계만.
    `SELECT index1 AS slug, blob1 AS event, blob4 AS vid, SUM(_sample_interval) AS n
     FROM ${AE_DATASET} WHERE timestamp > NOW() - INTERVAL '7' DAY AND ${NI}
       AND (blob1 IN ('view', 'win', 'lose', 'draw', 'finish', 'result_sheet', 'lb_submit') OR blob1 LIKE 'next%')
     GROUP BY slug, event, vid LIMIT ${AE_ROW_CAP}`,
  ],
]
if (process.env.CF_ACCOUNT_ID && process.env.CF_API_TOKEN) {
  console.log('\n## 방문 분해 (AE, #390)\n')
  console.log(BREAKDOWN_LIMITS.join('\n'))
  // 표식 vid(#642: 90일 안 내부 표식·tag=qa·봇 UA, 맨 위 외부 사람과 같은 집합) — 그 vid의 모든 행을 표마다 뺀다(기기 단위).
  // 조회가 실패했으면 빼지 않고 그렇게 적는다.
  const qa = marked ?? new Set()
  if (marked)
    console.log(
      `- 내부 점검 제외: blob7='internal' 행 전부 + ${MARK_LOOKBACK_DAYS}일 안 내부 표식·tag=${QA_TAG}·봇 UA vid ${marked.size}명(그 vid의 모든 이벤트, #642)`,
    )
  else console.log(`- 내부 점검 제외: 표식 vid 조회 실패 — blob7='internal'만 뺐다 (${markedErr})`)
  // 게시 전 태그 vid(#410, D-1203-14 ⑤): 게시 채널 태그를 posted.json `at` 전에 연 vid — qa처럼 그 vid의 모든 행을 뺀다.
  // 분 단위 칸으로 받아 JS에서 조인한다(vid 원값은 메모리에서만). 실패하면 빼지 않고 그렇게 적는다.
  let postSplit = null
  let posted = null // #550 E3가 다시 쓴다
  let tagRows = null
  try {
    posted = JSON.parse(await readFile(new URL('../docs/marketing/posted.json', import.meta.url), 'utf8'))
    tagRows = await ae(
      `SELECT toStartOfInterval(timestamp, INTERVAL '1' MINUTE) AS minute, blob5 AS tag, blob4 AS vid, SUM(_sample_interval) AS n
       FROM ${AE_DATASET} WHERE timestamp > NOW() - INTERVAL '8' DAY AND ${NI} AND blob1 IN ('pageview', 'view') AND blob5 != '' AND blob4 != ''
       GROUP BY minute, tag, vid LIMIT ${AE_ROW_CAP}`,
    )
    postSplit = postTagSplit(excludeVids(tagRows, qa), posted)
    console.log(`- 게시 전 태그 제외: 게시 채널 태그를 게시 시각(posted.json at) 전에 연 vid ${postSplit.prePost.size}명(그 vid의 모든 이벤트, 8일 창)`)
    if (tagRows.length >= AE_ROW_CAP) console.log(`_(게시 태그 조인: 행 상한 ${AE_ROW_CAP} 도달 — 과소 제외)_`)
  } catch (e) {
    console.log(`- 게시 전 태그 제외: 조인 실패 — 빼지 않았다 (${one(e.message)})`)
  }
  const drop = new Set([...qa, ...(postSplit?.prePost ?? [])])
  for (const [key, label, sql] of BREAKDOWN) {
    let kept = null
    let err = ''
    try {
      const rows = await ae(sql)
      kept = excludeVids(rows, drop)
      console.log(formatBreakdown({ [key]: kept }))
      if (rows.length >= AE_ROW_CAP) console.log(`_(${label}: 행 상한 ${AE_ROW_CAP} 도달 — 과소 집계)_`)
    } catch (e) {
      err = code(e)
      console.log(`\n${label}: 실패 (${one(e.message)})`)
    }
    // #248 유입 출처·첫 화면 이탈·Bing 판정 — 외부 referrer 호스트 줄 바로 뒤. 위 refs 행과 외부 사람 행을 다시 쓴다(새 조회 0).
    // 함수가 자기 실패를 '측정 없음' 1줄로 끝낸다(throw 0, 앞뒤 출력 영향 0). AI는 0이어도 줄을 찍는다.
    if (key === 'refs') console.log(sourceSection(kept, { extRows: extKept, asOf: now, err }))
  }
  if (postSplit) console.log(formatPostTags(postSplit.rows))

  // 감시 게임 vid 퍼널·D1(#410, D-1203-04·16): 분 단위 칸(공개 시각 판정)으로 받고, 8일 창의 첫 날(잘린 날)은 표에서 뺀다.
  let watchKept = null // #550이 다시 쓴다
  try {
    const slugs = WATCH_SLUGS.map((w) => `'${w.slug}'`).join(', ')
    const rows = await ae(
      `SELECT toStartOfInterval(timestamp, INTERVAL '1' MINUTE) AS minute, index1 AS slug, blob1 AS event, blob4 AS vid, SUM(_sample_interval) AS n
       FROM ${AE_DATASET} WHERE timestamp > NOW() - INTERVAL '8' DAY AND ${NI} AND index1 IN (${slugs}) AND blob4 != ''
       GROUP BY minute, slug, event, vid LIMIT ${AE_ROW_CAP}`,
    )
    const active = await ae(
      `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day, blob4 AS vid, SUM(_sample_interval) AS n
       FROM ${AE_DATASET} WHERE timestamp > NOW() - INTERVAL '8' DAY AND ${NI} AND blob4 != ''
       GROUP BY day, vid LIMIT ${AE_ROW_CAP}`,
    )
    const kept = excludeVids(rows, drop)
    watchKept = kept
    const fromDay = new Date(now - 7 * DAY).toISOString().slice(0, 10)
    console.log(formatFunnel(funnelBySlug(kept, { active: excludeVids(active, drop), asOf: now, fromDay }), { asOf: now }))
    // 카드 598(D-1210-04 ⑥): 감시 퍼널의 slime-slide 행을 재사용해 7일 사람 수 퍼널 요약 + 주의사항 3건 출력(새 조회 0, 판정 미사용).
    console.log(`\n${formatSlimeFunnel(slimeFunnel(kept, { fromDay }))}`)
    const modes = Object.entries(turfModes(kept))
    console.log(
      `\nGarden Turf 컴퓨터전 모드별 판(공개 뒤 8일, 승률 = 승÷(승+패+무)): ${
        modes.map(([m, c]) => `${m} 승${c.win}·패${c.lose}·무${c.draw} (${Math.round((c.win / (c.win + c.lose + c.draw || 1)) * 100)}%)`).join(' · ') || '없음'
      }`,
    )
    if (rows.length >= AE_ROW_CAP || active.length >= AE_ROW_CAP) console.log(`_(감시 게임 퍼널: 행 상한 ${AE_ROW_CAP} 도달 — 과소 집계)_`)
  } catch (e) {
    console.log(`\n감시 게임 퍼널: 실패 (${one(e.message)})`)
  }

  // 말랑 s4·s5 사람 vid 대조(카드 248, 회의 29 — sl_win_s4 vs unlock_s5 불일치 확인). 자기 실패는 측정 없음 1줄.
  try {
    const slRows = await ae(
      `SELECT blob1 AS event, blob4 AS vid, SUM(_sample_interval) AS n
       FROM ${AE_DATASET} WHERE timestamp > NOW() - INTERVAL '7' DAY AND ${NI}
         AND index1 = 'slime-slide' AND blob1 IN ('sl_win_s4', 'sl_win_s5', 'unlock_s4', 'unlock_s5') AND blob4 != ''
       GROUP BY event, vid LIMIT ${AE_ROW_CAP}`,
    )
    console.log(`\n${slimeS4S5Line(excludeVids(slRows, drop))}`)
    if (slRows.length >= AE_ROW_CAP) console.log(`_(말랑 s4·s5 대조: 행 상한 ${AE_ROW_CAP} 도달 — 과소 집계)_`)
  } catch (e) {
    console.log(`\n${slimeS4S5Line(null, { err: code(e) })}`)
  }

  // 꽃담 첫 주 측정표·E3(#550) — 위 게시 태그·감시 퍼널 행을 다시 쓴다(새 조회 0). T = WATCH_SLUGS fence-garden publicAt(#467, 비면 미배포).
  // 자기 실패는 절 머리 + '측정 없음' 1줄(위 출력 영향 0, throw 0).
  try {
    if (!watchKept) console.log(fgWeekUnavailable('감시 퍼널 조회 실패'))
    else
      console.log(
        fgWeekSection({
          fgRows: watchKept,
          tagRows: tagRows ? excludeVids(tagRows, drop) : null,
          posted: posted ?? [],
          T: WATCH_SLUGS.find((w) => w.slug === 'fence-garden')?.publicAt ?? null,
          asOf: now,
        }),
      )
  } catch (e) {
    console.log(fgWeekUnavailable(e?.name ?? 'Error'))
  }
}

try {
  if (!process.env.CF_API_TOKEN) {
    console.log('\n존 트래픽: CF_API_TOKEN 없음 — 건너뜀')
  } else {
    const zoneId = (await cfApi(`/zones?name=${ZONE}`)).result[0]?.id
    if (!zoneId) throw new Error(`zone ${ZONE} 없음`)
    const since = new Date(now - 7 * DAY).toISOString().slice(0, 10)
    const q = `{ viewer { zones(filter:{zoneTag:"${zoneId}"}) { httpRequests1dGroups(limit:8, filter:{date_geq:"${since}"}, orderBy:[date_ASC]) { dimensions { date } sum { requests pageViews } uniq { uniques } } } } }`
    const rows = (await cfApi('/graphql', { method: 'POST', body: JSON.stringify({ query: q }) })).data.viewer.zones[0]
      .httpRequests1dGroups
    console.log(`\n존 트래픽 ${ZONE} (봇 포함, UTC 일별)\n\n| 날짜 | 고유 방문자 | 페이지뷰 | 요청 |\n|---|---:|---:|---:|`)
    for (const r of rows) console.log(`| ${r.dimensions.date} | ${r.uniq.uniques} | ${r.sum.pageViews} | ${r.sum.requests} |`)
  }
} catch (e) {
  console.log(`\n존 트래픽: 실패 (${e.message})`)
}

// 크롤·유입(존, 7일) — #574, D-1210-02. 맨 끝에 덧붙인 절이고(다음은 #582 순위 절) 자기 실패를 '측정 없음' 1줄로 끝낸다(위 출력 영향 0, throw 0).
console.log(await crawlSection({ token: process.env.CF_API_TOKEN, zone: ZONE, now }))

// 미점검 게임 14일 사람 수 순위 — #582, D-1210-01 ①. 크롤·유입 절 다음 = 마지막 절. 함수가 자기 실패를 '측정 없음(코드)' 1줄로 끝내고,
// 혹시 throw해도 여기서 같은 1줄로 막는다(위 출력 영향 0).
try {
  console.log(await unscoredRankSection({ accountId: process.env.CF_ACCOUNT_ID, token: process.env.CF_API_TOKEN, now }))
} catch (e) {
  console.log(unscoredRankUnavailable(e?.name ?? 'Error'))
}
