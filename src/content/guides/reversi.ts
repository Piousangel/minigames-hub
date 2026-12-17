import type { GameGuide } from '../types'
import snapshot from '@/lib/games/measured.snapshot.json'

// #494(D-1208-02 R3): 수치는 측정 스냅숏(measured.snapshot.json, scripts/measure/reversi.mts)에서만 읽는다.
// 규칙·컴퓨터 설정은 엔진(reversi/engine.ts: SIZE·WEIGHTS·HARD_DEPTH·evaluate의 이동성 항·easyMove)에서 옮겼다.
const v = snapshot['reversi'].values

export const guide: GameGuide = {
  slug: 'reversi',
  title: 'Reversi Strategy: Corners, Quiet Moves and Why the Score Lies Until the End',
  seoTitle: 'Reversi Strategy: Corners and Mobility',
  description: `${v.mixedGames} games between the Easy and Hard computer levels and ${v.easyGames.toLocaleString('en-US')} more of the light level against itself. What decides a game on this 8x8 board, and how to beat the Hard computer at its own priorities.`,
  updated: '2026-12-16',
  sections: [
    {
      heading: 'How the computer thinks',
      paragraphs: [
        'You play dark and move first; the computer plays light, and there are three computer levels — Easy, Medium and Hard. On Easy it chooses uniformly among whatever moves are legal. Medium uses the same board map as Hard but looks only one move ahead, so it grabs a corner it can see yet walks into traps a deeper search would avoid. Its Hard level searches three moves ahead and scores each position with a fixed map of the board plus a small bonus for having more legal moves than you. The map is the useful part to know, because it tells you exactly what Hard is trying to do.',
        'On that map a corner is worth 120, the most valuable square by far. The square diagonally inside each corner is worth minus 40 and the two edge squares beside a corner minus 20, because occupying them early tends to give the corner away. The rest of the edge is mildly positive, the four squares diagonally two steps in from each corner are worth 15, and the middle of the board is worth almost nothing. When Hard has a choice, it takes corners, avoids the squares next to empty corners and tries to leave you with few options.',
      ],
    },
    {
      heading: 'The opening position',
      paragraphs: [
        'The game starts with four discs in the centre, two of each colour placed diagonally. Dark has exactly four legal first moves, and they are mirror images of one another, so the first move is a free choice and nothing is lost by playing quickly. The real decisions start a few moves later, once the edges of the central block begin to grow. A useful rule of thumb from the map above: as long as the middle squares are still open, a move that keeps your discs inside the block, away from empty squares, gives the computer fewer places to answer.',
      ],
    },
    {
      heading: 'What Easy and Hard did against each other',
      paragraphs: [
        `Over ${v.mixedGames} games with colours alternated, Hard beat Easy in ${v.hardWinPct}% of them, with ${v.hardDrawPct}% drawn. Its average final margin was ${v.hardMeanMargin} discs, and it owned ${v.hardMeanCorners} corners per game out of a possible four. That is close to every corner every time, and it shows how much of Hard’s strength is simply corner discipline: a random mover walks into the squares beside a corner, and Hard collects.`,
        'The lesson for a human is the mirror image. Hard will not hand you a corner for free, so your chances come from positions where it has no safe move left and must play next to a corner itself. That happens when you keep your own options open and its options few.',
      ],
    },
    {
      heading: 'Corners decide most games',
      paragraphs: [
        `The light level’s ${v.easyGames.toLocaleString('en-US')} games against itself are a clean test of what matters when nobody is playing well. Owning more corners at the end than the opponent turned into a win ${v.cornerLeadWinPct}% of the time. A disc on a corner cannot be flipped, and discs beside it along a full edge become just as safe, so a corner is the start of territory that only grows.`,
        `Moving first is no edge in itself: dark, who opens, took ${v.easyDarkWinPct}% of those games, with ${v.easyTiePct}% tied. Games ran ${v.easyMeanMoves} moves on average, and just ${v.earlyEndPct}% stopped while some squares were still empty, so the board is almost always filled.`,
      ],
    },
    {
      heading: 'Why the running score is misleading',
      paragraphs: [
        `Whoever had more discs once ${v.midPly} moves were played went on to lose or tie ${v.midLeaderNotWinPct}% of the time. In other words the midgame count was worth about as much as a coin toss. Discs flip in long lines until the final moves, and a big count in the middle often means a lot of exposed discs on the front of the position, each one giving the other player a move. The typical winner held ${v.meanWinnerDiscs} discs out of 64 at the finish, a clear majority but rarely a wipe-out.`,
        `A forced pass, where a player has nothing legal to play, came up in ${v.passGamesPct}% of games. Forcing a pass is one of the strongest things you can do: it usually means you control the edges and your opponent has run out of safe squares, so the next few moves are yours to choose.`,
      ],
    },
    {
      heading: 'A plan against Hard',
      paragraphs: ['These habits follow directly from the numbers above and from the map Hard plays by:'],
      list: [
        'In the opening, prefer moves that flip one or two discs over moves that flip many. Fewer discs on the outside means fewer moves for the computer.',
        'Leave the diagonal square next to an empty corner alone. It is the single most expensive square on Hard’s map for a reason.',
        'Count the computer’s replies, not your discs. A move that leaves it two or three options is often better than one that grabs a row.',
        'Take an edge only when the computer cannot answer by wedging in beside it. A broken edge is worse than none.',
        'Save your counting for the last ten moves. That is when disc totals finally become stable, and a careful parity count can swing the result.',
      ],
    },
    {
      heading: 'How the self-play games were played',
      paragraphs: [
        `The ${v.mixedGames} mixed-level games and the ${v.easyGames.toLocaleString('en-US')} light-level games were played from one fixed seed with the same move code that runs in your browser, so a replay gives identical games. The guide quotes the stored result of that test, which the site compares against a fresh run.`,
      ],
    },
  ],
  tables: [
    {
      caption: `Light level against itself, ${v.easyGames.toLocaleString('en-US')} seeded games.`,
      columns: ['Measure', 'Result'],
      rows: [
        ['First mover wins', `${v.easyDarkWinPct}%`],
        ['Ties', `${v.easyTiePct}%`],
        ['Side with more corners wins', `${v.cornerLeadWinPct}%`],
        [`Disc leader at move ${v.midPly} fails to win`, `${v.midLeaderNotWinPct}%`],
        ['Games with at least one pass', `${v.passGamesPct}%`],
        ['Games ending before the board is full', `${v.earlyEndPct}%`],
        ['Mean moves per game', v.easyMeanMoves],
        ['Winner’s mean disc count', v.meanWinnerDiscs],
      ],
    },
  ],
  faq: [
    { q: 'How far ahead does the computer look?', a: 'Easy does not look ahead at all, Medium looks one move ahead and Hard three moves, scoring each position with a fixed corner-heavy board map and a small bonus for having more legal moves than you.' },
    { q: 'Is a big lead in the middle of the game safe?', a: `Not really. In the self-play games the disc leader at move ${v.midPly} failed to win ${v.midLeaderNotWinPct}% of the time, because whole lines keep changing hands until the end.` },
    { q: 'Which squares should I avoid early?', a: 'The diagonal square next to each empty corner first, then the two edge squares beside that corner. Playing there tends to give your opponent the corner.' },
  ],
  howTo: {
    name: 'How to beat the Hard computer',
    steps: [
      'Keep your early moves small and central.',
      'Stay off the squares next to empty corners.',
      'Limit the computer’s legal replies until it must play next to a corner.',
      'Take the corner, then build stable edges from it.',
      'Count discs carefully only in the last ten moves.',
    ],
  },
}
