import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DAILY_MINS, DAILY_SEEDS } from '../../src/lib/games/fencegarden/dailyPool'
import { R3_OPTS, generateHop } from '../../src/lib/games/fencegarden/generator'
import {
  ADAPTERS,
  LOCK_HORIZON_DAYS,
  SELF_SCRIPT_PATH,
  addUtcDays,
  compareDumps,
  enumerateDates,
  fallingBlocksAdapter,
  fenceGardenAdapter,
  fenceGardenFingerprint,
  formatCompareReport,
  getAdapter,
  isValidIsoDate,
  lockedEndDate,
  matchesWatchPaths,
  parseArgs,
  runPastLock,
  unblockAdapter,
} from './daily-past-lock.mts'

const REPO_ROOT = path.resolve(import.meta.dirname, '../..')

describe('daily-past-lock 날짜 구간 계산(카드 564)', () => {
  it('isValidIsoDate: 유효한 UTC 날짜만 허용하고 없는 날짜(2월 30일 등)를 거른다', () => {
    expect(isValidIsoDate('2026-12-21')).toBe(true)
    expect(isValidIsoDate('2026-02-30')).toBe(false)
    expect(isValidIsoDate('2026-13-01')).toBe(false)
    expect(isValidIsoDate('not-a-date')).toBe(false)
  })

  it('lockedEndDate: 오늘 UTC + 2일까지 잠금, +3일은 잠금 밖', () => {
    expect(LOCK_HORIZON_DAYS).toBe(2)
    expect(lockedEndDate('2026-12-21')).toBe('2026-12-23')
    expect(addUtcDays('2026-12-21', 3)).toBe('2026-12-24')
    expect(addUtcDays('2026-12-30', 2)).toBe('2027-01-01')
  })

  it('enumerateDates: 시작~끝 포함 구간을 하루씩 나열하고 역전 구간은 빈 배열', () => {
    expect(enumerateDates('2026-12-10', '2026-12-12')).toEqual(['2026-12-10', '2026-12-11', '2026-12-12'])
    expect(enumerateDates('2026-12-13', '2026-12-12')).toEqual([])
  })
})

describe('daily-past-lock 어댑터 레지스트리·감시 경로', () => {
  it('꽃담만 구현됨(implemented=true), Unblock·Falling Blocks는 인터페이스 스텁(implemented=false)', async () => {
    expect(ADAPTERS.map((a) => [a.id, a.implemented])).toEqual([
      ['fence-garden', true],
      ['unblock', false],
      ['falling-blocks', false],
    ])
    expect(getAdapter('fence-garden')).toBe(fenceGardenAdapter)
    expect(() => getAdapter('unknown')).toThrow(/알 수 없는 게임 어댑터/)
    await expect(unblockAdapter.computeFingerprints(REPO_ROOT, '2026-12-23')).rejects.toThrow(/not implemented/)
    await expect(fallingBlocksAdapter.computeFingerprints(REPO_ROOT, '2026-12-23')).rejects.toThrow(/not implemented/)
  })

  it('matchesWatchPaths: 꽃담 4파일 또는 검사 스크립트 자체가 바뀔 때만 참', () => {
    expect(matchesWatchPaths(['README.md'], fenceGardenAdapter)).toBe(false)
    expect(matchesWatchPaths(['src/components/fencegarden/FenceGarden.tsx'], fenceGardenAdapter)).toBe(false)
    expect(matchesWatchPaths(['src/lib/games/fencegarden/dailyPool.ts'], fenceGardenAdapter)).toBe(true)
    expect(matchesWatchPaths(['src/lib/games/fencegarden/daily.ts'], fenceGardenAdapter)).toBe(true)
    expect(matchesWatchPaths(['src/lib/games/fencegarden/generator.ts'], fenceGardenAdapter)).toBe(true)
    expect(matchesWatchPaths(['src/lib/games/fencegarden/engine.ts'], fenceGardenAdapter)).toBe(true)
    expect(matchesWatchPaths([SELF_SCRIPT_PATH], fenceGardenAdapter)).toBe(true)
  })
})

