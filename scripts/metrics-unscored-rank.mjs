/**
 * 미점검 게임 14일 사람 수 순위 — 세 번째 리마스터 대상 계산 정의(#582, D-1210-01 ①, D-1209-06 ⑤).
 *
 * - 대상: docs/team/quality/ledger.md 상태 칸이 '미점검'인 slug − 큐에 있는 reversi·yahtzee
 *   − 오리지널 plop-landing·acorn-hop(D-1203-11 ⑪ 12-17 재평가 트랙). 장부 행이 없는 slug는 대상 아님. 하드코딩 0(장부를 읽는다).
 * - 지표: view 이벤트의 distinct vid(사람), 창 = 실행 시각 − 14일, 상위 컷 없이 전부(0명 포함).
 * - 내부 점검 제외(#391·#410 규칙 그대로): blob7='internal' 행 + tag=qa vid + 게시 전 태그 vid(posted.json at)의 모든 행.
 * - 판정: 1위와 2위 차이 ≤2명이면 '동률 → connect-four(Four in a Row)', 아니면 1위 slug. 1위 n<30이면 '표본 부족'(판정은 그대로).
 *
 * daily-metrics.mjs·metrics-breakdown.mjs는 바꾸지 않는다(#248·#574와 파일 겹침 0) — 내부 점검 제외 함수만 가져다 쓴다.
 * 쿼리·권한 오류면 '측정 없음(오류 코드)' 1줄만 내고 exit 0(지표 파일의 다른 절에 영향 0). vid 원값·자격 증명은 출력하지 않는다.
 *
 * 실행: CF_ACCOUNT_ID·CF_API_TOKEN이 있을 때 node scripts/metrics-unscored-rank.mjs (metrics.yml '지표 수집' 단계의 daily-metrics.mjs 다음 줄에서 부른다 — 호출 1줄은 #582 PR 본문)
 */

import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { INTERNAL_FILTER, MIN_SAMPLE, QA_TAG, excludeVids, postTagSplit, qaVids } from './metrics-breakdown.mjs'

/** 비교 집합에서 빼는 slug(D-1210-01 ①): 큐에 있는 reversi·yahtzee, 오리지널 plop-landing·acorn-hop. */
export const EXCLUDED_SLUGS = ['reversi', 'yahtzee', 'plop-landing', 'acorn-hop']
/** 장부 상태 칸의 미점검 값. */
export const UNSCORED = '미점검'
/** 창(일). */
export const WINDOW_DAYS = 14
/** 1·2위 차이가 이 이하(명)면 동률. */
export const TIE_GAP = 2
/** 동률일 때 고르는 게임(D-1209-06 ⑤ → D-1210-01 ①). */
export const TIE_SLUG = 'connect-four'
export const TIE_NAME = 'Four in a Row'

const cells = (line) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())

/**
 * 장부 마크다운 → 상태 칸이 정확히 '미점검'인 slug(장부 순서). 첫 열이 'slug'이고 '상태' 열이 있는 표만 읽는다
 * (아래 'UX 친화성' 표 같은 다른 표는 건너뛴다).
 */
export function unscoredSlugs(md) {
  const out = []
  let statusCol = -1
  for (const line of String(md ?? '').split('\n')) {
    if (!line.trim().startsWith('|')) {
      statusCol = -1
      continue
    }
    const c = cells(line)
    if (c[0] === 'slug') {
      statusCol = c.indexOf('상태')
      continue
    }
    if (statusCol < 0 || /^-+$/.test(c[0]) || !c[0]) continue
    if (c[statusCol] === UNSCORED) out.push(c[0])
  }
  return out
}

/** 대상 slug = 장부 미점검 − 제외 목록. */
export function targetSlugs(md, excluded = EXCLUDED_SLUGS) {
  const ex = new Set(excluded)
  return unscoredSlugs(md).filter((s) => !ex.has(s))
}

