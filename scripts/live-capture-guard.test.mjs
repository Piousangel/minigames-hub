// #391 오답 검사: 저장소 안 Playwright 스크립트가 페이지를 열면(운영 사이트일 수 있다) 분석 비콘을 막아야 한다.
// 새 캡처 스크립트가 차단 없이 들어오면 실패한다(blog-publish.mjs가 운영 사이트를 열며 AE를 오염시킨 12-02 사례).
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const dir = new URL('./', import.meta.url)
const scripts = readdirSync(dir).filter((f) => /\.(mjs|mts|ts)$/.test(f) && !/\.test\./.test(f))

describe('라이브 캡처 스크립트는 /api/hit를 막는다 (#391)', () => {
  it('page.goto를 쓰는 스크립트는 /api/hit 또는 /api/** 를 route로 가로챈다', () => {
    const opens = scripts.filter((f) => /\.goto\(/.test(readFileSync(new URL(f, dir), 'utf8')))
    expect(opens).toContain('blog-publish.mjs')
    const leaks = opens.filter((f) => !/\.route\(\s*['"`]\*\*\/api\/(hit)?\*\*/.test(readFileSync(new URL(f, dir), 'utf8')))
    expect(leaks).toEqual([])
  })
})
