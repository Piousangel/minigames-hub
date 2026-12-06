// no-placeholder.mjs(#489) 테스트: 게임 페이지에 미완성 문구가 있으면 잡고, 게임 아닌 페이지는 보지 않는다.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { findPlaceholders } from './no-placeholder.mjs'

const game = (body) => `<script type="application/ld+json">{"@type":"VideoGame"}</script><main>${body}</main>`

function fakeOut(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'no-placeholder-'))
  for (const [name, html] of Object.entries(files)) writeFileSync(path.join(dir, name), html)
  return dir
}

describe('no-placeholder', () => {
  it('게임 페이지의 Loading…·Loading...·coming soon·TODO를 잡는다', () => {
    const dir = fakeOut({
      'a.html': game('<li>Loading…</li>'),
      'b.html': game('<p>Loading...</p>'),
      'c.html': game('<p>Coming Soon</p>'),
      'd.html': game('<p>TODO</p>'),
      'ok.html': game('<li>2048 — this week&apos;s top 10 players</li>'),
    })
    const { games, hits } = findPlaceholders(dir)
    expect(games).toHaveLength(5)
    expect(hits.map((h) => h.split(' — ')[0]).sort()).toEqual(['a.html', 'b.html', 'c.html', 'd.html'])
  })

  it('게임이 아닌 페이지와 단어 일부(TODOS)는 보지 않는다', () => {
    const dir = fakeOut({ 'leaderboards.html': '<p>Loading scores…</p><p>Loading…</p>', 'e.html': game('TODOS') })
    const { games, hits } = findPlaceholders(dir)
    expect(games).toEqual(['e.html'])
    expect(hits).toEqual([])
  })
})
