// auth-off 빌드 검사의 판정(#418): /account 파일·링크·GIS 주소·로그인 API 경로를 하나라도 놓치면 실패.
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findAuthLeaks } from './auth-off.mjs'

function out(files) {
  const dir = mkdtempSync(join(tmpdir(), 'auth-off-'))
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(join(dir, p, '..'), { recursive: true })
    writeFileSync(join(dir, p), text)
  }
  return dir
}

describe('findAuthLeaks', () => {
  it('깨끗한 out/은 0건(다른 /api 경로·/accounts 같은 다른 단어는 무시)', () => {
    expect(findAuthLeaks(out({ 'index.html': '<a href="/about">x</a><a href="/accounts-help">y</a>', '_next/a.js': 'fetch("/api/hit")' }))).toEqual([])
  })
  it('각 흔적을 잡는다', () => {
    const leaks = findAuthLeaks(
      out({
        'account.html': '<p>x</p>',
        'privacy.html': '<a href="/account">Account</a>',
        '_next/b.js': 'src="https://accounts.google.com/gsi/client"',
        '_next/c.js': 'fetch("/api/sync",{method:"PUT"})',
        '_next/d.js': 'fetch("/api/auth/nonce")',
        '_next/e.js': 'href:"/account"',
        '_next/f.js': 'localStorage.setItem("sync:backup",x)',
        '_next/g.js': '(0,n.jsx)(i.pG,{text:"Keep your streak"})',
      }),
    )
    // privacy.html의 href="/account"는 링크 + 경로 문자열 두 규칙에 걸린다
    expect(leaks.length).toBe(9)
  })
})
