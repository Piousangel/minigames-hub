import type { Page } from '@playwright/test'
import { CUTOVERS, planIds } from '../src/lib/games/slime/plan'

/**
 * 말랑 일일 저장값(`slime:daily2:<브라우저 현지 날짜>`)을 칸마다 그날 판의 `sid`를 붙여 넣는다(#473 재리뷰 ①).
 * sid 없는 시도는 '기존 판 그 칸'으로 읽혀서(daily.ts parseProgress) 12-14 교체 뒤에는 칸 3·4가 버려진다 — 테스트 결과가 실행 날짜에 따라 달라졌다.
 * 판 id는 교체 시작·끝 날짜에서만 바뀐다(plan.ts `inRange`는 start·end 비교뿐). 그래서 바뀌는 날마다의 `planIds`를 넘기고,
 * 브라우저가 자기 날짜(시간대·page.clock 반영)로 고른다 — 판 고르는 규칙을 브라우저에 다시 쓰지 않는다.
 */
export const SLIME_PLAN_STEPS: [string, string[]][] = [
  ['', planIds('')],
  ...[...new Set(CUTOVERS.flatMap((c) => [c.start, c.end]).filter((d): d is string => !!d))].sort().map((d): [string, string[]] => [d, planIds(d)]),
]

type Cells = Record<string, unknown>[][]

/** 칸 i의 시도마다 sid = 그날 판 i번째 id(그날 판보다 긴 칸은 그대로 — #298 뒤 칸 보존 시험용). */
export const withSid = (cells: Cells, ids: string[]): Cells => cells.map((l, i) => (ids[i] ? l.map((a) => ({ ...a, sid: ids[i] })) : l))

/** 새로고침 때 다시 덮지 않는다(sessionStorage 'seeded'). */
export async function seedSlimeDaily(page: Page, cells: Cells): Promise<void> {
  await page.addInitScript(
    ({ cells, steps }) => {
      if (sessionStorage.getItem('seeded')) return
      sessionStorage.setItem('seeded', '1')
      const d = new Date()
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      let ids = steps[0][1]
      for (const [from, v] of steps) if (iso >= from) ids = v
      const v = cells.map((l, i) => (ids[i] ? l.map((a) => ({ ...a, sid: ids[i] })) : l))
      localStorage.setItem(`slime:daily2:${iso}`, JSON.stringify(v))
    },
    { cells, steps: SLIME_PLAN_STEPS },
  )
}
