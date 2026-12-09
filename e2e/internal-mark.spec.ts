import { expect, test, type Page } from '@playwright/test'

// #391 실제 빌드에서: `?ref=qa`·`?internal=1` 방문의 /api/hit 비콘이 internal 표시를 싣고, `internal` 파라미터는 URL에서 지워진다.
// 비콘은 가로채서 204로 답한다(운영·로컬 어디에도 기록 0).
async function captureHits(page: Page) {
  const hits: Record<string, unknown>[] = []
  await page.route('**/api/hit**', async (route) => {
    try {
      hits.push(JSON.parse(route.request().postData() ?? '{}'))
    } catch {
      // 모양이 다른 비콘은 무시
    }
    await route.fulfill({ status: 204, body: '' })
  })
  await page.route('**/api/**', (route) =>
    route.request().url().includes('/api/hit') ? route.fallback() : route.fulfill({ status: 404, body: '' }),
  )
  return hits
}

test.describe('내부 점검 표시 (#391)', () => {
  test('?ref=qa 탭은 다음 페이지 비콘까지 internal 표시', async ({ page }) => {
    const hits = await captureHits(page)
    await page.goto('/about?ref=qa')
    await expect.poll(() => hits.filter((h) => h.event === 'pageview').length).toBeGreaterThan(0)
    expect(hits.find((h) => h.event === 'pageview')).toMatchObject({ tag: 'qa', internal: 1 })
    const before = hits.length
    await page.goto('/privacy')
    await expect.poll(() => hits.length).toBeGreaterThan(before)
    expect(hits.slice(before).every((h) => h.internal === 1)).toBe(true)
  })

  test('?internal=1은 URL에서 지우고 표시를 남긴다, 표시 없는 새 탭은 internal 없음', async ({ page, context }) => {
    const hits = await captureHits(page)
    await page.goto('/about?internal=1&ref=share')
    await expect.poll(() => hits.length).toBeGreaterThan(0)
    expect(hits[0]).toMatchObject({ internal: 1 })
    await expect.poll(() => new URL(page.url()).search).toBe('?ref=share')

    const fresh = await (await context.browser()!.newContext()).newPage()
    const freshHits = await captureHits(fresh)
    await fresh.goto('/about')
    await expect.poll(() => freshHits.length).toBeGreaterThan(0)
    expect(freshHits.every((h) => h.internal === undefined)).toBe(true)
    await fresh.context().close()
  })
})
