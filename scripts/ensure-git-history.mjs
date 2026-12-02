#!/usr/bin/env node
// sitemap lastmod는 git 이력(파일·항목이 마지막으로 바뀐 커밋)으로 낸다(src/lib/seo/gitLastmod.ts).
// Actions checkout은 기본 depth 1이라 이력이 없다 → 빌드 전에 이력을 채운다. 워크플로 파일을 고치지 않고 빌드 쪽에서 처리.
//
// 엄격 모드 = GitHub Actions(GITHUB_ACTIONS=true: PR ci·Cloudflare deploy). 이력을 못 받으면 exit 1 — 배포 sitemap은 정확한 이력으로만.
// 그 밖(Vercel 미리보기 빌드 등, 12-02 #355 뒤 Vercel 빌드가 여기서 exit 1로 실패): 경고만 하고 빌드를 계속한다.
// 그때 gitLastmod.ts가 lastmod를 HEAD 커밋 날짜 하나로 낸다(폴백). 이 판단 규칙은 gitLastmod.ts의 historyPolicy와 같다.
// Vercel은 origin·자격 없이 얕게 받으므로 fetch를 시도하지 않는다(CI=1은 Vercel도 켜므로 기준으로 쓰지 않는다).
import { execFileSync } from 'node:child_process'

const strict = process.env.GITHUB_ACTIONS === 'true'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()

/** 이력을 못 채웠을 때: 엄격 모드면 빌드 중단, 아니면 경고 후 계속(lastmod = HEAD 커밋 날짜 폴백). */
function cannot(why) {
  if (strict) {
    console.error(`ensure-git-history: ${why} — sitemap lastmod를 낼 수 없다(GitHub Actions는 정확한 이력 필수)`)
    process.exit(1)
  }
  console.warn(`ensure-git-history: 경고 — ${why}. 빌드는 계속하고 sitemap lastmod는 HEAD 커밋 날짜로 낸다(배포용 아님)`)
  process.exit(0)
}

let shallow
try {
  shallow = git('rev-parse', '--is-shallow-repository') === 'true'
} catch {
  cannot('git 저장소가 아니다')
}
if (!shallow) process.exit(0)
if (process.env.VERCEL) cannot('Vercel 얕은 클론(이력 받기 생략)')

console.log('ensure-git-history: 얕은 클론 → 이력 받는 중(sitemap lastmod용)')
try {
  git('fetch', '--quiet', '--unshallow')
} catch (e) {
  cannot(`이력 받기 실패(네트워크·origin·권한 확인)\n${e.message}`)
}
if (git('rev-parse', '--is-shallow-repository') === 'true') cannot('fetch 뒤에도 얕은 클론')
console.log(`ensure-git-history: 커밋 ${git('rev-list', '--count', 'HEAD')}개`)
