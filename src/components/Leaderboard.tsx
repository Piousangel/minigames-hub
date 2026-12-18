'use client'

import { sendHit } from '@/lib/hit'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  LEADERBOARD_GAMES,
  MAX_NAME_LEN,
  SCORE_SCALE,
  formatBoardScore,
  loadPlayerName,
  loadSubmittedScore,
  saveSubmittedScore,
  savePlayerName,
  type ScoreRow,
} from '@/lib/leaderboard'
import { gameIndex } from '@/lib/games/gameIndex'
import { siteConfig } from '@/lib/siteConfig'

/**
 * 주간 글로벌 리더보드(게임 페이지). Cloudflare Worker + D1 API 사용.
 * - GET /api/leaderboard?game=slug → 이번 주 톱10
 * - 플레이어의 최고기록(localStorage 'best:slug', 숫자)을 읽어 제출 가능
 * API가 없는 환경(정적 프리뷰/e2e)에서는 조용히 숨김(페이지 안 깨짐).
 * 이번 주 기록이 없으면(서버 HTML 첫 상태 포함) 머리 한 줄로 접는다(#730 — 7일 점수 등록 1인데 85쪽마다 빈 표가 본문 앞을 막았다).
 * 기록이 1건 이상이거나 이 기기에 올릴 기록이 있으면 지금 화면 그대로. 점수 제출은 결과 화면(lb_submit_overlay)도 그대로 맡는다.
 */
