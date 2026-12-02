import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { gamePages } from '@/lib/games/registry'
import { THUMB_SLUGS, hasThumb } from './thumbs'

const ART = path.join(process.cwd(), 'public/art')

describe('홈 썸네일 목록 = public/art 파일(#326)', () => {
  it('목록의 게임마다 512·144 두 파일이 있다', () => {
    for (const s of THUMB_SLUGS) {
      expect(existsSync(path.join(ART, `thumb-${s}.webp`)), s).toBe(true)
      expect(existsSync(path.join(ART, `thumb-${s}-144.webp`)), s).toBe(true)
    }
  })
  it('public/art의 thumb 파일은 모두 목록에 있다(그림을 넣고 목록을 잊으면 실패)', () => {
    const onDisk = readdirSync(ART)
      .map((f) => /^thumb-(.+?)(-144)?\.webp$/.exec(f)?.[1])
      .filter((s): s is string => Boolean(s))
    expect([...new Set(onDisk)].sort()).toEqual([...THUMB_SLUGS].sort())
  })
  it('목록의 게임은 모두 공개 게임이고, 썸네일 없는 게임은 false', () => {
    const slugs = new Set(gamePages.map((g) => g.slug))
    for (const s of THUMB_SLUGS) expect(slugs.has(s), s).toBe(true)
    expect(hasThumb('fence-garden')).toBe(true)
    expect(hasThumb('2048')).toBe(false)
  })
})
