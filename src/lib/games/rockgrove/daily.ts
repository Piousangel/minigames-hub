import { dailyPuzzle, dayNumber, solveOne, type Puzzle, type Rock } from './engine'

/**
 * 바위 셈 숲 오늘의 판 미리 계산 표(카드 #711 PR-B — #719 리뷰 ③ '최악 날 첫 생성 331ms').
 * 생성기(engine.dailyPuzzle)는 같은 궤도의 판 0..j를 차례로 만들어야 해서, 캐시가 빈 첫 방문에 무거운 날은
 * 300ms 넘게 걸린다(364일 중 최악 2027-07-17). 공개 화면은 이 표에서 바위만 읽고 답은 solveOne(빈 판 해 722개 거르기)으로 찾는다.
 * 표 = 생성기 출력 그대로: daily.test.ts가 364일 모두 판 지문·바위·답이 dailyPuzzle(date)와 같은지 대조한다(다르면 표를 다시 쓴다 —
 * 테스트 실패 메시지에 새 표가 나온다). 표 밖 날짜(공개 전·2027-12-22부터)는 생성기로 돌아간다.
 * 줄 형식: 날짜마다 바위를 칸 번호 오름차순으로 '칸(36진 1글자) + 숫자(1글자)', 날짜 사이 ','.
 */
export const TABLE_FROM = '2026-12-23'
export const TABLE_DAYS = 364

const B36 = '0123456789abcdefghijklmnopqrstuvwxyz'

export function encodeRocks(rocks: readonly Rock[]): string {
  return rocks.map((k) => B36[k.cell] + String(k.n)).join('')
}

export function decodeRocks(s: string): Rock[] {
  const out: Rock[] = []
  for (let i = 0; i + 1 < s.length; i += 2) out.push({ cell: B36.indexOf(s[i]), n: Number(s[i + 1]) })
  return out
}

