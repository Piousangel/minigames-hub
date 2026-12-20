/**
 * Falling Blocks 끝나는 순간(카드 800): 꼭대기에 막힌 화단을 먼저 보이고 결과 창은 RESULT_DELAY_MS 뒤.
 * Classic 결과 자리는 판 + 옆 칸 폭, 판 위쪽 CLASSIC_SEAT_TOP은 비워 막힌 꼭대기가 계속 보인다(예전: 판 폭 자리에
 * 넓은 상자가 넘쳐 360에서 왼쪽이 잘리고 아래 조작 버튼을 171~207px 덮었다).
 * 화면 전용 순수 함수·상수 — 엔진·낙하·점수·저장 diff 0.
 */

/** 끝 → 결과 창(ms). 막힌 줄 표시가 들어오고 판을 한 번 볼 틈 */
export const RESULT_DELAY_MS = 900

/** Classic 결과 자리 위끝(판 높이 비율). 이 위는 덮지 않는다(e2e: 위쪽 35%는 덮개 밖). */
export const CLASSIC_SEAT_TOP = '36%'

/**
 * 카드 800: Classic 결과 제목. 이전 최고 기록이 없던 첫 판에서 점수가 저장될 때는
 * 'New best!' 대신 'First score saved'를 보여 준다(이전 기록을 넘겼을 때만 'New best!').
 */
export function classicResultTitle({ newBest, hadBest }: { newBest: boolean; hadBest: boolean }): string {
  if (!newBest) return 'Game over'
  return hadBest ? 'New best!' : 'First score saved'
}

/**
 * 막힌 이유 = 나오지 못한 새 조각(엔진이 스폰 자리에서 겹쳐 끝낸 조각)이 겹친 화단 칸. 그 칸 번호(행 우선 index)를 돌려준다 —
 * 끝 장면에서 붉은 칸으로 짚는다. 스폰 자리는 엔진과 같다(맨 위 줄, 가운데 정렬 열). 조각이 없거나 겹친 칸이 없으면 [].
 * board: 행 우선 2차원(0 = 빈 칸), shape: 스폰 회전 상태의 행렬(TETROMINOES[type]).
 */
export function blockedCells(
  board: ReadonlyArray<ReadonlyArray<number>>,
  shape: ReadonlyArray<ReadonlyArray<number>> | null,
): number[] {
  if (!shape || !shape.length) return []
  const height = board.length
  const width = board[0]?.length ?? 0
  const col0 = Math.floor((width - shape[0].length) / 2)
  const out: number[] = []
  shape.forEach((cells, r) =>
    cells.forEach((v, c) => {
      const bc = col0 + c
      if (v && r < height && bc >= 0 && bc < width && board[r][bc] !== 0) out.push(r * width + bc)
    }),
  )
  return out
}
