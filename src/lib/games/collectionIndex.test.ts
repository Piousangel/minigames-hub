import { describe, expect, it } from 'vitest'
import { collectionIndex } from './collectionIndex'
import { COLLECTIONS } from './collections'

// 카드 808: 클라이언트 컬렉션 색인은 collections.ts에서 파생한 사본이다. 멤버가 어긋나면 실패한다.
// 클라이언트가 collections.ts를 값으로 다시 끌어오는 것은 gameIndex.test.ts의 import 그래프 검사가 막는다.

const project = (key: string) => ({ games: COLLECTIONS[key]?.games })

describe('collectionIndex = collections.ts의 games 사본', () => {
  it("nextGame이 읽는 'original-games'가 들어 있다", () => {
    expect(Object.keys(collectionIndex)).toContain('original-games')
  })

  it('담은 컬렉션마다 games가 순서·개수·값까지 같고, 그 밖의 필드는 없다', () => {
    const why = 'collections.ts의 멤버(games)를 고쳤으면 collectionIndex.ts의 같은 자리도 고친다'
    for (const key of Object.keys(collectionIndex)) expect(collectionIndex[key], `${key}: ${why}`).toStrictEqual(project(key))
  })

  it('오답 검사: 멤버 하나를 빼거나 순서가 바뀌거나 필드가 늘면 같지 않다', () => {
    const { games } = collectionIndex['original-games']
    const want = project('original-games')
    expect({ games: games.slice(1) }).not.toStrictEqual(want)
    expect({ games: [games[1], games[0], ...games.slice(2)] }).not.toStrictEqual(want)
    expect({ games, h1: COLLECTIONS['original-games'].h1 }).not.toStrictEqual(want)
  })
})
