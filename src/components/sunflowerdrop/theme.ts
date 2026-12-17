/**
 * Sunflower Drop 판 색(SVG 안 전용). 노을 하늘 판은 /tools 시제품(#421)과 같은 색 — 사람 테스트로 본 그림을 그대로 공개한다.
 * 판 밖(띠·버튼·글자)은 정원 틀 종이 판 토큰(bg-surface·text-fg 등)을 쓴다. 하드코딩 색은 여기에만 둔다(gardenRollout.test 상한).
 */
export const C = {
  skyTop: '#2b2350',
  skyMid: '#7a4a7e',
  skyLow: '#f2a07b',
  ledge: '#f6eefe',
  ledgeShade: '#d9c9ee',
  soil: '#6b4a2e',
  grass: '#7cc36b',
  band: 'rgba(255,236,190,0.10)',
  pot: '#d7774a',
  potRim: '#a9532d',
  // 빛나는 화분 칸 — 0.22는 잘 안 보였다(카드 761 진단). 연출 색은 아래 '연출' 묶음.
  potGlow: 'rgba(255,214,102,0.34)',
  petal: '#f7a8c4',
  petalEdge: '#d9789c',
  earth: '#9a6b43',
  earthEdge: '#6f4a2b',
  clay: '#c8643c',
  clayEdge: '#8e3f20',
  sunPetal: '#ffcf3f',
  sunCore: '#7a4a1e',
  wilt: '#b9a777',
  trail: 'rgba(255,255,255,0.85)',
  ghost: 'rgba(255,255,255,0.28)',
  shine: '#fff',
  // 연출(카드 761 D1·D3·D5) — 판 안 SVG 전용
  sunPetalDeep: '#f39a1d',
  sunSeed: '#4a2a10',
  stem: '#4f9a3c',
  leaf: '#78c35a',
  flash: '#fff4c2',
  ring: '#ffe27a',
  spark: '#fffbe8',
  ink: '#4a2a12',
  word: '#ffffff',
  rubber: '#ff9fc3',
  arrowLow: '#ffe08a',
  arrowHigh: '#ff6a3d',
}
