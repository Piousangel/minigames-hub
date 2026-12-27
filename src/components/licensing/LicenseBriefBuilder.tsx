'use client'

import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  BRIEF_EXTRA_TITLE_OPTIONS,
  CATALOG_TITLES,
  DEFAULT_BRIEF_TITLE_ID,
  LICENSE_TIERS,
  SPONSOR_SLOT_OPTIONS,
  TIMELINES,
  buildGmailWebHref,
  buildLicenseBrief,
  buildMailtoHref,
  buildOutlookWebHref,
  resolveLicensableTitle,
  type LicenseTierId,
  type TimelineId,
} from '@/lib/licensing/catalog'
import { siteConfig } from '@/lib/siteConfig'
import { useLicensingSelection } from '@/components/licensing/LicensingSelectionContext'

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-paper'

const PLAY_BUTTON = `garden-jelly inline-flex h-11 items-center rounded-full border-2 border-garden-ink bg-garden-sun px-4 text-[15px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] ${FOCUS_RING}`

const TIER_CHOICES: { id: LicenseTierId; label: string; hint: string }[] = [
  ...LICENSE_TIERS.map((t) => ({ id: t.id, label: t.name.replace('Non-Exclusive ', ''), hint: t.price })),
  { id: 'sponsor', label: 'Direct Sponsor', hint: '$50–$200/wk' },
]

const TITLE_CHOICES = [
  ...CATALOG_TITLES.map((t) => ({
    id: t.id,
    label: t.briefLabel ?? (t.format === 'Standalone ZIP Bundle' ? `${t.name} (ZIP)` : t.name),
  })),
  ...BRIEF_EXTRA_TITLE_OPTIONS.map((t) => ({ id: t.id, label: t.label })),
  { id: 'recommend', label: 'Recommend best fit' },
]

export interface LicenseBriefBuilderProps {
  /** `/licensing?game=<slug>` 쿼리에서 넘어온 게임 슬러그(미지원·차단 값은 기본값 폴백) */
  initialGame?: string | null
}

/**
 * 무저장·무외부요청 원클릭 B2B 문의 브리프 빌더.
 * 브라우저 저장소나 외부 폼 SaaS를 전혀 쓰지 않고, 클라이언트 메모리 상태로만
 * mailto: 링크와 클립보드 복사 텍스트를 실시간 조립한다.
 */