/**
 * view 행(slug, vid, n — GROUP BY slug, vid) → 대상 slug 전부의 { slug, people, events }.
 * 사람 = distinct vid(빈 vid는 사람으로 세지 않음), 이벤트 = SUM(n). 대상 밖 slug 행은 버린다. 0명 대상도 남긴다.
 * 순서: 사람 내림차순 → 이벤트 내림차순 → slug 오름차순.
 */
export function rankBySlug(rows, targets) {
  const m = new Map(targets.map((s) => [s, { vids: new Set(), events: 0 }]))
  for (const r of rows ?? []) {
    const g = m.get(String(r.slug ?? ''))
    if (!g) continue
    g.events += Number(r.n) || 0
    if (r.vid) g.vids.add(String(r.vid))
  }
  return [...m]
    .map(([slug, g]) => ({ slug, people: g.vids.size, events: g.events }))
    .sort((a, b) => b.people - a.people || b.events - a.events || a.slug.localeCompare(b.slug))
}

/**
 * 판정. ranked는 rankBySlug 결과(정렬됨).
 * - 대상 0개: kind 'none'.
 * - 대상 1개: 그 slug(2위 없음 → 차이 = 1위 사람 수).
 * - 1위 − 2위 ≤ tieGap: kind 'tie', slug = tieSlug. 아니면 kind 'top', slug = 1위.
 * - lowSample: 1위 사람 < minSample(표기만, 판정은 그대로).
 */
export function verdict(ranked, { tieGap = TIE_GAP, tieSlug = TIE_SLUG, minSample = MIN_SAMPLE } = {}) {
  if (!ranked?.length) return { kind: 'none', slug: null, gap: null, lowSample: true }
  const [first, second] = ranked
  const gap = first.people - (second?.people ?? 0)
  const lowSample = first.people < minSample
  if (second && gap <= tieGap) return { kind: 'tie', slug: tieSlug, gap, lowSample }
  return { kind: 'top', slug: first.slug, gap, lowSample }
}

const HEAD = `\n## 미점검 게임 14일 사람 수 순위 (#582, D-1210-01 ①)\n`

/** 판정 1줄. */
export function verdictLine(v, ranked) {
  const low = v.lowSample ? ` · 표본 부족(1위 n<${MIN_SAMPLE}, 판정은 그대로)` : ''
  if (v.kind === 'none') return `판정: 대상 없음(장부 미점검 − 제외 목록 = 0개)`
  const [a, b] = ranked
  const pair = b ? `1위 ${a.slug} ${a.people}명 · 2위 ${b.slug} ${b.people}명, 차이 ${v.gap}` : `대상 1개(${a.slug} ${a.people}명)`
  if (v.kind === 'tie') return `판정: 동률 → ${TIE_SLUG}(${TIE_NAME}) — ${pair} ≤ ${TIE_GAP}${low}`
  return `판정: 1위 ${v.slug} — ${pair} > ${TIE_GAP}${low}`
}

/** 절 전체(마크다운). asOf = 실행 시각(ms). capHit = 행 상한 도달 여부. 사람·이벤트 개수만 낸다(vid 원값 0). */
export function formatUnscoredRank({ ranked, asOf, excludedVids = 0, capHit = false }) {
  const v = verdict(ranked)
  const at = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ')
  const out = [
    HEAD,
    `- 실행: ${at(asOf)} UTC · 창: ${at(asOf - WINDOW_DAYS * 86_400_000)} ~ ${at(asOf)} UTC(${WINDOW_DAYS}일)`,
    `- 대상: 장부 '${UNSCORED}' − ${EXCLUDED_SLUGS.join('·')} = ${ranked.length}개 · 지표: view 이벤트 distinct vid, 상위 컷 없음(0명 포함)`,
    `- 내부 점검 제외: blob7='internal' 행 + tag=${QA_TAG} vid·게시 전 태그 vid ${excludedVids}명의 모든 행`,
    '',
    verdictLine(v, ranked),
    '',
    '| 순위 | slug | 사람 | 이벤트 |\n|---:|---|---:|---:|',
    ...ranked.map((r, i) => `| ${i + 1} | ${r.slug} | ${r.people} | ${r.events} |`),
  ]
  if (!ranked.length) out.push('| - | 없음 | 0 | 0 |')
  if (capHit) out.push(`\n_(행 상한 도달 — 과소 집계)_`)
  return out.join('\n')
}