export function Leaderboard({ slug }: { slug: string }) {
  const meta = LEADERBOARD_GAMES[slug]
  const scale = SCORE_SCALE[slug] ?? 1
  const fmt = (score: number) => formatBoardScore(slug, score)
  const title = gameIndex.find((g) => g.slug === slug)?.h1 ?? slug
  const [rows, setRows] = useState<ScoreRow[] | null>(null)
  const [week, setWeek] = useState('')
  const [available, setAvailable] = useState(true)
  const [best, setBest] = useState(0)
  const [name, setName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [slowDown, setSlowDown] = useState(false) // 429(IP 쿨다운) — 조용히 실패하지 않게 안내
  const [shared, setShared] = useState(false)
  const [open, setOpen] = useState(false) // 빈 보드를 사용자가 펼쳤는지(#730)
  const submittedRef = useRef(0) // 마지막으로 제출한 점수 — 이보다 높아졌을 때만 재제출 허용

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/leaderboard?game=${encodeURIComponent(slug)}`, {
        headers: { accept: 'application/json' },
      })
      if (!res.ok) throw new Error('bad')
      const data = (await res.json()) as { week: string; top: ScoreRow[] }
      setRows(data.top)
      setWeek(data.week)
    } catch {
      setAvailable(false)
    }
  }, [slug])

  // best:<slug>는 게임 쪽에서 갱신되므로, 마운트 때 한 번만 읽으면 이번 세션에 낸
  // 신기록을 놓친다(첫 방문자는 best=0 → 제출 폼이 아예 안 뜬다). 1초 폴링으로
  // 따라잡되, 동등성 가드로 값이 바뀔 때만 리렌더한다.
  useEffect(() => {
    load()
    setName(loadPlayerName())
    // 새로고침해도 같은 기록을 다시 제출(중복 행)하지 않도록 마지막 제출 점수를 복원
    submittedRef.current = loadSubmittedScore(slug)
    const readBest = () => {
      const raw = Number(localStorage.getItem(`best:${slug}`))
      const v = Number.isFinite(raw) && raw > 0 ? Math.floor(raw * scale) : 0
      setBest((prev) => (prev === v ? prev : v))
      setSubmitted(v <= submittedRef.current && v > 0) // 기록을 갱신했을 때만 다시 제출 가능
    }
    readBest()
    const id = setInterval(readBest, 1000)
    return () => clearInterval(id)
  }, [load, slug, scale])

  async function submit() {
    if (best <= 0 || submitting) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/score', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ game: slug, name, score: best }),
      })
      setSlowDown(res.status === 429)
      if (!res.ok) throw new Error('bad')
      const data = (await res.json()) as { week: string; top: ScoreRow[] }
      setRows(data.top)
      setWeek(data.week)
      setSubmitted(true)
      submittedRef.current = best // 이 점수는 제출됨 — 더 높은 기록이 나와야 재제출 허용
      saveSubmittedScore(slug, best)
      sendHit(slug, 'lb_submit') // 리더보드 참여 계측(backlog 0번 큰 기능의 기준선)
      savePlayerName(name)
    } catch {
      /* 무시 */
    } finally {
      setSubmitting(false)
    }
  }

  async function share() {
    if (best <= 0) return
    const url = `${location.origin}/${slug}`
    const text = `I scored ${fmt(best)} ${meta!.label} in ${title} on ${siteConfig.name}! Can you beat it? 🎮`
    try {
      if (navigator.share) {
        await navigator.share({ title: `${title} — ${siteConfig.name}`, text, url })
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`)
        setShared(true)
      }
    } catch {
      /* 취소/불가 무시 */
    }
  }

  if (!meta || !available) return null

  const canSubmit = best > 0 && !submitted
  // 접을 수 있는 상태(#730): 이번 주 기록 0(또는 아직 모름 — 서버 HTML)이고 올릴 새 기록도 없음
  const foldable = (rows === null || rows.length === 0) && !canSubmit
  const collapsed = foldable && !open

  return (
    <section
      aria-labelledby="leaderboard"
      className="mx-auto mt-6 w-full max-w-100"
      style={{ color: 'var(--neon-cyan)' }}
      data-board={foldable ? (open ? 'open' : 'collapsed') : undefined}
    >
      <div className={`${collapsed ? '' : 'mb-3 '}flex items-center gap-3`}>
        <h2 id="leaderboard" className="neon-text text-sm font-bold uppercase tracking-[0.15em]">
          Weekly Top 10
        </h2>
        <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-neon-cyan/50 to-transparent" />
        {week && !collapsed && <span className="font-pixel text-[9px] text-fg-muted">{week}</span>}
        {foldable && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="btn-press min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold text-fg-muted hover:underline"
          >
            {open ? 'Hide board' : 'Show board'}
            <span aria-hidden="true">{open ? ' ▴' : ' ▾'}</span>
          </button>
        )}
      </div>

      {collapsed ? null : (
        <>
          <ol
            aria-busy={rows === null}
            className="overflow-hidden rounded-xl border border-border bg-surface/60 text-sm text-fg"
          >
            {rows === null ? (
              // 불러오기 전 펼친 상태(올릴 기록이 있거나 사용자가 펼침). 'Loading…' 대신 게임 이름이 든 안내 한 줄(#489 — 서버 HTML은 #730부터 접힌 머리 줄).
              <li className="truncate px-4 py-3 text-fg-muted">{title} — this week&apos;s top 10 players</li>
            ) : rows.length === 0 ? (
              <li className="px-4 py-3 text-fg-muted">No scores yet this week — be the first!</li>
            ) : (
              rows.map((r, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between border-b border-border/50 px-4 py-2 last:border-b-0"
                >
                  <span className="flex items-center gap-3">
                    <span className="font-pixel w-6 text-[10px] text-neon-cyan">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="truncate">{r.name}</span>
                  </span>
                  <span className="font-bold text-neon-cyan">{fmt(r.score)}</span>
                </li>
              ))
            )}
          </ol>

          {canSubmit ? (
            <div className="mt-3 flex items-center gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={MAX_NAME_LEN}
                placeholder="Your name"
                aria-label="Your name for the leaderboard"
                className="min-w-0 flex-1 rounded-lg border border-border bg-surface/80 px-3 py-2 text-sm text-fg placeholder:text-fg-muted focus-visible:border-neon-cyan focus-visible:outline-none"
              />
              <button
                onClick={submit}
                disabled={submitting}
                className="btn-press rounded-lg border border-neon-cyan/60 bg-neon-cyan/10 px-3 py-2 text-sm font-semibold text-neon-cyan disabled:opacity-50"
              >
                {submitting ? '…' : `Submit ${meta.label} ${fmt(best)}`}
              </button>
            </div>
          ) : null}
          {canSubmit && slowDown && (
            <p className="mt-2 text-center text-xs text-neon-amber">
              Too many submits from your network — try again in a few seconds.
            </p>
          )}
          {canSubmit ? null : submitted ? (
            <p className="mt-3 text-center text-xs text-neon-lime">Submitted! Beat your best to climb higher.</p>
          ) : (
            <p className="mt-3 text-center text-xs text-fg-muted">
              Play to set a {meta.label.toLowerCase()}, then submit it to the board.
            </p>
          )}

          {best > 0 && (
            <div className="mt-2 text-center">
              <button
                onClick={share}
                className="btn-press rounded-lg border border-neon-magenta/50 px-3 py-1.5 text-xs font-semibold text-neon-magenta hover:bg-neon-magenta/10"
              >
                {shared ? 'Link copied!' : `📣 Share your ${meta.label.toLowerCase()}`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
