'use client'

import { useLayoutEffect, type RefObject } from 'react'

/** 판이 자리 높이 ±이만큼 안이면 '자리에 맞게 섰다'로 본다(카드 807 수락 기준 ±24px) */
export const HOLD_TOLERANCE_PX = 24
/** 판이 끝내 자리 높이에 맞지 않아도 이 시간 뒤엔 푼다 — 판 아래 빈 띠·잘린 판이 남지 않게 */
export const HOLD_MAX_MS = 600

/**
 * 판이 붙는 순간 자리 지키기(카드 807). 로딩 자리([data-game-loading])가 빠진 직후 게임은 첫 상태를 effect에서 만들어서,
 * 느린 폰에선 첫 상태 전 화면(빈 판 + 'Loading…', Mastermind는 더 큰 빈 판)이 한 프레임 먼저 그려진다 →
 * 판 칸이 잠깐 줄었다(늘었다) 돌아오며 아래 본문이 두 번 뛴다.
 * 자리가 빠지는 순간(MutationObserver — 그리기 전)에 칸을 자리 높이(±24px)로 묶어 두고(min/max-height, 넘치는 부분은 overflow: clip),
 * 판이 자리 높이 ±24px 안에 서면 바로, 아니면 0.6초 뒤에 푼다. 처음부터 다 그려지는 게임은 걸자마자 같은 순간에 풀린다.
 * 게임 화면·판 크기는 건드리지 않는다(칸의 높이만 잠깐).
 */
export function useHoldSlot(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || typeof MutationObserver === 'undefined') return
    const box = () => el.querySelector<HTMLElement>(':scope > [data-game-loading]')
    if (!box()) return
    let boxH = 0
    let raf = 0
    let since = 0
    const measure = () => {
      const b = box()
      if (b) boxH = b.getBoundingClientRect().height
    }
    measure()
    window.addEventListener('resize', measure)
    // 판 높이 = 그려진 자식들의 위 끝 ~ 아래 끝(<style>·display:none처럼 크기 0인 자식은 뺀다 — Stackpot은 첫 자식이 <style>)
    const contentH = () => {
      let top = Infinity
      let bottom = -Infinity
      for (const child of el.children) {
        const r = child.getBoundingClientRect()
        if (r.width === 0 && r.height === 0) continue
        top = Math.min(top, r.top)
        bottom = Math.max(bottom, r.bottom)
      }
      return bottom > top ? bottom - top : 0
    }
    const release = () => {
      el.style.minHeight = ''
      el.style.maxHeight = ''
      el.style.overflow = ''
      cancelAnimationFrame(raf)
    }
    const check = () => {
      if (Math.abs(contentH() - boxH) <= HOLD_TOLERANCE_PX || performance.now() - since > HOLD_MAX_MS) release()
      else raf = requestAnimationFrame(check)
    }
    const mo = new MutationObserver(() => {
      if (box()) {
        measure() // 하이드레이션이 자리를 새로 그린 경우 — 아직 게임 전
        return
      }
      mo.disconnect()
      window.removeEventListener('resize', measure)
      if (!boxH) return
      el.style.minHeight = `${boxH}px`
      el.style.maxHeight = `${boxH + HOLD_TOLERANCE_PX}px`
      el.style.overflow = 'clip'
      since = performance.now()
      check()
    })
    mo.observe(el, { childList: true })
    return () => {
      mo.disconnect()
      window.removeEventListener('resize', measure)
      cancelAnimationFrame(raf)
    }
  }, [ref])
}
