// 진입점 오답 검사(#418, 기획 7장): 로그인 버튼·스크립트가 /account 밖으로 번지거나 One Tap·자동 프롬프트가 들어오면 실패.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(process.cwd(), 'src')
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n)) out.push(p)
  }
  return out
}
const files = walk(SRC).map((p) => ({ rel: relative(process.cwd(), p), text: readFileSync(p, 'utf8') }))

describe('로그인 진입점', () => {
  it('Google 로그인 스크립트 주소는 AccountPanel 한 곳에만', () => {
    expect(files.filter((f) => /accounts\.google\.com\/gsi/.test(f.text)).map((f) => f.rel)).toEqual(['src/components/account/AccountPanel.tsx'])
  })

  it('One Tap·자동 프롬프트·auto_select 켜기 없음', () => {
    const bad = files.filter((f) => /accounts\.id\.prompt|\.prompt\(\s*\)|auto_select:\s*true|g_id_onload|data-auto_prompt/.test(f.text)).map((f) => f.rel)
    expect(bad).toEqual([])
  })

  it('게임 화면·결과 덮개·헤더·홈 히어로에는 /account 링크·로그인 코드가 없다', () => {
    const banned = /^src\/components\/(game-shell\/|games\/|site-chrome\/SiteHeader|site-chrome\/HeaderSearchLink|home\/Hero|home\/HomeHero)|^src\/components\/(GameRenderer|PlayZone)\.tsx$/
    const bad = files
      .filter((f) => banned.test(f.rel))
      .filter((f) => /['"`]\/account['"`]|AccountTextLink|AccountNudge|AccountPanel|g_id_signin/.test(f.text))
      .map((f) => f.rel)
    expect(bad).toEqual([])
  })

  it('/account로 가는 링크를 쓰는 파일은 허용 목록뿐이고, 전부 AUTH_ENABLED로 감싼다', () => {
    const allowed = new Set([
      'src/components/account/AccountLinks.tsx',
      'src/components/site-chrome/chromeLinks.ts',
      'src/components/GameStats.tsx',
      'src/components/DailyDock.tsx',
      'src/components/daily/DailyResultSheet.tsx',
      'src/app/privacy/page.tsx',
      'src/app/terms/page.tsx',
      'src/app/account/page.auth.tsx', // 켜진 빌드에서만 라우트(pageExtensions) — canonical
      'src/components/RecordPageView.tsx',
    ])
    const users = files.filter((f) => /['"`]\/account['"`]|<(Lazy)?Account(TextLink|Nudge|AutoSync)\b/.test(f.text)).map((f) => f.rel)
    expect(users.filter((u) => !allowed.has(u))).toEqual([])
    for (const f of files.filter((x) => users.includes(x.rel) && !/AccountLinks\.tsx$|page\.auth\.tsx$/.test(x.rel))) {
      expect([f.rel, /AUTH_ENABLED/.test(f.text)]).toEqual([f.rel, true])
    }
  })
})