describe('daily-past-lock 대조 로직·경계 조건(오늘+2 잠금 vs 오늘+3 허용)', () => {
  const base = {
    epoch: '2026-12-10',
    fingerprints: {
      '2026-12-10': 'aaaa0001',
      '2026-12-11': 'aaaa0002',
      '2026-12-12': 'aaaa0003',
      '2026-12-13': 'aaaa0004',
    },
  }

  it('오늘+2일(경계 날) 지문이 바뀌면 실패(mismatches에 해당 날짜 포함)', () => {
    const end = lockedEndDate('2026-12-10') // 2026-12-12
    const head = {
      epoch: '2026-12-10',
      fingerprints: { ...base.fingerprints, '2026-12-12': 'deadbeef' },
    }
    const res = compareDumps(fenceGardenAdapter, base, head, end)
    expect(res.epochChanged).toBe(false)
    expect(res.checkedCount).toBe(3)
    expect(res.mismatches).toEqual([{ date: '2026-12-12', base: 'aaaa0003', head: 'deadbeef' }])
    expect(formatCompareReport(res)).toContain('2026-12-12')
  })

  it('오늘+3일(미래 칸)만 바뀌면 통과(mismatches 빈 배열)', () => {
    const end = lockedEndDate('2026-12-10') // 2026-12-12
    const head = {
      epoch: '2026-12-10',
      fingerprints: { ...base.fingerprints, '2026-12-13': 'cafebabe' },
    }
    const res = compareDumps(fenceGardenAdapter, base, head, end)
    expect(res.epochChanged).toBe(false)
    expect(res.mismatches).toEqual([])
    expect(formatCompareReport(res)).toContain('OK [fence-garden]')
  })

  it('DAILY_EPOCH 자체를 밀어 우회하려는 변경도 epochChanged + 누락 날짜로 잡아낸다', () => {
    const end = lockedEndDate('2026-12-10')
    const head = {
      epoch: '2026-12-11',
      fingerprints: { '2026-12-11': 'aaaa0002', '2026-12-12': 'aaaa0003' },
    }
    const res = compareDumps(fenceGardenAdapter, base, head, end)
    expect(res.epochChanged).toBe(true)
    expect(res.mismatches).toEqual([{ date: '2026-12-10', base: 'aaaa0001', head: undefined }])
    expect(formatCompareReport(res)).toContain('DAILY_EPOCH 변경')
  })
})

describe('daily-past-lock CLI 인자 파싱·꽃담 실제 어댑터', () => {
  it('parseArgs: 옵션 파싱 및 잘못된 날짜·알 수 없는 인자 거부', () => {
    expect(parseArgs(['--base', 'origin/main', '--today', '2026-12-21', '--if-changed'])).toMatchObject({
      base: 'origin/main',
      today: '2026-12-21',
      ifChanged: true,
      dump: false,
    })
    expect(() => parseArgs(['--today', '2026-02-30'])).toThrow(/YYYY-MM-DD/)
    expect(() => parseArgs(['--bogus'])).toThrow(/알 수 없는 인자/)
  })

  it('fenceGardenFingerprint: 실제 생성기·풀(슬롯 3·4·5 = 12-10~12-12)의 지문이 dailyFingerprint 스냅숏과 일치한다', () => {
    const expected = [
      [3, 'c9649df1'], // 2026-12-10 (DAILY_EPOCH)
      [4, '9e57feb9'], // 2026-12-11
      [5, 'b8de5172'], // 2026-12-12
    ]
    for (const [slot, hash] of expected) {
      const p = { ...generateHop(DAILY_SEEDS[slot], R3_OPTS), turns: DAILY_MINS[slot] + 2, min: DAILY_MINS[slot] }
      expect(fenceGardenFingerprint(p), `slot ${slot}`).toBe(hash)
    }
  })

  it('runPastLock: 없는 기준 ref나 미구현 어댑터는 조용히 통과하지 않고 오류로 실패한다', async () => {
    await expect(
      runPastLock(REPO_ROOT, { base: 'refs/heads/does-not-exist-564', today: '2026-12-21', game: null, ifChanged: false }),
    ).rejects.toThrow(/기준 ref/)
    await expect(
      runPastLock(REPO_ROOT, { base: 'HEAD', today: '2026-12-21', game: 'unblock', ifChanged: false }),
    ).rejects.toThrow(/구현되지 않았다/)
    // HEAD vs HEAD + --if-changed 는 변경 파일 0이라 즉시 skip(ok: true, skipped: true)
    const skipRes = await runPastLock(REPO_ROOT, { base: 'HEAD', today: '2026-12-21', game: null, ifChanged: true })
    expect(skipRes).toEqual({ ok: true, skipped: true, results: [] })
  })
})
