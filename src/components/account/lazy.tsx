'use client'

/**
 * 로그인 UI를 꺼진 빌드의 번들에서 통째로 빼는 얇은 입구(#418). 조건은 반드시 `process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true'`를
 * **그 자리에 그대로** 쓴다 — next.config의 env가 값을 고정하면 webpack이 삼항식을 상수로 접어 꺼진 빌드에서는 import()
 * 자체를 만들지 않는다(다른 모듈의 상수를 import해 쓰면 접히지 않아 코드가 남는다: 12-03 auth-off.mjs가 잡은 누출).
 */
import { lazy, Suspense, type ComponentProps } from 'react'
import type { AccountNudge, AccountTextLink } from './AccountLinks'

const TextLinkImpl =
  process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true' ? lazy(() => import('./AccountLinks').then((m) => ({ default: m.AccountTextLink }))) : null
const NudgeImpl =
  process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true' ? lazy(() => import('./AccountLinks').then((m) => ({ default: m.AccountNudge }))) : null
const AutoSyncImpl =
  process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true' ? lazy(() => import('./AccountAutoSync').then((m) => ({ default: m.AccountAutoSync }))) : null

export function LazyAccountTextLink(props: ComponentProps<typeof AccountTextLink>) {
  return TextLinkImpl ? (
    <Suspense fallback={null}>
      <TextLinkImpl {...props} />
    </Suspense>
  ) : null
}

export function LazyAccountNudge(props: ComponentProps<typeof AccountNudge>) {
  return NudgeImpl ? (
    <Suspense fallback={null}>
      <NudgeImpl {...props} />
    </Suspense>
  ) : null
}

export function LazyAccountAutoSync() {
  return AutoSyncImpl ? (
    <Suspense fallback={null}>
      <AutoSyncImpl />
    </Suspense>
  ) : null
}