/** 오류 1줄. code는 'AE 403'·'자격 증명 없음' 같은 짧은 코드만(응답 본문·자격 증명 미포함). */
export function formatUnavailable(code) {
  return `${HEAD}\n측정 없음(${code})`
}

// ── 실행부(직접 실행할 때만) ───────────────────────────────────────────────────────────────
const AE_DATASET = 'mg_events' // blobs: [event, country, ref, vid, tag, loggedIn?, 'internal'?], indexes: [slug]
const AE_ROW_CAP = 10000

class CodeError extends Error {}

async function ae(sql) {
  const { CF_ACCOUNT_ID: id, CF_API_TOKEN: token } = process.env
  let res
  try {
    res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${id}/analytics_engine/sql`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: sql,
    })
  } catch {
    throw new CodeError('AE 네트워크')
  }
  if (!res.ok) throw new CodeError(`AE ${res.status}`)
  const j = await res.json().catch(() => null)
  if (!Array.isArray(j?.data)) throw new CodeError('AE 응답 형식')
  return j.data
}

async function main() {
  if (!process.env.CF_ACCOUNT_ID || !process.env.CF_API_TOKEN) return formatUnavailable('CF_ACCOUNT_ID·CF_API_TOKEN 없음')
  const asOf = Date.now()
  const ledger = await readFile(new URL('../docs/team/quality/ledger.md', import.meta.url), 'utf8').catch(() => null)
  if (ledger == null) return formatUnavailable('장부 읽기 실패')
  const targets = targetSlugs(ledger)
  const W = `timestamp > NOW() - INTERVAL '${WINDOW_DAYS}' DAY AND ${INTERNAL_FILTER}`
  const qa = qaVids(
    await ae(
      `SELECT blob5 AS tag, blob4 AS vid, SUM(_sample_interval) AS n FROM ${AE_DATASET}
       WHERE timestamp > NOW() - INTERVAL '${WINDOW_DAYS}' DAY AND blob5 = '${QA_TAG}' AND blob4 != '' GROUP BY tag, vid LIMIT ${AE_ROW_CAP}`,
    ),
  )
  const posted = JSON.parse(await readFile(new URL('../docs/marketing/posted.json', import.meta.url), 'utf8').catch(() => '[]'))
  const tagRows = await ae(
    `SELECT toStartOfInterval(timestamp, INTERVAL '1' MINUTE) AS minute, blob5 AS tag, blob4 AS vid, SUM(_sample_interval) AS n
     FROM ${AE_DATASET} WHERE ${W} AND blob5 != '' AND blob4 != ''
     GROUP BY minute, tag, vid LIMIT ${AE_ROW_CAP}`,
  )
  const drop = new Set([...qa, ...postTagSplit(excludeVids(tagRows, qa), posted).prePost])
  const slugs = targets.map((s) => `'${s.replace(/'/g, '')}'`).join(', ')
  const rows = targets.length
    ? await ae(
        `SELECT index1 AS slug, blob4 AS vid, SUM(_sample_interval) AS n FROM ${AE_DATASET}
         WHERE ${W} AND blob1 = 'view' AND index1 IN (${slugs})
         GROUP BY slug, vid LIMIT ${AE_ROW_CAP}`,
      )
    : []
  return formatUnscoredRank({
    ranked: rankBySlug(excludeVids(rows, drop), targets),
    asOf,
    excludedVids: drop.size,
    capHit: rows.length >= AE_ROW_CAP || tagRows.length >= AE_ROW_CAP,
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(await main())
  } catch (e) {
    console.log(formatUnavailable(e instanceof CodeError ? e.message : (e?.name ?? 'Error')))
  }
}
