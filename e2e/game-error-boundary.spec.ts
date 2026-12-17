import { expect, test, type Page } from '@playwright/test'

// #731 실제 빌드에서: 배포 사이 지워진 게임 청크(404)를 받는 탭. 오류 경계가 없으면 ChunkLoadError가 루트까지 올라가
// 쪽 전체가 'Application error' 한 줄이 된다(About·FAQ 본문도 DOM에서 사라짐). 경계가 있으면 게임 칸만 대체 화면이고,
// 자동 새로고침은 탭당 1회(두 번째 실패는 버튼만)다. /api/**는 전부 가로챈다(운영·로컬 어디에도 기록 0).

async function mockApi(page: Page) {
  const hits: Record<string, unknown>[] = []
  await page.route('**/api/**', async (route) => {
    if (route.request().url().includes('/api/hit')) {
      try {
        hits.push(JSON.parse(route.request().postData() ?? '{}'))
      } catch {
        // 모양이 다른 비콘은 무시
      }
      return route.fulfill({ status: 204, body: '' })
    }
    return route.fulfill({ status: 404, body: '' })
  })
  return hits
}

test('게임 청크 404(#731): About·FAQ 본문이 남고 게임 칸만 대체 화면, Application error 0, 자동 새로고침 1회', async ({ page }) => {
  const hits = await mockApi(page)
  // 첫 HTML이 가리키는 청크(런타임·레이아웃·쪽)는 그대로, 그 밖(= 게임 dynamic import 청크)은 404 — 옛 런타임이 지운 게임 청크를 받는 상황
  const html = await (await page.request.get('/2048')).text()
  const initial = new Set([...html.matchAll(/static\/chunks\/([^"'\\\s]+?\.js)/g)].map((m) => decodeURIComponent(m[1])))
  expect(initial.size).toBeGreaterThan(3)
  const blocked: string[] = []
  await page.route('**/_next/static/chunks/**', (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname.replace(/^\/_next\/static\/chunks\//, ''))
    if (initial.has(rel)) return route.fallback()
    blocked.push(rel)
    return route.fulfill({ status: 404, contentType: 'text/html', body: '<!doctype html><title>404</title>' })
  })
  const docs: string[] = []
  page.on('request', (r) => {
    if (r.isNavigationRequest() && r.frame() === page.mainFrame()) docs.push(r.url())
  })

  await page.goto('/2048')
  // 첫 실패 → 탭당 1회 자동 새로고침 → 다시 404 → 이번엔 버튼만
  await expect.poll(() => docs.length).toBe(2)
  await page.waitForLoadState('load')
  const fallback = page.getByTestId('game-error')
  await expect(fallback).toBeVisible()
  await expect(fallback).toContainText('This game failed to load')
  await expect(fallback.getByRole('button', { name: 'Reload' })).toBeVisible()
  expect(blocked.length).toBeGreaterThan(0)
  await page.waitForTimeout(1500)
  expect(docs).toHaveLength(2) // 무한 새로고침 0

  // 본문은 경계 밖이라 그대로
  await expect(page.getByRole('heading', { level: 1, name: '2048' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'About 2048' })).toBeVisible()
  const faq = page.getByRole('heading', { level: 3, name: 'Is the new tile always a 2?' })
  await faq.scrollIntoViewIfNeeded()
  await expect(faq).toBeVisible()
  await expect(page.getByText('Application error')).toHaveCount(0)
  expect(await page.content()).not.toContain('Application error')

  // game_error 비콘: 오류 종류만(메시지·스택 0), 새 엔드포인트 0(/api/hit 재사용)
  await expect.poll(() => hits.filter((h) => h.event === 'game_error').length).toBeGreaterThan(0)
  for (const h of hits.filter((x) => x.event === 'game_error')) {
    expect(h).toEqual({ slug: '2048', event: 'game_error', vid: expect.any(String), tag: 'ChunkLoadError' })
  }
  expect(await page.evaluate(() => sessionStorage.getItem('game-error:reloaded'))).toBe('1')
})
