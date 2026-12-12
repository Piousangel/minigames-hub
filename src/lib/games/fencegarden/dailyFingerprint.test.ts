import { describe, expect, it } from 'vitest'
import { DAILY_ANCHOR, DAILY_EPOCH, dailyIndex, dailyPuzzle } from './daily'
import type { HopPuzzle } from './engine'
import { FENCE_SET_SEEDS, R3_OPTS, generateHop } from './generator'

/**
 * #336(D-1202-04): 오늘의 정원 364판 지문 스냅숏. 판은 generateHop(seed, R3_OPTS)·DAILY_SEEDS·DAILY_ANCHOR에 묶여 있어
 * 생성기·풀·슬롯 계산 중 하나만 바뀌어도 지난 날의 판이 조용히 바뀐다(하루 기록 {date, turns}은 날짜에 묶여 다른 판의 기록이 된다).
 * 슬롯 k(= DAILY_ANCHOR + k일)마다 dailyPuzzle의 칸·울타리·턴을 직렬화한 FNV-1a 32비트 해시를 문자 그대로 고정한다.
 * 출시 뒤 풀을 바꿔야 하면 '바꾼 날 이후 날짜에만' 날짜 분기를 넣고, 이 표는 그 날짜 전 값을 그대로 둔다.
 */
const WHY = '지난 날 판이 바뀐다 — 날짜 분기 없이 고치지 말 것(#336)'

