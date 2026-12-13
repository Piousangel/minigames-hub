export interface Theme2048 {
  key: string
  tiles: Record<number, string> // 타일 값 → 표시 문자(숫자 또는 이모지)
  /** 선택: 타일 값 → 이름(Mouse…Dragon). 있으면 결과 오버레이에 '도달한 동물' 줄과 역대 최고 타일(bestTile:<slug>)을 쓴다. */
  names?: Record<number, string>
  /** 선택: 판 아래 진화 사다리 + 이모지 타일 보정(셀 비례 크기·대비 원판·모서리 값). classic은 지정하지 않음 → 화면 불변. */
  ladder?: boolean
  /** 선택: 정원 2048(#309) — 씨앗→새싹→꽃 타일 장식·흙 화단 판·이어 합치기 음·결과 성장 사다리. classic만. animals는 화면 불변. */
  garden?: boolean
  /** 선택: 흙 화단 판·흙 구멍만(#461 Animals 정원). 타일 팔레트·이모지는 그대로. garden이면 자동으로 켜진다. */
  bed?: boolean
  /** 선택: 이어 합치기 음(chainPitch)·사슬 칩·합친 타일 꽃잎 고리(#461). garden이면 자동으로 켜진다(classic 칩은 hint 줄, 이 옵션만이면 판 아랫변 #477). */
  chain?: boolean
  /** 선택: 사슬 칩 이름(기본 'Bloom chain'). */
  chainLabel?: string
  /** 선택: 친구 한 줄 이야기(friends.ts FRIEND_STORIES)를 도감 아래 이야기 줄에 보인다(#461). 'New friend!' 이름표는 이름만(#477). names 테마만. */
  stories?: boolean
}

export const themes2048: Record<string, Theme2048> = {
  classic: {
    key: 'classic',
    tiles: Object.fromEntries([2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048].map((v) => [v, String(v)])),
    garden: true,
  },
  animals: {
    key: 'animals',
    tiles: { 2: '🐭', 4: '🐹', 8: '🐰', 16: '🦊', 32: '🐱', 64: '🐶', 128: '🐺', 256: '🦁', 512: '🐯', 1024: '🐻', 2048: '🐉' },
    names: {
      2: 'Mouse',
      4: 'Hamster',
      8: 'Rabbit',
      16: 'Fox',
      32: 'Cat',
      64: 'Dog',
      128: 'Wolf',
      256: 'Lion',
      512: 'Tiger',
      1024: 'Bear',
      2048: 'Dragon',
    },
    ladder: true,
    bed: true,
    chain: true,
    chainLabel: 'Friend chain',
    stories: true,
  },
}