// prettier-ignore
export const DAILY_ROCKS = 'e3g3i3q3r3y2,3261m2w2,93c1o3s2z1,12d3h2k4t2,2252j3u2x2,32c2h2k3p3z2,93d3k2l3v2,d3k3l2r2,013242c2x2z2,22h3u2y2,4284h2k3,124262e3n2r3u2,23o1q2x2,52k3y3,b2c1n2o2r3,23h2k2m3s3,2252d3e3n2x2,52c2g3l3n1,61e3z0,51f4s3w1,4273k3n3w2,e3g4k3o2r3,2142r3t2v2,j2l2u1,84i2k2y2,3173h1i2t2,33e3k3p3z2,23i3w2,33r3s3w1,b1d4x3,5292i1p3,73b2i3l3q3,93c1i2v3,02h1o2q3t2,a3c2j3t1,112193y2,0232k4t2,52c3p3x2,01e2m3u1x2,1293f4n2o2,83k3o3r3y1,f3k3t1u1v2,33c2g3q3v2x1,0122m2v1,4273b2f3k4t2,h2j3o1p3,0172e3u2,93b2c3g3n2,33n3u1,0122f2m3s3,c2r4t2,g3p2r3t2y3,0133c2h2r2,83c3f3l3o2z2,94j3w1x2,4283n2o2p3w2z1,61g3q3s3w1,1222m2s3,42e3k4z1,416393p2,0283k3n2p3z1,2232e3g3j3q3u1,7293m3o2z1,01e3k3l2o2,224273e3n2r3u2,62b2m2o2z2,2142c2r3t2y2,0232f3j3q3z2,0152c2k3x2,12h2l4w3,43m3r2,2152e3g3i2n2,02d3e3t2x2y2,8393b2k3y1,0112426293j3l3o2t2y2,02f4w2y2,0292w3,1231k3m3o2x3,0293g3p3q3z2,127383h2l3z2,93e3i2j3v2z2,50f3i1k2,23b2c2k3z2,32d3u2z2,83h2m3o3w2,6293d3g3j3u1w2y2,7393a3i1w1y2,2182a3x3,42j3k2q3,1252i3x3,225283k3n2x2,1222g2m3,4272k3v3,1283c1s3v2,4262b2i1j3,4151j2x2y2,2262b2m3q3r3v2z1,a3e4l4u2,f4o3t2,123283i2m3r3t2u1,f2m3q3u2,128393i2u1w2,0173d3f2g3r3,23e2h2,12a3k3n3x2,b2e4o2u1x2,62h2i2m4,0232g3j3m3q3t2,3273i1z2,83c1n3o2s3,2252n2o2q3r3,02e2f2z1,325162d3h2m3o2,0293j3l3n2s3,3372f3j3,12b2i3l3w2,22b2d3k3n2o2r3z1,0151b2g2m2,0293b2i2m3q3t2,21a3o2x1,62h3i1v3,516283h2i2r3y2,01k2q3s3u2,22c2u2y2,1252g3k3n2w2,84c1u2,33d3h2o2,22c2f2l3y2,b1d3h2q2x2,124283k2n3,0231j3q3r3z2,32q2r3,2242g3j3u2x2,223273i2q3z2,c2g3n2o2q3x2z1,e2f3n2o2y2,62b3g4,93c3l3n2q3s3,02d3h2i2z1,11n2p3x2,e2i2l3q3r3v2,a3i3w2x1,23l2v3,1232d3j3w2z2,b2e2u2z1,51d3h2i2r3t2w2,5183i2k2r3,5174n2o1,41g3l4v2,21a3c2l3n2,22d3r4w2,0293h2j3q3t2,2241u0z2,1383p2z1,2242l4q3v2,0293h3p3q3,2252c2g3r3s3,c1f4n2p3w2,93c2h2k2,1121k4t2,23b2d3o2z2,82a3g3l3x2,024293b2o2t2w2,23f2n3,02d2n3,62h2k4z2,c2e3l2u2,32h3s3u1,02f3l4w3,94n1p4,2252g2,22h3i2o2s3,51a3l3n2o3,1242g3i1z2,11a3l2m2r2,42k3t2y3,21a3n2o2q3,32h1i3k3s3,a3d3k2x2z1,52c2j3k4m3,4361d3e3q3,51d2i2k3z1,62a3i1l3r3,13c2q3z1,21a3r3t2v2,0052t2x2,51h1o2,5193a3i3y2,33c2q3z2,0151a3n2r3v2w2,42e4k3y2,62e3g3t2y1,0232o1x2,52f3l3q3u1,32c1t2v3,2251e3h2o2t2v2,73i1w3,7382h2x2y2,51c3n2p3y2,83e3f3m3y3,62h2l2m3s3x2,g3h2j3w2z2,12b3s2w2,93d3f2t1,33k3n2p3s3y2,52e4h1r3,126293c2e3g3w2y2,022293g3w2z2,g2t2u2,b2e2k4l3,d3e2o2y1,22b2c3k3p3s3,015262d3f3m3,62g3l3y3,51h2k2u2,1232i1k4s3,1294p3x1,3283b2i3q3s3y2,2252g3m3r3u2,h2k2t2u1w2,2183b2l3s3u1,63b2m3n2,02f3g3o2x3,02a3h2j3n1,7393b3,027393b2j3m3v2y2,215293v2x2z1,b2i3n1z2,12b2d3f3h2i2k3r3,33j3v2x2z2,5273f3j3w2,128293d3m3u1,g3h2o3x1,52d3m3p3t2w3,93g3i1l4u2,8392j3u1z2,01428393d3j3n2o2,1161a3h1t2,3162r4w2,125183d3h2r3t2w2,93g3i3q3z2,3251h2n2v2y2,93e3f2z1,63l2,a3c2k3o2w1y2,0183h1t2x1,84m3y2z1,128393g3w2z2,02h1j3p3r3z2,8292b2e3y2,4293c2g3j3u2x2,94q4,014283h2n2x2,127393g3q3z2,4382w3,1283h3q3v2y2,83a3c2f3m3v2x2z1,3241k2p3,2252j3l3q3t2v2y2,21a3j3p3x2z1,f3m3n2q2y2,e4f2i3t2,23h3r3s3,024293b2t2v2w2,4283c2f3r3u2y2,1331k3s4,1293i1q3s3,023283d3g3l3p3q3u1,e2m4q3,2293e3f3g3v2y2,02h1k4t2,51j2s4,3262d3m3u1w2y2,02h2w2z2,0273l3m3o2y2,2293e3h2q3v2z2,b2j4r2s2,52f3i3l3r3,23b2f3i2w2,7383h2y3,83d3j3n3v2,2132s3y1,0121b3v2,42c2j3n2u2y2,a3e2g3h2l2,012242c2m3v2x2,83b2f2m3w3,a2c2n3w2,b2h2k3u2y2,4283c3k3w2z2,226273d3r2,1293c2g3i2z2,31c2q2,72j3r3x1,b2c1m3s3v2,52c2i2l3p3s3y2,32c2e3n2u2x2,1293e2h3x3,a4d2q4,g2i2v2x1,02h2j3k3x3,d4r3s3z1,5283c2m3r3v2,12f4w1x2y2,4294l2n2,314262d3j3t2w2,01h3p3q3x2,22f3h2i2o2z2,e4f3o2s3,41h1y3,92c1u2,21a3c2r3t2y2,2192e3f3j3,1231f4j3q3t2,62f2z0,93m4q3v2,22a3j3l4o2q3,7383d2f3i1m3,h3j3k2v2,1232d3h1s3u1,50o1p2v2,5282r3s3x2,23a3i2k3y2,2263h2v2x3,125262e3l4v2,22c3e3g2q3,2262e3i1,12f2k3l3p3,3273b2c1e3p3z1,1232c2e2u1w3,62b2l4m3w2,3241b2j3k3,e3l3m3q2z2,22c1e3j3k3,5184m3w2,6293g3i2l3q3u1,2341e3s3u1,s4v2,01c2n3q3v2,a2d3r3u0,e2k2n3q3,5262l3n1t1,b3c1y2,c1k2m3,02c2e3r3z1,c1g4n2p3,0132a3b2c2m3o2r3,0293b2j3s3v2z2,4262c2j2l3,83f3i3n2t2,0022m3n2,225293r3t2u1,52f3l3n2w2,h1o1v2,22e2f3j2,028393h2t2w2,73h2i1q3y1,83c3f3q3y2,526283n2u2,82d2l3u1,d3f2n2o2t2,g2l2y2,c2j3m3q3u2x1,51e4u2z2'

const FROM = dayNumber(TABLE_FROM) as number
const ROWS = DAILY_ROCKS.split(',')

/** 오늘의 판(UTC 'YYYY-MM-DD'): 표 안 날짜는 표에서(생성 0), 밖은 생성기. 없는 날짜면 dailyPuzzle처럼 던진다. */
export function todayPuzzle(date: string): Puzzle {
  const day = dayNumber(date)
  const i = day === null ? -1 : day - FROM
  if (i >= 0 && i < ROWS.length) {
    const rocks = decodeRocks(ROWS[i])
    const solution = solveOne(rocks)
    if (solution) return { rocks, solution: solution.slice() }
  }
  return dailyPuzzle(date)
}
