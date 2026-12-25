'use client'

import { useEffect } from 'react'
import { isLicensableHubGame } from '@/lib/licensing/catalog'

/**
 * `/<slug>?embed=1` 화이트라벨 프리뷰 브리지.
 *
 * - SSR/정적 내보내기 HTML은 전혀 바꾸지 않는다(SEO·스토리지·쿠키 0영향).
 * - 클라이언트에서 `?embed=1`이 감지되면 `<html data-embed="1">`을 켜서
 *   전역 헤더·푸터·하단 에디토리얼 가이드를 순수 CSS로 숨겨 100% 화이트라벨 게임 캔버스만 표시한다.
 * - 동일 출처(same-origin) 부모 프레임 안에서 마운트된 경우, `window.location.origin` 한정으로
 *   실제 `qg:ready` postMessage를 1회 발화한다(`"*"` 절대 금지).
 */
export function EmbedModeBridge({ slug }: { slug: string }) {
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    if (params.get('embed') !== '1') return

    const root = document.documentElement
    root.setAttribute('data-embed', '1')

    if (window.parent && window.parent !== window && isLicensableHubGame(slug)) {
      const targetOrigin = window.location.origin
      if (targetOrigin && targetOrigin !== 'null') {
        window.parent.postMessage(
          {
            type: 'qg:ready',
            game: slug,
            version: '1.0',
          },
          targetOrigin,
        )
      }
    }

    return () => {
      root.removeAttribute('data-embed')
    }
  }, [slug])

  return null
}
