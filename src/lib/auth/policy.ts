/**
 * 처리방침·약관의 로그인 조항이 쓰는 값(#418). 오너만 정할 수 있는 칸은 null/false로 비워 둔다 —
 * 에이전트가 오너 정보를 임의로 적지 않는다. 비어 있는 동안 페이지는 일반 문의 경로(/contact)를 안내하고,
 * 로그인을 켠 빌드(AUTH_ENABLED)는 `policyMissing()`이 비어 있지 않으면 실패한다(privacy·terms 페이지 모듈).
 */
export interface AccountPolicy {
  /** 세션 쿠키 수명(일). 서버 세션 만료와 같은 값. */
  sessionDays: number
  /** 미접속 계정 파기 기간(개월) — 초안. 오너 확인 전까지 inactiveDeleteConfirmed=false. */
  inactiveDeleteMonths: number
  inactiveDeleteConfirmed: boolean
  /** 개인정보 보호책임자(이름 또는 직함) — 오너가 채운다. */
  privacyOfficer: string | null
  /** 개인정보 문의 이메일 — 오너가 채운다. */
  privacyContactEmail: string | null
  /** 로그인 최소 나이(한국 개인정보보호법: 만 14세 미만은 법정대리인 동의) — 초안. */
  minAge: number
  /** 한국 개인정보보호법(제30조 기재사항·제28조의8 국외 이전·제22조의2 아동) 원문 대조를 오너가 끝냈는가. */
  legalReviewed: boolean
}

export const ACCOUNT_POLICY: AccountPolicy = {
  sessionDays: 30,
  inactiveDeleteMonths: 12,
  inactiveDeleteConfirmed: false,
  privacyOfficer: null,
  privacyContactEmail: null,
  minAge: 14,
  legalReviewed: false,
}

/** 로그인을 켜기 전에 오너가 채워야 할 칸. 빈 배열이면 준비 끝. */
export function policyMissing(p: AccountPolicy = ACCOUNT_POLICY): string[] {
  const out: string[] = []
  // 공백만 있는 값·형식이 틀린 이메일도 '비어 있음'으로 본다(리뷰 ①-11)
  if (!p.privacyOfficer?.trim()) out.push('privacyOfficer(개인정보 보호책임자)')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.privacyContactEmail?.trim() ?? '')) out.push('privacyContactEmail(개인정보 문의처, 이메일 형식)')
  if (!p.inactiveDeleteConfirmed) out.push(`inactiveDeleteConfirmed(미접속 파기 ${p.inactiveDeleteMonths}개월 초안 확인)`)
  if (!p.legalReviewed) out.push('legalReviewed(한국 개인정보보호법 원문 대조)')
  return out
}

/** 로그인을 켠 빌드에서 정책 칸이 비었으면 던진다 — 정책과 실제 동작이 어긋난 채 배포되지 않게. */
export function assertPolicyReadyForAuth(enabled: boolean, p: AccountPolicy = ACCOUNT_POLICY): void {
  const missing = policyMissing(p)
  if (enabled && missing.length) {
    throw new Error(`AUTH_ENABLED인데 처리방침 칸이 비었다: ${missing.join(', ')} — src/lib/auth/policy.ts를 오너가 채운다`)
  }
}
