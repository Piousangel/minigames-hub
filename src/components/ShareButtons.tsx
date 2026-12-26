'use client'

import { useEffect, useRef, useState } from 'react'
import { copyText } from '@/lib/clipboard'
import { sendHit } from '@/lib/hit'
import { facebookSharerUrl, shareText, tagShareUrl, threadsIntentUrl, type ShareChannel } from '@/lib/share'
import { siteConfig } from '@/lib/siteConfig'

const btn =
  'inline-flex min-h-11 items-center justify-center rounded-lg border border-white/15 bg-surface px-3 py-2 text-sm font-semibold text-fg transition-colors hover:border-accent/60 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
// 오버레이(밝은 크림 배경) 안에서 읽히는 작은 버튼
const btnCompact =
  'inline-flex min-h-11 items-center justify-center rounded-lg border-2 border-[#5b3a1e] bg-[#fff3dc] px-2.5 py-1 text-xs font-bold text-[#5b3a1e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b3a1e]'

/**
 * 게임 공유 줄: Threads · Facebook · KakaoTalk · Instagram · 링크 복사 (+ 지원 기기는 시스템 공유).
 * 외부 스크립트 없음. Threads·Facebook은 진짜 링크(<a target=_blank>)라 카카오톡 같은 인앱 브라우저·팝업 차단에서도 열린다.
 * KakaoTalk·Instagram은 웹 공유 링크가 없어 시스템 공유창(앱 선택)을 쓰고, 안 되면 복사하고, 복사도 안 되면 링크를 화면에 보여 준다.
 */
export function ShareButtons({
  slug,
  title,
  description = '',
  text: textOverride,
  url: urlOverride,
  compact = false,
}: {
  slug: string
  title: string
  description?: string
  /** 점수 같은 결과 문구(링크 제외). 주면 title·description 대신 이 문구를 공유한다. */
  text?: string
  /** 공유 기본 URL(opt-in, 카드 820). 없으면 기본 /<slug>. */
  url?: string
  /** 게임 종료 오버레이용: 제목·시스템 공유 버튼 없이 작은 한 줄. */
  compact?: boolean
}) {
  const [canNative, setCanNative] = useState(false)
  const [msg, setMsg] = useState('')
  const b = compact ? btnCompact : btn
  const [manual, setManual] = useState<{ value: string; isResult: boolean } | null>(null) // 자동 복사가 모두 실패했을 때 직접 복사하도록 보여 주는 문구/링크
  useEffect(() => setCanNative(typeof navigator !== 'undefined' && typeof navigator.share === 'function'), [])

  const base = urlOverride ?? `${siteConfig.url}/${slug}`
  const text = textOverride ?? shareText(title, description)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const flash = (m: string) => {
    window.clearTimeout(timer.current)
    setMsg(m)
    timer.current = window.setTimeout(() => setMsg(''), 3500)
  }
  // withText=false면 URL만(링크 복사 버튼), true면 소개 문구+URL(앱 붙여넣기용)
  const copy = async (url: string, okMsg: string, withText = true) => {
    const payload = withText ? `${text}\n${url}` : url
    const ok = await copyText(payload)
    if (ok) {
      setManual(null)
      flash(okMsg)
    } else {
      setManual({ value: payload, isResult: withText })
      flash(withText ? 'Clipboard blocked — copy the result below.' : 'Clipboard blocked — copy the link below.')
    }
  }
  const viaSheetOrCopy = async (channel: ShareChannel, app: string) => {
    const url = tagShareUrl(base, channel)
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url })
        return
      } catch (e) {
        // 사용자가 공유창을 닫은 경우(AbortError)만 조용히 끝내고, 그 밖의 실패는 복사로 넘긴다
        if (e instanceof DOMException && e.name === 'AbortError') return
      }
    }
    await copy(url, `Copied — paste into ${app}`)
  }

  const go = (channel: ShareChannel) => {
    sendHit(slug, `share_${channel}`)
    if (channel === 'kakao') void viaSheetOrCopy('kakao', 'KakaoTalk')
    else if (channel === 'instagram') void viaSheetOrCopy('instagram', 'Instagram')
    else if (channel === 'native') void viaSheetOrCopy('native', 'your app')
    else if (channel === 'copy') void copy(tagShareUrl(base, 'copy'), 'Link copied!', false)
  }

  const copyResult = () => {
    sendHit(slug, 'share_copy')
    void copy(tagShareUrl(base, 'copy'), 'Result copied!', true)
  }

  return (
    <section
      className={compact ? 'mt-2' : 'mt-8'}
      aria-labelledby={compact ? undefined : `share-${slug}`}
      aria-label={compact ? 'Share your result' : undefined}
      data-testid="share-buttons"
    >
      {!compact && (
        <h2 id={`share-${slug}`} className="mb-3 text-sm font-semibold text-fg-muted">
          Share this game
        </h2>
      )}
      <div className={compact ? 'flex flex-wrap justify-center gap-1.5' : 'flex flex-wrap gap-2'}>
        {textOverride && (
          <button type="button" className={b} onClick={copyResult} data-testid="share-result">
            Copy result
          </button>
        )}
        {canNative && !compact && (
          <button type="button" className={b} onClick={() => go('native')} data-testid="share-native">
            Share…
          </button>
        )}
        <a
          className={b}
          href={threadsIntentUrl(text, tagShareUrl(base, 'threads'))}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => sendHit(slug, 'share_threads')}
          data-testid="share-threads"
        >
          Threads
        </a>
        <a
          className={b}
          href={facebookSharerUrl(tagShareUrl(base, 'facebook'))}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => sendHit(slug, 'share_facebook')}
          data-testid="share-facebook"
        >
          Facebook
        </a>
        <button type="button" className={b} onClick={() => go('kakao')} data-testid="share-kakao">
          KakaoTalk
        </button>
        <button type="button" className={b} onClick={() => go('instagram')} data-testid="share-instagram">
          Instagram
        </button>
        <button type="button" className={b} onClick={() => go('copy')} data-testid="share-copy">
          Copy link
        </button>
      </div>
      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={compact ? `mt-1.5 min-h-4 text-center text-xs ${msg ? 'font-bold text-[#5b3a1e]' : ''}` : `mt-3 min-h-5 text-sm ${msg ? 'font-semibold text-accent' : 'text-fg-muted'}`}
      >
        {msg}
      </p>
      {manual &&
        (manual.isResult ? (
          <textarea
            readOnly
            rows={2}
            value={manual.value}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
            className={compact ? 'mt-1 min-h-11 w-full resize-none rounded-lg border-2 border-[#5b3a1e] bg-white px-2 py-1 text-[16px] text-[#5b3a1e]' : 'mt-2 w-full resize-none rounded-lg border border-white/15 bg-surface px-3 py-2 text-[16px] text-fg'}
            aria-label="Result to copy"
            data-testid="share-manual"
          />
        ) : (
          <input
            readOnly
            value={manual.value}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
            className={compact ? 'mt-1 min-h-11 w-full rounded-lg border-2 border-[#5b3a1e] bg-white px-2 py-1 text-[16px] text-[#5b3a1e]' : 'mt-2 w-full rounded-lg border border-white/15 bg-surface px-3 py-2 text-[16px] text-fg'}
            aria-label="Link to copy"
            data-testid="share-manual"
          />
        ))}
    </section>
  )
}
