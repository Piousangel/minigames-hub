// auth-off 빌드 검사의 판정(#418): /account 파일·링크·GIS 주소·로그인 API 경로를 하나라도 놓치면 실패.
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { findAuthLeaks } from './auth-off.mjs'
import { ACCOUNT_CSP, writeAccountHeaders } from '../auth-headers.mjs'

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

  it('_headers의 /account CSP 규칙(켜진 빌드 전용)이 꺼진 out/에 남으면 잡는다(#431)', () => {
    const base = '/opengraph-image\n  Content-Type: image/png\n'
    expect(findAuthLeaks(out({ _headers: base }))).toEqual([])
    const dir = out({ _headers: base })
    writeAccountHeaders(dir, true)
    expect(findAuthLeaks(dir).some((l) => /헤더 규칙/.test(l))).toBe(true)
  })
})

describe('auth-headers(#431)', () => {
  it('꺼진 빌드는 _headers를 건드리지 않고, 켜진 빌드는 /account에만 CSP를 붙인다', () => {
    const base = '/icon\n  Content-Type: image/png\n'
    const off = out({ _headers: base })
    expect(writeAccountHeaders(off, false)).toBe(false)
    expect(readFileSync(join(off, '_headers'), 'utf8')).toBe(base)
    const on = out({ _headers: base })
    writeAccountHeaders(on, true)
    const text = readFileSync(join(on, '_headers'), 'utf8')
    expect(text.startsWith(base)).toBe(true)
    expect(text).toMatch(/^\/account\n {2}Content-Security-Policy: /m)
    expect(text).not.toMatch(/^\/\*\s*$/m) // 사이트 전체 규칙 아님
    for (const d of ['script-src', 'https://accounts.google.com/gsi/client', 'frame-src https://accounts.google.com/gsi/', "connect-src 'self' https://accounts.google.com/gsi/", "frame-ancestors 'none'"]) {
      expect(ACCOUNT_CSP).toContain(d)
    }
    expect(ACCOUNT_CSP).not.toContain('googlesyndication') // 로그인 페이지엔 광고·제3자 스크립트 0
  })
})
