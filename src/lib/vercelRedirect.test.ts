import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { siteConfig } from './siteConfig'

// #729: Vercel 운영 사본(minigames-hub.vercel.app)만 본 도메인으로 영구 리디렉션한다.
// vercel.json은 Vercel만 읽는다. Cloudflare 빌드(next build → out/)와 deploy.yml은 이 파일을 쓰지 않는다.
// 다른 키(buildCommand·headers 등)가 끼어들거나 조건이 넓어져 PR 미리보기까지 막히지 않게 구조를 고정한다.
// ignoreCommand는 문서 전용 커밋의 미리보기 배포를 건너뛰기 위한 키로, 함께 고정한다.
const config = JSON.parse(readFileSync(join(process.cwd(), 'vercel.json'), 'utf8'))
const PROD_COPY_HOST = 'minigames-hub.vercel.app'

describe('vercel.json — vercel.app 사본 → 본 도메인 영구 리디렉션(#729)', () => {
  it('규칙은 2개(루트 + 나머지 경로): 호스트 조건·경로 보존·본 도메인·영구', () => {
    expect(Object.keys(config)).toEqual(['ignoreCommand', 'redirects'])
    expect(config.ignoreCommand).toContain("':!*.md'")
    expect(config.ignoreCommand).toContain("':!docs/**'")
    expect(config.redirects).toEqual([
      // 12-17 라이브: Vercel에서 '/:path*'가 루트 '/'를 잡지 않아 '/'만 200으로 남았다 → 루트 규칙을 따로 둔다.
      {
        source: '/',
        has: [{ type: 'host', value: PROD_COPY_HOST }],
        destination: `${siteConfig.url}/`,
        permanent: true,
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: PROD_COPY_HOST }],
        destination: `${siteConfig.url}/:path*`,
        permanent: true, // 308. statusCode를 따로 두지 않는다
      },
    ])
    expect(siteConfig.url).toBe('https://quickminigames.site')
  })

  it('호스트 조건은 운영 사본에만 걸린다(PR 미리보기·배포별 주소는 그대로 열림)', () => {
    // Next.js·Vercel의 has 값 판정: 문자열을 정규식으로 보고 전체 일치(^…$)로 본다.
    for (const r of config.redirects) expect(r.has).toEqual([{ type: 'host', value: PROD_COPY_HOST }])
    const matches = (host: string) => new RegExp(`^${config.redirects[0].has[0].value}$`).test(host)
    expect(matches(PROD_COPY_HOST)).toBe(true)
    for (const host of [
      // 실제 형식(12-17 deployments API): 배포별 주소 minigames-<해시>-piousangel-hobby, 브랜치 별칭 minigames-hub-git-<브랜치>-…
      'minigames-28jf6zp4g-piousangel-hobby.vercel.app',
      'minigames-hub-git-card-729-vercel-redirect-piousangel-hobby.vercel.app',
      'quickminigames.site',
      'minigames-hub.piousangel.workers.dev',
    ]) {
      expect(matches(host), host).toBe(false)
    }
  })
})
