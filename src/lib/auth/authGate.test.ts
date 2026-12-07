// 서버 스위치 관문(#426 리뷰 ①-10): wrangler var AUTH_ENABLED='true'여도 처리방침 오너 칸이 비면 로그인 경로는 404.
import { describe, expect, it } from 'vitest'
import { AUTH_PATHS, authEnabled, handleAuth } from './handlers'
import { ACCOUNT_POLICY, policyMissing } from './policy'

describe('authEnabled', () => {
  it('오너 칸이 빈 지금 저장소 상태에서는 AUTH_ENABLED=true여도 꺼짐', async () => {
    expect(policyMissing(ACCOUNT_POLICY).length).toBeGreaterThan(0)
    expect(authEnabled({ AUTH_ENABLED: 'true' })).toBe(false)
    const deps = { keys: async () => undefined, now: () => 0, cooldown: async () => true, clientKey: async () => 'k', defer: () => {} }
    for (const p of AUTH_PATHS) {
      const res = await handleAuth(new Request(`https://quickminigames.site${p}`), { DB: {} as never, AUTH_ENABLED: 'true', GOOGLE_CLIENT_ID: 'x' }, deps)
      expect([p, res?.status]).toEqual([p, 404])
    }
  })
})
