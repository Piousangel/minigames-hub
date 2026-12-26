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
  vi.doUnmock('@/lib/auth/policy')
})

describe('처리방침 — 로그인 개정', () => {
  it('"계정 없음"·"쿠키를 안 씀"을 무조건으로 말하지 않는다', async () => {
    const text = await renderPage('@/app/privacy/page', false)
    expect(text).not.toMatch(/no accounts, no sign-in/i)
    expect(text).not.toMatch(/The site itself does not set cookies\./)
    expect(text).toMatch(/an optional one is being prepared/)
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
    expect(text).toMatch(/do not store or log your name, email address or profile picture/i)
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
    expect(text).toMatch(/Signing in is optional; everything works without it/)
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

describe('리뷰 ① 반영(#426)', () => {
  it('같은 페이지 안 모순 없음: vid·닉네임을 "기기에만 남는다"고 하지 않는다', async () => {
    const text = await renderPage('@/app/privacy/page', false)
    expect(text).not.toMatch(/visitor ID stay on your device/i)
    expect(text).toMatch(/not part of the\s+account backup/i)
  })

  it('미접속 파기 표현이 처리방침·약관에서 같다(둘 다 자동 삭제, 같은 개월 수)', async () => {
    const privacy = await renderPage('@/app/privacy/page', false)
    const terms = await renderPage('@/app/terms/page', false)
    expect(privacy).toMatch(/not been used for 12 months\s+are deleted automatically/)
    expect(terms).toMatch(/used for 12 months is deleted automatically/)
    expect(terms).not.toMatch(/may delete an account that\s+has not been used/i)
  })

  it('켜기 전 항목: 권리 행사(정정·처리정지·법정대리인), 국외 이전 수령자·목적·보유·거부, 안전성, 구제, 토큰 항목, 리더보드·댓글 존치, 분석 범위', async () => {
    const t = await renderPage('@/app/privacy/page', false)
    for (const re of [
      /correct, delete, or stop the\s+processing/,
      /parent or legal guardian/,
      /Cloudflare, Inc\./,
      /Google LLC/,
      /refuse them simply by not signing in/,
      /How we protect it/,
      /Personal Information Infringement Report\s+Center/,
      /contains your name, email address and a link\s+to your profile picture/,
      /deleting your account does not remove them/,
      /only account-related detail an event carries/,
    ]) {
      expect(t).toMatch(re)
    }
    expect(t).not.toMatch(/an event records only whether/)
  })
})

describe('정책 관문(policyMissing)', () => {
  it('공백만 있는 책임자·형식이 틀린 이메일은 빈 칸으로 본다', async () => {
    const { policyMissing, ACCOUNT_POLICY } = await import('@/lib/auth/policy')
    const full = { ...ACCOUNT_POLICY, privacyOfficer: 'Officer', privacyContactEmail: 'a@b.co', inactiveDeleteConfirmed: true, legalReviewed: true }
    expect(policyMissing(full)).toEqual([])
    expect(policyMissing({ ...full, privacyOfficer: '   ' })).toHaveLength(1)
    expect(policyMissing({ ...full, privacyContactEmail: 'not-an-email' })).toHaveLength(1)
    expect(policyMissing({ ...full, privacyContactEmail: ' ' })).toHaveLength(1)
  })

  it('약관 페이지도 켠 빌드에서 오너 칸이 비면 모듈이 실패한다', async () => {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_AUTH_ENABLED', 'true')
    await expect(import('@/app/terms/page')).rejects.toThrow(/AUTH_ENABLED/)
  })
})

describe('리뷰 ② 반영(#426)', () => {
  it('꺼진 빌드: 서두·저장 절이 로그인이 이미 있는 것처럼 말하지 않는다', async () => {
    const t = await renderPage('@/app/privacy/page', false)
    expect(t).toMatch(/There is no sign-in yet/)
    expect(t).not.toMatch(/Signing in is optional; everything works without it/)
    expect(t).not.toMatch(/unless you choose to sign in/)
    expect(t).not.toMatch(/no server copy\s+unless/)
  })

  it('쿠키 문장은 조건부형이어야 한다(무조건 "sets no cookies." 회귀를 잡는다)', async () => {
    const t = await renderPage('@/app/privacy/page', false)
    expect(t).toMatch(/sets no cookies unless you sign in/)
    expect(t).not.toMatch(/sets no cookies\./)
  })

  it('policyMissing은 칸마다 따로 잡는다(하나만 비어도)', async () => {
    const { policyMissing, ACCOUNT_POLICY } = await import('@/lib/auth/policy')
    const full = { ...ACCOUNT_POLICY, privacyOfficer: 'Officer', privacyContactEmail: 'a@b.co', inactiveDeleteConfirmed: true, legalReviewed: true }
    expect(policyMissing({ ...full, legalReviewed: false })).toEqual([expect.stringMatching(/^legalReviewed/)])
    expect(policyMissing({ ...full, inactiveDeleteConfirmed: false })).toEqual([expect.stringMatching(/^inactiveDeleteConfirmed/)])
    expect(policyMissing({ ...full, privacyOfficer: null })).toEqual([expect.stringMatching(/^privacyOfficer/)])
    expect(policyMissing({ ...full, privacyContactEmail: null })).toEqual([expect.stringMatching(/^privacyContactEmail/)])
  })
})

describe('CCPA / CPRA 조항', () => {
  it('캘리포니아 개인정보 권리 섹션과 비판매·비공유·연락처 링크를 포함한다', async () => {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_AUTH_ENABLED', '')
    const mod = (await import('@/app/privacy/page')) as { default: () => React.JSX.Element }
    const Page = mod.default
    const { container } = render(<Page />)
    const text = container.textContent ?? ''
    const headings = [...container.querySelectorAll('h2')].map((h) => h.textContent?.trim())
    const ccpaIdx = headings.indexOf('California privacy rights (CCPA / CPRA)')
    const contactIdx = headings.indexOf('Changes and contact')
    expect(ccpaIdx).toBeGreaterThan(-1)
    expect(contactIdx).toBeGreaterThan(ccpaIdx)
    expect(text).toMatch(/Last updated: December 26, 2026/)
    expect(text).toMatch(/We do not sell personal information and do not share personal information/i)
    expect(text).toMatch(/Google Ads Settings/)
    const mailtos = [...container.querySelectorAll('a[href="mailto:hello@quickminigames.site"]')]
    expect(mailtos).toHaveLength(3)
  })
})