function fnv1a(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/** 판 지문: 크기·시작 칸·꽃·잡초·고정 울타리·턴 한도·최소 턴. id(시드 문자열)는 빼서 같은 판이 다른 시드로 다시 나오는 것도 잡는다. */
function boardFingerprint(p: HopPuzzle): string {
  return fnv1a(`${p.n}|${p.start}|${p.flowers.join(',')}|${p.weeds.join(',')}|${p.fixed.join(',')}|${p.turns}|${p.min ?? ''}`)
}

const DAY_MS = 86_400_000
const slotDate = (k: number) => new Date(Date.parse(`${DAILY_ANCHOR}T00:00:00Z`) + k * DAY_MS).toISOString().slice(0, 10)

// prettier-ignore
const FINGERPRINTS: readonly string[] = [
  'f764f944', '14baa343', '0da743b1', 'c9649df1', '9e57feb9', 'b8de5172', '14a3ce8d',
  '6a4a1b14', '788429bd', '66e6116c', 'ce26f712', '4ca3f4e8', 'f2fd39e4', 'a067017d',
  '5fb6fb71', '30430fc9', '9651a4c4', '55236cb0', '5a865dc1', '7b58db6a', '4b321cc1',
  'c3259693', '4645f3c8', '2274571d', '5abcde1c', '226e094c', 'a4842f68', 'a9eea596',
  'ec2ecc62', '5c515317', 'aec0b0dc', '32885465', '8d46d9af', '62fd23fe', 'a8e02a94',
  'f799c950', '534bcc0b', '501e7833', 'a86fe592', 'e3f8f3b3', '2a1ec22f', '9c3d38c2',
  'ab90e677', '249f2526', '0ee61f6e', '60b54e7e', 'a69ddeef', '2c16b4bb', 'dcc72b36',
  'acb2e3a9', '8e1967e5', '7ecf7426', 'd50869a6', 'b68ed230', 'ab15cf46', '245a779c',
  '1e9f434e', '03524844', '50ecdab2', 'af4c46e3', 'fe82fd32', 'b22408cd', '085ed98c',
  'db2e5fd7', 'f8162f2a', '88f49143', 'f39b4590', '3295c3eb', '9a054ce6', 'beed253a',
  '6758a62b', '94e3e23c', 'f271a400', '2a8d883b', '6f1cb406', '5e19668b', '82a90d7e',
  '1ac686bc', '79213326', 'c54d456b', 'c3926c2d', '76f15bc9', 'd73a249e', 'b3e50648',
  '639dee62', 'b9b00898', 'c2ff14a6', '19e668a9', 'ae626d20', '873d6896', '86723355',
  '89721655', 'bce6b9ee', '2c4b0859', '2bd3c7d8', '673729a4', '21ebd9ca', 'd1777630',
  '8140eeb8', '2018f6a6', 'b2433ecc', '37d44091', 'd8496dd3', '1e8f62b9', 'a526d2fd',
  '704bc097', 'f90ffbf0', 'bd1282fb', '2d0feb47', 'd1a7320a', '21a28fca', 'f12241a5',
  'cbc4ce7a', 'bd6ddb90', '82a581d2', '74faf415', '052e583e', 'ad860684', '1a37dffb',
  '499f90e7', 'a1112700', '346b14ee', '74dc64b3', '47efc388', '80e7a73d', '72380565',
  '5dab0979', '8078d511', '8c7c20fb', '73ac3e19', 'e871697d', '0fadd29f', '58330172',
  '10ed9664', '68a85cf5', '904d0e27', '05c6cdab', 'f3960da8', '6423f29a', '31b67238',
  'c9c68a0a', '989eff19', '795d64a9', 'ef4dc765', '68e40c60', '331f48da', 'a686d061',
  '35de9215', '9bb2e506', 'fa530717', '6ce8ef06', '5b87d69d', 'ead64146', '0a75705b',
  'b27bc6e3', '9162a619', '7c61459c', 'dddd6f2b', '9697d583', '2f28cd9f', '6cd081ae',
  '77b0d461', 'fcaa760e', 'e3ada374', 'df430598', '3e754cee', '4c964b72', 'a943e667',
  'fff4b562', 'c29127c0', '1da2f91f', '3467990e', '4c81d7d0', 'dc9b6cbd', 'f5dd9426',
  '63913c2e', 'e3a35f18', 'd6618837', '4d129cb1', 'abbd44d1', '13aabc9f', '7b1551ca',
  '1cb44f4b', '079c68a7', '010e0022', 'a54c0f8d', '9522e5e3', 'a0aee9c3', '660e07c0',
  '1fced385', '2a279f47', '1f76d018', '850050b2', '03a2f2af', 'c84db8c7', '832fc609',
  'ca276f27', '73fa653f', 'ef407390', '0940d9b7', '3630679e', '4828f88a', '15d951c6',
  '3b05fc0c', 'e3ced2eb', '36d569d8', 'da59a306', '03722d5d', '013d1a1f', 'c06947fc',
  '1c798c1f', '50c028fa', 'd632d159', 'a757d52f', '5c7369f2', 'f526c37f', '45455164',
  '5defad42', '8008db5d', '3f251d35', 'c3ab92d0', 'e84ca8e3', 'b992d452', '3169d9fe',
  '85e9e8b0', '6418d276', 'df8aa22c', '274b69de', '517f146c', 'e6973e5d', 'f3820a07',
  'e69f6bb0', 'c33a6d8f', 'e260eea0', '52297e7b', '69488e0f', 'ddaa1748', 'a78f4071',
  '7c295b86', '55e15003', '64e35d3a', '8c95adb3', '606c734e', '110b6d23', 'dabd9e4c',
  '551e3c9f', '3e659073', 'ae763caf', 'db5c6502', '26201736', '8efe1470', '4e186c44',
  '01b02e9d', '9811cfb8', 'ce80d3dc', '03889582', '45aa41d8', 'b3f1e854', '833182d0',
  '12d5a7b5', 'd6a6b210', 'ffcb77d3', 'f4144695', '2d219b2b', 'f2a51508', '881b195e',
  'c54e7fe1', '7ba967ea', '8c17caa9', 'dd0edca9', '337b8044', '74f34c32', 'd7a24311',
  'af4b9b90', 'b04e6b21', '01c9ff70', '30d1d74e', '1cdcde5c', '2562dbd8', '9724d6c8',
  '82de02e6', 'cd60b09b', '70f3fd44', '96ae1703', 'e040b8e8', '64c33095', 'cda84160',
  'a8832ec3', '384dc8f8', 'e0d265ac', 'a4c38232', '63cf8f98', 'bacaede4', '53e42859',
  '9db607f7', 'ffdef5f2', '006b7667', '23811ac1', '6b15a2e2', '417801eb', 'd3fb4d5b',
  '52841b46', '0ee821c2', '216030ab', 'e11dd1f0', '98d52c5f', '8f75c290', '4ac173dd',
  '9191c197', '62f19747', 'eb8d0465', 'be16e8d4', '27d1f47a', '9f9babe0', 'c1cbe0cf',
  '2e43b940', 'c4f5f822', '11cde726', '1e101a02', 'dd475deb', 'e2227265', 'aa7e2c81',
  'c733b31f', 'c880608c', '03b3f899', 'c31abc17', 'abd9bc18', '2b76ab8c', '58517326',
  '7137439a', '16e1a16f', '6228292e', '52383f2f', '60ed83ef', '0faa1876', '170d617b',
  '65612e11', 'b81b1d0a', 'd656c5c0', '39767d34', '63d9f198', '48e94527', 'ede6c6a7',
  '0d83d152', 'a74de19d', '58482dbd', '8ce65f12', '1b6776cd', 'fdc0881d', 'c80dfcc6',
  '0d23bb1d', '816ecbe6', '69758552', 'aa7a481b', 'aa0bca58', 'f59607fa', 'cc5f55a3',
  '436f696f', '99d96a3b', '0a089ba1', '399320d7', 'f6e0a258', '9007ffc5', 'd4026a81',
]

describe('오늘의 정원 364판 지문(#336)', () => {
  it('슬롯 0..363(ANCHOR부터 하루씩)의 판 지문 = 스냅숏', () => {
    const got = Array.from({ length: 364 }, (_, k) => {
      expect(dailyIndex(slotDate(k))).toBe(k)
      return boardFingerprint(dailyPuzzle(slotDate(k)))
    })
    expect(got, WHY).toEqual(FINGERPRINTS)
  })

  it('EPOCH·ANCHOR가 바뀌면 실패한다(번호·슬롯이 밀린다)', () => {
    expect({ DAILY_EPOCH, DAILY_ANCHOR }, WHY).toEqual({ DAILY_EPOCH: '2026-12-10', DAILY_ANCHOR: '2026-12-07' })
  })

  it('판끼리 중복 0, 세트 12판과 같은 판 0(턴 한도·최소를 빼고 칸·울타리만 비교)', () => {
    const shape = (p: HopPuzzle) => boardFingerprint({ ...p, turns: 0, min: undefined })
    const daily = Array.from({ length: 364 }, (_, k) => shape(dailyPuzzle(slotDate(k))))
    expect(new Set(daily).size).toBe(364)
    const set = FENCE_SET_SEEDS.map((s) => shape(generateHop(s, R3_OPTS))) // 세트 판도 R3(#372)
    expect(daily.filter((f) => set.includes(f))).toEqual([])
  })
})
