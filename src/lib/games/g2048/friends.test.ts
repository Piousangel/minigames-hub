import { describe, it, expect } from 'vitest'
import { collectionOf, friendMeet, FRIEND_STORIES, HI_AGAIN_MIN, LADDER, shouldAnnounce, STORY_MAX, storyOf } from './friends'

describe('friendMeet', () => {
  it('no banner when the merge does not beat this game\'s best tile', () => {
    expect(friendMeet(128, 128, 64)).toBeNull()
    expect(friendMeet(128, 64, 0)).toBeNull()
    expect(friendMeet(4, 4, 0)).toBeNull()
  })
  it('round-only when the animal was already met in a past game', () => {
    expect(friendMeet(32, 64, 64)).toEqual({ value: 64, kind: 'round' })
    expect(friendMeet(32, 64, 2048)).toEqual({ value: 64, kind: 'round' })
  })
  it('lifetime ("New friend!") when the merge beats the lifetime record', () => {
    expect(friendMeet(64, 128, 64)).toEqual({ value: 128, kind: 'lifetime' })
    expect(friendMeet(2, 4, 0)).toEqual({ value: 4, kind: 'lifetime' })
  })
  it('a stale lifetime value below this game\'s best never re-announces an animal met earlier this game', () => {
    // 평생 기록 미러가 한 박자 늦어도(64) 이번 판에서 이미 256을 만났으면 256은 새 친구가 아니다
    expect(friendMeet(256, 256, 64)).toBeNull()
    expect(friendMeet(256, 512, 64)).toEqual({ value: 512, kind: 'lifetime' })
  })
})

describe('collectionOf', () => {
  it('marks steps up to the lifetime best as met', () => {
    const c = collectionOf(64)
    expect(c).toHaveLength(LADDER.length)
    expect(c.filter((x) => x.met).map((x) => x.value)).toEqual([2, 4, 8, 16, 32, 64])
  })
  it('no record → nothing met; 4096+ → all met', () => {
    expect(collectionOf(0).some((x) => x.met)).toBe(false)
    expect(collectionOf(4096).every((x) => x.met)).toBe(true)
  })
})

describe('#461 shouldAnnounce — Hi again은 64(Dog) 이상만', () => {
  it('32에서는 Hi again이 안 뜨고 64에서 뜬다', () => {
    expect(shouldAnnounce(friendMeet(16, 32, 2048))).toBe(false)
    expect(shouldAnnounce(friendMeet(32, 64, 2048))).toBe(true)
    expect(HI_AGAIN_MIN).toBe(64)
  })
  it('평생 첫 만남은 단계와 상관없이 New friend!(2 Mouse 포함)', () => {
    const m = friendMeet(0, 2, 0)
    expect(m).toEqual({ value: 2, kind: 'lifetime' })
    expect(shouldAnnounce(m)).toBe(true)
    expect(shouldAnnounce(friendMeet(4, 8, 4))).toBe(true)
  })
  it('만남이 없으면 띄우지 않는다', () => {
    expect(shouldAnnounce(null)).toBe(false)
  })
})

describe('#461 FRIEND_STORIES — 친구 11마리 한 줄 이야기', () => {
  it('사다리 11단계마다 하나씩, 비지 않고 60자 이하, 서로 다르다', () => {
    const lines = LADDER.map((v) => FRIEND_STORIES[v])
    expect(lines).toHaveLength(11)
    for (const l of lines) {
      expect(l.trim().length).toBeGreaterThan(10)
      expect(l.length).toBeLessThanOrEqual(STORY_MAX)
      expect(l).toMatch(/^[\x20-\x7e]+$/) // 영어 ASCII 한 줄
    }
    expect(new Set(lines).size).toBe(11)
    expect(Object.keys(FRIEND_STORIES).map(Number).sort((a, b) => a - b)).toEqual([...LADDER])
  })
  it('storyOf: 사다리 밖 4096+는 용 이야기', () => {
    expect(storyOf(64)).toBe(FRIEND_STORIES[64])
    expect(storyOf(4096)).toBe(FRIEND_STORIES[2048])
  })
})