export function LicenseBriefBuilder({ initialGame = null }: LicenseBriefBuilderProps = {}) {
  const shared = useLicensingSelection()
  const prefilledTitleFromProp = resolveLicensableTitle(initialGame)
  const prefilledIdFromProp = prefilledTitleFromProp?.id ?? null

  const [localTier, setLocalTier] = useState<LicenseTierId>('embed')
  const [localTitles, setLocalTitles] = useState<string[]>(() => [
    prefilledIdFromProp ?? DEFAULT_BRIEF_TITLE_ID,
  ])
  const [localPrefillCleared, setLocalPrefillCleared] = useState(false)
  const [sponsorSlot, setSponsorSlot] = useState<string>(SPONSOR_SLOT_OPTIONS[0].id)
  const [timeline, setTimeline] = useState<TimelineId>('month')
  const [company, setCompany] = useState('')
  const [domain, setDomain] = useState('')
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const fallbackTextareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (!shared && prefilledIdFromProp) {
      setLocalTier((prev) => (prev === 'sponsor' ? 'embed' : prev))
      setLocalTitles([prefilledIdFromProp])
      setLocalPrefillCleared(false)
    }
  }, [shared, prefilledIdFromProp])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  useEffect(() => {
    if (copyState === 'error' && fallbackTextareaRef.current) {
      fallbackTextareaRef.current.focus()
      fallbackTextareaRef.current.select()
    }
  }, [copyState])

  const tier = shared ? shared.briefTier : localTier
  const titles = shared ? shared.briefTitles : localTitles
  const prefilledId = shared ? shared.prefilledTitleId : localPrefillCleared ? null : prefilledIdFromProp
  const prefilledCatalogTitle = resolveLicensableTitle(prefilledId)
  const prefilledExtraTitle = prefilledId ? BRIEF_EXTRA_TITLE_OPTIONS.find((item) => item.id === prefilledId) : null
  const prefilledLabel = prefilledCatalogTitle?.name ?? (prefilledExtraTitle ? prefilledExtraTitle.label.replace(/\s*\([^)]*\)$/, '') : null)

  const handleSetTier = (nextTier: LicenseTierId) => {
    if (shared) {
      shared.setTierFromBrief(nextTier)
    } else {
      setLocalTier(nextTier)
      if (nextTier === 'sponsor') setLocalPrefillCleared(true)
    }
  }

  const toggleTitle = (id: string) => {
    if (shared) {
      shared.toggleTitleFromBrief(id)
      return
    }
    setLocalPrefillCleared(true)
    setLocalTitles((prev) => {
      if (id === 'recommend') return ['recommend']
      const withoutRecommend = prev.filter((item) => item !== 'recommend')
      if (withoutRecommend.includes(id)) {
        const next = withoutRecommend.filter((item) => item !== id)
        return next.length ? next : ['recommend']
      }
      return [...withoutRecommend, id]
    })
  }

  const brief = buildLicenseBrief({
    tier,
    titles,
    sponsorSlot,
    timeline,
    company,
    domain,
  })
  const mailtoHref = buildMailtoHref(brief.subject, brief.body)
  const gmailWebHref = buildGmailWebHref(brief.subject, brief.body)
  const outlookWebHref = buildOutlookWebHref(brief.subject, brief.body)
  const fullBriefText = `To: ${siteConfig.contactEmail}\nSubject: ${brief.subject}\n\n${brief.body}`

  const handleCopy = async () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullBriefText)
        setCopyState('copied')
        timerRef.current = setTimeout(() => setCopyState('idle'), 3200)
        return
      }
      setCopyState('error')
    } catch {
      setCopyState('error')
    }
  }

  const chipBase = `inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-garden-ink px-3.5 py-2 text-left text-[14px] font-semibold transition-colors ${FOCUS_RING}`

  return (
    <div
      data-testid="license-brief-builder"
      className="rounded-[18px] border-2 border-garden-ink bg-garden-cream p-5 shadow-[var(--garden-highlight),var(--garden-shadow-seed)] sm:p-6"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
        <div className="min-w-0 space-y-6">
          <fieldset>
            <legend className="text-[13px] font-semibold uppercase tracking-[0.06em] text-garden-coral-text">
              1. Select Inquiry Tier
            </legend>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {TIER_CHOICES.map((opt) => {
                const active = tier === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSetTier(opt.id)}
                    className={`${chipBase} flex-col items-start gap-0.5 ${
                      active
                        ? 'bg-garden-sun text-garden-ink shadow-[var(--garden-shadow-button)]'
                        : 'bg-garden-paper text-garden-ink hover:bg-garden-cream-2'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className={`text-[12px] font-medium ${active ? 'text-garden-ink-deep' : 'text-garden-ink-soft'}`}>
                      {opt.hint}
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          {tier === 'sponsor' ? (
            <fieldset>
              <legend className="text-[13px] font-semibold uppercase tracking-[0.06em] text-garden-coral-text">
                2. Preferred Static Sponsor Slot
              </legend>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {SPONSOR_SLOT_OPTIONS.map((slot) => {
                  const active = sponsorSlot === slot.id
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSponsorSlot(slot.id)}
                      className={`${chipBase} ${
                        active
                          ? 'bg-garden-sun text-garden-ink shadow-[var(--garden-shadow-button)]'
                          : 'bg-garden-paper text-garden-ink hover:bg-garden-cream-2'
                      }`}
                    >
                      {slot.label}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          ) : (
            <fieldset>
              <legend className="text-[13px] font-semibold uppercase tracking-[0.06em] text-garden-coral-text">
                2. Pick One or More Titles
              </legend>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {TITLE_CHOICES.map((item) => {
                  const active = titles.includes(item.id)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleTitle(item.id)}
                      className={`${chipBase} ${
                        active
                          ? 'bg-garden-sun text-garden-ink shadow-[var(--garden-shadow-button)]'
                          : 'bg-garden-paper text-garden-ink hover:bg-garden-cream-2'
                      }`}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className="text-[13px] font-semibold uppercase tracking-[0.06em] text-garden-coral-text">
              3. Target Timeline
            </legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {TIMELINES.map((item) => {
                const active = timeline === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTimeline(item.id)}
                    className={`${chipBase} ${
                      active
                        ? 'bg-garden-sun text-garden-ink shadow-[var(--garden-shadow-button)]'
                        : 'bg-garden-paper text-garden-ink hover:bg-garden-cream-2'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="brief-company" className="block text-[13px] font-semibold text-garden-ink">
                Company or project (optional)
              </label>
              <input
                id="brief-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Northstar Learning"
                className={`mt-1.5 min-h-11 w-full rounded-xl border-2 border-garden-ink bg-garden-paper px-3.5 text-[15px] text-garden-ink placeholder:text-garden-ink-soft ${FOCUS_RING}`}
              />
            </div>
            <div>
              <label htmlFor="brief-domain" className="block text-[13px] font-semibold text-garden-ink">
                Target domain or app (optional)
              </label>
              <input
                id="brief-domain"
                type="text"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="e.g. play.example.com"
                className={`mt-1.5 min-h-11 w-full rounded-xl border-2 border-garden-ink bg-garden-paper px-3.5 text-[15px] text-garden-ink placeholder:text-garden-ink-soft ${FOCUS_RING}`}
              />
            </div>
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border-2 border-garden-ink bg-garden-paper p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-garden-ink/30 pb-3">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-leaf-text">
              Ready-to-Send Email Brief
            </p>
            {prefilledLabel ? (
              <span
                data-testid="brief-prefill-note"
                className="inline-flex items-center rounded-full border border-garden-ink/40 bg-garden-sun px-2.5 py-0.5 text-[12px] font-semibold text-garden-ink-deep"
              >
                Prefilled: {prefilledLabel}
              </span>
            ) : (
              <p className="text-[12px] font-medium text-garden-ink-soft">No form submission · No tracking</p>
            )}
          </div>

          <dl className="mt-3 space-y-1.5 text-[13px] leading-5">
            <div className="flex gap-2">
              <dt className="shrink-0 font-semibold text-garden-ink-soft">To:</dt>
              <dd className="min-w-0 break-all font-semibold text-garden-ink">{siteConfig.contactEmail}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="shrink-0 font-semibold text-garden-ink-soft">Subject:</dt>
              <dd data-testid="brief-subject" className="min-w-0 break-words font-semibold text-garden-ink">
                {brief.subject}
              </dd>
            </div>
          </dl>

          <pre
            data-testid="brief-preview"
            className="mt-3 max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-garden-ink/25 bg-garden-cream-2 p-3 font-ui text-[13px] leading-[1.55] text-garden-ink-deep"
          >
            {brief.body}
          </pre>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <a
              href={mailtoHref}
              data-testid="brief-mailto"
              className={`${PLAY_BUTTON} justify-center px-5`}
            >
              Open prefilled email
            </a>
            <a
              href={gmailWebHref}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="brief-gmail"
              className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 py-2 text-center text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${FOCUS_RING}`}
            >
              Open in Gmail Web
            </a>
            <a
              href={outlookWebHref}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="brief-outlook"
              className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 py-2 text-center text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${FOCUS_RING}`}
            >
              Open in Outlook Web
            </a>
            <button
              type="button"
              data-testid="brief-copy"
              onClick={handleCopy}
              className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-cream px-4 py-2 text-center text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${FOCUS_RING}`}
            >
              {copyState === 'copied' ? 'Copied Ready-to-Send Brief' : 'Copy Ready-to-Send Email Brief'}
            </button>
          </div>

          <p
            role="status"
            aria-live="polite"
            data-testid="brief-copy-toast"
            className="mt-2.5 min-h-[20px] text-[13px] font-semibold text-garden-leaf-text"
          >
            {copyState === 'copied' &&
              'Brief copied to your clipboard — paste it straight into Gmail, Outlook, or any email client.'}
            {copyState === 'error' &&
              `Clipboard unavailable — copy the ready-to-send brief below or email ${siteConfig.contactEmail}.`}
          </p>

          {copyState === 'error' && (
            <div className="mt-2.5 rounded-xl border-2 border-garden-ink/40 bg-garden-cream-2 p-3">
              <label
                htmlFor="brief-copy-fallback-field"
                className="block text-[12px] font-semibold uppercase tracking-[0.06em] text-garden-ink"
              >
                Manual copy fallback (Ctrl/Cmd + C)
              </label>
              <textarea
                id="brief-copy-fallback-field"
                ref={fallbackTextareaRef}
                data-testid="brief-copy-fallback"
                readOnly
                rows={7}
                value={fullBriefText}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                className={`mt-1.5 w-full resize-y rounded-lg border-2 border-garden-ink bg-garden-paper p-2.5 font-ui text-[13px] leading-[1.45] text-garden-ink ${FOCUS_RING}`}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * Next.js 정적 내보내기(`output: 'export'`) 안전 래퍼.
 * 반드시 `<Suspense fallback={<LicenseBriefBuilder />}>` 안에서 렌더해 prerender 에러를 방지한다.
 */
export function LicenseBriefBuilderWithQuery() {
  const searchParams = useSearchParams()
  const gameParam = searchParams?.get('game') ?? null
  return <LicenseBriefBuilder initialGame={gameParam} />
}
