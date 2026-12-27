'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { MAX_COMMENT_LEN, type CommentRow } from '@/lib/comments'
import { MAX_NAME_LEN } from '@/lib/leaderboard'
import { siteConfig } from '@/lib/siteConfig'

function buildReportCommentHref(slug: string, comment: CommentRow): string {
  const subject = `Report comment on /${slug}`
  const body = [
    `Game page: /${slug}`,
    `Name: ${comment.name}`,
    `Comment: ${comment.text}`,
    'Reason: ',
  ].join('\n')
  return `mailto:${siteConfig.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/**
 * 게임별 익명 댓글(design doc Approach A, 2026-08-10) — 계정 불필요, 즉시공개. 리액션과
 * 마찬가지로 리더보드 유무와 무관하게 전 게임 공용. API 없는 환경(정적 프리뷰/e2e)에서는
 * 조용히 숨김(페이지 안 깨짐).
 * 0건이면 목록·폼을 접고 머리 줄의 버튼 하나만 둔다(#730 — 7일 댓글 0인데 117쪽마다 빈 폼이 본문 앞을 막았다).
 * 1건 이상이면 지금 화면 그대로.
 */
export function Comments({ slug }: { slug: string }) {
  const [comments, setComments] = useState<CommentRow[] | null>(null)
  const [available, setAvailable] = useState(true)
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [hp, setHp] = useState('') // 허니팟 — 사람은 안 채움, 봇은 자동으로 채움
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState(false) // 0건일 때 사용자가 폼을 펼쳤는지(#730)
  const textRef = useRef<HTMLTextAreaElement>(null)

  // 사용자가 버튼으로 폼을 펼치면 바로 쓸 수 있게 글 칸으로 포커스
  useEffect(() => {
    if (open) textRef.current?.focus()
  }, [open])

  useEffect(() => {
    let cancelled = false
    fetch(`/api/comments?game=${encodeURIComponent(slug)}`, {
      headers: { accept: 'application/json' },
    })
      .then((res) => {
        if (!res.ok) throw new Error('bad')
        return res.json() as Promise<{ comments: CommentRow[] }>
      })
      .then((data) => {
        if (!cancelled) setComments(data.comments)
      })
      .catch(() => {
        if (!cancelled) setAvailable(false)
      })
    setName(localStorage.getItem('lb:name') ?? '')
    return () => {
      cancelled = true
    }
  }, [slug])

  if (!available || comments === null) return null

  async function submit(e: FormEvent) {
    e.preventDefault()
    const trimmed = text.trim()
    if (trimmed.length === 0 || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/comment', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ game: slug, name, text: trimmed, hp }),
      })
      if (res.status === 429) {
        setError('One comment at a time — try again in a bit.')
        return
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string; message?: string } | null
        setError(
          data?.error === 'links not allowed'
            ? 'Links aren’t allowed in comments.'
            : (data?.message ?? 'Could not post — try again.'),
        )
        return
      }
      const data = (await res.json()) as { comments: CommentRow[] }
      setComments(data.comments)
      setText('')
      if (name.trim()) localStorage.setItem('lb:name', name.trim().slice(0, MAX_NAME_LEN))
    } catch {
      setError('Could not post — try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const empty = comments.length === 0
  const showForm = !empty || open

  return (
    <section
      data-testid="comments"
      aria-labelledby="comments-heading"
      className="mx-auto mt-6 w-full max-w-100"
      style={{ color: 'var(--neon-lime)' }}
      data-comments={empty ? (open ? 'open' : 'collapsed') : undefined}
    >
      <div className={`${showForm ? 'mb-3 ' : ''}flex items-center gap-3`}>
        <h2 id="comments-heading" className="neon-text text-sm font-bold uppercase tracking-[0.15em]">
          Comments
        </h2>
        <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-neon-lime/50 to-transparent" />
        {empty && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="btn-press min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold text-fg-muted hover:underline"
          >
            Leave a comment
            <span aria-hidden="true">{open ? ' ▴' : ' ▾'}</span>
          </button>
        )}
      </div>

      {showForm && (
        <form   onSubmit={submit} className="mb-3 flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={MAX_NAME_LEN}
              placeholder="Name (optional)"
              aria-label="Your name"
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface/80 px-3 py-2 text-sm text-fg placeholder:text-fg-muted focus-visible:border-neon-lime focus-visible:outline-none"
            />
          </div>
          {/* 허니팟 — 시각적으로 숨기되 스크린리더에도 안 읽히게, 봇만 채우도록. */}
          <input
            type="text"
            value={hp}
            onChange={(e) => setHp(e.target.value)}
            tabIndex={-1}
            aria-hidden="true"
            autoComplete="off"
            className="sr-only"
          />
          <div className="flex items-end gap-2">
            <textarea
              ref={textRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={MAX_COMMENT_LEN}
              rows={2}
              placeholder="Say something about this game…"
              aria-label="Your comment"
              className="min-w-0 flex-1 resize-none rounded-lg border border-border bg-surface/80 px-3 py-2 text-sm text-fg placeholder:text-fg-muted focus-visible:border-neon-lime focus-visible:outline-none"
            />
            <button
              type="submit"
              disabled={submitting || text.trim().length === 0}
              className="btn-press rounded-lg border border-neon-lime/60 bg-neon-lime/10 px-3 py-2 text-sm font-semibold text-neon-lime disabled:opacity-50"
            >
              {submitting ? '…' : 'Post'}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-xs text-neon-red">
              {error}
            </p>
          )}
        </form>
      )}

      {/* 0건 = 목록 없음(빈 상태 문구도 없음, #730). 1건 이상은 지금 목록 그대로 */}
      {!empty && (
        <ol className="flex flex-col gap-2">
          {comments.map((c, i) => (
            <li
              key={i}
              className="flex items-start justify-between gap-2 rounded-lg border border-border bg-surface/60 px-3 py-2 text-sm"
            >
              <div className="min-w-0 flex-1 break-words">
                <span className="font-semibold text-neon-lime">{c.name}</span>{' '}
                <span className="text-fg">{c.text}</span>
              </div>
              <a
                href={buildReportCommentHref(slug, c)}
                aria-label={`Report comment by ${c.name}`}
                className="shrink-0 text-xs text-fg-muted underline-offset-2 hover:text-fg hover:underline"
              >
                Report
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
