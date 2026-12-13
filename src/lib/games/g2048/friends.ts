/**
 * 2048 Animals '새 친구' 판정(#263). 순수 함수 — 저장은 하지 않는다(평생 기록은 기존 `bestTile:<slug>`를 읽기만).
 */

/** 진화 사다리 11단계(2 Mouse … 2048 Dragon). */
export const LADDER = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048] as const

/** 'Hi again'(지난 판에 만난 친구를 이번 판 처음 만남)은 Dog(64) 이상만 — 낮은 단계는 판마다 되풀이돼 소음(QA-1 12-02, #461). */
export const HI_AGAIN_MIN = 64

export type FriendMeet = { value: number; kind: 'round' | 'lifetime' }

/**
 * 한 번의 이동 뒤 등장 연출을 띄울지.
 * - 합쳐서 만든 최고 값(mergedMax)이 이번 판 최고(roundMaxBefore)를 넘을 때만 → 'round'(이번 판 첫 만남)
 * - 그 값이 평생 최고(lifetimeBefore)까지 넘으면 → 'lifetime'(New friend!)
 * 스폰 타일은 합치기가 아니라 세지 않는다(호출자가 합치기 값만 넘긴다).
 */
export function friendMeet(roundMaxBefore: number, mergedMax: number, lifetimeBefore: number): FriendMeet | null {
  if (!(mergedMax > roundMaxBefore)) return null
  return { value: mergedMax, kind: mergedMax > Math.max(lifetimeBefore, roundMaxBefore) ? 'lifetime' : 'round' }
}

/** 평생 도감: 평생 최고 타일까지의 단계는 만남. 사다리 밖 값(4096+)은 용까지 전부 만남. */
export function collectionOf(lifetimeBest: number): { value: number; met: boolean }[] {
  return LADDER.map((v) => ({ value: v, met: v <= lifetimeBest }))
}

/** 이름표를 띄울지(#461): 평생 첫 만남('New friend!')은 단계와 상관없이, 다시 만남('Hi again')은 HI_AGAIN_MIN 이상만. */
export function shouldAnnounce(meet: FriendMeet | null): meet is FriendMeet {
  return meet !== null && (meet.kind === 'lifetime' || meet.value >= HI_AGAIN_MIN)
}

/** 이야기 한 줄 최대 길이 — 390 도감 아래 두 줄, 이름표 한 줄 반 안. */
export const STORY_MAX = 60

/**
 * 친구 11마리의 정원 한 줄 이야기(#461, 오리지널 문장). 사다리 값 → 영어 한 줄.
 * 도감에서 고른 칸과 'New friend!' 이름표에 보인다. 순수 데이터 — 저장하지 않는다.
 */
export const FRIEND_STORIES: Record<(typeof LADDER)[number], string> = {
  2: 'Sleeps in a seed packet by the garden gate.',
  4: 'Stuffs both cheeks with sunflower seeds.',
  8: 'Counts the carrot rows twice, nibbles one each time.',
  16: 'Naps under the bean poles with one eye open.',
  32: 'Guards the warm sundial every afternoon.',
  64: 'Digs holes for tulip bulbs, and now and then a bone.',
  128: 'Hums low at dusk to call the fireflies home.',
  256: 'Wears a dandelion mane and is very proud of it.',
  512: 'Walks the tall grass so the stripes line up.',
  1024: 'Shares honey from the old oak hive with everyone.',
  2048: 'Breathes warm air so the garden blooms all winter.',
}

/** 값의 이야기(사다리 밖 4096+는 용 이야기). */
export function storyOf(value: number): string {
  const step = [...LADDER].reverse().find((v) => v <= value) ?? 2
  return FRIEND_STORIES[step]
}
