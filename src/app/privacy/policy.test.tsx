// 처리방침·약관 — 구글 로그인(#418, D-1203-09) 개정의 오답 검사.
// 그럴듯하지만 틀린 결과: ① "no accounts"·"does not set cookies"가 남은 채 로그인을 켬(정책·실제 불일치)
// ② 꺼진 동안 "로그인할 수 있다"고 말함(준비 중과 모순) ③ 이메일·이름을 저장한다고(또는 저장 안 한다는 말 없이) 씀
// ④ 오너 자리표시자(책임자·문의처·보유기간 확인)를 비운 채 켬.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

async function renderPage(path: '@/app/privacy/page' | '@/app/terms/page', enabled: boolean) {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_AUTH_ENABLED', enabled ? 'true' : '')
  const mod = (await import(path)) as { default: () => React.JSX.Element }
  const Page = mod.default
  const { container } = render(<Page />)
  return container.textContent ?? ''
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('처리방침 — 로그인 개정', () => {
  it('"계정 없음"·"쿠키를 안 씀"을 무조건으로 말하지 않는다', async () => {
    const text = await renderPage('@/app/privacy/page', false)
    expect(text).not.toMatch(/no accounts, no sign-in/i)
    expect(text).not.toMatch(/The site itself does not set cookies\./)
    expect(text).toMatch(/Signing in is optional/i)
  })

  it('꺼진 동안: 로그인은 아직 없다고 말하고, 지금 로그인할 수 있다고 말하지 않는다', async () => {
    const text = await renderPage('@/app/privacy/page', false)
    expect(text).toMatch(/Sign-in is not available yet/)
    expect(text).not.toMatch(/Sign-in is available on the Account page/)
  })

  it('로그인 절: 저장 항목은 Google 고유 ID·세션 쿠키·동기화 기록이고 이메일·이름·사진은 저장하지 않는다', async () => {
    const text = await renderPage('@/app/privacy/page', false)
    expect(text).toMatch(/unique account ID/i)
    expect(text).toMatch(/__Host-sid/)
    expect(text).toMatch(/30 days/)
    expect(text).toMatch(/do not store your name, email address or profile picture/i)
    expect(text).toMatch(/deleted immediately/i)
    expect(text).toMatch(/download a copy/i)
    expect(text).toMatch(/under 14/i)
    // 분석 이벤트에는 계정 id가 아니라 로그인 여부만
    expect(text).toMatch(/whether the visitor is signed in/i)
  })

  it('켜진 빌드: 로그인이 있다고 말한다(오너 자리표시자를 채운 경우)', async () => {
    vi.doMock('@/lib/auth/policy', async (orig) => {
      const m = (await orig()) as typeof import('@/lib/auth/policy')
      return { ...m, ACCOUNT_POLICY: { ...m.ACCOUNT_POLICY, privacyOfficer: 'Officer', privacyContactEmail: 'x@example.com', inactiveDeleteConfirmed: true, legalReviewed: true } }
    })
    const text = await renderPage('@/app/privacy/page', true)
    expect(text).toMatch(/Sign-in is available on the Account page/)
    expect(text).not.toMatch(/Sign-in is not available yet/)
    vi.doUnmock('@/lib/auth/policy')
  })

  it('켜진 빌드인데 오너 자리표시자가 비었으면 페이지 모듈이 실패한다(빌드가 깨진다)', async () => {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_AUTH_ENABLED', 'true')
    await expect(import('@/app/privacy/page')).rejects.toThrow(/AUTH_ENABLED/)
  })
})

describe('약관 — 로그인 개정', () => {
  it('"no account system"을 남기지 않고, 계정 해지·삭제 조항이 있다', async () => {
    const text = await renderPage('@/app/terms/page', false)
    expect(text).not.toMatch(/there is no account system/i)
    expect(text).toMatch(/Optional account/i)
    expect(text).toMatch(/delete your account/i)
    expect(text).toMatch(/Sign-in is not available yet/)
  })
})
