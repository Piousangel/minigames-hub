#!/usr/bin/env node
// sitemap lastmod는 git 이력(파일·항목이 마지막으로 바뀐 커밋)으로 낸다(src/lib/seo/gitLastmod.ts).
// Actions checkout은 기본 depth 1이라 이력이 없다 → 빌드 전에 이력을 채운다. 워크플로 파일을 고치지 않고 빌드 쪽에서 처리.
import { execFileSync } from 'node:child_process'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()

let shallow
try {
  shallow = git('rev-parse', '--is-shallow-repository') === 'true'
} catch {
  console.error('ensure-git-history: git 저장소가 아니다 — sitemap lastmod를 낼 수 없다')
  process.exit(1)
}
if (!shallow) process.exit(0)

console.log('ensure-git-history: 얕은 클론 → 이력 받는 중(sitemap lastmod용)')
try {
  git('fetch', '--quiet', '--unshallow')
} catch (e) {
  console.error(`ensure-git-history: 이력 받기 실패(네트워크·origin·권한 확인) — sitemap lastmod를 낼 수 없다\n${e.message}`)
  process.exit(1)
}
if (git('rev-parse', '--is-shallow-repository') === 'true') {
  console.error('ensure-git-history: fetch 뒤에도 얕은 클론 — sitemap lastmod를 낼 수 없다')
  process.exit(1)
}
console.log(`ensure-git-history: 커밋 ${git('rev-list', '--count', 'HEAD')}개`)
