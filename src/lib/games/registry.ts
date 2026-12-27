import { themes2048 } from './g2048/themes'

interface GamePageBase {
  slug: string
  title: string // <title>
  h1: string
  metaDescription: string
  shortDescription: string // 홈 카드용 한 줄
  howToPlay: string[]
  strategy: string[]
  faq: Array<{ q: string; a: string }>
  /** JSON-LD VideoGame playMode. 없으면 SinglePlayer(기존 게임 그대로). */
  playMode?: 'SinglePlayer' | 'MultiPlayer' | ['SinglePlayer', 'MultiPlayer']
}

export type GamePage = GamePageBase &
  (
    | { game: '2048'; themeKey: keyof typeof themes2048 }
    | { game: 'snake' }
    | { game: 'minesweeper' }
    | { game: 'memory' }
    | { game: 'typing' }
    | { game: 'tetris' }
    | { game: 'sliding' }
    | { game: 'breakout' }
    | { game: 'word-guess' }
    | { game: 'tic-tac-toe' }
    | { game: 'reaction-time' }
    | { game: 'connect-four' }
    | { game: 'hangman' }
    | { game: 'simon' }
    | { game: 'whack-a-mole' }
    | { game: 'aim-trainer' }
    | { game: 'sudoku' }
    | { game: 'rps' }
    | { game: 'pong' }
    | { game: 'lights-out' }
    | { game: 'mastermind' }
    | { game: 'bubble-shooter' }
    | { game: 'nonogram' }
    | { game: 'sokoban' }
    | { game: 'dots-and-boxes' }
    | { game: 'flappy' }
    | { game: 'checkers' }
    | { game: 'maze' }
    | { game: 'number-memory' }
    | { game: 'word-search' }
    | { game: 'reversi' }
    | { game: 'gem-match' }
    | { game: 'space-shooter' }
    | { game: 'tower-stack' }
    | { game: 'prospector' }
    | { game: 'zero-hour' }
    | { game: 'overload' }
    | { game: 'ricochet' }
    | { game: 'stackpot' }
    | { game: 'flywheel' }
    | { game: 'ripple' }
    | { game: 'ticker' }
    | { game: 'overfold' }
    | { game: 'splice' }
    | { game: 'quarry' }
    | { game: 'latch' }
    | { game: 'decant' }
    | { game: 'backspace' }
    | { game: 'duplex' }
    | { game: 'overdub' }
    | { game: 'pinwheel' }
    | { game: 'cleave' }
    | { game: 'umbra' }
    | { game: 'fuse' }
    | { game: 'polytap' }
    | { game: 'deepdive' }
    | { game: 'sonar' }
    | { game: 'handful' }
    | { game: 'flapjack' }
    | { game: 'interlock' }
    | { game: 'clusters' }
    | { game: 'quadle' }
    | { game: 'equate' }
    | { game: 'reactor' }
    | { game: 'solitaire' }
    | { game: 'freecell' }
    | { game: 'spider' }
    | { game: 'pyramid' }
    | { game: 'tripeaks' }
    | { game: 'mahjong' }
    | { game: 'chess' }
    | { game: 'golf-solitaire' }
    | { game: 'dominoes' }
    | { game: 'jigsaw' }
    | { game: 'yukon' }
    | { game: 'gomoku' }
    | { game: 'flow' }
    | { game: 'unblock' }
    | { game: 'yahtzee' }
    | { game: 'mancala' }
    | { game: 'battleship' }
    | { game: 'kakuro' }
    | { game: 'beatline' }
    | { game: 'skew' }
    | { game: 'turntile' }
    | { game: 'stakehouse' }
    | { game: 'grasp' }
    | { game: 'countcircle' }
    | { game: 'offbeat' }
    | { game: 'hogline' }
    | { game: 'prismbox' }
    | { game: 'gravwell' }
    | { game: 'loopgrid' }
    | { game: 'bisect' }
    | { game: 'slotter' }
    | { game: 'carousel' }
    | { game: 'gridlock' }
    | { game: 'bearing' }
    | { game: 'strata' }
    | { game: 'bankshot' }
    | { game: 'morse-relay' }
    | { game: 'lagline' }
    | { game: 'recoil' }
    | { game: 'hunch' }
    | { game: 'fizzbeat' }
    | { game: 'siteswap' }
    | { game: 'shadowfit' }
    | { game: 'slosh' }
    | { game: 'polarity' }
    | { game: 'acorn-hop' }
    | { game: 'plop-landing' }
    | { game: 'slime-slide' }
    | { game: 'fence-garden' }
    | { game: 'garden-turf' }
    | { game: 'sprout-sums' }
    | { game: 'sunflower-drop' }
    | { game: 'moss-isle' }
    | { game: 'halve-it' }
    | { game: 'true-hue' }
    | { game: 'dead-level' }
    | { game: 'tile-bloom' }
    | { game: 'nectar-pour' }
    | { game: 'petal-stack' }
    | { game: 'meadow-peaks' }
    | { game: 'nonogram-bloom' }
    | { game: 'vine-link' }
    | { game: 'honeycomb-hexa' }
    | { game: 'dewdrop-pop' }
    | { game: 'bloom-cascade' }
    | { game: 'botanical-mahjong' }
    | { game: 'meadow-freecell' }
    | { game: 'spider-bloom' }
    | { game: 'meadow-sudoku' }
    | { game: 'clover-klondike' }
    | { game: 'meadow-2048' }
  )

export const gamePages: GamePage[] = [
  {
    slug: '2048',
    game: '2048',
    themeKey: 'classic',
    title: 'Play 2048 Online — Free, No Download',
    h1: '2048',
    metaDescription:
      'Play 2048 online for free. Slide the tiles, merge matching numbers, and reach the 2048 tile. Works on desktop and mobile — no download or sign-up needed.',
    shortDescription: 'Merge tiles to reach 2048.',
    howToPlay: [
      'Use your arrow keys (or swipe on mobile) to slide all tiles in one direction.',
      'When two tiles with the same number touch, they merge into one tile with double the value.',
      'After every move, a new tile (2 or 4) appears in a random empty cell.',
      'Reach the 2048 tile to win — or keep going for a higher score. The game ends when no moves are left.',
    ],
    strategy: [
      'Pick one corner and keep your highest tile there for the whole game — most players use the bottom-left.',
      'Prefer two directions (e.g. left and down) and avoid the opposite ones unless forced. This keeps your board ordered.',
      'Build tiles in a descending "snake" pattern along one edge so merges chain naturally into your corner.',
      'Never make a move that lifts your biggest tile out of its corner — one careless swipe can unravel the board.',
      'Slow down in the endgame: when the board is over half full, count what each move spawns space for before you swipe.',
    ],
    faq: [
      { q: 'Is the new tile always a 2?', a: 'No. After every move a new tile appears on a random empty square: a 2 nine times out of ten and a 4 the other time.' },
      { q: 'Can I keep playing after reaching 2048?', a: 'Yes. Reaching the 2048 tile wins the game, but you can continue playing to chase 4096, 8192, and a higher score.' },
      { q: 'Is 2048 a game of luck or skill?', a: 'More skill than it looks, but the corner rule alone is not enough. Tile spawns are random; keeping your biggest tile in a corner is necessary but not sufficient. In our 1,000 seeded games per rule, neither the strict corner rule nor the snake-weighted player ever reached 2048; the title tile takes checking where the next tile could land, which our strategy guide tests.' },
    ],
  },
  {
    slug: '2048-animals',
    game: '2048',
    themeKey: 'animals',
    title: 'Play 2048 Animals Online — Cute Animal Merge Game',
    h1: '2048 Animals',
    metaDescription:
      'Play 2048 Animals free online — merge cute animals from mouse to dragon in this animal-themed 2048 game. No download needed, works on mobile.',
    shortDescription: 'The classic 2048 with cute animals.',
    howToPlay: [
      'Swipe or use arrow keys to slide every animal tile in one direction.',
      'When two identical animals touch, they merge and evolve into the next animal.',
      'The chain goes from mouse all the way up to the dragon — the animal version of the 2048 tile.',
      'A new animal appears after each move. The game ends when the board is full and nothing can merge.',
    ],
    strategy: [
      'The rules are identical to classic 2048, so the same corner strategy applies: keep your strongest animal parked in one corner.',
      'Learn the animal order early (mouse → hamster → rabbit → fox → …) so you can read the board at a glance.',
      'Stick to two swipe directions to keep the animals sorted from strongest to weakest.',
      'If you get stuck, look for the smallest pair on the board first — clearing small animals opens space safely.',
    ],
    faq: [
      { q: 'What is 2048 Animals?', a: 'It is the classic 2048 puzzle with animals instead of numbers. Matching animals merge and evolve into the next animal in the chain, ending at the dragon.' },
      { q: 'What is the animal order?', a: 'Mouse, hamster, rabbit, fox, cat, dog, wolf, lion, tiger, bear, and finally the dragon — which is the equivalent of the 2048 tile.' },
      { q: 'Is it harder than normal 2048?', a: 'The mechanics are identical, so it plays the same. Some players find animals easier to track than numbers; others prefer the classic tiles.' },
    ],
  },
  {
    slug: 'snake',
    game: 'snake',
    title: 'Play Snake Online — Free Classic Snake Game',
    h1: 'Snake',
    metaDescription:
      'Play classic Snake online for free. Eat apples, grow longer, avoid walls, and try Daily mode with shared apples. Desktop and mobile, no download.',
    shortDescription: 'The timeless snake — eat, grow, survive.',
    howToPlay: [
      'Press any arrow key (or swipe on mobile) to start the game and steer the snake.',
      'Eat the red food to grow longer — each bite is worth one point.',
      'The snake keeps moving in its current direction; you can turn up, down, left, or right, but never straight backwards.',
      'The game ends when the snake hits a wall or runs into its own body.',
      'Tap Daily for today’s apples: the apples appear in the same spots for everyone that day — play on consecutive days to grow your streak.',
    ],
    strategy: [
      'Hug the edges early: sweeping along the walls keeps the middle of the board open for when your snake gets long.',
      'Plan two turns ahead — most deaths come from turning into a corridor your own body just closed off.',
      'Use the classic "lawnmower" pattern, sweeping back and forth in rows, once your snake takes up a big part of the board.',
      'Do not chase food the moment it spawns; approach it from a direction that leaves you an exit.',
      'A gap that looks closed will often open right as you arrive — the tail moves away every tick, so count cells before you panic-turn.',
    ],
    faq: [
      {
        q: 'Is this the classic snake game?',
        a: 'Yes — this is the classic snake formula: eat food, grow longer, avoid the walls and your own body. No power-ups and no gimmicks, just the pure game.',
      },
      {
        q: 'How do I control the snake on mobile?',
        a: 'Swipe anywhere on the board in the direction you want to turn. The snake starts moving on your first swipe.',
      },
      {
        q: "Why can't I reverse direction?",
        a: 'A 180-degree turn would make the head collide with the neck instantly, so classic snake rules only allow 90-degree turns.',
      },
      {
        q: 'What is a good score?',
        a: 'Anything above 20 is solid. Past 40 the board gets crowded and every turn matters — that is where the real game begins.',
      },
      {
        q: 'Is there a daily Snake challenge?',
        a: 'Yes. Snake has a Daily mode — the same apple spots for everyone each day, with a new layout at midnight UTC. Your best score of the day earns up to three flowers (at 8, 16 and 25 apples), and playing on consecutive days builds a streak saved in your browser. Daily runs never change your classic best score.',
      },
    ],
  },
  {
    slug: 'minesweeper',
    game: 'minesweeper',
    title: 'Play Minesweeper Online — Free Classic Minesweeper',
    h1: 'Minesweeper',
    metaDescription:
      'Play classic Minesweeper online for free. Reveal safe squares, read the numbers, and flag all 10 mines on a 9x9 board. No download, works on mobile.',
    shortDescription: 'Read the numbers, dodge the mines.',
    howToPlay: [
      'Click any square to start — your first click is always safe.',
      'A number tells you how many mines touch that square, including diagonals.',
      'Right-click or long-press a square (or pick Flag on the Dig / Flag switch under the board) to mark squares you think hide a mine.',
      'Reveal every safe square to win. Click a mine and the game is over.',
    ],
    strategy: [
      'Start from the big open areas: a revealed zero automatically opens all of its neighbors, giving you free information.',
      "If a number already touches exactly that many flags, every other neighbor is safe — this is the game's most-used deduction.",
      'A "1" on a wall or corner is your best friend: it has fewer neighbors, so its mine is easier to pin down.',
      'When two numbers overlap, subtract what they share — patterns like 1-2-1 and 1-2-2-1 have fixed, learnable solutions.',
      'Never guess while a certain deduction exists somewhere on the board. Scan everything before you gamble.',
    ],
    faq: [
      {
        q: 'Can I lose on the first click?',
        a: 'No. Mines are placed after your first click, so the first square you reveal is always safe.',
      },
      {
        q: 'What do the numbers mean?',
        a: 'Each number counts the mines in the up-to-eight squares touching it, including diagonals. A blank square means zero adjacent mines.',
      },
      {
        q: 'How do I flag mines on a phone?',
        a: 'Long-press a square to flag it. Or tap Flag on the Dig / Flag switch under the board: taps on covered squares then place or remove flags until you tap Dig to go back to revealing.',
      },
      {
        q: 'How many mines are there?',
        a: 'This board is the classic beginner setup: a 9x9 grid with 10 mines. The mine counter shows how many are left unflagged.',
      },
    ],
  },
  {
    slug: 'memory-game',
    game: 'memory',
    title: 'Play Memory Game Online — Free Matching Pairs Game',
    h1: 'Memory Game',
    metaDescription:
      'Play the classic memory matching game online for free. Flip cards, remember positions, and find all 8 pairs in as few moves as you can. No download.',
    shortDescription: 'Find all the matching pairs.',
    howToPlay: [
      'Tap or click any card to flip it over and see the picture.',
      'Flip a second card. If the pictures match, the pair stays face up.',
      'If they do not match, both cards flip back — remember where they were!',
      'Match all 8 pairs to win. Fewer moves means a better score.',
    ],
    strategy: [
      'Say what you see (silently): naming the picture and its position makes it far easier to recall than just looking.',
      'Start with cards you have never flipped — new information beats re-checking cards you already know.',
      'When you flip a new card, check your memory first: have you already seen its partner? Only then flip a second card.',
      'Use the grid like a map — remember cards by row and corner ("banana, top-left") rather than as loose images.',
    ],
    faq: [
      {
        q: 'How many cards are there?',
        a: 'The board is a 4x4 grid with 16 cards — 8 matching pairs of pictures, shuffled every game.',
      },
      {
        q: 'What counts as a good score?',
        a: 'Every two flips count as one move. A perfect game is 8 moves; under 14 moves is a strong score for a 4x4 board.',
      },
      {
        q: 'Is this game good for kids?',
        a: 'Yes — memory matching is one of the best simple games for concentration and short-term memory, and the pictures make it friendly for young kids.',
      },
      {
        q: 'Do the cards shuffle every game?',
        a: 'Yes. Every new game deals a fresh random layout, so you cannot memorize positions between rounds.',
      },
    ],
  },
  {
    slug: 'typing-test',
    game: 'typing',
    title: 'Typing Speed Test — Free Online WPM Test',
    h1: 'Typing Speed Test',
    metaDescription:
      'Test your typing speed online for free. Type common English words for 60 seconds and get your WPM and accuracy instantly. No sign-up, works on any keyboard.',
    shortDescription: 'How fast can you type? 60-second WPM test.',
    howToPlay: [
      'Click the input box and start typing the highlighted word — the 60-second timer starts on your first keystroke.',
      'Press the space bar to submit each word and move to the next one.',
      'Correct words count toward your WPM; misspelled words hurt your accuracy.',
      'When the timer hits zero you get your words-per-minute score and accuracy.',
    ],
    strategy: [
      'Accuracy first, speed second: a fixed typo costs more time than slow-but-clean typing ever will.',
      'Read one word ahead while your fingers finish the current word — the pause between words is where most WPM is lost.',
      'Keep your eyes on the words, never on the keyboard. If you have to look down, that is the skill to train first.',
      'Use all ten fingers and return to the home row (ASDF–JKL;) after every word.',
      'Take the test a few times in a row: your second and third runs are usually 5-10 WPM faster as you warm up.',
    ],
    faq: [
      {
        q: 'What is WPM and how is it calculated?',
        a: 'WPM means words per minute. Following the standard convention, one "word" is 5 characters (including the space), so WPM = correct characters ÷ 5, scaled to one minute.',
      },
      {
        q: 'What is a good typing speed?',
        a: 'The average is around 40 WPM. 60-70 WPM is good, 80+ is fast, and professional typists reach 100 WPM and beyond.',
      },
      {
        q: 'Do mistakes lower my score?',
        a: 'Misspelled words do not add to your WPM, and they lower your accuracy percentage — so fixing your error rate is the fastest way to raise your score.',
      },
      {
        q: 'Can I retake the test?',
        a: 'Yes, as many times as you like. Hit Restart to get a fresh set of words; your best WPM is saved on this device.',
      },
    ],
  },
  {
    slug: 'tetris',
    game: 'tetris',
    title: 'Play Falling Blocks Online — Free Line-Clearing Puzzle',
    h1: 'Falling Blocks',
    metaDescription:
      'Play Falling Blocks online for free. Slide, rotate, and drop falling blocks to clear lines in this classic block puzzle. No download, mobile-ready.',
    shortDescription: 'Stack and clear the falling blocks.',
    howToPlay: [
      'Move the falling piece left or right with the arrow keys (or the on-screen buttons on mobile).',
      'Press up to rotate the piece and down to soft-drop it faster; press space to hard-drop it instantly.',
      'Fill a full horizontal row and it clears, keeping your stack low.',
      'Clear four rows at once with the I-piece for a "Quad" and a big bonus. The game ends when a new piece has no room to appear at the top of the board.',
    ],
    strategy: [
      'Keep your stack flat and low — a bumpy surface leaves gaps you cannot fill later.',
      'Leave one column empty on the side and feed it I-pieces to score Quads (four-line clears) for maximum points.',
      'Use the ghost outline and next-piece preview to plan two moves ahead, not just the current piece.',
      'Rotate against the wall — pieces kick away from the edge, so you can squeeze into tight spots.',
      'The gravity speeds up every ten lines until it hits its fastest pace at level 13 (120 lines), so bank clears early while the pace is still slow.',
    ],
    faq: [
      { q: 'Are the pieces completely random?', a: 'Not quite. Pieces are dealt from a shuffled bag of all seven shapes, so every shape appears exactly once in each set of seven. That means an I-piece never waits more than 12 other pieces.' },
      { q: 'How do I play Falling Blocks on mobile?', a: 'On-screen buttons let you move, rotate, soft-drop, and hard-drop with your thumbs. Everything works by touch.' },
      { q: 'What is a "Quad"?', a: 'Clearing four lines at once with a single vertical I-piece. It is the highest-scoring single move in the game.' },
    ],
  },
  {
    slug: 'sliding-puzzle',
    game: 'sliding',
    title: 'Play Sliding Puzzle Online — Free 15 Puzzle Game',
    h1: 'Sliding Puzzle',
    metaDescription:
      'Play the classic 15 puzzle online for free. Slide the numbered tiles into order using the empty space, in as few moves as you can. No download, works on mobile.',
    shortDescription: 'Slide the tiles back into order.',
    howToPlay: [
      'The board is a 4x4 grid of tiles numbered 1 to 15, with one empty space.',
      'Click or tap a tile next to the empty space to slide it into the gap (or use the arrow keys).',
      'Rearrange the tiles into counting order — 1 through 15 — with the empty space in the bottom-right corner.',
      'Every board is always solvable. The challenge is doing it in as few moves as possible.',
    ],
    strategy: [
      'Solve the top row first, then the left column, working the puzzle down to a smaller and smaller square.',
      'Once only the bottom two rows remain, solve them two columns at a time.',
      'Set up the last two tiles of a row as a pair before rotating them into place together.',
      'Think a couple of slides ahead — moving one tile into place often means temporarily moving others out.',
      'Fewer moves means a better score, so avoid undoing progress you already made.',
    ],
    faq: [
      { q: 'What is the 15 puzzle?', a: 'A classic sliding tile puzzle: a 4x4 grid with 15 numbered tiles and one empty space. You slide tiles into the gap to sort them 1 to 15.' },
      { q: 'Is every board solvable?', a: 'Yes. Each board is generated by shuffling from a solved state with real moves, so it can always be solved.' },
      { q: 'How do I control it on mobile?', a: 'Tap any tile next to the empty space and it slides into the gap. No keyboard needed.' },
    ],
  },
  {
    slug: 'breakout',
    game: 'breakout',
    title: 'Play Brick Breaker Online — Free Classic Arcade Game',
    h1: 'Brick Breaker',
    metaDescription:
      'Play Brick Breaker online for free. Bounce the ball off your paddle to smash every brick without dropping the ball. No download, works on mobile.',
    shortDescription: 'Bounce the ball, break every brick.',
    howToPlay: [
      'Move your paddle with the mouse, your finger, or the arrow keys.',
      'Press space or tap to launch the ball off the paddle.',
      'Bounce the ball into the bricks to break them — clear every brick to win.',
      'Do not let the ball fall past your paddle. You have three lives.',
    ],
    strategy: [
      'Hit the ball with the edge of the paddle to angle your shots and reach tricky corners.',
      'Aim to punch a channel up one side so the ball bounces along the top, clearing rows on its own.',
      'Higher rows are worth more points, so prioritise digging up to them.',
      'Keep the paddle roughly under the ball and make small adjustments — big last-second swings cause misses.',
      'On steep, fast-looking rallies, watch the ball’s angle rather than chasing its position — its speed never changes.',
    ],
    faq: [
      { q: 'Are all bricks worth the same?', a: 'No. Bricks are scored by row: the top row is worth 60 points and each row below is worth 10 less, down to 10 for the bottom row.' },
      { q: 'How do I control the paddle on mobile?', a: 'Slide your finger across the play area and the paddle follows. Tap to launch the ball.' },
      { q: 'How many lives do I get?', a: 'Three. You lose a life whenever the ball falls past your paddle, and the game ends at zero.' },
    ],
  },
  {
    slug: 'word-guess',
    game: 'word-guess',
    title: 'Word Guess — Free Online 5-Letter Word Game',
    h1: 'Word Guess',
    metaDescription:
      'Play Word Guess free online — guess the hidden 5-letter word in six tries. Green, yellow, and gray clues guide you. No download, no sign-up, works on mobile.',
    shortDescription: 'Guess the hidden 5-letter word.',
    howToPlay: [
      'Type any valid 5-letter word and press Enter to make a guess.',
      'Green means a letter is correct and in the right spot; yellow means it is in the word but a different spot; gray means it is not in the word.',
      'Use the colour clues — mirrored on the on-screen keyboard — to narrow down the answer.',
      'You have six guesses to find the word. Daily mode has one word per day for everyone (one attempt, it resumes if you leave); Practice deals a fresh random word every game.',
    ],
    strategy: [
      'Open with a word rich in common vowels and consonants (like "crane" or "slate") to light up as many clues as possible.',
      'On your second guess, use a word with five brand-new letters to test more of the alphabet.',
      'Keep known green letters in place and shuffle yellow letters to new positions.',
      'Watch for double letters — a letter can appear twice, and the clues account for it.',
      'Save risky guesses for when you have spare turns; play it safe when you are down to your last one.',
    ],
    faq: [
      { q: 'How many guesses do I get?', a: 'Six. Each guess must be a valid five-letter word, and the colour clues tell you how close you are.' },
      { q: 'How do I play on mobile?', a: 'Tap the on-screen keyboard to type your guess and press Enter. Everything works by touch.' },
      { q: 'Is there a new word each time?', a: 'The Daily word changes once a day and can be played once. Practice mode picks a fresh hidden word every game, so you can play as many rounds as you like.' },
    ],
  },
  {
    slug: 'tic-tac-toe',
    game: 'tic-tac-toe',
    title: 'Play Tic-Tac-Toe Online — Free vs Computer',
    h1: 'Tic-Tac-Toe',
    metaDescription:
      'Play Tic-Tac-Toe online for free against the computer. Choose Easy or an unbeatable Hard AI. No download, no sign-up — works on desktop and mobile.',
    shortDescription: 'Three in a row versus the computer.',
    howToPlay: [
      'You play as X; the computer plays as O.',
      'Tap any empty square to place your mark, then the computer takes its turn.',
      'Get three of your marks in a row — across, down, or diagonally — to win.',
      'Choose Easy for a beatable opponent or Hard for a perfect AI you can only draw against.',
    ],
    strategy: [
      'Take the centre when you can — it is part of the most winning lines.',
      'You always move first as X. If you do not open in the centre, open in a corner rather than an edge — after a corner opening the centre is the computer’s only reply that does not lose.',
      'Create a "fork" — two ways to win at once — so your opponent cannot block both.',
      'Always block the computer when it has two in a row, or it will win next turn.',
      'Against the Hard AI, perfect play leads to a draw; look for a slip only the Easy AI will make.',
    ],
    faq: [
      { q: 'Can I beat the Hard AI?', a: 'No — the Hard opponent uses a perfect strategy and never loses. The best you can force is a draw. Pick Easy for a winnable game.' },
      { q: 'Do I play against a person?', a: 'You play against the computer. It responds to each of your moves automatically.' },
      { q: 'What happens if the board fills up with no winner?', a: 'Neither player wins — the game ends in a draw, and you can start a new one immediately.' },
    ],
  },
  {
    slug: 'reaction-time',
    game: 'reaction-time',
    title: 'Reaction Time Test — Free Online Reflex Test',
    h1: 'Reaction Time Test',
    metaDescription:
      'Test your reaction time online for free. Wait for green, then click as fast as you can to measure your reflexes in milliseconds. No download, works on mobile.',
    shortDescription: 'How fast are your reflexes?',
    howToPlay: [
      'Click Start, then wait for the red screen to turn green.',
      'As soon as it turns green, click or tap (or press Space) as fast as you can.',
      'Your reaction time is measured in milliseconds — lower is better.',
      'If you click before it turns green, it counts as "Too soon" and you retry that attempt.',
    ],
    strategy: [
      'Rest your finger lightly on the button so you can react the instant the colour changes.',
      'Watch the whole screen, not one spot — the change fills your view and you will catch it faster.',
      'Do not try to guess the timing; the delay is random, so anticipating just causes "Too soon" fails.',
      'Take a few attempts to warm up — your average usually improves after the first couple.',
      'Stay relaxed. Tension slows you down more than it speeds you up.',
    ],
    faq: [
      { q: 'What is a good reaction time?', a: 'Around 250ms is average for a click. Under 200ms is fast, and top gamers reach 150ms or lower.' },
      { q: 'How is it measured?', a: 'A high-resolution browser timer measures the gap between the screen turning green and your click, accurate to the millisecond.' },
      { q: 'Why does it say "Too soon"?', a: 'You clicked before the screen turned green. The delay is random on purpose, so you have to react, not guess.' },
    ],
  },
  {
    slug: 'connect-four',
    game: 'connect-four',
    title: 'Play Four in a Row Online — Free vs Computer',
    h1: 'Four in a Row',
    metaDescription:
      'Play Four in a Row online for free against the computer. Drop discs and line up four in a row. Easy and Hard AI. No download, works on desktop and mobile.',
    shortDescription: 'Line up four discs to win.',
    howToPlay: [
      'You drop red discs; the computer drops yellow ones.',
      'Tap a column to drop your disc — it falls to the lowest open slot.',
      'Line up four of your discs in a row — horizontally, vertically, or diagonally — to win.',
      'Choose Easy for a casual game or Hard for a sharper computer opponent.',
    ],
    strategy: [
      'Play the centre column early — it is part of the most possible four-in-a-rows.',
      'Watch for the computer getting three in a row and block it before it connects the fourth.',
      'Set up a "double threat" — two ways to win at once — so a single block cannot stop you.',
      'Think about diagonals; they are the easiest wins to miss on both sides.',
      'Do not stack straight up unless it helps — you may be handing the square above to your opponent.',
    ],
    faq: [
      { q: 'Who moves first?', a: 'You do. You always play Red and drop the first disc, and the computer answers as Yellow.' },
      { q: 'How do I win?', a: 'Be the first to line up four of your discs in a row, in any direction: horizontal, vertical, or diagonal.' },
      { q: 'How hard is the computer?', a: 'Easy makes casual moves; Hard always takes a winning move, blocks your threats, and favours the centre.' },
    ],
  },
  {
    slug: 'hangman',
    game: 'hangman',
    title: 'Play Hangman Online — Free Word Guessing Game',
    h1: 'Hangman',
    metaDescription:
      'Play Hangman online for free. Guess the hidden word letter by letter before the drawing finishes. Category hints, hundreds of words, no download.',
    shortDescription: 'Guess the word before it is too late.',
    howToPlay: [
      'A hidden word is shown as blanks, one for each letter, with a category hint.',
      'Guess letters using the on-screen A-Z bank or your keyboard.',
      'A correct letter fills in every place it appears; a wrong letter draws another part of the figure.',
      'Guess the whole word before six wrong guesses complete the drawing.',
    ],
    strategy: [
      'Start with common vowels (E, A, O, I) to open up the word.',
      'Then try frequent consonants like R, S, T, N, and L.',
      'Use the category hint and revealed letters to guess likely word shapes.',
      'Look for endings that recur in this word list, like -ER, -LE, -ET and -ING, once you have a few letters.',
      'Save risky letters until you are confident — every wrong guess costs you.',
      'In this game’s own word list, E appears in 60% of the words, A in 52%, R in 49% and O in 40% — so E, A, R and O are the strongest openers here, ahead of T and S.',
      'Count the blanks: most words are five or six letters long, and none is shorter than four or longer than nine, which narrows the shapes you need to consider.',
    ],
    faq: [
      { q: 'How many wrong guesses do I get?', a: 'Six. Each wrong letter adds a part to the drawing, and the game ends when it is complete.' },
      { q: 'Are there hints?', a: 'Yes. Every word comes with a category hint (like animals or food) to help you start.' },
      { q: 'How many words and categories are there?', a: '287 common English words (no proper nouns) across 11 categories: Animal, Food, Job, Nature, Household, Travel, Sport, Music, Clothing, Color and Body. Animal and Food are the largest, with about 50 words each.' },
      { q: 'Does it save my streak?', a: 'Yes. Your wins and streak are stored in your browser between games on the same device. The streak counts words solved in a row: a word lost to the sixth wrong letter resets it to zero, while pressing New Game before a word is finished ends that round without counting it as a win or a loss.' },
    ],
  },
  {
    slug: 'simon',
    game: 'simon',
    title: 'Play Color Sequence Online — Free Memory Sequence Game',
    h1: 'Color Sequence',
    metaDescription:
      'Play Color Sequence online for free — the classic light and sound memory game. Watch each pattern, repeat it back, and test your memory. No download.',
    shortDescription: 'Repeat the growing colour sequence.',
    howToPlay: [
      'Press Start and watch the four colour pads flash a sequence with sound.',
      'Repeat the sequence by tapping the pads in the same order.',
      'Each round the sequence grows by one and plays a little faster.',
      'One wrong pad ends the game — how long a pattern can you remember?',
    ],
    strategy: [
      'Say the colours to yourself as they flash — naming them locks them into memory.',
      'Listen to the tones as well as watching; each pad has its own pitch to lean on.',
      'Group the sequence into small chunks (like phone-number style) instead of one long list.',
      'Keep your eyes on the whole board, not one pad, so you catch every flash.',
      'Stay calm as it speeds up — rushing your taps causes more mistakes than the pace does.',
    ],
    faq: [
      { q: 'Does the sequence change every round?', a: 'No. Each round replays the same sequence with one new random step added at the end, so you only have one new step to learn — but a single wrong press ends the game.' },
      { q: 'How does it get harder?', a: 'Every round adds one more step to the sequence and the playback speeds up, so it gets tougher the longer you last.' },
      { q: 'Can I play on my phone?', a: 'Yes. Just tap the colour pads — the whole game works by touch.' },
    ],
  },
  {
    slug: 'whack-a-mole',
    game: 'whack-a-mole',
    title: 'Play Whack-a-Mole Online — Free Reflex Game',
    h1: 'Whack-a-Mole',
    metaDescription:
      'Play Whack-a-Mole online for free. Bonk the moles as they pop up before they duck back down and rack up points in 30 seconds. No download, works on mobile.',
    shortDescription: 'Bonk the moles before they duck.',
    howToPlay: [
      'Press Start to begin a 30-second round.',
      'Moles pop up from the holes at random — click or tap them to score.',
      'Each mole only stays up for a moment, so be quick.',
      'The game speeds up as time runs out. Score as many hits as you can.',
      'Whacking an empty hole costs you 1 second.',
    ],
    strategy: [
      'Keep your cursor or finger near the centre so you can reach any hole fast.',
      'Watch the whole grid, not one hole — moles can pop up anywhere.',
      'Tap the instant you see a mole; hesitation lets it duck back down.',
      'Do not waste swings on empty holes — misses cost you time.',
      'As the pace ramps up near the end, focus on clean hits over frantic tapping.',
    ],
    faq: [
      { q: 'How long is a round?', a: 'Thirty seconds, minus 1 second for every empty hole you whack. Score as many mole hits as you can before the timer runs out.' },
      { q: 'How do I play on mobile?', a: 'Just tap the moles as they pop up. The whole game works by touch.' },
      { q: 'Does it save my best score?', a: 'Yes. Your best score is stored in your browser between games on the same device.' },
    ],
  },
  {
    slug: 'aim-trainer',
    game: 'aim-trainer',
    title: 'Aim Trainer — Free Online Click Accuracy Test',
    h1: 'Aim Trainer',
    metaDescription:
      'Train your aim online for free. Click 30 targets as fast and accurately as you can, tracking time, accuracy, and targets per second. No download.',
    shortDescription: 'Click the targets as fast as you can.',
    howToPlay: [
      'Press Start, then click or tap each target as it appears.',
      'Hitting a target scores it and spawns the next one instantly.',
      'Clicking empty space counts as a miss and lowers your accuracy.',
      'Clear all 30 targets — your time, accuracy, and targets per second are shown at the end.',
    ],
    strategy: [
      'Move and click in one motion instead of stopping over each target.',
      'Keep your eyes slightly ahead, anticipating where the next target may appear.',
      'Misses do not lower your score, which counts targets per second only; they lower the accuracy figure shown beside it. A miss still costs time, because the target stays put until you hit it.',
      'Use a comfortable, consistent grip or steady finger for repeatable aim.',
      'Warm up with a few runs; your targets-per-second usually climbs as you settle in.',
      'Targets never spawn in the outer 8% of the play area, so you never need to chase the very edge — keep your hand loose around the middle.',
      'A miss does not end the run or move the target; it only lowers accuracy while the clock keeps running. If you miss, re-aim calmly instead of spraying clicks.',
    ],
    faq: [
      { q: 'What does Aim Trainer measure?', a: 'Your click speed and accuracy: total time for 30 targets, your hit accuracy percentage, and targets cleared per second.' },
      { q: 'Which number is my best score?', a: 'Targets per second — 30 divided by your total time. It is the one figure saved as your best, so a fast run with a few misses can still beat a slower perfect one. It is shown to one decimal place, rounded down, which is exactly the figure the weekly leaderboard records.' },
      { q: 'How big are the targets?', a: 'Each target scales with your screen between 2.5rem and 3.5rem across (roughly 40 to 56 pixels), and only one is on screen at a time. The next appears at a random spot the moment you hit the current one.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap the targets instead of clicking; the play area is fully touch-friendly.' },
      { q: 'What counts as a miss?', a: "Once the run has started, clicking anywhere in the play area that isn't a target counts as a miss and lowers your accuracy percentage — the target itself doesn't disappear until you hit it. Pressing Start is never counted." },
    ],
  },
  {
    slug: 'sudoku',
    game: 'sudoku',
    title: 'Play Sudoku Online — Free Easy, Medium & Hard',
    h1: 'Sudoku',
    metaDescription:
      'Play Sudoku online for free with Easy, Medium, and Hard puzzles. Every board has one unique solution, with notes, conflict highlights, and a timer.',
    shortDescription: 'Fill the grid 1 to 9.',
    howToPlay: [
      'Fill the 9x9 grid so every row, column, and 3x3 box contains the digits 1 to 9.',
      'Tap a cell, then type a number or use the on-screen number pad.',
      'Use notes (pencil marks) to jot down candidate numbers for a cell.',
      'The given numbers cannot change. Solve the whole grid to win.',
    ],
    strategy: [
      'Scan for cells where only one number can possibly go, and fill those first.',
      'Work box by box, and row by row, looking for a digit that fits only one spot.',
      'Use pencil notes to track candidates, then eliminate them as you place numbers.',
      'Look for "naked pairs" — two cells in a unit that can only be the same two numbers.',
      'When stuck, switch to a different row, column, or box; a new angle often reveals a move.',
    ],
    faq: [
      { q: 'Does every puzzle have one solution?', a: 'Yes. Every board is generated with a unique solution, so it can always be solved by logic without guessing.' },
      { q: 'What are the difficulties?', a: 'Easy, Medium, and Hard, which differ by how many numbers are given at the start.' },
      { q: 'Does it track my time?', a: 'Yes. A timer runs while you solve, and your best time per difficulty is saved in your browser.' },
    ],
  },
  {
    slug: 'rock-paper-scissors',
    game: 'rps',
    title: 'Play Rock Paper Scissors Online — Free vs Computer',
    h1: 'Rock Paper Scissors',
    metaDescription:
      'Play Rock Paper Scissors online for free against the computer. Pick rock, paper, or scissors and watch the reveal. Win streaks and a running tally. No download.',
    shortDescription: 'Rock, paper, scissors vs the computer.',
    howToPlay: [
      'Pick rock, paper, or scissors.',
      'The computer secretly picks too, then both choices are revealed.',
      'Rock beats scissors, scissors beats paper, and paper beats rock. Same choice is a draw.',
      'Your wins, losses, and draws are tallied as you play.',
    ],
    strategy: [
      'Know your opponent first: this computer draws rock, paper and scissors with equal one-in-three odds every round and never looks at your history, so no pattern of yours can be punished and no pattern of its can be exploited.',
      'That makes every throw a fair one-third win, one-third draw, one-third loss — over a hundred rounds your tally should land near 33 of each, and a big lead or deficit is mostly variance.',
      'Against people it is different. Players rarely act randomly: after a loss many switch to whatever would have beaten their last throw, and after a win many repeat it. Practise reading that here, then use it at the table.',
      'Do not fall into repeating the same throw against a human; mix it up so you stay unpredictable.',
      'Use first-to-3 or first-to-5 matches when you want a result that means something — a single round is pure chance.',
    ],
    faq: [
      { q: 'Is the computer random?', a: 'Yes. Each round it picks one of the three moves with equal probability, independently of everything you have played before, so every round is a fair one-in-three win.' },
      { q: 'Can I play a match?', a: 'Yes. Play endlessly or set a first-to-3 or first-to-5 match to crown a winner.' },
      { q: "What's the win condition in a match?", a: "In a first-to-3 or first-to-5 match, the first player to reach that many wins takes the match; ties don't count toward the total." },
      { q: 'How rare is a win streak?', a: 'Because each round is an independent one-in-three win, three wins in a row happen about 3.7% of the time (1 in 27) and five in a row about 0.4% (1 in 243). The streak counter appears once you reach two.' },
      { q: 'Are my results saved?', a: 'Your all-time wins, losses and draws are stored in this browser on this device and survive a page reload. Starting a new match resets only the match score, not the all-time tally.' },
    ],
  },
  {
    slug: 'pong',
    game: 'pong',
    title: 'Play Paddle Ball Online — Free Classic Paddle Game',
    h1: 'Paddle Ball',
    metaDescription:
      'Play Paddle Ball online for free against the computer. Move your paddle, rally the ball, and be first to seven points. Easy and Hard AI, no download.',
    shortDescription: 'Classic paddle tennis vs the computer.',
    howToPlay: [
      'Move your paddle with the mouse, your finger, or the up and down arrow keys.',
      'Keep the ball in play by bouncing it back with your paddle.',
      'You score when the computer misses; the computer scores when you miss.',
      'First to seven points wins. Choose Easy or Hard for the computer.',
    ],
    strategy: [
      'Hit the ball with the edge of your paddle to send it back at a sharper angle.',
      'Return to the centre after each hit so you can cover either direction.',
      'Watch the ball’s angle off the walls to predict where it will arrive.',
      'On Hard, vary your return angles so the computer cannot settle into a rhythm.',
      'Stay calm as rallies speed up — small adjustments beat big lunges.',
      'Long rallies favour you: the ball gains 4% speed on every paddle hit and tops out after about 16 hits, while the computer paddle’s speed never changes. A fast ball hit off your paddle’s edge moves up or down faster than even the Hard paddle can follow.',
      'The computer chases where the ball is now, not where it will land. Returns that bounce off the top or bottom wall late in their flight make it reverse direction and arrive late.',
    ],
    faq: [
      { q: 'How do I control my paddle?', a: 'Move the mouse or your finger up and down over the play area, or use the up and down arrow keys.' },
      { q: 'How do I win?', a: 'Be the first to reach seven points. You score whenever the computer fails to return the ball.' },
      { q: 'How does the bounce angle work?', a: 'It depends only on where the ball meets your paddle. The centre sends it back flat; the further toward an end you hit, the steeper the return, up to 55 degrees at the very tip.' },
      { q: 'What is the difference between Easy and Hard?', a: 'Only the computer paddle’s tracking speed: on Hard it moves about 65% faster than on Easy. The ball physics, speed-up and seven-point target are the same on both.' },
      { q: 'Does it save my record?', a: 'Yes. Your win count is stored in your browser and persists between games on the same device.' },
    ],
  },
  {
    slug: 'lights-out',
    game: 'lights-out',
    title: 'Play Lights Out Online — Free Classic Logic Puzzle',
    h1: 'Lights Out',
    metaDescription:
      'Play Lights Out online for free. Turn off every light on the 5x5 grid — each tap flips a light and its neighbors. Always solvable. No download, works on mobile.',
    shortDescription: 'Switch every light off.',
    howToPlay: [
      'The board is a 5x5 grid of lights, some on and some off.',
      'Tapping a light toggles it and its four neighbors (up, down, left, right).',
      'Your goal is to turn every light off.',
      'Every board is always solvable — do it in as few moves as you can.',
    ],
    strategy: [
      'Work top to bottom: clear the top row, then use the row below to fix what remains.',
      'The "chase the lights" method — press the cell below any lit light, row by row — only gathers the lights into the bottom row; on its own it cleared 24.7% of our measured boards. Read the leftover bottom-row pattern, press the matching top-row cells, then chase again.',
      'Remember pressing a cell twice cancels out, so avoid undoing your own moves.',
      'Plan a few presses ahead; a single tap changes up to five lights at once.',
      'Fewer moves means a better score, so look for presses that clear the most lights.',
    ],
    faq: [
      { q: 'Is every board solvable?', a: 'Yes. Each board is scrambled from a solved state with real presses, so it can always be turned off.' },
      { q: 'How many presses does a board need?', a: 'At most eight. Each board is scrambled with eight random presses from an all-off grid, and pressing a light twice cancels out, so repeating those presses in any order switches everything off.' },
      { q: 'How does tapping work?', a: 'Tapping a light flips it and its four orthogonal neighbors. Corner and edge cells flip fewer lights.' },
    ],
  },
  {
    slug: 'mastermind',
    game: 'mastermind',
    title: 'Play Code Breaker Online — Free Code Breaking Game',
    h1: 'Code Breaker',
    metaDescription:
      'Play Code Breaker online for free. Crack the hidden 4-colour code in ten guesses using solid and hollow peg clues. Classic logic puzzle, no download.',
    shortDescription: 'Crack the hidden colour code.',
    howToPlay: [
      'A secret code of four colours (from six, repeats allowed) is hidden.',
      'Build a guess from the colour palette and submit it.',
      'A solid dot (●) means a colour is right and in the right spot; a hollow ring (○) means a colour is right but in the wrong spot.',
      'Use the clues to crack the code within ten guesses.',
    ],
    strategy: [
      'Start with a guess that uses two different colours to learn which are in the code.',
      'Track solid versus hollow pegs carefully — solid is position-perfect, hollow is right-colour-wrong-place.',
      'Change one thing at a time between guesses so each clue tells you something specific.',
      'Remember colours can repeat, so a low peg count does not rule a colour out entirely.',
      'Use elimination: rule colours in or out before worrying about their exact positions.',
    ],
    faq: [
      { q: 'How does the feedback work?', a: 'Each guess returns solid dots (right colour, right spot) and hollow rings (right colour, wrong spot), never double-counting a peg.' },
      { q: 'Can colours repeat in the code?', a: 'Yes. The secret can contain the same colour more than once, which makes the puzzle trickier.' },
      { q: 'How many guesses do I get?', a: 'Ten. Crack the four-colour code before you run out to win.' },
    ],
  },
  {
    slug: 'bubble-shooter',
    game: 'bubble-shooter',
    title: 'Play Bubble Shooter Online — Free Bubble Pop Game',
    h1: 'Bubble Shooter',
    metaDescription:
      'Play Bubble Shooter online for free. Aim and fire bubbles, match three or more of the same colour to pop them, and clear the board. No download.',
    shortDescription: 'Match 3+ bubbles to pop them.',
    howToPlay: [
      'Aim with your mouse or finger — a guide line shows where the bubble will go.',
      'Click or tap to fire the bubble toward the cluster at the top.',
      'Match three or more bubbles of the same colour to pop them.',
      'Clear all the bubbles to win. If the bubbles reach the bottom line, the game is over.',
    ],
    strategy: [
      'Bounce shots off the side walls to reach bubbles tucked into corners.',
      'Aim for the bubbles holding up a big group — popping them drops everything below.',
      'Plan around your next bubble (shown at the shooter), not just the current one.',
      'Clear bubbles near the bottom first to keep away from the danger line.',
      'Save a colour you have plenty of for setting up a big chain drop.',
    ],
    faq: [
      { q: 'How are points scored?', a: 'Every bubble you pop is worth 10 points and every bubble that drops after losing its support is worth 20, so cutting a cluster loose pays double.' },
      { q: 'How do I pop bubbles?', a: 'Land a bubble next to two or more of the same colour so the connected group is three or more, and they pop.' },
      { q: 'What are the dropping bubbles?', a: 'When you pop the bubbles holding up others, the now-disconnected bubbles fall and score bonus points.' },
    ],
  },
  {
    slug: 'nonogram',
    game: 'nonogram',
    title: 'Play Nonogram Online — Free Picture Logic Puzzle',
    h1: 'Nonogram',
    metaDescription:
      'Play Nonogram online for free. Use the row and column number clues to fill the grid and reveal a hidden picture. Easy and hard sizes. No download, on mobile.',
    shortDescription: 'Solve the picture from number clues.',
    howToPlay: [
      'Numbers along each row and column tell you the runs of filled cells in order.',
      'Tap a cell to fill it, or switch to Mark mode to X-out cells you know are empty.',
      'A clue like "3 1" means a run of three filled cells, a gap, then one filled cell.',
      'Fill exactly the right cells to reveal the picture and win.',
    ],
    strategy: [
      'Start with the biggest clues — in a 10-wide row, a clue of 8 leaves little room and forces cells.',
      'Mark cells you know are empty with an X; ruling out is as useful as filling in.',
      'Cross-reference rows and columns: a cell filled by a row clue can unlock a column, and vice versa.',
      'Look for overlaps — where a large run must cover the same cells no matter where it sits.',
      'Work from the clues you are certain about outward; never guess when a deduction exists.',
    ],
    faq: [
      { q: 'What is a Nonogram?', a: 'A logic puzzle (also called paint by numbers) where number clues on each row and column tell you which cells to fill to reveal a hidden picture.' },
      { q: 'How do I mark empty cells?', a: 'Switch to Mark mode and tap a cell to place an X, which flags it as empty without filling it.' },
      { q: 'Does it track my time?', a: 'Yes. A timer runs while you solve, and your best time per size is saved in your browser.' },
    ],
  },
  {
    slug: 'sokoban',
    game: 'sokoban',
    title: 'Play Sokoban Online — Free Box Pushing Puzzle',
    h1: 'Sokoban',
    metaDescription:
      'Play Sokoban online for free. Push every box onto its target square in this classic warehouse puzzle with hand-crafted solvable levels and undo.',
    shortDescription: 'Push every box onto a target.',
    howToPlay: [
      'Move your character with the arrow keys or the on-screen D-pad.',
      'Walk into a box to push it — but only if the space beyond it is clear.',
      'You can only push one box at a time, and never pull. Push carefully.',
      'Get every box onto a glowing target square to solve the level.',
    ],
    strategy: [
      'Never push a box into a corner (unless the corner is a target) — it gets stuck there forever.',
      'Avoid pushing a box flat against a wall along a side with no target; it can no longer come off that wall.',
      'Solve the boxes that are hardest to reach first, while you still have room to maneuver.',
      'Plan the final resting order — sometimes you must place the back boxes before the front ones.',
      'Use Undo freely to test a push, and Restart if you deadlock a box.',
    ],
    faq: [
      { q: 'Are the levels always solvable?', a: 'Yes. Every level is hand-crafted and verified solvable, so there is always a way to push all the boxes onto their targets.' },
      { q: 'Can I undo a mistake?', a: 'Yes. There is an Undo button (and a Restart) so you can recover if you push a box into a bad spot.' },
      { q: 'How do I play on mobile?', a: 'Use the on-screen D-pad to move. Everything works by touch.' },
    ],
  },
  {
    slug: 'dots-and-boxes',
    game: 'dots-and-boxes',
    title: 'Play Dots and Boxes Online — Free vs Computer',
    h1: 'Dots and Boxes',
    metaDescription:
      'Play Dots and Boxes online for free against the computer. Draw lines, complete boxes to claim them, and own the most to win. Easy and Hard AI.',
    shortDescription: 'Complete boxes to claim them.',
    howToPlay: [
      'Take turns drawing a single line between two adjacent dots.',
      'Complete the fourth side of a box to claim it in your colour — and take another turn.',
      'You are the first player; the computer plays against you.',
      'When every line is drawn, whoever owns the most boxes wins.',
    ],
    strategy: [
      'Early on, avoid drawing the third side of any box — it hands your opponent a free box.',
      'Chaining matters: completing one box lets you go again, so line up runs of boxes.',
      'Learn the "double-cross" — leaving the last two boxes of a chain forces your opponent to open the next one.',
      'Count safe moves left; when they run out, whoever must "open" a chain lets the other side take every box in it.',
      'On Hard, the computer never gives away a free box while a safe line is still left, so set traps rather than hoping for mistakes.',
    ],
    faq: [
      { q: 'How do I win?', a: 'Own the most boxes when all the lines are drawn. Completing a box also earns you an extra turn.' },
      { q: 'Do I play a person or the computer?', a: 'You play against the computer. Choose Easy for a casual game or Hard for a sharp opponent.' },
      { q: 'What is the double-cross strategy?', a: 'Leaving the last two boxes of a chain open forces your opponent to open the next chain for you, instead of you having to open one yourself — a key late-game technique.' },
    ],
  },
  {
    slug: 'flappy',
    game: 'flappy',
    title: 'Play Flappy Online — Free Tap to Fly Game',
    h1: 'Flappy',
    metaDescription:
      'Play Flappy online for free. Tap to flap and fly through the gaps between pipes for as long as you can. One-tap arcade fun. No download, works on mobile.',
    shortDescription: 'Tap to fly through the gaps.',
    howToPlay: [
      'Click, tap, or press Space to give a flap of lift.',
      'Each flap pushes you up; gravity always pulls you down.',
      'Fly through the gap between each pair of pipes to score a point.',
      'Hit a pipe, the ground, or the ceiling and the run is over.',
    ],
    strategy: [
      'Tap in a steady rhythm rather than mashing — small, regular flaps keep you level.',
      'Aim for the middle of each gap so you have room for error above and below.',
      'Look ahead to the next gap while you clear the current one.',
      'Stay calm after a near miss; panic-tapping sends you into the top pipe.',
      'Short taps for small adjustments, a firmer tap only when you need real height.',
    ],
    faq: [
      { q: 'Does the gap get smaller as I go?', a: 'No. Every pair of pipes leaves the same size opening and the pipes scroll at a constant speed; only the height of the gap changes, and it never sits right against the ceiling or the ground.' },
      { q: 'How do I control it?', a: 'One input: click, tap, or press Space to flap. That is the whole game.' },
      { q: 'How do I score?', a: 'You earn a point each time you pass safely through the gap between a pair of pipes.' },
    ],
  },
  {
    slug: 'checkers',
    game: 'checkers',
    title: 'Play Checkers Online — Free vs Computer',
    h1: 'Checkers',
    metaDescription:
      'Play Checkers (draughts) online for free against the computer. Jump, capture, king your pieces, and clear the board. Easy and Hard AI, no download.',
    shortDescription: 'Jump, capture, and king vs the computer.',
    howToPlay: [
      'Move your pieces diagonally forward one square onto an empty dark square.',
      'Capture by jumping diagonally over an opponent piece to the empty square beyond — and keep jumping if you can.',
      'If a capture is available you must take it.',
      'Reach the far row to be crowned a king, which can move and jump both directions. Clear all the computer’s pieces to win.',
    ],
    strategy: [
      'Control the center — pieces in the middle have more moves and influence.',
      'Keep your back row intact early to stop the computer from getting easy kings.',
      'Look for multi-jumps: setting up a chain capture can swing the game.',
      'Trade pieces when you are ahead; keep pieces when you are behind.',
      'Since captures are forced, you can bait the computer into a jump that opens up a bigger capture for you.',
    ],
    faq: [
      { q: 'Are captures mandatory?', a: 'Yes. If a jump is available you must take it, and chained multi-jumps continue in the same turn — standard checkers rules.' },
      { q: 'Can I beat the Hard computer?', a: 'The Hard AI looks several moves ahead and punishes mistakes, but it is beatable with good strategy. Easy is more forgiving.' },
      { q: 'How do I get a king?', a: "Move one of your pieces into the far row from where it started — it's then crowned a king and can move and capture diagonally in both directions." },
    ],
  },
  {
    slug: 'maze',
    game: 'maze',
    title: 'Play Maze Online — Free Labyrinth Puzzle Game',
    h1: 'Maze',
    metaDescription:
      'Play Maze online for free. Navigate from the start to the exit of a randomly generated labyrinth. Easy, medium, and hard sizes. No download, works on mobile.',
    shortDescription: 'Find your way to the exit.',
    howToPlay: [
      'Move with the arrow keys, WASD, swipe, or the on-screen D-pad.',
      'Walls block your path — you can only move through openings.',
      'Start at the top-left and reach the glowing exit at the bottom-right.',
      'Every maze is randomly generated and always solvable. Pick a bigger size for a tougher challenge.',
    ],
    strategy: [
      'Try the "wall follower" method — keep one hand on the same wall and you will eventually reach the exit.',
      'At each junction, commit to a direction and remember where you have been.',
      'Use the visited-cell trail to avoid looping back on yourself.',
      'Scan ahead toward the exit corner rather than wandering randomly.',
      'On big mazes, race the clock — your best time per size is saved.',
    ],
    faq: [
      { q: 'Is every maze solvable?', a: 'Yes. Each maze is generated as a "perfect" maze with exactly one path between any two cells, so there is always a route to the exit.' },
      { q: 'How do I play on mobile?', a: 'Swipe in the direction you want to move, or use the on-screen D-pad. No keyboard needed.' },
      { q: 'How many maze sizes are there?', a: 'Easy, medium, and hard sizes — bigger mazes have more cells and take longer to solve.' },
    ],
  },
  {
    slug: 'number-memory',
    game: 'number-memory',
    title: 'Number Memory Test — Free Online Memory Game',
    h1: 'Number Memory',
    metaDescription:
      'Test your number memory online for free. A number flashes, then you type it from memory as it grows one digit each level. No download, no sign-up.',
    shortDescription: 'How many digits can you remember?',
    howToPlay: [
      'Press Start — a number appears on screen for a few seconds.',
      'Memorise it before it disappears.',
      'Type the number from memory and submit.',
      'Get it right to advance — each level adds one more digit. One wrong answer ends the game.',
    ],
    strategy: [
      'Chunk the digits into small groups (like a phone number) instead of one long string.',
      'Say the number to yourself as it shows — hearing it helps you hold it.',
      'Find a rhythm or pattern in the digits to make them stick.',
      'Do not second-guess; your first recall is usually the most accurate.',
      'Stay relaxed — stress shrinks your working memory more than the extra digit does.',
      'Use the whole viewing window. The display time grows by only 0.3 seconds per digit, so from about level 8 onward you have less than half a second per digit — spend it grouping, not re-reading the first few digits.',
      'Type the number back in the same groups you memorised it in; it is easy to drop or swap a digit in the middle of a long run.',
    ],
    faq: [
      { q: 'What is a good number memory span?', a: 'Most people can hold about 7 digits. Reaching 10 or more is a strong result.' },
      { q: 'How long is the number shown?', a: 'One second plus 0.3 seconds per digit: 1.3 seconds at level 1, 4 seconds at level 10, and capped at 6 seconds from level 17 onward. A shrinking bar under the number shows the time left.' },
      { q: 'What happens after a wrong answer?', a: 'The run ends immediately — the level you reached (the number of digits you correctly recalled) is your score for that run.' },
      { q: 'Can the number start with a zero?', a: 'No. The first digit is always 1 to 9 so the number you see always has exactly as many digits as the level; every later digit can be anything from 0 to 9.' },
      { q: 'Does the answer have to match exactly?', a: 'Yes. Your entry must match every digit in order. Input stops at the number’s length, so you cannot type an extra digit; one wrong or missing digit counts as a miss and ends the run.' },
    ],
  },
  {
    slug: 'word-search',
    game: 'word-search',
    title: 'Play Word Search Online — Free Word Find Puzzle',
    h1: 'Word Search',
    metaDescription:
      'Play Word Search online for free. Find every hidden word across, down, and diagonally, forwards or backwards. Fresh letter grids, no download.',
    shortDescription: 'Find the hidden words.',
    howToPlay: [
      'A list of hidden words sits beside a grid of letters.',
      'Drag across the letters of a word to select it — horizontally, vertically, or diagonally.',
      'Words can run forwards or backwards.',
      'Find every word on the list to complete the puzzle.',
    ],
    strategy: [
      'Scan for the first letter of each target word, then check the eight directions around it.',
      'Look for uncommon letters (Q, Z, X) — they narrow down where a word can be.',
      'Sweep the grid row by row so you do not miss a word.',
      'Do not forget the diagonals and backwards words — they are the easiest to overlook.',
      'Cross off words as you find them to focus on what is left, and race your best time.',
    ],
    faq: [
      { q: 'Which directions can words go?', a: 'Any of the eight: horizontal, vertical, and both diagonals, running either forwards or backwards.' },
      { q: 'How do I select a word?', a: 'Drag from the first letter to the last letter of the word. It works with a mouse or by touch on mobile.' },
      { q: 'Are the boards different each time?', a: 'Yes. Every game generates a fresh grid and word placement, so no two puzzles are the same.' },
    ],
  },
  {
    slug: 'reversi',
    game: 'reversi',
    title: 'Play Reversi Online — Free Disc-Flipping Game vs Computer',
    h1: 'Reversi',
    metaDescription:
      'Play Reversi online for free against the computer. Flank your opponent’s discs to flip them and own the 8x8 board. Easy, Medium and Hard AI.',
    shortDescription: 'Flip discs, own the board.',
    howToPlay: [
      'Place a disc so it traps a line of the computer’s discs between your new disc and another of yours.',
      'Every trapped disc in that line flips to your colour — in any direction, including diagonals.',
      'You can only play a move that flips at least one disc. If you have no move, your turn passes.',
      'When neither side can move, whoever owns more discs wins.',
    ],
    strategy: [
      'Grab the corners — they can never be flipped, so they anchor your position.',
      'Avoid the squares next to a corner early; they often hand the corner to your opponent.',
      'Do not flip too many discs early; keeping fewer discs (mobility) mid-game is often stronger.',
      'Aim to control edges, which are hard for the opponent to flip.',
      'Late game, count carefully — a single move can flip a whole row and swing the majority.',
    ],
    faq: [
      { q: 'Does this use the standard disc-flipping rules?', a: 'Yes. It is the classic 8x8 game: four discs start in the centre, every move must flank and flip at least one line, and whoever owns more discs when neither side can move wins.' },
      { q: 'How do I win?', a: 'Own the most discs when neither player can make a legal move. Trapping and flipping lines is how you take the lead.' },
      { q: 'Why did my turn get skipped?', a: 'If you have no legal move that flips at least one disc, your turn is skipped automatically and play passes back to the computer.' },
    ],
  },
  {
    slug: 'gem-match',
    game: 'gem-match',
    title: 'Play Gem Match Online — Free Match 3 Puzzle',
    h1: 'Gem Match',
    metaDescription:
      'Play Gem Match online for free — a match-3 swap puzzle. Line up three or more gems, trigger cascading combos, and score big in 30 moves. No download.',
    shortDescription: 'Swap gems, match 3, chain combos.',
    howToPlay: [
      'Tap or drag to swap two adjacent gems.',
      'Line up three or more of the same gem in a row or column to clear them.',
      'Gems above fall to fill the gaps, and new gems drop in from the top.',
      'A swap that makes no match is undone. Score as much as you can before your moves run out.',
    ],
    strategy: [
      'Look for moves that set up a cascade — clears that trigger more clears score a combo multiplier.',
      'Match four or five in a line when you can; bigger matches are worth more.',
      'Work near the bottom of the board so the drop-in creates fresh chances above.',
      'Scan the whole board before spending a move; do not waste a swap on a single three.',
      'Keep an eye on your remaining moves and prioritise the highest-scoring swaps.',
    ],
    faq: [
      { q: 'How do I make a match?', a: 'Swap two neighbouring gems so that three or more of the same kind line up horizontally or vertically.' },
      { q: 'What is a cascade?', a: 'When cleared gems drop and form a new match automatically, you get a chain combo worth bonus points.' },
      { q: 'How many moves do I get?', a: 'Thirty. Only a swap that makes a match uses a move — a swap that matches nothing is undone for free — and the game ends when your moves run out.' },
    ],
  },
  {
    slug: 'space-shooter',
    game: 'space-shooter',
    title: 'Play Space Shooter Online — Free Arcade Shooter',
    h1: 'Space Shooter',
    metaDescription:
      'Play Space Shooter online for free — a classic fixed-screen alien shooter. Blast waves of descending aliens, dodge fire, and chase a high score.',
    shortDescription: 'Blast the alien waves.',
    howToPlay: [
      'Move your ship with the arrow keys or by dragging with the mouse or your finger.',
      'Fire with Space or tap — hold to keep shooting.',
      'Destroy every alien in the wave before they reach the bottom.',
      'Dodge enemy fire. Lose all your lives and the game is over; clear a wave to face a faster one.',
    ],
    strategy: [
      'Pick off the edges of the formation first to give yourself more room to dodge.',
      'Keep moving — a stationary ship is an easy target for enemy fire.',
      'Prioritise enemies that have dropped lowest; they threaten to end the game.',
      'Fire in bursts aimed at columns rather than spraying randomly.',
      'Learn the formation’s side-to-side rhythm so you can time your shots and retreats.',
    ],
    faq: [
      { q: 'Why do the aliens speed up?', a: 'Two reasons: each new wave starts faster than the last, and within a wave the formation speeds up as you thin it out, so the last few aliens move almost twice as fast as a full formation. You have three lives.' },
      { q: 'How do I control my ship?', a: 'Arrow keys or mouse/touch drag to move, and Space or tap to fire. Hold to keep shooting.' },
      { q: 'How do I win a wave?', a: 'Destroy every alien in the formation. Clearing a wave brings a new, faster one.' },
    ],
  },
  {
    slug: 'tower-stack',
    game: 'tower-stack',
    title: 'Play Tower Stack Online — Free Block Stacking Game',
    h1: 'Tower Stack',
    metaDescription:
      'Play Tower Stack online for free. Time your tap to drop each sliding block onto the tower — overhang is sliced off. Stack as high as you can.',
    shortDescription: 'Drop blocks, stack them high.',
    howToPlay: [
      'A block slides back and forth above the tower.',
      'Tap, click, or press Space to drop it.',
      'Any part hanging over the block below is sliced off, so your blocks get narrower with each miss.',
      'A near-perfect drop keeps full width. Miss the tower entirely and the game is over.',
    ],
    strategy: [
      'Aim for perfect drops — lining up exactly keeps your block full width and builds a combo.',
      'Watch the block’s speed; it moves faster the higher you climb, so start your tap early.',
      'Find a rhythm and drop on the beat rather than reacting at the last instant.',
      'If your block gets narrow, play it safe and centre each drop to survive.',
      'Stay relaxed — tension makes you tap late and shave off width.',
    ],
    faq: [
      { q: 'How do I score?', a: 'Every successful drop adds one to your height. The higher your tower, the better your score.' },
      { q: 'What is a perfect drop?', a: 'Dropping a block almost exactly over the one below keeps its full width (and can even regain a little), and back-to-back perfect drops show a PERFECT ×N streak tag.' },
      { q: 'What happens if I miss the tower completely?', a: "The run ends immediately — dropping a block with zero overlap on the tower below doesn't slice it, it ends the game." },
    ],
  },
  {
    slug: 'prospector',
    game: 'prospector',
    title: 'Play Prospector Online — Free Push-Your-Luck Mining Game',
    h1: 'Prospector',
    metaDescription:
      'Play Prospector free online — a push-your-luck mining game. Flip tiles to grow your loot or bank it before gas collapses the shaft. No download.',
    shortDescription: 'Dig deeper or bank your loot?',
    howToPlay: [
      'Each descent uses a known, face-up deck of tiles: gems, dynamite, and gas.',
      'Choose FLIP to reveal the next tile, or BANK to lock in your loot and end the descent safely.',
      'Gems grow your pot by their value times a rising depth multiplier; dynamite doubles it.',
      'Flip the third gas tile and the shaft collapses — you lose everything not yet banked.',
    ],
    strategy: [
      'Every flipped tile stays visible, so count what is left: you can work out the exact chance the next flip is gas.',
      'Bank when the odds of a fatal flip outweigh the extra loot on offer — that is the whole game.',
      'Early flips are cheap risk; the deeper multiplier makes late gems worth chasing when the deck is safe.',
      'Dynamite is worth pushing one more flip for when only one gas tile remains.',
      'Chase your best single bank, not just survival — a fat banked run beats a timid one.',
    ],
    faq: [
      { q: 'Why are deeper gems worth more?', a: 'A depth multiplier climbs with every gem or dynamite tile you flip in a descent — ×1 for the first, then ×1.2, ×1.5, ×2 and upward — so the same gem pays far more the deeper you push your luck.' },
      { q: 'Is it luck or skill?', a: 'Both. Tiles are shuffled, but the deck is fully known and flipped tiles stay visible, so banking is a countable expected-value decision.' },
      { q: 'What ends a descent?', a: 'Banking (safe, you keep your loot) or flipping the third gas tile (the shaft collapses and you lose the un-banked pot).' },
    ],
  },
  {
    slug: 'zero-hour',
    game: 'zero-hour',
    title: 'Play Zero Hour Online — Free Number Puzzle Game',
    h1: 'Zero Hour',
    metaDescription:
      'Play Zero Hour free online — a one-finger number puzzle where every tile is both value and fuse. Harvest tiles before zero and chain combos.',
    shortDescription: 'Each number is its own countdown.',
    howToPlay: [
      'Every tile shows a number that is both its point value AND its fuse.',
      'Each tick, every tile’s number drops by one.',
      'Tap a tile to harvest it for its current value before it reaches zero and cracks.',
      'Three cracks end the run. A fresh tile drops in to replace each one you harvest.',
    ],
    strategy: [
      'Triage constantly: a 9 is worth more but lives longer, while a 2 is about to detonate.',
      'Harvest strictly-descending values in quick succession to build a combo multiplier up to x8.',
      'Do not hoard high tiles too long — the whole board ticks down together.',
      'Sweep up low, short-fuse tiles before they crack, even for a few points.',
      'Balance greed (chasing combos) against survival (avoiding cracks) every second.',
    ],
    faq: [
      { q: 'What is the twist in Zero Hour?', a: 'A tile’s number is both its score and its countdown — value and time are the same thing, so you constantly trade worth against survival.' },
      { q: 'How does a run end?', a: 'When three tiles crack (reach zero before you harvest them), the game is over.' },
      { q: 'What is the combo multiplier?', a: 'Harvesting tiles in strictly descending value back-to-back builds a multiplier up to x8, so chaining a 9 into a 7 into a 5 scores far more than harvesting them in random order.' },
    ],
  },
  {
    slug: 'overload',
    game: 'overload',
    title: 'Play Overload Online — Free Chain Reaction Puzzle',
    h1: 'Overload',
    metaDescription:
      'Play Overload free online — a one-tap chain-reaction puzzle. Charge cells until they overload and cascade energy across the grid in combo waves.',
    shortDescription: 'One tap, chain-reaction cascade.',
    howToPlay: [
      'Every cell’s capacity equals its number of neighbours (corner 2, edge 3, centre 4).',
      'Tap a cell to add one charge.',
      'The instant a cell reaches capacity it overloads: it resets and pushes energy into each neighbour.',
      'Neighbours that fill up overload too, cascading in waves. You have a limited number of taps — score big chains.',
    ],
    strategy: [
      'Look for cells already near capacity next to other near-full cells — one tap can start a rolling chain.',
      'Centre cells reach more neighbours, so a well-placed centre overload spreads furthest.',
      'Set up a cascade rather than spending taps one at a time; the combo multiplier rewards big chains.',
      'Set off the Storm count of overloads (36 on board 1, rising each board) in ONE tap for the Perfect Storm bonus.',
      'Spend your last taps to trigger the biggest possible single cascade.',
    ],
    faq: [
      { q: 'What happens when a cell overloads?', a: 'It resets to zero and sends one charge to each orthogonal neighbour at once; any neighbour that reaches capacity then overloads too, chaining across the board.' },
      { q: 'How many taps do I get?', a: 'Puzzle mode gives you 9 taps on the first boards, dropping to 7 on later boards, and a Perfect Storm pays 500 points plus 50 for every tap you still have. Endless mode starts you with 10 taps and adds 5 more after each Perfect Storm.' },
      { q: 'How do I score high?', a: 'Trigger long cascades — each overload in a single chain raises the combo multiplier, so one perfect tap can sweep the grid.' },
    ],
  },
  {
    slug: 'ricochet',
    game: 'ricochet',
    title: 'Play Ricochet Online — Free One-Tap Chain Puzzle',
    h1: 'Ricochet',
    metaDescription:
      'Play Ricochet free online — a one-tap chain puzzle. Every tile gives a distance and direction; fire a bolt that hops across tiles in long trails.',
    shortDescription: 'One tap, a bolt snakes the board.',
    howToPlay: [
      'Every tile shows a number (1–4) and an arrow direction.',
      'Tap a tile to fire a bolt: it hops that many cells along its arrow.',
      'Where it lands, the tile clears, scores, and the bolt then obeys that new tile’s number and arrow.',
      'The chain continues until the bolt lands on an empty cell or flies off the board. Longer trails score much more.',
    ],
    strategy: [
      'Read the board like a route — trace where a tile’s arrow and number would send the bolt next.',
      'Scoring is convex: one long chain is worth far more than several short ones, so hunt the big ignition.',
      'Watch for tiles whose arrows loop back into a dense area to keep the chain alive longer.',
      'Corners and edges often cut chains short — start bolts that travel inward.',
      'After gravity refills the board, new trails appear; rescan before every tap.',
    ],
    faq: [
      { q: 'How does the bolt move?', a: 'It jumps a tile’s number of cells in that tile’s arrow direction, then repeats from wherever it lands, chaining across the board.' },
      { q: 'Can it loop forever?', a: 'No. Each landed tile clears, so any revisit or an off-board hop ends the chain — it always terminates.' },
      { q: 'How do Daily and Endless differ?', a: 'Daily gives everyone the same board for the UTC day and exactly five taps to score with. Endless has no tap limit, so you can keep chaining for as long as you like.' },
    ],
  },
  {
    slug: 'stackpot',
    game: 'stackpot',
    title: 'Play Stackpot Online — Free Push-Your-Luck Number Game',
    h1: 'Stackpot',
    metaDescription:
      'Play Stackpot free online — parallel forced-placement blackjack. Drop chips into four pots, hit exact targets to lock and bank, or overshoot and bust.',
    shortDescription: 'Land the pot exactly, or bust.',
    howToPlay: [
      'Four pots each have a target (15, 20, 25, 30). Each turn you are dealt one chip worth 1–9.',
      'You must place the chip into a pot, adding its value to that pot’s total, unless you spend a toss to discard it.',
      'Hit a pot’s target exactly to LOCK it — bank the reward times your combo multiplier, then the lane returns with a bigger target.',
      'Overshoot a target and that pot busts, costing one of your three lives.',
    ],
    strategy: [
      'You cannot choose your chip, so spread risk: keep every pot able to accept a range of values.',
      'Every lock adds one to your multiplier and only a bust resets it, so avoid busts to keep greed compounding.',
      'Watch each pot’s gap to target — a pot at 22 of 25 busts on any chip of 4 or more.',
      'Spend a discard — you start with one and earn another every fifth lock — on a chip that would bust your safest lane.',
      'Sometimes take a small safe add over chasing an exact lock that a bad chip would ruin.',
    ],
    faq: [
      { q: 'Can I choose which number I get?', a: 'No — each chip is dealt at random and you must place it unless you spend a toss to discard it. The skill is triaging where a number you did not pick should go.' },
      { q: 'What ends a run?', a: 'Losing all three lives to busts. Your score is the total you have banked.' },
      { q: 'Can I get rid of a bad chip?', a: 'Sometimes. A toss discards the chip in your tray. You start with one and earn another for every five lanes you lock, so save them for chips that would otherwise force a bust.' },
    ],
  },
  {
    slug: 'flywheel',
    game: 'flywheel',
    title: 'Play Flywheel Online — Free One-Tap Rhythm Skill Game',
    h1: 'Flywheel',
    metaDescription:
      'Play Flywheel free online — a one-tap rhythm game where your timing sets the tempo. Tap the strike zone; perfect hits speed the wheel up. No download.',
    shortDescription: 'Your timing sets the tempo.',
    howToPlay: [
      'A wheel spins with a marker on its rim and a strike zone at the top.',
      'Tap each time the marker sweeps through the zone.',
      'A perfect, dead-centre tap adds momentum — the wheel speeds up and the next beat comes sooner.',
      'Miss the zone entirely and you lose a life. Three misses end the run.',
    ],
    strategy: [
      'Aim for the centre of the zone, not just anywhere inside it — perfect taps drive your score up.',
      'The better you play, the faster it spins, so settle into the rhythm rather than rushing.',
      'When the wheel accelerates, tap slightly earlier to account for the tighter window.',
      'Do not panic after a good-but-not-perfect tap; hold your timing steady.',
      'Watch the marker, not the clock — let the wheel’s motion cue your taps.',
    ],
    faq: [
      { q: 'What makes Flywheel different?', a: 'Your timing accuracy sets the tempo: the wheel’s speed is your score, so playing well makes it faster and harder — you author your own difficulty.' },
      { q: 'How does a run end?', a: 'When you miss the strike zone three times. Your score is the peak RPM you reached — the fastest you got the wheel spinning before that third miss.' },
      { q: 'What counts as a perfect tap?', a: 'Tapping while the marker is inside the bright centre band of the strike zone, within 15 percent of the zone’s full width either side of centre. A perfect tap adds 2 RPM and is the only tap that speeds the wheel up; a good tap keeps the speed, and an early or late tap inside the zone takes 1 RPM away.' },
    ],
  },
  {
    slug: 'ripple',
    game: 'ripple',
    title: 'Play Ripple Online — Free One-Tap Timing Arcade Game',
    h1: 'Ripple',
    metaDescription:
      'Play Ripple free online — a one-tap timing game. Tap the water to send an expanding ring that pops floating buoys on its crest. Aim in time, not space.',
    shortDescription: 'Tap the water, pop with the wave.',
    howToPlay: [
      'Tap empty water to drop a stone — it sends out a ring that expands outward.',
      'A buoy pops the instant the ring’s edge sweeps across it, so aim where the wave will reach buoys in sequence.',
      'Up to three rings can expand at once; two crests hitting one buoy together score an interference combo.',
      'A rising swell drowns un-popped buoys over time — clear them before they sink.',
    ],
    strategy: [
      'You aim in time, not at a target: pick the spot whose growing ring will roll through a line of buoys.',
      'Drop near clusters so one ring sweeps several buoys for a big combo.',
      'Overlap two rings on the same buoy for interference bonuses.',
      'Keep a ring in reserve for buoys about to drown from the swell.',
      'Read the drift — buoys move slowly, so lead your ripples slightly.',
    ],
    faq: [
      { q: 'How do I pop a buoy?', a: 'Not by tapping it — you tap open water, and the expanding ring pops each buoy at the moment its edge sweeps across it.' },
      { q: 'What is an interference combo?', a: 'When two ring crests reach the same buoy on the same beat, you score a multiplier for the overlap.' },
      { q: 'How does a run end?', a: 'Periodic swells wash over the water: an un-popped buoy survives its first swell and drowns on the second, and five drowned buoys end the run. Up to three rings can expand at once, so keep stones in the water.' },
    ],
  },
  {
    slug: 'ticker',
    game: 'ticker',
    title: 'Play Ticker Online — Free All-In Momentum Market Game',
    h1: 'Ticker',
    metaDescription:
      'Play Ticker free online — an all-in momentum game. Read three assets’ momentum, go all-in or cash out, and compound your worth over 20 rounds.',
    shortDescription: 'Ride the momentum, time your exit.',
    howToPlay: [
      'You start with a worth of 100. Three assets each show a momentum meter and a recent sparkline.',
      'Each round, go all-in on one asset — or pick CASH to sit out safely.',
      'Hot assets tend to pay off, but the longer one stays hot the higher its risk of a sharp snap down.',
      'Your worth compounds each round over about 20 rounds. Finish as high as you can.',
    ],
    strategy: [
      'The whole skill is timing the exit — ride a hot asset, then cash out before it snaps.',
      'Watch the tension on overheated assets; greed is a legible dare, not a blind gamble.',
      'Cold assets bottom out and rebound, so a beaten-down asset can be the next hot one.',
      'Small correct early reads compound into a huge finish, so protect your worth when unsure with CASH.',
      'Later rounds swing harder — take bigger, better-timed bets as the stakes rise.',
    ],
    faq: [
      { q: 'What is the goal in Ticker?', a: 'Grow your worth as high as possible over the run by going all-in on the right asset at the right time and cashing out before it snaps.' },
      { q: 'What does CASH do?', a: 'It sits the round out with a 0% return — a safe skip when no asset looks worth the risk.' },
      { q: 'How many rounds does a run last?', a: 'About 20 rounds — your worth compounds each round, so early reads matter less than staying alive and correct near the end.' },
    ],
  },
  {
    slug: 'overfold',
    game: 'overfold',
    title: 'Play Overfold Online — Free Paper-Folding Match Puzzle',
    h1: 'Overfold',
    metaDescription:
      'Play Overfold free online — an original folding puzzle. Fold the paper grid across a crease so matching colored pips overlap, seal, and clear.',
    shortDescription: 'Fold the paper, match the pips.',
    howToPlay: [
      'The paper grid holds colored pips, each colour in a matching pair.',
      'Tap a crease between two rows or columns to fold the smaller flap over the rest.',
      'Where a pip lands on a matching pip, both seal and score; several seals in one fold combo.',
      'Different colours colliding jam a cell permanently — and a jam ends the board (Unfold to take it back). The board is solved only when every pair has sealed.',
    ],
    strategy: [
      'Every fold shrinks the paper permanently, so plan the order — the board only gets smaller.',
      'Line up matching pips to land on each other, and try to seal several in a single fold.',
      'Avoid folding different colours onto each other; a jam can never be cleared, so it ends the board unless you Unfold it.',
      'Use Unfold sparingly to recover from a bad fold — you get only three per board.',
      'Every board is solvable within its par fold count; chase a cleaner solve each retry.',
    ],
    faq: [
      { q: 'How does folding work?', a: 'Tapping a crease folds the smaller flap over the rest, reflecting its cells onto the ones beneath so pips can meet, seal, or jam.' },
      { q: 'Is every board solvable?', a: 'Yes. Each board is generated by scrambling a solved layout with inverse folds, so there is always a way to seal every pip.' },
      { q: 'Can I undo a fold?', a: 'Yes, with Unfold (the button or the U key). It restores the board, fold count and score exactly, but you get only three per board and they are not refunded.' },
    ],
  },
  {
    slug: 'splice',
    game: 'splice',
    title: 'Play Splice Online — Free Graph-Cutting Puzzle Game',
    h1: 'Splice',
    metaDescription:
      'Play Splice free online — an original graph puzzle. Cut one edge per turn; single-colour groups collapse for big points and combo chains. No download.',
    shortDescription: 'Cut edges, collapse single-colour groups.',
    howToPlay: [
      'The board is a network of colored nodes joined by edges.',
      'Each turn, tap an edge to cut it.',
      'Any group that ends up a single colour collapses instantly for points — bigger groups score much more.',
      'A collapse can split the rest and trigger more collapses in the same turn. Clear the whole network in as few cuts as you can.',
    ],
    strategy: [
      'Scoring is by group size squared, so aim to make one big single-colour group collapse rather than many small ones.',
      'Look for a single cut that isolates a large same-colour cluster.',
      'Set up chains — one collapse can disconnect the board and cascade into more.',
      'Hover (or preview) shows the two groups an edge bridges; use it to plan.',
      'Fewer cuts means a better score, so hunt the minimum-cut line.',
    ],
    faq: [
      { q: 'How do I score in Splice?', a: 'When a connected group becomes a single colour it collapses for its size squared in points, and collapses can chain within one turn.' },
      { q: 'Is every board solvable?', a: 'Yes. Each board is generated with a guaranteed achievable par, so it can always be cleared.' },
      { q: 'Can I undo a cut?', a: 'In puzzle and daily modes you get five undos per board, and your cut budget is par plus three. Endless mode has no undo.' },
    ],
  },
  {
    slug: 'quarry',
    game: 'quarry',
    title: 'Play Quarry Online — Free Hunt-the-Hidden Deduction Game',
    h1: 'Quarry',
    metaDescription:
      'Play Quarry free online — a pursuit-deduction puzzle. Each probe reveals the distance to a hidden target and spooks it away. Track and catch it.',
    shortDescription: 'Probe, track, and catch the hidden target.',
    howToPlay: [
      'A quarry hides on one cell of the grid.',
      'Tap a cell to probe: it reveals how many steps (king moves) away the quarry is.',
      'Each probe also spooks the quarry one cell directly away from you — so probing near a wall pins it.',
      'Land a probe on the quarry (distance 0) to catch it, within your probe budget.',
    ],
    strategy: [
      'Reveal and movement are the same action: a reading of d means the quarry is now d + 1 from that probe, unless a wall pinned it.',
      'Choose probes that split the possible cells, not ones that chase or herd — a wall pin never narrows down where the quarry can be.',
      'Do not open in the centre; an edge cell next to a corner (5×5) or third along an edge (7×7) tells you far more.',
      'Combine readings from two different directions before committing to a guess.',
      'Fewer probes means a better score, so set up the capture in as few moves as you can.',
    ],
    faq: [
      { q: 'How is Quarry different from minesweeper?', a: 'There is no static mine map — a single hidden target actively flees on a known rule, so you herd it rather than read neighbour counts.' },
      { q: 'Does the target always move?', a: 'Not always. It hops one cell away from each probe, but it never leaves the board, so when a wall blocks its escape it stays put.' },
      { q: 'How big is the board?', a: 'Levels 1 and 2 are 5×5 with 8 probes; from level 3 on the board is 7×7 with 10 probes, and the run continues until you fail to catch the quarry within your budget.' },
    ],
  },
  {
    slug: 'latch',
    game: 'latch',
    title: 'Play Latch Online — Free One-Button Swinging Skill Game',
    h1: 'Latch',
    metaDescription:
      'Play Latch free online — a one-button momentum game. Hold to grab a peg and swing, release to fly off and catch the next. Pure timing, no download.',
    shortDescription: 'Swing, release, catch the next peg.',
    howToPlay: [
      'You swing from pegs on a tether — there is no steering, jumping, or thrust.',
      'Hold to latch the nearest reachable peg ahead; gravity swings you and builds speed.',
      'Release to fly off with your momentum and arc toward the next peg.',
      'Latch too early and you fall short; too late and you swing past. Chain as many pegs as you can.',
    ],
    strategy: [
      'Timing is everything — release at the bottom of a swing for the most forward momentum.',
      'Build speed on longer swings so you can clear wider peg gaps ahead.',
      'Read the next peg before you release so you arc to reach it.',
      'Grab the glints on the ideal arc to stack a combo multiplier.',
      'Stay loose as the pegs scroll faster; panic grabs end runs.',
    ],
    faq: [
      { q: 'How do I control Latch?', a: 'One button: hold to grab and swing, release to launch. You never steer directly — your path comes from timing and momentum.' },
      { q: 'How does a run end?', a: 'When you miss a peg and fall. Your score is how many pegs (and how far) you chained.' },
      { q: 'What do the glints do?', a: 'Flying through glints builds your combo: every two glints raise the score multiplier by one, up to ×5. Latch onto a peg without collecting a glint on that arc and the multiplier drops back to ×1.' },
    ],
  },
  {
    slug: 'decant',
    game: 'decant',
    title: 'Play Decant Online — Free Test Tube Color Sorting Puzzle',
    h1: 'Decant',
    metaDescription:
      'Play Decant free online — a test tube sorting puzzle where color is density. Pour the top band to sink, merge, and cascade. Daily and practice modes.',
    shortDescription: 'Pour colors; heavier ones sink.',
    howToPlay: [
      'Click a tube to pick it up, then click another to pour — click the same tube again to cancel.',
      'A pour lifts the whole top band (the lightest exposed color) and sinks it to its density layer in the target tube.',
      'Every tube stays sorted heaviest-at-the-bottom, so a poured band can slide under lighter ones and push them up.',
      'Sort every color into its own tube to win. You get five undos per board.',
    ],
    strategy: [
      'Colors are ranked by weight, not just hue — a heavy band sinks past lighter ones, which is how you dig colors out of the middle.',
      'Use the empty tubes as scratch space, but do not fill both or you lose your room to manoeuvre.',
      'Look for pours that merge two bands of the same color: fewer bands means fewer moves.',
      'Set up cascades — one pour that displaces a band into its own merge chains bonus points.',
      'Beat par to earn the completion bonus, and undo early rather than pouring your way deeper into a deadlock.',
    ],
    faq: [
      { q: 'How is Decant different from other water sorting games?', a: 'Color is density. A poured band does not just stack on top — it sinks to its own layer and pushes lighter bands up, so tubes reorder themselves as you play.' },
      { q: 'What is the daily puzzle?', a: 'Everyone gets the same board each day. Solve it on consecutive days to build a streak, which is saved in your browser.' },
      { q: 'What happens if I get stuck?', a: 'If no legal pour remains, the game tells you — use Undo to step back, or start a new board.' },
    ],
  },
  {
    slug: 'backspace',
    game: 'backspace',
    title: 'Play Backspace Online — Free Endless Dodger With Time Rewind',
    h1: 'Backspace',
    metaDescription:
      'Play Backspace free online — a five-lane endless dodger where holding Space rewinds the world to re-pick your lane while the meter holds. No download.',
    shortDescription: 'Dodge, or rewind time and retry.',
    howToPlay: [
      'Use the arrow keys or A and D — or tap either side of the board — to switch between five lanes.',
      'Blocks scroll toward your marker; thread the gaps to survive and score.',
      'Hold Space (or the BACKSPACE button) to scrub the world backward — obstacles retreat and you rewind to an earlier instant.',
      'Release to resume from that moment and pick a different lane. The rewind meter drains as you scrub, and a crash only ends the run when it is empty.',
    ],
    strategy: [
      'Rewind is a resource, not a free undo — spent meter is never refunded, so save it for gaps you genuinely cannot read.',
      'Scrub back just far enough to reach the fork you needed, then release. Over-rewinding burns meter and distance.',
      'Start a rewind just before a block reaches you to build your clutch multiplier; it slips back a step after four seconds without another clutch.',
      'Commit to a lane early. Rows are dealt the same way whichever lane you hold, so a late lane change at high speed does not change the wall ahead; it only leaves you less time to reach its gap.',
      'The world speeds up with distance — start planning two rows ahead before you need to.',
    ],
    faq: [
      { q: 'How does rewinding work?', a: 'Hold Space and the entire world runs backward — obstacles retreat and your distance unwinds. Release and play resumes forward from that earlier instant, so you can take a different lane.' },
      { q: 'Does a crash end my run?', a: 'Only when the rewind meter is empty. Otherwise a safety net rewinds you automatically so you can fork to a different lane.' },
      { q: 'What is the clutch multiplier?', a: 'It rises by one, up to ×5, each time you start a rewind with a block less than about 0.4 seconds from hitting you. It multiplies the distance you score and drops a step after four seconds without another clutch.' },
    ],
  },
  {
    slug: 'duplex',
    game: 'duplex',
    title: 'Play Duplex Online — Free Mirror Puzzle With Linked Tokens',
    h1: 'Duplex',
    metaDescription:
      'Play Duplex free online — one input moves two mirrored tokens at once. Use walls to break symmetry across 17 levels, five mirror axes, plus a daily.',
    shortDescription: 'One move, two mirrored tokens.',
    howToPlay: [
      'Press an arrow key (or WASD, or swipe) and both hedgehogs move at once — You in brown, Echo in blue.',
      'Echo moves along the level’s mirror axis, so it may travel the opposite way, or at right angles.',
      'A token blocked by a wall or edge stands still while its twin keeps going — that is how you break the symmetry lock.',
      'Collect the pellets and land both tokens on their goals to clear the level.',
    ],
    strategy: [
      'Walls are the tool, not the obstacle. Park one token against a wall so a shared press moves only the other.',
      'Work backwards from the goals — figure out the final press, then what has to be true before it.',
      'Watch the move counter: match par to earn three stars, so hunt the shortest path rather than any path.',
      'On diagonal axes, think in terms of which press separates the tokens rather than which press advances one.',
      'If you are stuck, reset and replan. The levels are built around one clean idea, not long grinds.',
    ],
    faq: [
      { q: 'How do the two tokens move?', a: 'One press drives both. You steps the direction you pressed; Echo steps the direction the level’s mirror axis dictates — horizontal, vertical, point, diagonal or anti-diagonal.' },
      { q: 'How many levels are there?', a: '17 hand-built levels across five mirror axes, each introducing a new way the reflection behaves — plus a fresh daily puzzle.' },
      { q: 'How do I get three stars?', a: 'Clear the level in par moves or fewer. Par is the shortest possible solution, so three stars means you found the optimal path.' },
    ],
  },
  {
    slug: 'overdub',
    game: 'overdub',
    title: 'Play Overdub Online — Free Rhythm Loop Game',
    h1: 'Overdub',
    metaDescription:
      'Play Overdub free online — stamp permanent notes onto a 16-step loop as the playhead circles. Land beside them to double the points for that note.',
    shortDescription: 'Stamp the loop; dodge your own past.',
    howToPlay: [
      'A playhead circles a 16-step loop. Tap anywhere (or press Space) to stamp a note wherever the head is right now.',
      'Notes are permanent. Tap a step that already holds one and the run ends.',
      'Stamping next to an existing note doubles your points — beside two of them, quadruples.',
      'Fill all 16 steps to clear the loop for a big bonus. The loop then comes back faster each time, until it reaches its top speed.',
    ],
    strategy: [
      'The board fills with your own decisions, so early notes decide how hard the late game is.',
      'Chase adjacency — a note stamped beside another is worth far more than an isolated one, and consecutive multiplied stamps build a chain bonus.',
      'Leave yourself an escape lane. Ringing the loop with notes early means nowhere safe to land later.',
      'You are never forced to tap. Idling never kills you and never scores, so wait for the head to reach the step you actually want.',
      'Every clear speeds the loop up permanently until it reaches its top speed, so bank the chain bonuses while the head is still slow.',
    ],
    faq: [
      { q: 'How do I aim a note at a specific step?', a: 'You do not — you time it. The whole board is one button and the note lands wherever the playhead is, which is what makes it a rhythm game rather than a targeting game.' },
      { q: 'How does a run end?', a: 'Only by stamping a step that already has a note. Waiting never kills you, so every loss comes from your own last tap.' },
      { q: 'What happens when the loop fills up?', a: 'It clears for a bonus, a fresh set of blocked steps appears, and the playhead gets permanently faster, up to its top speed.' },
    ],
  },
  {
    slug: 'pinwheel',
    game: 'pinwheel',
    title: 'Play Pinwheel Online — Free Rotation Puzzle Game',
    h1: 'Pinwheel',
    metaDescription:
      'Play Pinwheel free online — pin any square and spin the board 90° around it. Dots landing on anchors lock forever. Move the board, not pieces.',
    shortDescription: 'Pin a square, spin the whole board.',
    howToPlay: [
      'Tap any square to plant your pin, then spin the entire constellation of dots 90° around it.',
      'You never move a dot on its own — every dot turns together, as one rigid piece.',
      'A dot that lands on an empty anchor pins there permanently and stops rotating with the rest.',
      'Pin every dot to win. If any dot would land off the board or on a pinned one, the board shatters.',
    ],
    strategy: [
      'The pin is the only thing you choose. Move it, and the same board turns a completely different way.',
      'Locking a dot is the only way to break the constellation apart — that is your one lever, so plan which dot to shed next.',
      'Preview both directions before committing. The counter-clockwise and clockwise results are rarely mirror images once anchors are involved.',
      'Beating par pays a bonus with no ceiling, so once you can win, hunt for a shorter route.',
      'Pinned dots become walls. Shed them in an order that keeps the rest of the constellation clear of them.',
    ],
    faq: [
      { q: 'Can I move a single dot?', a: 'No. Every dot rotates together around your pin. Landing dots on anchors is the only way to separate them.' },
      { q: 'Why did my board shatter?', a: 'A spin sent at least one dot off the grid or onto an already-pinned dot. Preview the spin before committing, or undo.' },
      { q: 'What is par?', a: 'The shortest possible solution for that board. It is proven by construction, not guessed, and beating it pays an uncapped bonus.' },
    ],
  },
  {
    slug: 'cleave',
    game: 'cleave',
    title: 'Play Cleave Online — Free I-Cut-You-Choose Strategy Game',
    h1: 'Cleave',
    metaDescription:
      'Play Cleave free online — split the loot into two piles while your rival takes the one it wants. Keep what remains; one item is always sealed.',
    shortDescription: 'You cut, your rival chooses.',
    howToPlay: [
      'Each round you split the loot into two piles by tapping items to move them across.',
      'Your rival then takes one pile by a rule you can see, and the pile it leaves behind is your score.',
      'The rival wants magenta; you score cyan. So the split, not the grab, is the whole game.',
      'One item each round is sealed — you see its cyan value, but only the range its magenta value falls in until you cleave.',
    ],
    strategy: [
      'You are not trying to build the best pile. You are trying to make the pile your rival wants be the one you want least.',
      'The rival rule is published, so every round has a guaranteed floor you can reach without luck. Losing is always a misread, never a bad roll.',
      'Treat the sealed item as its worst case when it matters. Plan around the range, not the number you hope it is.',
      'Balance the magenta so the rival is nearly indifferent, then load your cyan into the pile it will not take.',
      'Miss the quota and you burn a life, so take the safe split when your lives are low.',
    ],
    faq: [
      { q: 'How does the rival choose?', a: 'By a rule shown to you: it takes the pile with more magenta, breaking ties on cyan and then on the second pile. It does count the true magenta value of the sealed item, which you only see as a range until the reveal.' },
      { q: 'Is this luck?', a: 'No. Every round has a floor you can guarantee using only the visible ranges, so a loss always traces back to your own split.' },
      { q: 'What is the sealed item?', a: 'One item per round shows only a range instead of its magenta value, while its cyan value stays visible. It shapes the risk without ever making the round unwinnable.' },
    ],
  },
  {
    slug: 'umbra',
    game: 'umbra',
    title: 'Play Umbra Online — Free Timing Game in the Dark',
    h1: 'Umbra',
    metaDescription:
      'Play Umbra free online — a marble vanishes into a tunnel and never reappears. Read its speed at the entrance and tap when it reaches the far end.',
    shortDescription: 'Tap the moment it arrives — while blind.',
    howToPlay: [
      'A marble starts at the left edge and rolls at a constant speed toward a dark tunnel.',
      'You can see it only before it enters the dark. After that it is gone until it exits.',
      'Tap its lane the instant it reaches the marker on the far right. Keys 1, 2, 3 hit lanes 1 to 3.',
      'Perfect taps score most, close ones score less, and a tap outside the window costs a life.',
    ],
    strategy: [
      'Watch the marble in the lit stretch and read its speed there. Every marble holds that speed to the end, so the arrival time is fully determined the moment it enters the dark.',
      'Count in your head rather than guessing. The marble never reappears, so a last-second glance is not coming to save you.',
      'Faster marbles are worth more points, so they reward the read rather than punish it.',
      'Perfect taps build a combo, and multiple marbles in flight multiply the whole thing. Chase both once you can hold a rhythm.',
      'As you level up, the lit entrance shrinks from wide to a sliver. The read gets harder, not the timing window.',
    ],
    faq: [
      { q: 'Does the marble ever reappear?', a: 'No. Once it enters the dark it stays hidden through the exit and beyond. That is the whole game — you are timing something you cannot see.' },
      { q: 'Is this reaction speed?', a: 'No. It is extrapolation. You read the speed early and predict the arrival, so there is nothing to react to at the moment you tap.' },
      { q: 'Can I just spam taps?', a: 'No. A tap outside the window on a lane holding a marble costs a life, so spamming is self-defeating.' },
    ],
  },
  {
    slug: 'fuse',
    game: 'fuse',
    title: 'Play Fuse Online — Free Scheduling Puzzle Game',
    h1: 'Fuse',
    metaDescription:
      'Play Fuse free online — several fuses burn at once with only one hand, and moving costs real time. The order you visit them is the whole puzzle.',
    shortDescription: 'One hand, many burning fuses.',
    howToPlay: [
      'Fuses light up across a 5x5 grid and burn down on their own clocks.',
      'Tap a cell to send your hand there. Your hand moves at a fixed speed, so distance costs time.',
      'Reaching a lit fuse in time defuses it. Let one burn out and it explodes, costing a life.',
      'Every cell tells you whether your hand can still reach it in time, so the information is never hidden.',
    ],
    strategy: [
      'This is a routing problem, not a reflex test. Ask which order lets you reach the most fuses, not which fuse is scariest.',
      'The board marks fuses you can no longer save. Abandon them early and spend those ticks on ones you can still reach.',
      'Move toward where the next fuse is likely to appear while you wait. An empty-cell move is often the strongest one.',
      'Defusing without a loss builds a chain that raises the value of every save, so a clean streak is worth more than a frantic one.',
      'Nothing rewards waiting next to a fuse — there is no last-second bonus. Arrive, defuse, leave.',
    ],
    faq: [
      { q: 'Is this a reaction game?', a: 'No. Your hand moves at a set speed and every deadline is shown, so it rewards planning the route rather than fast fingers.' },
      { q: 'Why can I not save every fuse?', a: 'Sometimes you genuinely cannot. The board tells you which ones are already lost so you can stop spending time on them.' },
      { q: 'Can I farm the chain bonus?', a: 'No. The chain only grows when you save fuses, and stalling makes them explode, which resets it.' },
    ],
  },
  {
    slug: 'polytap',
    game: 'polytap',
    title: 'Play Polytap Online — Free Polyrhythm Rhythm Game',
    h1: 'Polytap',
    metaDescription:
      'Play Polytap free online — F every 3 beats, J every 4. Keep two clocks running at once and hit both together when they collide. No download, no sign-up.',
    shortDescription: 'Two clocks, one pair of hands.',
    howToPlay: [
      'Press F on its own beat and J on its own beat. The two run on different cycles.',
      'Because the cycles differ, they drift apart and then collide on a shared beat.',
      'On a collision beat, press both keys together. Hit them close enough and you lock it.',
      'You can also tap the two pads instead of the keys, so it plays on a phone.',
    ],
    strategy: [
      'Do not count both clocks at once. Hold one as a steady pulse and let the other ride against it.',
      'The timing window never shrinks. What grows is interference between the clocks, so the difficulty is mental, not mechanical.',
      'The collision beat is the payoff and it pays more each time you clear one. Learn to feel it coming instead of reading it.',
      'Locking both keys within a couple of ticks pays a bonus, so aim for together rather than merely both.',
      'Missing a collision ends the run outright, no matter how many lives you hold. Everything else only costs a life.',
    ],
    faq: [
      { q: 'What is a polyrhythm?', a: 'Two rhythms of different lengths running at the same time — here one key every 3 beats against another every 4. They line up only now and then, and those moments are the game.' },
      { q: 'Do I need musical training?', a: 'No. Every run opens with a warm-up on the J key alone that never costs a life: four cycles of a single four-beat clock, each cleared by landing its J beat, before the second clock joins. The window stays the same width for the whole run.' },
      { q: 'Why did my run end at full lives?', a: 'Missing a collision beat is an instant loss. It is the one thing lives do not cover.' },
    ],
  },
  {
    slug: 'deepdive',
    game: 'deepdive',
    title: 'Play Deepdive Online — Free Push-Your-Luck Diving Game',
    h1: 'Deepdive',
    metaDescription:
      'Dive a vertical shaft for treasure, saving breath to return. Get stuck without the air for another step and you lose everything you are carrying.',
    shortDescription: 'Dive deep, but save the breath to climb back.',
    howToPlay: [
      'Tap an adjacent cell to move there (or use the arrow keys / WASD on desktop). Each step into the water costs air; moving onto or along the surface is free.',
      'The deeper you go, the more valuable the treasure — but you spend air getting there.',
      'You only bank treasure when you climb back to the surface. Reach it before your air runs out.',
      'Step into a cell from which you cannot afford any next step and you drown, losing everything you were carrying.',
    ],
    strategy: [
      'Air is a single tank that only ever goes down. Every step deeper is a step you must pay for again on the way up.',
      'Bank early and often. Unbanked treasure is worth nothing until it touches the surface.',
      'Before you take a tempting step down, count whether you can still afford the climb home.',
      'A greedy run that drowns scores zero for that dive. A modest run you actually surface scores real points.',
      'A single find worth 60 or more is a jackpot, but it only counts if you can make it back.',
    ],
    faq: [
      { q: 'What happens if I run out of air?', a: 'If you cannot move to any affordable cell below the surface, you drown and lose all the treasure you were carrying. Your banked score stays.' },
      { q: 'When do I actually score?', a: 'Only when you reach the surface. Treasure you are carrying banks the moment you touch the top row.' },
      { q: 'Does air refill?', a: 'No. Air is one tank for the whole game and only decreases — surfacing banks your treasure but returns no air. Plan every round-trip around what is left.' },
    ],
  },
  {
    slug: 'sonar',
    game: 'sonar',
    title: 'Play Sonar Online — Free Deduction Puzzle Game',
    h1: 'Sonar',
    metaDescription:
      'Play Sonar free online — hidden targets lurk in a dark sea. Ping any cell for the distance to the nearest target and triangulate them in fewer pings.',
    shortDescription: 'One ping, one number. Triangulate the hidden targets.',
    howToPlay: [
      'Ping any cell (Enter or click) and it returns a single number: the distance to the nearest hidden target.',
      'That ping also clears every cell within that distance as proven empty.',
      'Where the distance rings from different pings intersect, a target must sit.',
      'Mark a cell you are sure of to capture it with no ping — deduction is worth more than brute pinging.',
    ],
    strategy: [
      'A ping tells you the nearest target, not all of them. Read what its cleared area rules out, not just the number.',
      'Two or three pings from spread-out cells pin a target down faster than pinging next to it.',
      'Marking a correct cell pays more than a lucky direct hit — the game rewards knowing over guessing.',
      'You get three wrong marks before it is over, so only mark when the rings leave one answer.',
      'Fewer pings means a bigger par bonus at the finish. Solve it clean, not just solve it.',
    ],
    faq: [
      { q: 'Does the ping tell me every target?', a: 'No. It returns only the distance to the nearest still-hidden target, and clears that radius as empty. The rest you deduce.' },
      { q: 'Why mark instead of ping?', a: 'A correct mark scores more than a direct-hit ping, because deduction is the point. But a wrong mark costs a life.' },
      { q: 'How do I lose?', a: 'Three wrong marks ends the run. Only mark a cell when the distance rings leave no other option.' },
    ],
  },
  {
    slug: 'handful',
    game: 'handful',
    title: 'Play Handful Online — Free Push-Your-Luck Grab Game',
    h1: 'Handful',
    metaDescription:
      'Play Handful free online — see everything left in the basket, never the order. Pick a handful size and grab blind; one rotten item spoils the grab.',
    shortDescription: 'Decide how big to grab, then grab blind.',
    howToPlay: [
      'The basket shows exactly how many good and rotten items are left — only the order is hidden.',
      'Each turn, tap the on-screen +/- to size your handful (or use the up/right and down/left keys on desktop), then tap GRAB.',
      'Grab a clean handful and you score more the bigger it was, and clean streaks build a combo.',
      'Grab even one rotten item and the whole handful scores nothing and your combo resets.',
    ],
    strategy: [
      'Everything is visible, so the odds are exact, not a guess. Weigh the rotten-to-good ratio before each grab.',
      'Bigger handfuls score more but are more likely to catch a rotten one. Size the grab to the current odds.',
      'A clean streak multiplies your score, so protect a good combo with a smaller safe grab when rotten items are dense.',
      'Late in the basket the ratio swings hard — sometimes one careful small grab beats a greedy big one.',
      'There is no losing, only the score you leave with, so every grab is a pure risk-reward call.',
    ],
    faq: [
      { q: 'Can I see what I am grabbing?', a: 'You see the whole basket contents — how many good and rotten remain — but not the order, so each grab is a calculated risk, not blind luck.' },
      { q: 'What does one rotten item do?', a: 'It spoils the entire handful: that grab scores nothing and your clean-streak combo resets to zero.' },
      { q: 'Can I lose?', a: 'No. There is no fail state — the basket empties and you keep your score. It is all about how much you dare to grab.' },
    ],
  },
  {
    slug: 'flapjack',
    game: 'flapjack',
    title: 'Play Flapjack Online — Free Pancake Sorting Puzzle',
    h1: 'Flapjack',
    metaDescription:
      'Play Flapjack free online — slide the spatula anywhere in a messy pancake stack and flip everything above it. Sort big-to-small in the fewest flips.',
    shortDescription: 'Flip the top of the stack to sort the pancakes.',
    howToPlay: [
      'The pancakes are stacked in a jumbled order of sizes.',
      'Tap a pancake to slide the spatula under it and flip the whole stack above it upside down.',
      'Keep flipping until the stack is sorted, largest on the bottom to smallest on top.',
      'Every flip counts — the fewer you use, the better your score.',
    ],
    strategy: [
      'Work from the bottom up: get the biggest pancake to the bottom first, then the next, and so on.',
      'To place the biggest pancake, flip it to the top, then flip the whole stack so it drops to the bottom.',
      'Each pancake usually takes at most two flips to lock in place, so plan the pair before you touch anything.',
      'The par is a greedy benchmark. Beating it means you found a shorter route, not just a lucky one.',
      'Undo is there for planning, so try a flip in your head before you commit.',
    ],
    faq: [
      { q: 'What exactly does a flip do?', a: 'It reverses the order of every pancake above where you insert the spatula, like flipping that whole chunk of the stack over at once.' },
      { q: 'Can I lose?', a: 'No. There is no fail state — you just keep flipping until it is sorted. The challenge is doing it in few flips.' },
      { q: 'Is this the pancake sorting problem?', a: 'Yes. It is the classic prefix-reversal puzzle: sort the stack using only flips of the top portion.' },
    ],
  },
  {
    slug: 'interlock',
    game: 'interlock',
    title: 'Play Interlock Online — Free Ring Rotation Puzzle',
    h1: 'Interlock',
    metaDescription:
      'Play Interlock free online — two bead rings mesh at two shared points. Rotate either ring one step at a time to sort scrambled beads to their arcs.',
    shortDescription: 'Rotate two meshed rings to sort the beads home.',
    howToPlay: [
      'Two rings of colored beads overlap and share two crossing beads.',
      'Rotate the left ring or the right ring one step at a time.',
      'Turning a ring carries the shared beads into the other ring, so every move mixes both.',
      'Return every bead to its own colored home arc to solve it.',
    ],
    strategy: [
      'The two shared crossing points are the only way beads move between rings — everything routes through them.',
      'Line up a bead at a crossing point, then rotate the other ring to carry it where it belongs.',
      'Solving one ring can disturb the other, so work the two together rather than finishing one alone.',
      'Fewer moves scores higher, so undo and re-plan when a sequence turns out longer than expected.',
      'Think a few rotations ahead — like a round version of a sliding puzzle.',
    ],
    faq: [
      { q: 'How do beads move between the rings?', a: 'Only through the two shared crossing beads. Rotating one ring shifts those shared beads into the other ring, which is what lets you sort them.' },
      { q: 'Is this like other twisty puzzles?', a: 'It belongs to the same family of rotation puzzles — two interlocked loops you rotate to sort. It is pure logic, no luck.' },
      { q: 'Can I undo a rotation?', a: 'Yes. Undo lets you back out of a line that is not working, though a solved-in-fewer-moves run scores best.' },
    ],
  },
  {
    slug: 'clusters',
    game: 'clusters',
    title: 'Clusters — Free Daily Word Grouping Puzzle Online',
    h1: 'Clusters',
    metaDescription:
      'Sort 16 tiles into four hidden groups before four mistakes. Free daily word grouping puzzle with spoiler-free share grids and no sign-up.',
    shortDescription: 'Sort 16 tiles into their four hidden groups.',
    howToPlay: [
      'Sixteen tiles hide four secret groups of four — by category, theme, or connection.',
      'Tap four tiles you think share a group, then press Submit.',
      'A correct guess locks that group in as a colored row; a wrong guess costs one of your four lives.',
      'Find all four groups before you run out of lives to win the day.',
    ],
    strategy: [
      'Start with the group you are surest of — locking it in removes four tiles and clears the clutter.',
      'Each puzzle has exactly one group per difficulty tier, from yellow (easiest) to purple (trickiest) — expect the purple group to be the least obvious.',
      'If a guess is "one away", three of your four belong together — swap the odd one out instead of starting over.',
      'Do not spend a life on a hunch. Shuffle rotates the tiles to a new arrangement (neighbours stay neighbours), so look for groups across the whole grid rather than relying on it.',
      'The fewer mistakes you make, the higher your grade — a flawless solve is worth the patience.',
    ],
    faq: [
      { q: 'Is there a new puzzle every day?', a: 'Yes. Clusters is a daily puzzle — the same 16 tiles for everyone that day, generated from the UTC date so no server is needed. Practice mode deals a new random board any time, drawn from the same fixed bank of groups, so you will see familiar groups come back.' },
      { q: 'How many mistakes can I make?', a: 'Four. Each wrong group of four costs one life; run out and the puzzle ends. Solve all four groups first to win.' },
      { q: 'What does "one away" mean?', a: 'Your guess had three tiles from a single group and one that belongs elsewhere. Keep the three, swap the fourth.' },
      { q: 'Can I share my result without spoilers?', a: 'Yes. The share card is a colored emoji grid of your guesses — it shows how you did without revealing the answers, just like the daily word games.' },
    ],
  },
  {
    slug: 'quadle',
    game: 'quadle',
    title: 'Quadle — Free Daily 4-Word Puzzle, Instant Browser Play',
    h1: 'Quadle',
    metaDescription:
      'Solve four 5-letter words at once in nine guesses. Fast daily word puzzle with shared boards, spoiler-free share grids, and no sign-up.',
    shortDescription: 'Guess four hidden words at once in nine tries.',
    howToPlay: [
      'Four hidden five-letter words fill four boards shown at the same time.',
      'Type any real five-letter word and it is guessed on all four boards at once.',
      'Green means right letter, right spot; yellow means right letter, wrong spot; grey means not in that word.',
      'You have nine guesses total — solve all four boards before they run out to win.',
    ],
    strategy: [
      'Open with words full of common letters to light up all four boards fast.',
      'A letter can be green on one board and grey on another — read each board on its own.',
      'Once a board is nearly solved, finish it quickly to stop it eating your limited guesses.',
      'Save a guess for a board that is still wide open rather than confirming one you already know.',
      'Nine guesses for four words is tight — every guess should gather clues on more than one board.',
    ],
    faq: [
      { q: 'How is Quadle different from a normal word game?', a: 'You solve four words at once, not one. Each guess is scored against all four boards, so you juggle four puzzles with a shared, limited pool of nine guesses.' },
      { q: 'Is there a new puzzle every day?', a: 'Yes. Quadle is a daily puzzle — the same four words for everyone that day, generated from the date so no server is needed. Practice mode gives endless fresh puzzles any time.' },
      { q: 'How many guesses do I get?', a: 'Nine. That is six as in a single word game plus one for each extra board. Solve all four boards within nine guesses to win.' },
      { q: 'Do invalid words cost a guess?', a: 'No. A word that is not in the dictionary is rejected and does not use up one of your nine guesses.' },
      { q: 'Can I share my result without spoilers?', a: 'Yes. The share card shows which guess solved each board in a small grid — no letters revealed, just like the daily word games.' },
    ],
  },
  {
    slug: 'equate',
    game: 'equate',
    title: 'Equate — Free Daily Math Equation Puzzle, No Sign-Up',
    h1: 'Equate',
    metaDescription:
      'Guess the hidden 8-character math equation in six tries with color clues. A fresh draw from 71 equations every day — free online, no sign-up.',
    shortDescription: 'Guess the hidden equation in six tries.',
    howToPlay: [
      'A hidden eight-character equation uses digits and the signs + - * / =.',
      'Type any valid equation — the left side must truly equal the right — and submit it.',
      'Green means right symbol, right spot; purple means right symbol, wrong spot; grey means not in the equation, or every copy of it is already matched.',
      'Crack the equation within six guesses to win the day.',
    ],
    strategy: [
      'Open with a guess that uses several different digits and two operators to test a lot at once.',
      'The equals sign is always there — once you find its column, the rest falls into place faster.',
      'Remember standard math order: multiply and divide happen before add and subtract.',
      'A purple digit is in the equation but somewhere else — slide it to a new column next guess.',
      'Fewer guesses score higher, so use your color clues before spending another try.',
    ],
    faq: [
      { q: 'What counts as a valid guess?', a: 'Any eight-character equation where the left side genuinely equals the right, using digits and + - * / and exactly one =, with just a plain whole number after the = and no leading zeros. Invalid math is rejected and does not cost a guess.' },
      { q: 'Does order of operations matter?', a: 'Yes. Multiplication and division are applied before addition and subtraction, and division must come out to a whole number.' },
      { q: 'Is there a new puzzle every day?', a: 'Yes, a fresh draw every day. Equate is a daily puzzle — the same equation for everyone that day, picked by the date from a fixed list of 71 with no server needed, so now and then it matches the day before. Practice mode gives endless puzzles any time.' },
      { q: 'Can I share my result without spoilers?', a: 'Yes. Sharing sends a rank card with your points plus a text grid of colored squares showing how you did, with no digits of the equation revealed — just like the daily word games.' },
      { q: 'Can I replay the daily puzzle?', a: 'Yes, but only your first finish of each daily puzzle counts. An unfinished daily is saved on this device, so reloading the page, switching to Practice and back, or pressing Replay Daily before you finish brings back the same board with the guesses you already made. The answer is shown when a game ends, so replaying a daily you already won or lost is practice: it does not change your best score, your streak or your stats, and gives you nothing new to submit to the weekly leaderboard. Practice boards still count toward your best as usual.' },
    ],
  },
  {
    slug: 'reactor',
    game: 'reactor',
    title: 'Play Reactor Online — Free Neon Idle Clicker Game',
    h1: 'Reactor',
    metaDescription:
      'Play Reactor free online — a neon idle clicker. Tap to charge, buy auto-generators, earn while away, and prestige for a permanent multiplier.',
    shortDescription: 'Tap and automate a neon reactor that never stops.',
    howToPlay: [
      'Tap the reactor core to add charge by hand.',
      'Spend charge on modules — each one produces energy automatically, every second.',
      'Your reactor keeps earning while the tab is closed; come back for a welcome-back payout.',
      'When your lifetime energy is high enough, Reboot to reset for a permanent production boost.',
    ],
    strategy: [
      'Early on, tap to afford your first Capacitor, then let auto-production snowball.',
      'Buy by payback, not price: pick the module with the lowest cost ÷ output — it reaches Reboot about twice as fast as cheapest-first.',
      'Check back after a break: offline earnings often buy the next tier outright.',
      'Reboot resets your modules but multiplies all future output, so time it when growth stalls.',
      'Each reboot adds +10% production (linear) and +1 tap power; the next one needs another 1M lifetime energy.',
    ],
    faq: [
      { q: 'Do I have to keep tapping?', a: 'No. Tapping only bootstraps your first modules. After that the reactor produces energy automatically, even while the tab is closed.' },
      { q: 'Does it really earn while I am away?', a: 'Yes. Offline progress is capped at eight hours, and you get a welcome-back summary of what your reactor made while you were gone.' },
      { q: 'What does Reboot (prestige) do?', a: 'It resets your charge and modules but keeps your lifetime energy, adds +10% to all production per reboot and +1 tap power. The first reboot unlocks at 1M lifetime energy, and each later one needs another 1M.' },
      { q: 'Is my progress saved?', a: 'Yes, in your browser. Your reactor, modules and reboots are stored locally, and your best lifetime energy can go on the weekly leaderboard.' },
    ],
  },
  {
    slug: 'solitaire',
    game: 'solitaire',
    title: 'Play Solitaire Online — Free Klondike Card Game, No Download',
    h1: 'Solitaire',
    metaDescription:
      'Play Solitaire free online — classic Klondike card game, draw three. Move cards to the foundations and clear the board on desktop or mobile.',
    shortDescription: 'The classic Klondike solitaire card game.',
    howToPlay: [
      'Build the four foundations up by suit, from Ace to King, to win.',
      'On the tableau, stack cards down in alternating colours — a red six goes on a black seven.',
      'Move a face-up run of cards together; an empty column can only start with a King.',
      'Tap the stock to deal three cards to the waste, and recycle it when the stock runs out.',
    ],
    strategy: [
      'Turn over face-down tableau cards as early as you can — hidden cards are your biggest obstacle.',
      'Do not rush every Ace and low card to the foundation; you may still need them to move cards around.',
      'Try to empty a column so you have a free spot for a King and the run beneath it.',
      'Play cards from the stock deliberately — you can cycle it, but each pass changes which cards line up.',
      'Use undo to explore a line, and finish quickly once the board is all face-up for a higher score.',
    ],
    faq: [
      { q: 'Is this draw one or draw three?', a: 'Draw three — the stock deals three cards to the waste at a time, the classic desktop solitaire default. You can recycle the stock as many times as you like.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a card to pick up its run and tap where to drop it, or double-tap to send a card to a foundation. It works on phones and tablets as well as desktop.' },
      { q: 'Can I undo a move?', a: 'Yes. Undo steps back through your moves, so you can back out of a line that is not working.' },
      { q: 'Is every deal winnable?', a: 'Not every Klondike deal is solvable — that is part of the classic game. Start a new deal any time, and use auto-finish once the board is all face-up.' },
    ],
  },
  {
    slug: 'freecell',
    game: 'freecell',
    title: 'Play FreeCell Online — Free Solitaire Card Game, No Download',
    h1: 'FreeCell',
    metaDescription:
      'Play FreeCell free online — classic open solitaire where every card starts face-up and skill wins almost every deal. Four free cells, no download.',
    shortDescription: 'Open solitaire — nearly every deal is winnable.',
    howToPlay: [
      'Every card is dealt face-up across eight columns — no hidden cards, so it is all skill.',
      'Build the four foundations up by suit from Ace to King to win.',
      'Columns build down in alternating colours; use the four free cells to park a card you need to move.',
      'Move a run of cards at once when you have enough free cells and empty columns to do it.',
    ],
    strategy: [
      'Because nothing is hidden, plan several moves ahead before you commit — almost every deal is winnable.',
      'Keep free cells empty when you can; each free card doubles how big a run you can move.',
      'Emptying a whole column is powerful — it lets you move even longer sequences.',
      'Get the low cards to the foundations early, but keep a few mid cards back to shuffle runs around.',
      'Use undo freely to test a line; the win screen shows your moves and time, so you can chase a tighter solve.',
    ],
    faq: [
      { q: 'How is FreeCell different from Klondike solitaire?', a: 'Every card is face-up from the start and there is no stock pile — you win through planning, not luck. Four free cells let you temporarily hold cards while you rearrange the columns.' },
      { q: 'Can every FreeCell game be won?', a: 'Almost all deals are solvable with the right moves — that is the appeal. A tiny fraction are not, but the vast majority come down to skill.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a card to pick up its run and tap where to drop it, or double-tap to send a card home. It works on phones and tablets as well as desktop.' },
      { q: 'What is a free cell?', a: 'One of four single-card slots where you can park a card to get it out of the way. The more free cells and empty columns you have, the more cards you can move in one go.' },
    ],
  },
  {
    slug: 'spider',
    game: 'spider',
    title: 'Play Spider Solitaire Online — Free, 1 2 & 4 Suit',
    h1: 'Spider Solitaire',
    metaDescription:
      'Play Spider Solitaire free online — one, two, or four suits. Build runs down and clear eight suit sequences from King to Ace in your browser.',
    shortDescription: 'Build eight King-to-Ace runs to clear the board.',
    howToPlay: [
      'Build cards down in order on the ten columns — any suit can sit on the next rank up.',
      'A group of cards only moves together if they are the same suit in order.',
      'Complete a full King-to-Ace run of one suit and it is cleared from the board.',
      'When you are stuck, deal a new row from the stock — but only when no column is empty.',
    ],
    strategy: [
      'Start on 1-suit to learn the flow, then step up to 2 and 4 suits for a real challenge.',
      'Uncover face-down cards early and try to keep one column empty as a workspace.',
      'Build same-suit runs whenever you can — mixed-suit stacks cannot move as a group.',
      'Do not deal from the stock too soon; clear what you can first, since a deal fills every column.',
      'Clearing a full suit run opens up huge room to manoeuvre, so aim for the first one fast.',
    ],
    faq: [
      { q: 'What is the difference between 1, 2 and 4 suit?', a: 'The number of suits sets the difficulty. One suit is the easiest and most forgiving; two suits is a solid challenge; four suits is the hardest, classic Spider. You can switch any time — it starts a fresh deal.' },
      { q: 'How do I win Spider Solitaire?', a: 'Clear all eight complete King-to-Ace runs of a single suit. Each completed run is removed from the board; clear all eight and you win.' },
      { q: 'Why can I not move a stack of cards?', a: 'A run of cards only moves together when they are the same suit in descending order. A mixed-suit stack has to be moved one card at a time.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a card to pick up its run and tap a column to drop it. It works on phones and tablets as well as desktop.' },
    ],
  },
  {
    slug: 'pyramid',
    game: 'pyramid',
    title: 'Play Pyramid Solitaire Online — Free Card Game, No Download',
    h1: 'Pyramid Solitaire',
    metaDescription:
      'Play Pyramid Solitaire free online — pair cards that add up to 13 to clear the pyramid. Kings go on their own. No download, no sign-up, in your browser.',
    shortDescription: 'Pair cards that add up to 13 to clear the pyramid.',
    howToPlay: [
      'Remove cards in pairs that add up to 13 — a 6 with a 7, a 9 with a 4, and so on.',
      'A Jack is 11, a Queen is 12, and a King is 13, so Kings are removed on their own.',
      'You can only take a card when nothing overlaps it from below.',
      'Turn cards from the stock to the waste to find more matches, up to three passes.',
    ],
    strategy: [
      'Look for pairs that free up the most cards behind them, not just the easiest match.',
      'Keep an eye on which cards you still need — do not bury a card you must pair later.',
      'Use the stock deliberately; you only get three passes through it.',
      'Clear Kings as soon as they are free — they take no partner and open the pyramid up.',
      'Plan a few moves ahead so a needed card is not left stranded under others.',
    ],
    faq: [
      { q: 'How do I win Pyramid Solitaire?', a: 'Clear every card from the pyramid by removing pairs that total 13 (and Kings on their own). Empty the pyramid and you win.' },
      { q: 'What are the card values?', a: 'Ace is 1, number cards are their face value, Jack is 11, Queen is 12, and King is 13. Pairs must add up to exactly 13.' },
      { q: 'How many times can I go through the stock?', a: 'Three passes. When the stock runs out you can recycle the waste back into it, up to the pass limit.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap two free cards that add up to 13 to remove them, or tap a King to clear it. It works on phones and tablets as well as desktop.' },
    ],
  },
  {
    slug: 'tripeaks',
    game: 'tripeaks',
    title: 'Play TriPeaks Solitaire Online — Free Card Game, No Download',
    h1: 'TriPeaks Solitaire',
    metaDescription:
      'Play TriPeaks Solitaire free online — clear three peaks by playing cards one rank above or below the waste. Build long chains, no sign-up.',
    shortDescription: 'Clear three peaks one card up or down at a time.',
    howToPlay: [
      'Clear a card when it is one rank above or below the card on the waste pile.',
      'Ranks wrap around, so an Ace plays on a King or a two, and a King plays on an Ace or a Queen.',
      'Only cards with nothing overlapping them are free to play.',
      'Draw from the stock when you are stuck, but each draw breaks your chain.',
    ],
    strategy: [
      'Chain as many cards in a row as you can before drawing — longer chains score much higher.',
      'Look ahead: pick the card that opens up the most new cards behind it.',
      'Save a card you can reach later as a bridge back to a stuck peak.',
      'Do not draw from the stock too early — squeeze every move out of the board first.',
      'Clearing a whole peak frees a big cluster, so work toward finishing one.',
    ],
    faq: [
      { q: 'How do I play a card in TriPeaks?', a: 'Tap a free card whose rank is exactly one above or one below the top of the waste pile. Ranks wrap, so Ace connects to both King and two.' },
      { q: 'What is a chain?', a: 'Each card you clear without drawing from the stock extends your chain. Longer chains earn more, so string together as many as you can.' },
      { q: 'How do I win?', a: 'Clear all the cards from the three peaks. When every peak is empty, you win the deal.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a free, rank-adjacent card to send it to the waste, or tap the stock to draw. It works on phones and tablets as well as desktop.' },
    ],
  },
  {
    slug: 'mahjong',
    game: 'mahjong',
    title: 'Play Mahjong Solitaire Online — Free Tile Match Puzzle',
    h1: 'Mahjong Solitaire',
    metaDescription:
      'Play Mahjong Solitaire free online — match pairs of free tiles to clear all 144 from the layout. Every deal is solvable in your browser.',
    shortDescription: 'Match free tile pairs to clear all 144.',
    howToPlay: [
      'Clear the board by removing matching pairs of tiles until none are left.',
      'A tile is free to take only when nothing sits on top of it and one of its long sides is open.',
      'Tap a free tile, then its match — identical tiles pair, and any flower matches any flower, any season any season.',
      'Every deal can be solved; if a wrong order strands you, Undo steps back as far as you need, and Shuffle is a limited last resort.',
    ],
    strategy: [
      'Take tiles that unblock the most other tiles, not just the first pair you spot.',
      'Free the tiles trapped under the upper layers early — they are the hardest to reach.',
      'When several copies of a tile are exposed, think about which pair opens up more of the board.',
      'Keep a matching pair in reserve rather than clearing every match the moment you see it.',
      'Hint only shows the first legal pair it finds, not a good one — use it to spot a match, then judge the move yourself.',
      'If you get stuck, Undo back to your mistake before you Shuffle — Undo is unlimited and keeps the board solvable, while a reshuffled board is not guaranteed to clear and you get only three.',
    ],
    faq: [
      { q: 'How do you play Mahjong Solitaire?', a: 'Match and remove pairs of free tiles until all 144 are gone. A tile is free when no tile covers it and at least one of its left or right sides is open.' },
      { q: 'Which tiles match?', a: 'Two tiles match if they are identical. The exception is the bonus tiles: any flower matches any other flower, and any season matches any other season.' },
      { q: 'Is every Mahjong board winnable?', a: 'Every new deal is built to be solvable, so with the right order of moves you can clear it. A wrong order can still leave you stuck; Undo rewinds to a position that is still solvable, while a shuffle gives you a fresh layout that is not guaranteed to be solvable.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a free tile and then its match to clear the pair. It works on phones and tablets as well as desktop.' },
    ],
  },
  {
    slug: 'chess',
    game: 'chess',
    title: 'Play Chess Online — Free vs Computer or 2 Player Game',
    h1: 'Chess',
    metaDescription:
      'Play chess free online against the computer at three levels or two-player on one device. Full legal rules and checkmate detection, no download.',
    shortDescription: 'Play chess vs the computer or a friend.',
    howToPlay: [
      'Tap one of your pieces to see every legal move highlighted, then tap a square to move.',
      'Play against the computer — pick your colour and Easy, Medium or Hard — or pass and play with a friend.',
      'Only legal moves are allowed, including castling, en passant and pawn promotion.',
      'Put the enemy king in checkmate to win; a king with no legal move and no check is stalemate, a draw.',
    ],
    strategy: [
      'Control the centre early and develop your knights and bishops before moving the same piece twice.',
      'Castle early to tuck your king safe and connect your rooks.',
      'Do not bring your queen out too soon — it becomes a target you waste moves saving.',
      'Look for undefended pieces and forks before every move, on both sides of the board.',
      'In the endgame, push your king forward — it becomes a strong attacking piece.',
    ],
    faq: [
      { q: 'Can I play chess against the computer?', a: 'Yes. Choose to play the computer as White or Black at Easy, Medium or Hard. The engine only makes legal moves and plays a real game.' },
      { q: 'Can two people play on one device?', a: 'Yes. Two-player mode is pass-and-play — take turns on the same screen, no account needed.' },
      { q: 'Does it enforce all the rules?', a: 'Yes. Castling, en passant, promotion, check, checkmate and stalemate are all handled, and only legal moves are permitted — verified move-for-move against standard chess.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a piece to see its legal moves and tap a square to play. It works on phones and tablets as well as desktop.' },
    ],
  },
  {
    slug: 'golf-solitaire',
    game: 'golf-solitaire',
    title: 'Play Golf Solitaire Online — Free Card Game, No Download',
    h1: 'Golf Solitaire',
    metaDescription:
      'Play Golf Solitaire free online — clear the columns by playing cards one rank up or down from the waste. Fast, simple card game, no download.',
    shortDescription: 'Clear the columns one rank up or down.',
    howToPlay: [
      'Play the bottom card of any column onto the waste if it is one rank higher or lower.',
      'Keep chaining cards up and down to clear whole columns in a run.',
      'When you are stuck, deal the next card from the stock to the waste.',
      'Clear every card from all seven columns to win the deal.',
    ],
    strategy: [
      'Look for long up-and-down chains before you deal a new card from the stock.',
      'Clear the taller columns first so you do not get stuck with buried cards.',
      'The stock is limited, so spend each deal only when no column card will play.',
      'Turn on the around-the-corner option to let Aces and Kings connect for easier runs.',
      'Plan a couple of moves ahead — the order you clear cards in decides how far you get.',
    ],
    faq: [
      { q: 'How do you play Golf Solitaire?', a: 'Move the exposed bottom card of any column onto the waste pile when it is exactly one rank above or below the card there. Deal from the stock when no column card will play.' },
      { q: 'Do Aces and Kings connect?', a: 'In the classic game, no — Ace is low and does not wrap to King. There is an around-the-corner toggle that lets them connect if you prefer an easier game.' },
      { q: 'How do I win?', a: 'Clear every card from all seven columns before the stock runs out and you get stuck.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a column card to play it onto the waste, or tap the stock to deal. It works on phones and tablets as well as desktop.' },
    ],
  },
  {
    slug: 'dominoes',
    game: 'dominoes',
    title: 'Play Dominoes Online — Free vs Computer or 2 Player',
    h1: 'Dominoes',
    metaDescription:
      'Play dominoes free online — the classic double-six tile game against the computer or a friend. Match the ends, empty your hand, and win.',
    shortDescription: 'Match the ends and empty your hand first.',
    howToPlay: [
      'Each player starts with seven tiles from the double-six set.',
      'Play a tile so one of its numbers matches an open end of the line.',
      'If you cannot play, draw from the boneyard until you can, or pass when it is empty.',
      'Be the first to play all your tiles to win, or hold the fewest pips if the game blocks up.',
    ],
    strategy: [
      'Play your heavy tiles early — being caught with them when the game blocks costs you.',
      'Watch which numbers your opponent keeps passing on and try to force those ends.',
      'Hold a double or two as flexible tiles you can drop when the ends line up.',
      'Count what has been played to guess what your opponent is still holding.',
      'When ahead, keep the line simple; when behind, open both ends to make more plays.',
    ],
    faq: [
      { q: 'Can I play dominoes against the computer?', a: 'Yes. Play a full game against a built-in opponent, or switch to two-player pass-and-play on one device.' },
      { q: 'How do you win at dominoes?', a: 'Be the first to play all your tiles. If nobody can move and the boneyard is empty, the player with the fewest pips left in hand wins.' },
      { q: 'What is the boneyard?', a: 'The pile of leftover tiles after the deal. If you cannot match an open end, you draw from it until you can, or pass when it is empty.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a tile in your hand and tap an open end to play it. It works on phones and tablets as well as desktop.' },
    ],
  },
  {
    slug: 'jigsaw',
    game: 'jigsaw',
    title: 'Play Jigsaw Puzzles Online — Free, No Download',
    h1: 'Jigsaw Puzzle',
    metaDescription:
      'Play free jigsaw puzzles online — assemble a fresh neon picture piece by piece at easy, medium, or hard sizes. Always solvable, no sign-up.',
    shortDescription: 'Assemble the neon picture piece by piece.',
    howToPlay: [
      'A neon picture is cut into interlocking pieces and scattered into the tray.',
      'Tap a piece to pick it up — its home spot on the board lights up.',
      'Tap the highlighted spot to snap the piece into place; it locks when correct.',
      'Fill the whole board to complete the picture and win.',
    ],
    strategy: [
      'Turn on the preview to see the finished picture as a guide while you build.',
      'Start with the corners and edges — flat-sided pieces are easy to spot.',
      'Group pieces by colour and pattern to find where each one belongs faster.',
      'Bump the grid up to 4×4 or 6×6 once the small puzzles feel too quick.',
      'There is no timer, so relax — every piece has exactly one right home.',
    ],
    faq: [
      { q: 'Do I need to download anything?', a: 'No. The puzzle runs entirely in your browser — pick a size and start assembling right away on phone, tablet or desktop.' },
      { q: 'Where do the pictures come from?', a: 'Each picture is generated fresh in the neon style of the site, so every puzzle is unique, always solvable, and needs no downloaded images.' },
      { q: 'How do I place a piece?', a: 'Tap a piece in the tray to select it, then tap its highlighted home cell to snap it in. On desktop you can also drag it. Only the correct spot accepts a piece, so you can never place one wrong.' },
      { q: 'Can I make it harder?', a: 'Yes. Switch between 3×3, 4×4 and 6×6 grids — more pieces means a bigger challenge.' },
    ],
  },
  {
    slug: 'yukon-solitaire',
    game: 'yukon',
    title: 'Play Yukon Solitaire Online — Free Card Game, No Download',
    h1: 'Yukon Solitaire',
    metaDescription:
      'Play Yukon Solitaire free online — a Klondike cousin with no stock where any face-up card moves with its pile. Every card is in play, no sign-up.',
    shortDescription: 'Move any face-up card with its whole pile.',
    howToPlay: [
      'All the cards are dealt to seven columns — there is no stock or waste pile to draw from.',
      'Build the four foundations up by suit from Ace to King to win.',
      'On the tableau, stack cards down in alternating colours — a red six on a black seven.',
      'Move ANY face-up card and everything on top of it as one group, even if that group is not in order.',
    ],
    strategy: [
      'The move-any-pile rule is powerful — use it to dig out buried cards you need.',
      'Turn over face-down cards as fast as you can; they are the whole challenge.',
      'Try to empty a column so you can park a King and the pile beneath it.',
      'Do not rush cards to the foundations — you may still need them to shuffle piles around.',
      'Plan a few moves ahead; with no stock to bail you out, order of moves matters.',
    ],
    faq: [
      { q: 'How is Yukon different from Klondike solitaire?', a: 'There is no stock or waste — every card is on the table from the start. And you can move any face-up card along with all the cards on top of it, even when they are not in sequence.' },
      { q: 'How do I win Yukon Solitaire?', a: 'Move all 52 cards to the four foundations, built up by suit from Ace to King.' },
      { q: 'Can I move a group of cards that are not in order?', a: 'Yes — that is the signature Yukon rule. As long as the bottom card of the group lands legally, everything on top of it comes along.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a face-up card to pick up its pile and tap a column to drop it. It works on phones and tablets as well as desktop.' },
    ],
  },
  {
    slug: 'gomoku',
    game: 'gomoku',
    title: 'Play Gomoku Online — Free Five in a Row Board Game',
    h1: 'Gomoku',
    metaDescription:
      'Play Gomoku (Five in a Row) free online against the computer at three levels or two-player on one device. Get five stones in a row to win.',
    shortDescription: 'Get five in a row to win.',
    howToPlay: [
      'Take turns placing stones on the 15×15 board — Black moves first.',
      'Make an unbroken line of five of your stones to win.',
      'A line counts in any direction: across, down, or diagonally.',
      'Play the computer at Easy, Medium or Hard, or pass and play with a friend.',
    ],
    strategy: [
      'Build an "open three" (three in a row with both ends free) — it forces your opponent to react.',
      'An "open four" is an instant win threat; make one and always block your opponent’s.',
      'Watch both ends of every line — a four blocked on one side can still be extended on the other.',
      'Create two threats at once (a fork); your opponent can only block one.',
      'Do not just attack — one missed block from the opponent’s four loses the game.',
    ],
    faq: [
      { q: 'How do you win at Gomoku?', a: 'Be the first to line up five of your stones in a row — horizontally, vertically or diagonally — on the 15×15 board.' },
      { q: 'Can I play against the computer?', a: 'Yes. Choose your colour and Easy, Medium or Hard. The computer takes wins, blocks your threats and plays a real game. Two-player pass-and-play is also available.' },
      { q: 'Who goes first?', a: 'Black moves first, which is a small advantage — switch colours between games to keep it fair.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap an empty spot to place a stone. The board scales to fit phones and tablets as well as desktop.' },
    ],
  },
  {
    slug: 'flow',
    game: 'flow',
    title: 'Play Flow Online — Free Connect the Dots Pipe Puzzle',
    h1: 'Flow',
    metaDescription:
      'Play Flow online for free — connect each pair of coloured dots with a pipe to fill the grid without crossing. 26 hand-made levels, 5×5 to 7×7.',
    shortDescription: 'Connect the dots, fill the grid.',
    howToPlay: [
      'Drag from a coloured dot to its matching twin to lay a pipe of that colour.',
      'Pipes cannot cross or overlap another pipe.',
      'You win when every pair is connected AND every square is filled.',
      'Drag back over your own pipe to erase it, or tap a colour dot below the board to clear it.',
    ],
    strategy: [
      'Start with the corners and edges — they have the fewest ways in and out.',
      'A pair on the same row or column rarely connects in a straight line; you usually need the detour to help fill the grid.',
      'If a pipe would trap an empty square with only one opening, reroute — every cell must be reachable.',
      'Full coverage is the real goal: connecting all pairs the short way often leaves gaps and does not solve the level.',
      'Use Undo freely to test a route without losing your other pipes.',
    ],
    faq: [
      { q: 'How do you win at Flow?', a: 'Connect every pair of same-coloured dots with a pipe AND fill all squares. Connecting the pairs alone is not enough — the whole grid must be covered.' },
      { q: 'Can pipes cross each other?', a: 'No. Each square holds at most one pipe. Dragging through another colour’s pipe cuts that pipe back at the crossing point (only its dots block you); drag back over your own pipe to shorten it.' },
      { q: 'How many levels are there?', a: 'There are 26 hand-made levels that get bigger and trickier — nine 5×5, nine 6×6 and eight 7×7 boards. Your furthest level is saved locally.' },
      { q: 'Does it work on mobile?', a: 'Yes. Drag with your finger from dot to dot. The board scales to fit phones, tablets and desktop.' },
    ],
  },
  {
    slug: 'unblock',
    game: 'unblock',
    title: 'Play Unblock Online — Free Sliding Block Escape Puzzle',
    h1: 'Unblock',
    metaDescription:
      'Play Unblock free online — slide logs, hedges, and crates to help Bomi the bee out the garden gate. 42 levels plus a daily puzzle, no download.',
    shortDescription: 'Slide the blocks, free the bee.',
    howToPlay: [
      'Drag a block along its own axis — horizontal blocks move left/right, vertical blocks move up/down.',
      'Blocks stop against the walls and against each other; they cannot turn or jump.',
      'Clear a path so Bomi the bee can fly out through the garden gate on the right edge.',
      'Solve each level in as few moves as you can — every level has a known best.',
      'Tap Daily for today’s garden: one new puzzle for everyone each day — solve it on consecutive days to grow your streak.',
    ],
    strategy: [
      'Work backwards from the gate: find what is directly blocking Bomi, then what blocks that.',
      'A vertical block only helps when it slides fully clear of Bomi’s row — half-way is still in the way.',
      'Do not shuffle blindly; each move should open a specific block’s path, not just rearrange the jam.',
      'Corner and edge blocks have the least freedom — plan their one useful move early.',
      'If you are stuck, Undo back a few moves and try freeing a different blocker first.',
    ],
    faq: [
      { q: 'How do you win at Unblock?', a: 'Slide the other blocks out of the way until Bomi the bee has a clear path, then slide Bomi out through the garden gate on the right edge.' },
      { q: 'Which way can blocks move?', a: 'Only along their own length. A horizontal block slides left and right; a vertical block slides up and down. They never rotate.' },
      { q: 'How many levels are there?', a: 'There are 42 levels, each checked by a solver: 27 hand-made boards plus 15 added in December 2026. Next follows a recommended path from 2-move warm-ups to a 25-move expert; after its first three warm-ups it skips the boards that random shuffling or greedy play solved a quarter of the time or more in testing, and the path ends with a finale. Every level stays in the level menu, and your best move count per level is saved locally.' },
      { q: 'Is there a daily Unblock puzzle?', a: 'Yes. The Daily Garden is one new sliding-block puzzle every day, the same for everyone, and it rolls over at midnight UTC. It gets harder through the week: Monday boards take 6–7 moves at best, Sunday boards 14–17. Every daily board is checked by a solver, and solving on consecutive days builds a streak saved in your browser.' },
      { q: 'Does it work on mobile?', a: 'Yes. Drag blocks with your finger, or tap a block then tap where it should go. The board scales to fit any screen.' },
    ],
  },
  {
    slug: 'yahtzee',
    game: 'yahtzee',
    title: 'Play Yacht Dice Online — Free 5-Dice Game, No Sign-Up',
    h1: 'Yacht Dice',
    metaDescription:
      'Play Yacht Dice free online — roll five dice, hold keepers, and fill all 13 scoring boxes with live previews, upper bonus, and five-of-a-kind bonus.',
    shortDescription: 'Roll the dice, fill the scorecard.',
    howToPlay: [
      'Roll all five dice, then tap any dice to HOLD them and re-roll the rest — up to three rolls per turn.',
      'When you are happy, tap a scorecard row to bank the roll into that category.',
      'Every unused row shows the score you would get right now, so you can pick the best one.',
      'Fill all 13 categories over 13 turns; score 63+ in the upper section for a +35 bonus.',
    ],
    strategy: [
      'Chase the upper bonus early — banking three or more of each number from Ones to Sixes hits 63 and adds 35.',
      'Keep the Chance box in reserve for a wasted roll instead of zeroing a big category.',
      'Hold toward a Large Straight (40) or Full House (25) only when a couple of dice already fit — do not force it.',
      'Score a rubbish roll into Ones or Twos rather than throwing away Yacht, Large Straight or Four of a Kind.',
      'Once you have scored a 50-point Yacht, every extra five-of-a-kind is worth a +100 bonus — hold for it if you are close.',
    ],
    faq: [
      { q: 'How do you score a Yacht?', a: 'Roll five dice of the same number and bank it in the Yacht box for 50 points. Each extra five-of-a-kind after that adds a +100 bonus.' },
      { q: 'How many rolls do I get per turn?', a: 'Up to three rolls in total: the first roll of all five dice, then up to two re-rolls of whichever dice you have not held, before you must score.' },
      { q: 'What is the upper bonus?', a: 'If the six upper boxes (Ones through Sixes) add up to 63 or more, you get a +35 bonus — roughly three of each number.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap dice to hold and tap a row to score. The dice and scorecard scale to fit phones and tablets.' },
    ],
  },
  {
    slug: 'mancala',
    game: 'mancala',
    title: 'Play Mancala Online — Free Stone-Sowing Board Game',
    h1: 'Mancala',
    metaDescription:
      'Play Mancala free online — sow stones around the board, land in your store to go again, and capture piles. Play three AI levels or two players.',
    shortDescription: 'Sow the stones, fill your store.',
    howToPlay: [
      'On your turn, pick one of your own pits and sow its stones one by one counter-clockwise.',
      'Sow into your own store (on your right) but skip your opponent’s store.',
      'If your last stone lands in your store, you take another turn.',
      'If it lands in an empty pit on your side, capture that stone and the pit directly opposite into your store.',
    ],
    strategy: [
      'Chain extra turns: a pit with exactly the right number of stones to end in your store lets you move again.',
      'Set up captures — leave a pit empty so a later sow lands there and grabs a full pit opposite.',
      'Watch your opponent’s threats; a pit poised to reach their store hands them a free extra move.',
      'Late game, hoard stones on your own side — when a side empties, each player keeps the stones left on theirs.',
      'Loading your rightmost pits keeps more sowings ending in your store instead of feeding the opponent.',
    ],
    faq: [
      { q: 'How do you win Mancala?', a: 'Collect more stones in your store than your opponent. The game ends when one side’s pits are empty, and each player banks the stones remaining on their own side.' },
      { q: 'When do I get an extra turn?', a: 'Whenever the last stone you sow lands in your own store. Chaining extra turns is the heart of good Mancala play.' },
      { q: 'How does a capture work?', a: 'If your last stone lands in an empty pit on your own side, you capture that stone plus every stone in the pit directly across from it, into your store.' },
      { q: 'Can I play the computer?', a: 'Yes — choose Easy, Medium or Hard. The computer uses real look-ahead, takes captures and chains extra turns. Two-player pass-and-play is also available.' },
    ],
  },
  {
    slug: 'battleship',
    game: 'battleship',
    title: 'Play Sea Battle Online — Free Naval Strategy Board Game',
    h1: 'Sea Battle',
    metaDescription:
      'Play Sea Battle free online — place your fleet and fire on a 10×10 grid to sink the computer’s ships first. Smart hunting AI at three levels.',
    shortDescription: 'Hunt and sink the enemy fleet.',
    howToPlay: [
      'Place your five ships on your grid, or tap Auto-place to set the whole fleet at once.',
      'Take turns firing at one cell of the enemy grid — a shot is a hit or a miss.',
      'Hit every cell of a ship to sink it; sink all five enemy ships to win.',
      'Watch the enemy’s shots on your own grid and protect your remaining ships.',
    ],
    strategy: [
      'Fire in a checkerboard pattern while hunting — no ship longer than one cell can hide from it, so you cover the board in half the shots.',
      'After a hit, fire the four cells around it to find the ship’s direction, then follow that line until it sinks.',
      'Spacing your ships apart does not protect them: the Hard computer ignores contact, and fleets with no two ships touching fell slightly faster than random ones.',
      'Keep count of which enemy ships are still afloat — knowing a 5-length Carrier remains tells you where it can still fit.',
      'Placing ships flush against the edges makes them a little harder for a probability-based opponent to find.',
    ],
    faq: [
      { q: 'How do you win at Sea Battle?', a: 'Be the first to sink your opponent’s entire fleet — all five ships — by hitting every cell each ship occupies.' },
      { q: 'How big is the fleet?', a: 'Five ships: a carrier (5 cells), a battleship (4), a cruiser (3), a submarine (3) and a destroyer (2), placed on a 10×10 grid.' },
      { q: 'Does the computer play a real strategy?', a: 'Yes. On Normal and Hard it hunts with a parity pattern and, once it lands a hit, targets the surrounding cells and follows the ship’s line until it sinks — it does not fire at random.' },
      { q: 'Do I have to place my own ships?', a: 'Only if you want to. Tap Auto-place to drop the whole fleet legally in one go, or place and rotate each ship yourself.' },
    ],
  },
  {
    slug: 'kakuro',
    game: 'kakuro',
    title: 'Play Kakuro Online — Free Cross Sums Number Puzzle, No App',
    h1: 'Kakuro',
    metaDescription:
      'Play Kakuro free online — fill white cells 1–9 so each run matches its clue with no repeats. 16 hand-checked puzzles with notes and combo helper.',
    shortDescription: 'Cross-sums: fill the grid to the clues.',
    howToPlay: [
      'Fill each empty white cell with a digit from 1 to 9.',
      'Every horizontal and vertical run of white cells must add up to the clue number for that run.',
      'No digit may repeat within the same run.',
      'The clue for an across run sits in the top-right of the black cell to its left; a down-run clue sits in the bottom-left of the black cell above it.',
    ],
    strategy: [
      'Start with the most constrained runs — a two-cell run summing to 3 can only be 1+2, and a 17 can only be 8+9.',
      'Use the combo helper: it lists which sets of digits can make a run’s sum in the number of cells it has.',
      'Work the crossings — a cell shared by an across run and a down run must satisfy both, which often pins it to one digit.',
      'Pencil in candidates when a cell has a few options, then eliminate as the crossing runs fill in.',
      'It is pure logic — every puzzle has exactly one solution, so you never need to guess.',
    ],
    faq: [
      { q: 'How is Kakuro different from Sudoku?', a: 'Both are no-repeat number logic puzzles, but in Kakuro the clues are sums: each run of white cells must total its clue number, and digits only can’t repeat within a run rather than across a whole row or box.' },
      { q: 'Can a digit repeat in a run?', a: 'No. Within any single across or down run every digit must be different, though the same digit can appear in a different run that crosses it.' },
      { q: 'Do I have to guess?', a: 'Never. Every puzzle here is checked to have exactly one solution reachable by logic, so careful deduction always gets you there.' },
      { q: 'What does the combo helper do?', a: 'For the selected run it shows the possible sets of digits that add up to the clue in that many cells — the classic Kakuro solving aid.' },
    ],
  },
  {
    slug: 'beatline',
    game: 'beatline',
    title: 'Play Beatline Online — Free 4-Lane Rhythm Game, No App',
    h1: 'Beatline',
    metaDescription:
      'Play Beatline free online — hit falling notes in the right lane on the beat across 5 stages. Daily challenge, practice mode, and live combos.',
    shortDescription: 'Hit the note, on the beat, in the lane.',
    howToPlay: [
      'Notes fall down four lanes toward the judgement line at the bottom.',
      'Press the matching lane key (D, F, J, K) — or tap the lane on touch — exactly as the note crosses the line.',
      'A Perfect hit scores more than a Good hit; missing a note costs a life and resets your combo.',
      'Clear all 5 stages before you run out of lives to win the run.',
    ],
    strategy: [
      'Watch the judgement line, not the falling note — let the note come to you instead of chasing it up the lane.',
      'Perfect is ±50 ms and Good is ±120 ms, so if you are consistently early or late, correct by a few tens of milliseconds — not by a half beat, which at 210 to 315 ms here is larger than the 120 ms a Good allows on either side of the note.',
      'Combo drives your score multiplier, so protecting an unbroken streak beats chasing one risky Perfect.',
      'Later stages layer more notes per beat — lock onto the rhythm rather than reacting note-by-note.',
      'Daily mode is the same chart for everyone that day; Practice deals a fresh random five-stage run every time, so use it to drill the faster stages without touching your streak.',
    ],
    faq: [
      { q: 'How do you play Beatline?', a: 'Press the lane key (D, F, J, K) exactly as the falling note crosses the judgement line. Hitting inside the tight window scores a Perfect; a wider window scores a Good.' },
      { q: 'What happens if I miss a note?', a: 'A miss breaks your combo and costs one of your four lives — and so does pressing a lane with no note in it. Lives carry across all five stages; run out and the run ends.' },
      { q: 'How many stages are there?', a: 'Five stages, each with a faster tempo and more notes than the last. Clear all five to win the run.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a lane button as the note crosses the line — the four lanes span the width of the board on any screen.' },
    ],
  },
  {
    slug: 'skew',
    game: 'skew',
    title: 'Play Skew Online — Free Tilt & Match Puzzle, No App',
    h1: 'Skew',
    metaDescription:
      'Play Skew free online — tilt the whole board instead of swiping tiles, shear the grid diagonally, and match 5 colours in cascading waves. No app.',
    shortDescription: 'Tilt the board, let the colours line up.',
    howToPlay: [
      'Tap the left or right tilt button (or press ←/→ or A/D) to shear the whole board diagonally, one row at a time.',
      'Tilting scatters and realigns colours across the diagonal — matching 3 or more in a row or column clears them.',
      'Cleared tiles drop and refill, and a fresh match can cascade into another for a wave bonus.',
      'You have a limited number of tilts — score as high as you can before they run out.',
    ],
    strategy: [
      'A tilt shifts every row (except the top) by a different amount, so plan for the whole board moving, not one tile.',
      'Chain a match right after your last one to keep the combo streak alive — a tilt with no match resets it.',
      'Cascading waves multiply your score, so a tilt that sets up a chain reaction beats one that only clears a single line.',
      'There is no invalid move — every tilt changes the board, so there is never a need to hunt for a legal move.',
      'Alternate tilt direction when obvious matches run out — the other diagonal often opens fresh lines.',
    ],
    faq: [
      { q: 'How do you play Skew?', a: 'Tap the left or right button to tilt the whole board diagonally. Rows shift by different amounts, scattering colours until three or more line up and clear.' },
      { q: 'Do I swipe individual tiles?', a: 'No — Skew has no tile swapping. You only ever tilt the entire board left or right; the diagonal shear does the rearranging.' },
      { q: 'How many tilts do I get?', a: 'You start with 30 tilts. Score as many cascading matches as you can before they run out.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap the on-screen tilt buttons, or swipe left or right on the board itself.' },
    ],
  },
  {
    slug: 'turntile',
    game: 'turntile',
    title: 'Play Turntile Online — Free Flip & Reveal Tile Puzzle',
    h1: 'Turntile',
    metaDescription:
      'Play Turntile free online — flip 2×2 blocks to swap tiles and reveal hidden faces until every tile on the board shows the same symbol. No sign-up.',
    shortDescription: 'Flip a block, reveal its faces, match the whole board.',
    howToPlay: [
      'Every tile has two faces; only one is showing at a time.',
      'Tap a pivot point to flip the 2×2 block around it — the four tiles swap positions point-symmetrically and their hidden faces are revealed.',
      'A block counts as matched (and scores) the moment all four of its tiles show the same face — but a later flip can break it again, so nothing is locked.',
      'Win by making every tile on the board show the same face — fewer flips than the par is a better score.',
    ],
    strategy: [
      'Flipping is its own undo — flip the same block again and it returns exactly to where it was.',
      'Track which faces you have already seen on nearby tiles; a flip both moves tiles and refreshes your memory of them.',
      'Work outward from a block you can already match rather than flipping at random — each flip touches four tiles at once, so plan for the ripple.',
      'A block near the edge has fewer overlapping neighbours, so a match there is less likely to be broken by your next flips.',
      'The par shown is the exact number of flips used to scramble the board, so matching or beating it is always possible.',
    ],
    faq: [
      { q: 'How do you play Turntile?', a: 'Tap a pivot to flip the surrounding 2×2 block. The four tiles swap positions and reveal their hidden face; a block counts as matched while all four faces agree, and later flips can undo that.' },
      { q: 'How do I win?', a: 'Get every tile on the board to show the same face at once — which is the same as every overlapping 2×2 block being matched at the same time.' },
      { q: 'Can I undo a flip?', a: 'There is no separate undo button, but every flip is its own reverse — flip the same pivot again to put it back.' },
      { q: 'Does it work on mobile?', a: 'Yes. Tap a pivot point to flip its block — the grid scales to fit phones and tablets as well as desktop.' },
    ],
  },
  {
    slug: 'stakehouse',
    game: 'stakehouse',
    title: 'Play Stakehouse Online — Free Push-Your-Luck Jar Game',
    h1: 'Stakehouse',
    metaDescription:
      'Play Stakehouse free online — split your bankroll across four jars of fully visible odds and cash in as gems and duds get drawn. No download, no sign-up.',
    shortDescription: 'Spread your bets across four jars of visible odds.',
    howToPlay: [
      'Each of the four jars starts full of gem and dud tokens, and you can see exactly how many of each remain at all times.',
      'Before each round, spread your bankroll across as many jars as you like — the smaller the share of gems left in a jar, the higher its payout multiplier.',
      "Commit the round and all four jars draw one token at once, whether you bet on them or not: a gem pays your stake at that jar's multiplier, a dud takes your bet.",
      'Finish all 12 rounds with at least 150 chips to beat the house — end below that and the run is lost, hit zero and it ends early.',
      "Each jar's bottom token — the last one it will draw — sits face-up. The payout ignores it: a dud on the floor means the next draw is likelier a gem than the label suggests.",
    ],
    strategy: [
      'Multipliers are set slightly below fair odds on the counts alone — your edge is the face-up floor token. Back jars with a dud on the floor, avoid jars with a gem there.',
      'Spreading bets across jars smooths your variance; going all-in on one jar is higher risk for a higher single payout.',
      'Watch the odds shift every round — a jar that looked safe early can turn into the best, or worst, bet later.',
      'Sitting a round out is valid, but sitting out the whole run can never reach the 150-chip target.',
    ],
    faq: [
      { q: 'How do you play Stakehouse?', a: 'Split your bankroll across four jars before each round. When you commit, all four jars draw one token — on the jars you bet on, a gem pays out and a dud costs you the bet.' },
      { q: 'How do I know the odds?', a: 'Every jar shows its exact remaining gem and dud count, and its payout multiplier is always visible before you bet. Multipliers come from those counts, trimmed slightly below a fair payout. The one thing the multiplier ignores is each jar\'s face-up floor token.' },
      { q: 'What happens if I lose all my bankroll?', a: 'Hitting zero bankroll ends the run immediately. Finish all 12 rounds with at least 150 chips to win; finishing below that counts as a loss.' },
    ],
  },
  {
    slug: 'grasp',
    game: 'grasp',
    title: 'Play Grasp Online — Free Push-Your-Luck Card Gauge Game',
    h1: 'Grasp',
    metaDescription:
      'Play Grasp free online — grasp or release each card as it flips, while every grasp fills your haste gauge until it forces the round to end.',
    shortDescription: 'Grasp cards for points, but the haste gauge is always rising.',
    howToPlay: [
      'Cards flip one at a time from a shuffled deck. Grasp a card to add its value to your score, or release it for free and move on.',
      'Every grasp fills your haste gauge a little more — release costs you nothing but the chance to score.',
      'The instant the gauge fills, the round ends on the spot, wherever you are.',
      'See the deck through to the very last card before the gauge caps and you clear the round for a big bonus instead.',
    ],
    strategy: [
      'Every grasp costs the same amount of gauge, and unused gauge is paid out as a margin bonus when you clear — so weigh each card’s value against the margin it will cost you.',
      'Watch the gauge closely near the end of the deck: reaching the last card the instant it would cap turns a bust into a clear.',
      'Releasing costs nothing but potential score, so when the gauge is near full, release freely to survive to the finish.',
      'The grasp that fills the gauge comes sooner on Easy (the 6th of 20 cards) than on Normal (8th of 30) or Hard (10th of 42), so plan how many grasps you can afford from the very first card.',
    ],
    faq: [
      { q: 'How do you play Grasp?', a: 'As each card flips, choose to grasp it (add its value to your score, fill the gauge) or release it (no score, no gauge cost).' },
      { q: 'What happens when the gauge fills?', a: 'The round ends immediately, wherever you are — unless you grasp the very last card in the deck at that same moment, which clears the round for a bonus instead.' },
      { q: 'What is the difference between difficulties?', a: 'Easy deals 20 cards worth 1–5 and caps on the 6th grasp; Normal deals 30 cards worth 1–6 and caps on the 8th; Hard deals 42 cards worth 1–7 and caps on the 10th. Longer decks mean more decisions before you reach the end.' },
    ],
  },
  {
    slug: 'countcircle',
    game: 'countcircle',
    title: 'Play Countcircle Online — Free Josephus Survival Arcade Game',
    h1: 'Countcircle',
    metaDescription:
      'Play Countcircle free online — the deadly count is already heading for your seat. Swap places before the window closes and survive longer.',
    shortDescription: 'Swap seats before the deadly count reaches you.',
    howToPlay: [
      'You sit in a circle of seats. Every elimination cycle, a target seat is telegraphed with a pulsing ring.',
      'If the target is you, swap with the seat on either side before the countdown window closes, or you are eliminated.',
      'Clearing a round, down to the last survivor, instantly starts a bigger circle with no pause between rounds.',
      'The count keeps going forever — survive as many eliminations and rounds as you can for the highest score.',
    ],
    strategy: [
      "The countdown window shrinks as eliminations pile up, so react fast and don't wait for confirmation before swapping.",
      'Escaping a window where you were the actual target earns a clutch bonus — cutting it close pays off if you make it.',
      'Clearing a round adds three more seats immediately, so the circle only gets more dangerous the longer you survive.',
      'Watch the ring, not the number — the pulsing highlight tells you exactly which seat is about to be hit.',
    ],
    faq: [
      { q: 'How do you play Countcircle?', a: 'Watch for the pulsing ring marking the next target seat. If it lands on you, press left or right to swap with an adjacent seat before the window closes.' },
      { q: 'What happens when I get caught?', a: 'Getting caught on your own seat ends the run immediately — your final score reflects how many eliminations and rounds you survived.' },
      { q: 'Does the game ever end?', a: 'No — Countcircle is an endless survival run. Each cleared round adds more seats and the countdown windows get tighter.' },
    ],
  },
  {
    slug: 'offbeat',
    game: 'offbeat',
    title: 'Play Offbeat Online — Free Inverted Rhythm Survival Game',
    h1: 'Offbeat',
    metaDescription:
      'Play Offbeat free online — an inverted rhythm game where you tap the silent gap between beats, not the beat itself. Survive as the pulse speeds up.',
    shortDescription: 'Tap the silence between the beats, not the beats.',
    howToPlay: [
      'Tap the ring or press Space to start. A steady pulse then fires and speeds up every cycle — watch the ring fill between each pulse.',
      'Tap exactly halfway between two pulses, the silent gap — not on the pulse itself.',
      'Tapping on a pulse, too early, too late, or missing a pulse entirely costs one of your three lives.',
      'A close tap scores Good, a dead-centre tap scores Perfect and builds your combo. The run ends when you run out of lives.',
    ],
    strategy: [
      'Watch the lime marker on the ring — that is the exact offbeat target, not the pulse flash itself.',
      'The gap between pulses shrinks steadily, but from the sixth cycle on a beat can occasionally arrive early — keep watching the ring rather than tapping on autopilot.',
      'A big combo pays off — perfect taps in a row score increasingly more, so consistency beats the occasional lucky hit.',
      'When the pulse speeds up hardest, resist the urge to tap on reflex — aim for the shrinking midpoint, not the beat.',
    ],
    faq: [
      { q: 'How do you play Offbeat?', a: 'Watch the pulse ring and tap (or press Space/Enter) exactly halfway between two beats — the silent gap, not the beat itself.' },
      { q: 'Why does tapping on the beat lose a life?', a: 'Offbeat inverts standard rhythm-game rules — the beat itself is the danger zone. Only the midpoint between beats is safe to tap.' },
      { q: 'Does the game get harder over time?', a: 'Yes — the pulse accelerates every cycle, so the safe window between beats keeps shrinking the longer you survive.' },
    ],
  },
  {
    slug: 'hogline',
    game: 'hogline',
    title: 'Play Hogline Online — Free Curling Momentum Puzzle',
    h1: 'Hogline',
    metaDescription:
      'Play Hogline free online — a curling-inspired momentum puzzle. Throw stones with the right power and angle, bounce off obstacles, and own the house.',
    shortDescription: 'Throw stones, control the house, master the bounce.',
    howToPlay: [
      'Set your throw power and angle, then release — your stone slides and slows down under friction as it travels up the sheet.',
      'Stones bounce off each other realistically, so a well-placed throw can knock obstacle stones out of the house or into position.',
      'Your score is the house count — if your stone is closest to the button, each of your stones closer than the nearest obstacle stone scores 1–3 points by ring.',
      'Use all your shots, or bank early for a bonus on any you skip. Win by reaching the target with your house count alone — the bank bonus adds to your score but never counts toward it.',
    ],
    strategy: [
      'A stone deep in the house is safer than one on the edge — closer beats farther when counting control of the centre.',
      'Use a lighter throw to nudge an obstacle stone out of the way before committing to a hard shot at the button.',
      'Banking early trades potential points for a guaranteed bonus — only worth it once you are safely ahead.',
      'Angle matters as much as power: stones travel in straight lines, so use a side-wall bounce or a glancing hit off another stone to reach a spot a direct throw cannot.',
    ],
    faq: [
      { q: 'How do you play Hogline?', a: 'Set your power and angle (arrow keys, drag, or the on-screen controls) and release to throw. Your stone slides and slows under friction, bouncing off any stones in its path.' },
      { q: 'What is the “house”?', a: 'The house is the target circle at the top of the sheet. If your stone is closest to its centre, every one of your stones nearer than the closest obstacle stone scores by ring; if an obstacle stone is closest, you score nothing.' },
      { q: 'Can I play a fresh puzzle every day?', a: 'Yes — Daily mode gives everyone the same seeded layout each day, with a streak counter for playing on consecutive days. Practice mode gives you a fresh random layout anytime.' },
    ],
  },
  {
    slug: 'prismbox',
    game: 'prismbox',
    title: 'Play Prismbox Online — Free Light Beam Deduction Puzzle',
    h1: 'Prismbox',
    metaDescription:
      'Play Prismbox free online — fire beams of light from the edge of a hidden grid and deduce where the atoms are from how each beam exits. No download, no sign-up.',
    shortDescription: 'Fire light beams, deduce the hidden atoms.',
    howToPlay: [
      'Hidden atoms sit somewhere on the grid — you cannot see them directly.',
      'Fire a beam of light from any edge port and watch how it exits: a direct hit, a straight pass-through, a reflection back the way it came, or a bent refraction.',
      'Use the pattern of hits, refractions, and reflections across multiple beams to work out exactly where each atom is hiding.',
      'An atom counts as found when a beam hits it head-on — find every atom to win. Fewer beams used earns a bigger bonus.',
    ],
    strategy: [
      'A beam that passes straight through tells you an entire lane is clear — use that to rule out large parts of the grid fast.',
      'A reflection means the beam came back out of its own port — somewhere along its route it was flanked by atoms on both sides — but a reflection alone gives no coordinates.',
      'Refracted beams bend around atoms without hitting them — the atom sits next to the bend point, not on the beam path itself.',
      'Fire beams from ports on different sides early to build overlapping clues before committing to a guess.',
    ],
    faq: [
      { q: 'How do you play Prismbox?', a: 'Fire a beam of light from any edge port (click, tap, or arrow keys + Enter) and use how it exits — hit, pass-through, reflection, or refraction — to deduce where the hidden atoms are.' },
      { q: 'What is this game based on?', a: 'Prismbox follows the classic hidden-atom deduction format, reimagined with a light-beam theme and daily seeded puzzles.' },
      { q: 'What does a refracted beam mean?', a: 'A refraction means your beam bent around an atom without directly hitting it — the atom sits next to the bend point, not on the straight path.' },
    ],
  },
  {
    slug: 'gravwell',
    game: 'gravwell',
    title: 'Play Gravwell Online — Free Gravity Slingshot Puzzle',
    h1: 'Gravwell',
    metaDescription:
      'Play Gravwell free online — aim and launch a probe past orbiting planets so gravity bends its path into the target ring. One shot, pure physics.',
    shortDescription: 'One shot. Gravity bends the rest.',
    howToPlay: [
      'Drag the launch pad, use the angle/power steppers, or the arrow keys to aim your probe.',
      'Press Launch (or Space) to fire — after that, you only watch as the planets’ gravity curves the flight path.',
      'Reach the target ring to win. Crash into a planet, fly off the board, or time out and the shot is wasted.',
      'A close graze past a planet scores a bonus without ending the attempt — but drift too close and it is a crash.',
    ],
    strategy: [
      'Watch the dashed preview line while aiming — it shows exactly where gravity will carry the current angle and power.',
      'A heavier planet bends the path more sharply from farther away — use that curve instead of fighting it with raw power.',
      'Grazing a planet’s pull adds bonus points, so a trajectory that skims close (without crashing) beats a wide, safe miss.',
      'Fewer shots to reach the ring score a bigger par bonus — a good first-attempt read beats trial and error.',
    ],
    faq: [
      { q: 'How do you play Gravwell?', a: 'Drag the launch pad or use the angle/power steppers (or arrow keys) to aim, then press Launch. Gravity from nearby planets bends the flight path after that — you cannot steer mid-flight.' },
      { q: 'What happens if I crash into a planet?', a: 'The probe is destroyed and that shot is wasted. You get a limited number of shots per difficulty, so a crash costs one of them.' },
      { q: 'What is a "graze"?', a: 'Flying close to a planet without colliding scores a graze bonus, since it means you read the gravity well correctly without playing it too safe.' },
    ],
  },
  {
    slug: 'loopgrid',
    game: 'loopgrid',
    title: 'Play Loopgrid Online — Free Cyclic Grid Puzzle',
    h1: 'Loopgrid',
    metaDescription:
      'Play Loopgrid free online — cycle whole rows and columns of a wrapping color grid to align every row. No empty tile, no sliding — every move loops.',
    shortDescription: 'Cycle rows and columns — the far end always wraps around.',
    howToPlay: [
      'Every tile in the grid has a color. There is no empty slot — you never slide a single tile.',
      'Press a row or column arrow to cycle the whole row or column one step in that direction; the tile that falls off one end reappears on the other.',
      'Turn a full row into its own single color to complete it — the first completion of each row scores a bonus, even if later moves disturb it again.',
      'Win by having every row complete at the same time. There is no move limit: par is the number of scramble moves, and finishing at or under par earns the full efficiency bonus.',
    ],
    strategy: [
      'Think in whole loops, not single tiles — every cycle shifts an entire row or column at once, so plan a few moves ahead.',
      'Completing several rows with the same move scores a combo — the bonus grows with the square of the rows finished together.',
      'A row’s completion bonus is only paid once, but the win needs every row correct at the same time, so a finished row you disturb must be rebuilt.',
      'On harder difficulties the grid is bigger, so scan for the row or column closest to done before committing a move.',
    ],
    faq: [
      { q: 'How do you play Loopgrid?', a: 'Use the row and column arrow buttons around the grid to cycle a full row or column one step. The tile that leaves one end reappears on the opposite end.' },
      { q: 'Why can’t I just slide one tile?', a: 'Loopgrid has no empty slot — unlike a sliding puzzle, every move shifts an entire row or column as a loop, which changes the whole solving approach.' },
      { q: 'Can I play a fresh puzzle every day?', a: 'Yes — Daily mode gives everyone the same seeded grid each day, with a streak counter for playing on consecutive days. Practice mode gives you a fresh random grid at any difficulty.' },
    ],
  },
  {
    slug: 'bisect',
    game: 'bisect',
    title: 'Play Bisect Online — Free Midpoint Timing Game',
    h1: 'Bisect',
    metaDescription:
      'Play Bisect free online — tap the exact halfway point before the end signal arrives, with no clock or countdown. Instant timing game, no sign-up.',
    shortDescription: 'No clock, no countdown — tap the exact midpoint between two signals.',
    howToPlay: [
      'Press Space, tap, or click to arm a round — after a short random pause a start flash fires, and an interval of unknown length begins.',
      'There is no visible countdown or progress bar between the two flashes — only your internal sense of time.',
      'Tap again exactly halfway through that interval — before it ends. Your tap ends the round immediately; the end flash only appears if you have not tapped yet, and a tap after it is always a miss.',
      'You have three lives — a false start, a miss, or a badly-timed tap costs one. The run ends when you run out.',
    ],
    strategy: [
      'Between flashes the board shows no timer, no bar and no moving cue on purpose — the length of the gap is never revealed before you tap, so rather than trying to judge it, hold one steady, practised delay after the start flash.',
      'Because the end flash only comes after the midpoint, waiting for it never works — a steady, practised delay from the start flash scores better than reacting.',
      'A streak of good taps in a row builds a growing bonus, so consistency across rounds is worth more than one lucky perfect hit.',
      'Tapping too early is treated the same as tapping too late — aim to feel the gap shrink rather than guessing towards either end.',
    ],
    faq: [
      { q: 'How do you play Bisect?', a: 'Press Space, tap, or click to start a round. After the start flash, tap again at the moment you judge to be halfway through the interval — you have to predict the midpoint, because tapping after the end flash is too late. There is no visible timer.' },
      { q: 'Why is there no countdown or progress bar?', a: 'The blank screen is the entire point — Bisect tests your internal sense of elapsed time, not your ability to read a clock.' },
      { q: 'Does the game ever end?', a: 'There is no round limit — Bisect is an endless survival run. It ends only when you lose all three lives.' },
    ],
  },
  {
    slug: 'slotter',
    game: 'slotter',
    title: 'Play Slotter Online — Free Sorted-Row Insertion Game',
    h1: 'Slotter',
    metaDescription:
      'Play Slotter free online — a number card approaches the deadline every round. Click the exact gap in your sorted row before it arrives. No download.',
    shortDescription: 'Slot the card into the exact gap before it reaches the deadline.',
    howToPlay: [
      'A number card appears and slides steadily toward the deadline on a fixed schedule.',
      'Click the gap in your row where the card belongs — your row is always kept in ascending order, left to right.',
      'Placing it in the wrong gap breaks the row and ends the run immediately.',
      'Placing it correctly keeps the run going, but the next card comes in a little faster than the last.',
    ],
    strategy: [
      'Scan the row for the two neighbors the incoming number falls between — the correct gap is always the one place it fits without breaking the order.',
      'React early: as the pace ramps up, deciding while the card is still approaching beats waiting for it to get close.',
      'A run of correct placements in a row builds a streak bonus, so consistency under pressure pays off more than any single perfect placement.',
      'Keyboard players can move between gaps with the arrow keys and confirm with Enter — often faster than reaching for the right gap by mouse.',
    ],
    faq: [
      { q: 'How do you play Slotter?', a: 'Click (or use arrow keys + Enter) on the gap in your sorted row where the incoming number card belongs, before it reaches the deadline on the right.' },
      { q: 'What happens if I pick the wrong gap?', a: 'The row breaks immediately and the run ends — as it does if the card reaches the deadline. Your score is the points earned before that: each card pays more the longer your row and the faster you place it, multiplied by your streak.' },
      { q: 'Does the game get harder over time?', a: 'Yes — each correctly placed card slightly speeds up the pace of the next one, so the deadline window keeps shrinking.' },
    ],
  },
  {
    slug: 'carousel',
    game: 'carousel',
    title: 'Play Carousel Online — Free Rotating Ring Match Game',
    h1: 'Carousel',
    metaDescription:
      'Play Carousel free online — a ring of slots rotates every time you place a marble. Line up three of the same color along the ring before it fills.',
    shortDescription: 'Place a marble, the ring turns itself — line up three to clear them.',
    howToPlay: [
      'Choose a colored marble from your hand and place it in the loader slot.',
      'After every placement, the whole ring automatically rotates a fixed number of slots — you never control the rotation directly.',
      'Line up three marbles of the same color anywhere along the ring and they clear, scoring points and opening space.',
      'If the slot the loader stops at next is already filled, the run ends — even if other slots on the ring are still open.',
    ],
    strategy: [
      'Think one rotation ahead — since the ring always turns the same amount after your placement, you can predict exactly where today’s marble will land next turn.',
      'Difficulty changes the ring size and rotation step, so a plan that works on Easy will not directly transfer to Hard.',
      'Clearing early keeps the ring from filling up, which matters more than chasing a bigger match once space gets tight.',
      'Watch for near-complete color runs building up around the ring, not just next to the loader — the rotation will bring them to you.',
    ],
    faq: [
      { q: 'How do you play Carousel?', a: 'Pick a marble from your hand (click, tap, or number keys 1-3) and place it at the loader. The ring then rotates on its own by a fixed amount before your next turn.' },
      { q: 'Why did the ring move without me doing anything?', a: 'That is the core twist — every placement triggers an automatic rotation, so you are always planning around where the ring will be next, not just where it is now.' },
      { q: 'When does the run end?', a: 'As soon as the slot that rotates under the loader is already occupied — which can happen before the whole ring is full. Clear same-color runs of three or more to keep slots open where the loader will land.' },
    ],
  },
  {
    slug: 'gridlock',
    game: 'gridlock',
    title: 'Play Gridlock Online — Free Traffic Intersection Game',
    h1: 'Gridlock',
    metaDescription:
      'Play Gridlock free online — four lanes of traffic approach one intersection. Grant right-of-way one lane at a time to prevent crashes or timeouts.',
    shortDescription: 'One intersection, four lanes — grant right-of-way without a crash.',
    howToPlay: [
      'Cars approach a single shared intersection continuously from all four directions.',
      'Use the arrow keys (or WASD) to grant right-of-way to one lane at a time — only that lane may enter the intersection.',
      'If a car at the stop line of the lane you open tries to enter while another car is still crossing, the two crash and the run ends.',
      'Leaving a waiting car stuck too long at the stop line also ends the run — the wait timer shows as amber, then red.',
    ],
    strategy: [
      'Watch every lane at once, not just the active one — a car that turns red while you are focused elsewhere ends the run about two seconds later unless you switch to it.',
      'Switch lanes proactively before a car reaches a critical wait, rather than reacting only once it starts flashing red.',
      'Traffic spawns faster as your score climbs, so a rotation rhythm that works early will need to tighten up later.',
      'When two lanes are both getting urgent, prioritize whichever has waited longer — a fresh arrival can usually wait one more cycle.',
    ],
    faq: [
      { q: 'How do you play Gridlock?', a: 'Use the arrow keys or WASD to grant right-of-way to one lane (N/S/E/W) at a time. Only cars in the active lane may enter the intersection.' },
      { q: 'What ends a run?', a: 'Either a crash (a car at the stop line of the lane you opened tries to enter while another car is still crossing the intersection) or a timeout (a waiting car left too long at the stop line).' },
      { q: 'Does the game ever end on its own?', a: 'No — Gridlock is an endless survival run. Your score is how many vehicles you safely processed before a crash or timeout.' },
    ],
  },
  {
    slug: 'bearing',
    game: 'bearing',
    title: 'Play Bearing Online — Free Compass Deduction Treasure Hunt',
    h1: 'Bearing',
    metaDescription:
      'Play Bearing free online — a treasure is buried on the grid. Each dig shows only direction, never distance. Triangulate it before shovels run out.',
    shortDescription: 'Every dig gives a direction, never a distance — triangulate the treasure.',
    howToPlay: [
      'A treasure is hidden somewhere on the grid, but you cannot see it directly.',
      'Dig any cell (click, tap, or arrow keys + Enter) and you get a compass direction pointing toward the treasure — N, S, E, W, or a diagonal.',
      'A direction only tells you which way to go, never how far — each dig rules out a whole region of the grid, not just one cell.',
      'Keep digging closer using the directions you have gathered. Find the treasure before you run out of shovels to win.',
    ],
    strategy: [
      'Treat every dig as ruling out a whole half (or quarter) of the grid, not just missing on one cell — the dimmed region shows exactly what is left.',
      'A cardinal direction (N, S, E, or W) beats a diagonal: it pins the exact column or row while still narrowing the other axis.',
      'Dig near the center of your remaining region rather than the edges — a central dig splits the remaining area more evenly.',
      'Harder difficulties use a bigger grid with a tighter shovel budget, so plan each dig to cut the search area as much as possible.',
    ],
    faq: [
      { q: 'How do you play Bearing?', a: 'Dig a cell (click, tap, or arrow keys + Enter) and you get a compass direction toward the hidden treasure. Use each direction to narrow down where it could be, then dig again.' },
      { q: 'Why doesn’t the game tell me how far away the treasure is?', a: 'That is the whole puzzle — you only ever get a direction, never a distance, so you have to triangulate the exact cell using multiple digs.' },
      { q: 'Can I play a fresh puzzle every day?', a: 'Yes — Daily mode gives everyone the same seeded board each day, with a streak counter that grows only when you win on consecutive days (running out of shovels does not add to it). Practice mode gives you a fresh random board at any difficulty.' },
    ],
  },
  {
    slug: 'strata',
    game: 'strata',
    title: 'Play Strata Online — Free 3D Voxel Deduction Puzzle',
    h1: 'Strata',
    metaDescription:
      'Play Strata free online — a hidden 3D shape is buried in a cube grid. Slice cross-sections and reconstruct the exact shape from what you learn.',
    shortDescription: 'Slice a hidden 3D shape to see its cross-sections, then reconstruct it.',
    howToPlay: [
      'A 3D shape is hidden somewhere inside the cube grid — you cannot see it directly.',
      'Query a slice along any axis and layer to reveal that single layer as a flat grid of filled and empty cells.',
      'Use the cross-sections you have gathered to build your best guess of the full 3D shape, layer by layer.',
      'Submit your guess to check it against the hidden shape — an exact match wins, and giving up early still scores partial credit for how close you got.',
    ],
    strategy: [
      'Slice along different axes early — an X-axis slice and a Y-axis slice of the same layer reveal different information about the same region.',
      'A cross-section rules out every cell that is empty in it, not just confirms the cells that are filled — use the negative space too.',
      'You have a limited number of slices, so prioritize the layers most likely to disambiguate between the shapes you are still considering.',
      'Partial credit rewards a close guess, so if you run low on slices, submit your best reconstruction rather than guessing wildly.',
    ],
    faq: [
      { q: 'How do you play Strata?', a: 'Query slices along the X, Y, or Z axis to reveal flat cross-sections of the hidden 3D shape, then paint your guess onto the voxel grid layer by layer and submit it.' },
      { q: 'What happens if I run out of slices?', a: 'You can still submit your best guess or give up — either way you score partial credit based on how close your guess is to the actual hidden shape.' },
      { q: 'Can I play a fresh puzzle every day?', a: 'Yes — Daily mode gives everyone the same seeded shape each day, with a streak counter that grows when you solve the daily on consecutive days; giving up or running out of submissions does not add to it. Practice mode gives you a fresh random shape at any difficulty.' },
    ],
  },
  {
    slug: 'bankshot',
    game: 'bankshot',
    title: 'Play Bankshot Online — Free Cushion Physics Billiards Puzzle',
    h1: 'Bankshot',
    metaDescription:
      'Play Bankshot free online — aim and fire a ball off cushion walls into the target. Real bounce physics and rolling friction decide where it stops.',
    shortDescription: 'Bank the ball off the walls — physics decides where it stops.',
    howToPlay: [
      'Drag from the launch point (or use the angle/power steppers) to aim, then fire.',
      'The ball bounces off the board edges and any walls in its path, slowing down every tick under rolling friction.',
      'Watch where it comes to rest — landing inside the target circle wins the board.',
      'Not happy with a shot? Undo it (a limited number of times) and try a different angle or power.',
      'You have par + 3 shots per board — run out without sinking it and the board is lost.',
    ],
    strategy: [
      'Think in bounces, not straight lines — a wall in the way is often the fastest path to the target, not an obstacle to avoid.',
      'Higher power travels farther before friction kills its speed, but overshooting past the target is just as much a miss as falling short.',
      'Use your undos on early attempts to feel out how a wall’s angle redirects the ball, then commit once you have a read on it.',
      'Fewer shots to sink the target score a bigger bonus, so a confident, well-aimed guess beats poking around at random.',
    ],
    faq: [
      { q: 'How do you play Bankshot?', a: 'Drag from the launch point to set angle and power (or use the steppers / keyboard), then fire. The ball bounces off walls and slows under friction until it stops.' },
      { q: 'What happens if I miss?', a: 'Fire again, or undo a limited number of shots. Each board allows par + 3 shots; miss with the last one and the board is lost.' },
      { q: 'Can I play a fresh puzzle every day?', a: 'Yes — Daily mode gives everyone the same seeded board each day, with a streak counter for playing on consecutive days. Practice mode gives you a fresh random board at any difficulty.' },
    ],
  },
  {
    slug: 'morse-relay',
    game: 'morse-relay',
    title: 'Play Morse Relay Online — Free Morse Code Typing Game',
    h1: 'Morse Relay',
    metaDescription:
      'Play Morse Relay free online — key a target word in real Morse code by holding for dots and dashes and resting for the right gaps. No download.',
    shortDescription: 'Hold to key dots and dashes, release for gaps — send the word in Morse code.',
    howToPlay: [
      'A target word appears — key it out in Morse code using a single telegraph key.',
      'Hold briefly for a dot, hold longer for a dash, then release. The first press of each word sets the speed the rest of that word is judged against.',
      'Rest between symbols, letters, and words for the right length gap — a wrong gap after a letter breaks your combo and costs the clean-word bonus.',
      'You have five lives. A wrong symbol, or pausing long enough to end a letter before it is finished, costs one. Clear words to advance and keep your run going.',
    ],
    strategy: [
      'Your first press sets the pace for the whole word, so commit to a comfortable, repeatable rhythm from the very first symbol.',
      'Dashes and letter gaps both take roughly three times as long as a dot or a gap between symbols, while a word gap must run past five units — count in multiples of your own unit, not the clock.',
      'A clean run of correct symbols builds a combo multiplier, so consistency is worth more than rushing through individual letters.',
      'Harder levels tighten the timing tolerance, so as your run goes on, aim for your cleanest, most deliberate taps yet.',
    ],
    faq: [
      { q: 'How do you play Morse Relay?', a: 'Hold the telegraph key (on-screen or Spacebar) for a dot or a dash and release, resting between presses for the right gap length. The game calibrates to your own tapping speed from the first press of each word.' },
      { q: 'What happens if I mistime a press?', a: 'A press read as the wrong symbol, or a pause that cuts a letter short, costs one of your five lives. A wrong-length gap after a finished letter costs no life, but it breaks your combo and forfeits the clean-word bonus. Lose all five lives and the run ends.' },
      { q: 'Does the game ever end on its own?', a: 'No — Morse Relay is an endless survival run. You score points for cleanly keyed letters (boosted by your combo multiplier) and for each word you finish, with a bonus for mistake-free words.' },
    ],
  },
  {
    slug: 'lagline',
    game: 'lagline',
    title: 'Play Lagline Online — Delayed-Input Lane Dodging Game',
    h1: 'Lagline',
    metaDescription:
      'Play Lagline free online: every move you make lands 3 beats late. Read the lanes ahead, queue dodges and jumps early, and survive as the tempo climbs.',
    shortDescription: 'Every move lands 3 beats late — dodge walls and jump hurdles by planning ahead.',
    howToPlay: [
      'Five soil lanes of mossy stone walls and low log hurdles scroll toward you one row per beat. Press an arrow key, swipe, or tap an on-screen button to start.',
      'Every command (left, right, jump, or stay) joins a queue and runs 3 beats later, landing on the yellow row. The queue strip shows the moves you have committed, and ghost rings show where they will take you; a red ✕ marks a crash.',
      'Stone walls always end the run, so move out of their lane. Log hurdles must be jumped: a jump keeps you in the same lane. If you press nothing during a beat, you stay where you are; if you press more than once, only the last press counts.',
      'Your score is the number of beats you survive. Every 32 beats a new stage speeds the tempo up from 96 BPM toward 160, and reaching 160 beats counts as staying in sync.',
    ],
    strategy: [
      'Look at the yellow landing row as many beats ahead as the Lag badge shows, not the row you are standing on. That is the row your next press will actually land on.',
      'Trust the ghost rings. If one shows a red ✕, queue a correction right away; any later press can only change beats further down the line.',
      'Stay near the middle lanes when you can. From lane 3 you can reach either side, while an edge lane cuts your escape routes in half.',
      'From stage 5 the second half of each stage stretches the lag to 4. The beat it grows forces a stay, and the beat it shrinks back shows SYNC and ignores your input, so plan around both.',
    ],
    faq: [
      { q: 'How do you play Lagline?', a: 'Steer a runner across five lanes with the arrow keys or WASD (Space also jumps), by swiping, or with the on-screen buttons. Every command is queued and runs 3 beats after you give it, so you dodge walls and jump hurdles by reading the field ahead.' },
      { q: 'Why did my move happen late?', a: 'That is the core rule. Moves always run on a delay of 3 beats, or 4 during the purple "Lag 4" stretches from stage 5 on. On the beat the lag shrinks back to 3, the queue slot shows SYNC and that beat\'s input is ignored.' },
      { q: 'Is every run winnable?', a: 'The first 8 rows are always empty, and each new row is generated so that at least one lane stays reachable under the movement rules. A careful planner always has a way through. Pressing P or Esc pauses the run, and switching tabs pauses it automatically.' },
    ],
  },
  {
    slug: 'recoil',
    game: 'recoil',
    title: 'Play Recoil Online — Zero-Gravity Shooting Puzzle Game',
    h1: 'Recoil',
    metaDescription:
      'Play Recoil free online: every shot pushes your ship the opposite way. Bounce off walls, collect all five stars and save rounds in a frictionless arena.',
    shortDescription: 'Shooting is your only thruster — kick yourself through a frictionless box to grab all five stars.',
    howToPlay: [
      'Aim the ship’s gun by pointing with the mouse, touching and dragging on the arena, or with the keys: ←/→ turn 22.5° (hold Shift for 90°), ↑/↓ point straight up or down.',
      'Fire by releasing the click or tap, or with Space / Enter. Each shot pushes the ship one unit of speed in the opposite direction to your aim, up to a top speed — shooting is the only way to move.',
      'There is no friction: you keep drifting until another shot changes your velocity. The outer walls and the purple bars bounce you back with no speed lost. Fly through all five stars to win.',
      'Rounds are limited — 14 on Easy, 12 on Normal, 10 on Hard. With the magazine empty you get 8 seconds of drift to reach the remaining stars, and the run ends at once if your last shot leaves you motionless.',
    ],
    strategy: [
      'Trust the dotted ghost line: it traces the next 45 ticks (about three-quarters of a second) of flight for the direction you are aiming, bounces included.',
      'To brake, fire in the direction you are already moving — even at top speed one shot slows you by about a unit (a full unit when your aim lines up with your motion). A shot followed by one in exactly the opposite direction cancels out completely, unless the first only pushed against the speed limit. A slow ship is far easier to steer than a fast one.',
      'Let the walls do the turning. A bounce costs nothing, and any star you collect after a bounce since your last shot is a bank shot worth an extra 50 points.',
      'Spend rounds sparingly: every unused round pays 150 on a win, more than a star, while the time bonus (up to 600) drops 10 points per second. Try to finish at or under the par shown above the arena.',
    ],
    faq: [
      { q: 'How is Recoil scored?', a: 'Each star is worth 100, plus 50 more if it was a bank shot. Collecting all five adds a 500 win bonus, 150 for every unused round, and a time bonus of up to 600 that shrinks by 10 points per second after your first shot. A failed run keeps its star and bank points.' },
      { q: 'Why did my run end while I was still moving?', a: 'Once you are out of rounds you only have 8 seconds of drift to collect the remaining stars. If you finish a shot with zero velocity and no rounds left, the run ends immediately as "Dead in space".' },
      { q: 'Is there a daily board or a way to challenge friends?', a: 'Daily mode gives everyone the same Normal board each UTC day, with a streak for daily wins; Practice deals a fresh board at Easy, Normal or Hard. After any run that scored points you can send a challenge link — it carries the board and difficulty, so your friend flies the exact same walls and stars against your score. Challenge runs do not count toward your best or your streak.' },
    ],
  },
  {
    slug: 'hunch',
    game: 'hunch',
    title: 'Play Hunch Online — Crack the Hidden Card Rule',
    h1: 'Hunch',
    metaDescription:
      'Test cards against a secret rule, read what gets accepted, then call five verdicts in a row to crack it. Three rules per run and a new daily set every day.',
    shortDescription: 'Test cards, spot the hidden rule, then call five verdicts in a row to crack it.',
    howToPlay: [
      'A hidden rule decides which cards are accepted. Tap a card in your eight-card hand, then tap it again (or press Test card) to try it. Accepted cards join the main line, and rejected ones hang under the last card on the line.',
      'Each run has three stages. Stage 1 rules judge the card alone. Stage 2 rules compare it with the last accepted card on the line. Stage 3 rules combine two clues. The START card is just a random opener.',
      'When you think you know the rule, press Predict. A probe card appears, and you call Accept or Reject. Five correct calls in a row crack the rule and move you to the next stage. You can go back to testing at any time, but that resets your streak.',
      'A wrong call costs one of three lives and sends you back to testing. You get 40 tests per stage. Crack all three rules to win. Lose your last life and the run ends with the rule revealed.',
    ],
    strategy: [
      'Pick tests that split your guesses. If you suspect "red", play a red card and a black card of the same rank, not two more hearts.',
      'From stage 2 on, judge every card against the last accepted card, not the last one you played. Rejected cards never become the reference.',
      'Probes are a deliberate mix of cards the rule accepts and rejects, so answering the same way every time will not work. Only predict when you can explain every card on the line.',
      'Each stage pays 20 extra points for every test you save under 20, so after a few tests a confident prediction beats more probing. Unused lives pay a bonus when you finish the run.',
    ],
    faq: [
      { q: 'How is Hunch scored?', a: 'Each correct prediction is worth 10 points. Cracking a stage adds a base bonus of 300, 500 or 800 points, plus 20 for every test you used under 20. Winning all three stages adds 150 points per life you have left.' },
      { q: 'What kinds of rules are there?', a: 'There are 36 rules, 12 per stage. Stage 1 rules look at one card: its color, suit or rank. Stage 2 rules compare a card with the last accepted card. Stage 3 rules combine two such clues with "and" or "or".' },
      { q: 'What is the difference between Daily and Practice?', a: 'Daily gives everyone the same three rules and deck for the UTC day, keeps a streak and has a shareable result. Practice deals a new rule set every time. Any run that scores can also become a challenge link that replays your exact rules and deck for a friend.' },
    ],
  },
  {
    slug: 'fizzbeat',
    game: 'fizzbeat',
    title: 'Play FizzBeat Online — FizzBuzz Rhythm Reflex Game',
    h1: 'FizzBeat',
    metaDescription:
      'Play FizzBeat free online: FizzBuzz on a metronome. Hit LEFT on one multiple, RIGHT on another, both on both, stay silent on the rest as the tempo climbs.',
    shortDescription: 'FizzBuzz on a metronome — hit LEFT, RIGHT, both, or nothing on every beat.',
    howToPlay: [
      'Press Start or Space. A metronome clicks four times to count you in, then a new number lands on every beat. The LEFT and RIGHT pads below the number show the current divisors, while the bar above tracks your lives, counting step, phase and BPM.',
      'If the number is a multiple of the LEFT divisor, hit LEFT (← , F or D, or tap the left pad). If it is a multiple of the RIGHT divisor, hit RIGHT (→ , J or K, or the right pad). If it is a multiple of both, hit both on the same beat.',
      'If the number is a multiple of neither, press nothing. Pressing a side the number does not want, or not finishing the right answer before the beat window closes, costs one of your 3 lives.',
      'Every 30 beats a new phase starts with a different divisor pair and a faster tempo, from about 91 BPM up to 188. From phase 3 the count can step by 2, 3 or 7, and from phase 5 it can count down. The run ends when your lives run out.',
    ],
    strategy: [
      'Use the small preview to the right of the big number. It shows the next value as soon as the current beat arrives, so you can work out the answer one beat early.',
      'Treat silence as an answer. Most numbers are rests, and each correct rest scores and builds your streak just like a hit, so do not tap out of nervousness.',
      'Protect your streak. Every 10 clean beats raise the multiplier by one, up to ×8 at a streak of 70, while a single mistake resets it to ×1.',
      'Play each phase clean when you can. Clearing phase N is worth 100 × N points, and that bonus doubles if you lost no lives during the phase.',
    ],
    faq: [
      { q: 'What happens if I press both pads on every beat?', a: 'You lose lives fast. A press on a side the number does not want is judged wrong straight away, and on a plain number any press is wrong. Mashing only works on numbers that are multiples of both divisors.' },
      { q: 'How exact does my timing need to be?', a: 'Each beat has a window of up to 120 ms on either side at the start, narrowing to 90 ms at the top tempo. For a both-sides number, press both pads anywhere inside that window; they do not need to be simultaneous.' },
      { q: 'Does a challenge link replay the same numbers?', a: 'Yes. A challenge link carries the run\'s seed, so you get the same divisor pairs, steps, directions and tempo as your friend. Challenge runs do not change your personal best. Press P or Esc to pause (switching tabs pauses automatically). If you pause while a number\'s beat window is already open, that number is judged as you left it; a number whose window had not opened yet costs nothing. Either way a fresh count-in plays before play continues.' },
    ],
  },
  {
    slug: 'siteswap',
    game: 'siteswap',
    title: 'Play Siteswap Online — One-Hand Juggling Rhythm Game',
    h1: 'Siteswap',
    metaDescription:
      'Play Siteswap free online: toss each ball 1 to 5 beats high so no two land on the same beat. Dodge birds, catch new balls and survive the rising tempo.',
    shortDescription: 'Juggle by numbers — toss each ball 1 to 5 beats high so no two ever land together.',
    howToPlay: [
      'When a ball lands in your hand, press 1–5 on the keyboard or tap one of the five buttons under the board to throw it. A throw of h lands exactly h beats later. Your first throw starts the run.',
      'The row of circles under the hand is the future, one column per beat. Cyan circles are balls already coming down, red birds block a beat, and a magenta +1 ball drops into your hand on its beat.',
      'The run ends if a throw lands on a beat that already holds a ball, a bird or the incoming ball, or if a beat ends while you are still holding a ball. A press that comes just before an empty-handed beat ends is saved for the next beat.',
      'Every beat you survive adds one point per ball in play. You start with two balls, a new one joins every 16 to 20 beats up to four, and the tempo rises from 66 BPM by 6 every 16 beats up to 150.',
    ],
    strategy: [
      'Read only columns 1 to 5. Those are the only beats your throw can reach, and the faded columns beyond them tell you what is coming next.',
      'Keep a steady rhythm when you can. With two balls, throwing 2 every time works; with three, throwing 3 every time works. Then change height only to step around a bird or an incoming ball.',
      'Leave a high throw available. A 4 or 5 jumps over a crowded stretch, but it also fills a far beat that later throws will have to avoid.',
      'When the magenta ball appears, keep its beat empty and plan for one more ball. The next throws need to spread out across the whole window.',
    ],
    faq: [
      { q: 'What do the numbers in siteswap mean?', a: 'In juggling notation, each number is how many beats a throw stays in the air. The game shows the heights you threw as your own siteswap pattern, so a run of 3 3 3 is the classic three-ball cascade done with one hand.' },
      { q: 'Why did throwing a 1 end my first run?', a: 'At the start a second ball is already coming down on the very next beat, so a throw of 1 would land on top of it. Look at the bottom row before your first throw and pick a free column, such as 2.' },
      { q: 'Is every run survivable?', a: 'Yes. Birds never appear in the first 8 beats and are always at least 5 beats apart, and new balls arrive at least 16 beats apart, so at least one of the five reachable beats is always free while you are holding a ball. Pausing with P or Esc hides the board, and switching tabs pauses automatically.' },
    ],
  },
  {
    slug: 'shadowfit',
    game: 'shadowfit',
    title: 'Play Shadowfit Online — 3D Block Shadow Puzzle Game',
    h1: 'Shadowfit',
    metaDescription:
      'Play Shadowfit free online: roll a 3D block on X, Y and Z until its shadow fills the hole in the oncoming wall. Slam early, match par, and build a streak.',
    shortDescription: 'Roll a 3D block until its shadow fits the hole in the oncoming wall.',
    howToPlay: [
      'A wall with a hole in its 3×3 grid slides toward you while you hold a small block of 3 to 6 cubes. Press Start, Enter, or Space to begin.',
      'Roll the block 90° at a time: ↓/S and ↑/W turn it around X, →/D and ←/A around Y, Q and E around Z. On touch, swipe the block or tap the six pad buttons. The block never slides sideways, and the amber-dot cube always stays in the center cell.',
      'The wall shows your shadow live: lime cells fit, dashed cells are hole still to fill, and red cells would crash into solid wall. The shadow must match the hole exactly. When FITS appears, press Space or Slam to send it through early, or let the wall arrive on its own.',
      'A pass scores (100 + 5 per tick left on the approach bar + 50 for a Perfect) times your streak multiplier: ×2 from 3 passes in a row, ×3 from 6, and ×4 from 9. A crash costs one of 3 lives and resets the streak.',
    ],
    strategy: [
      'Look at the red cells first. A red cell in the top or bottom row usually needs an X roll, a red cell in the left or right column usually needs a Y roll, and Q/E spins the whole shadow in place.',
      'Count your turns against the Par number. Par is the fewest rotations that solve the wall, and matching it exactly adds 50 points before the multiplier, so think before you start rolling.',
      'Slam the moment FITS appears. Every tick still on the approach bar is worth 5 points before the multiplier, and the bar turns red with only one second left.',
      'Protect the streak over single big gains. From the third pass in a row every gain is doubled, so one panicked slam with a red cell showing can cost more than slow play.',
    ],
    faq: [
      { q: 'How does Shadowfit get harder?', a: 'Walls 1 to 3 use 3-cube blocks, walls 4 to 8 use 4, walls 9 to 16 use 5, and every wall after that uses 6. The approach starts at 7 seconds and loses 0.2 seconds per wall down to 1.8 seconds, and the minimum par rises from 1 rotation to 2 on wall 3 and to 3 on wall 11.' },
      { q: 'Why did my block crash when the shape looked right?', a: 'Position counts, not just shape. The block only rotates around its center cube and can never move sideways, so the shadow has to land on the exact cells of the hole. If any cell is red or any dashed cell is still empty, the block crashes.' },
      { q: 'What is a Perfect fit?', a: 'A Perfect means you solved the wall in exactly the Par number of rotations, the fewest possible from the starting orientation. It adds 50 points before the streak multiplier. Using more turns still passes, just without the bonus.' },
    ],
  },
  {
    slug: 'slosh',
    game: 'slosh',
    title: 'Play Slosh Online — Carry a Glass of Water Without Spilling',
    h1: 'Slosh',
    metaDescription:
      'Play Slosh free online: roll a cart with a sloshing glass of water along a hilly rail. Brake against the swing, stop in each zone and keep the water in.',
    shortDescription: 'Roll a cart with a full glass along a hilly rail: brake against the slosh and stop dead in each zone.',
    howToPlay: [
      'Hold GAS (→, ↑, D, W or the on-screen button) to roll the cart forward, and hold BRAKE (←, ↓, A, S, Space or the button) to slow down. Let go of both and the cart coasts. If you hold both, BRAKE wins.',
      'Speeding up throws the water toward the back of the glass, and braking throws it toward the front. The gauge under the scene shows the swing. Water that goes over the rim is lost for good, and if the glass runs dry the run ends.',
      'Each run has 3 or 4 stations. Come to a full stop within 1 m of a station line to dock. You get up to 500 points for accuracy, plus 400 more if the glass is calm (Calm lamp lit) at the moment you stop. REFILL stations top the glass back up by 15%. If you roll past a station, it scores nothing and you head for the next one.',
      'The last station is END. Stop there before the time bar runs out to win: you add water kept × 40, half of your remaining ticks, and +1000 if every stop was glass-calm. Rolling past its bumper or running out of time ends the run with only your stop points.',
    ],
    strategy: [
      'Feather the throttle instead of flooring it. Gas is only half as strong as the brake, but a long full-gas push still builds a swing that a hard stop will tip over the rim.',
      'Read the gauge arrow. Brake while the water is swinging back toward the rear and the two motions cancel. Brake while it is already surging forward and it slops over.',
      'Hills keep pushing the cart even when you coast: climbs slow you and descents speed you up. Each station sits on a flat stretch from 3 m before it to 2 m after it, so get your speed set before the flat starts.',
      'Stop a little short and creep in rather than overshoot. A missed stop costs you its points, but rolling past the END bumper turns a finished delivery into a loss.',
    ],
    faq: [
      { q: 'What counts as a glass-calm stop?', a: 'The water has to be nearly level and nearly still at the moment the cart stops inside the zone. The Calm lamp beside the gauge lights when that is true. A calm stop adds 400 points, and making every stop calm, END included, earns a 1000-point Perfect bonus.' },
      { q: 'Why does braking spill more than accelerating?', a: 'The brake is twice as strong as the gas, so it changes your speed faster and shoves the water forward harder. A sudden stop from top speed is the most common way to lose water. Ease off early and let a short brake tap absorb the last of the swing.' },
      { q: 'Is the same rail the same every time?', a: 'Each run is generated from a seed that fixes the number of stations, their types, leg lengths, hills and the time limit. A new game rolls a new seed. A challenge link replays the sender\'s exact rail, but challenge runs never count toward your best score.' },
    ],
  },
  {
    slug: 'polarity',
    game: 'polarity',
    title: 'Play Polarity Online — One-Button Magnet Pinball Game',
    h1: 'Polarity',
    metaDescription:
      'Play Polarity free online: one tap flips every magnet between pull and push. Bend a rolling steel ball through gates, dodge spikes and outrun the camera.',
    shortDescription: 'One tap flips every magnet between pull and push. Bend the ball through gates and away from spikes.',
    howToPlay: [
      'A steel ball rolls down an endless board studded with fixed magnets. Tap the board, press Space, Arrow Up/Down, F, J or K, or hit the FLIP button to start.',
      'Every flip switches all magnets at once between PULL and PUSH; the chip above the board shows the current mode. Cyan (+) magnets follow that mode, magenta (−) magnets do the opposite, and a dotted line previews where a flip would send the ball.',
      'Cross a gate between its two amber posts to score 10 points times your combo, up to ×8. Rolling past a gate outside the posts resets the combo to zero but keeps your score.',
      'Touching a red spike ends the run, and so does falling behind the camera, which scrolls down faster the deeper you go. P or Esc pauses, and switching tabs pauses automatically.',
    ],
    strategy: [
      'Watch the dotted preview line before every flip. It traces the next 20 ticks under the opposite polarity, so you can see whether a flip curves you toward the gate or into a spike.',
      'Flips have a short cooldown: after one, the next can land no sooner than 10 ticks (about a sixth of a second) later. A tap during the cooldown is held and fires the moment it ends, so tap once rather than mashing.',
      'Protect the combo. Five gates in a row are worth 150 points, and from the eighth straight gate every one pays 80, so swinging wide to thread a gate is usually worth more than playing safe.',
      'Keep some speed. The scroll starts slow and roughly doubles deeper down, so a ball parked against a pulling magnet will soon be pushed off the top of the screen. Flip to PUSH to break free.',
    ],
    faq: [
      { q: 'Why do some magnets push when I set PULL?', a: 'Those are magenta (−) magnets. They always do the opposite of the cyan (+) ones, so one flip can pull you toward one magnet and push you from another. They start appearing a few sections in, and later you also meet strong magnets with a double ring.' },
      { q: 'How is the score calculated?', a: 'Each gate you pass is worth 10 points times your current combo, capped at ×8. Missing a gate resets the combo but never takes away points. The distance in metres is shown for interest only and does not add to the score.' },
      { q: 'Is every run the same?', a: 'No. Each new run uses a new seed that sets the whole board. A challenge link replays the sender\'s exact seed, so both of you face the same magnets, spikes and gates. Challenge runs don\'t count toward your personal best.' },
    ],
  },
  {
    slug: 'acorn-hop',
    game: 'acorn-hop',
    title: 'Play Acorn Hop Online — One-Tap Space Squirrel Climber',
    h1: 'Acorn Hop',
    metaDescription:
      'Play Acorn Hop free online: tap left or right to fire acorns downward and rocket a space squirrel skyward past brambles and storm clouds.',
    shortDescription: 'Tap left or right: Tori fires an acorn down and the recoil rockets it up. How high can you climb?',
    howToPlay: [
      'Tap or click the left or right half of the sky (or press ← / → or A / D). Tori fires an acorn down and away, and the recoil kicks Tori up and toward the side you tapped. Pressing Space repeats your last side.',
      'Gravity never stops pulling, and every shot spends one acorn from the pouch at the top of the screen. You start with eight and can hold ten. Fall off the bottom of the screen and the run is over.',
      'Pick up floating acorns to refill four at a time, and land on a mossy rest island (one appears roughly every 630 pixels of climbing) to top the pouch back up to eight.',
      'Collect gold stars for bonus points, and steer clear of the round bramble balls and the grumpy storm clouds that drift side to side. Touching either ends the run on the spot.',
    ],
    strategy: [
      'Tap once and wait. A single hop lifts Tori about 76 pixels and also drifts it toward the side you tapped, roughly 54 pixels by the top of the hop from a standstill, and whenever Tori stands on an island the dotted preview shows exactly where the next tap on the side you last used would take you, so use it before you commit.',
      'Treat acorns as fuel, not points. An acorn buys you up to four more hops, since the pouch tops out at ten, so a small detour for one is almost always worth it, especially when the pouch is down to two.',
      'Let the walls help. Bouncing off the side of the sky costs no acorns and turns your sideways speed around, which is the cheapest way to line up with a star or slip past a bramble.',
      'Plan the next rest island. They come about every seven stretches of sky, so when the pouch is half empty, stop wandering after stars and aim straight for the next green island.',
    ],
    faq: [
      { q: 'How is Acorn Hop scored?', a: 'Your score is the height you reach in metres (one metre per ten pixels above the starting island) plus 15 points for each gold star. Only your highest point counts, so falling after a good climb does not lower it.' },
      { q: 'What is the difference between Daily and Practice?', a: 'Daily gives everyone the same sky each UTC day, so scores are comparable with friends. Practice deals a new random sky every run. Your best score is shared between the two.' },
      { q: 'Why can I not tap more often?', a: 'Taps are limited to about eight per second so a frantic tap cannot burn the whole pouch in one go. When the pouch is empty, tapping does nothing until you catch an acorn or land on a rest island.' },
    ],
  },
  {
    slug: 'plop-landing',
    game: 'plop-landing',
    title: 'Plop Landing — One-Tap Sky Island Arcade Game Free',
    h1: 'Plop Landing',
    metaDescription:
      'Play Plop Landing free online: hold to charge Mallang the jelly, release to leap across cloud islands, read the wind, and land on the flower.',
    shortDescription: 'Hold to charge, release to boing. Read the wind, land on the flower, and hop on before the island sinks.',
    howToPlay: [
      'Press and hold anywhere on the board (or hold Space). Mallang squashes down and a ring around Mallang fills up and drains again, over and over. Release and Mallang springs to the right along a dotted arc.',
      'The gauge is distance: half full lands about half as far. Aim for the golden flower in the middle of the next island. A landing close to the flower is a Perfect, anywhere else on the grass is Good, and landing in the gap drops you into the clouds.',
      'To cancel a charge, drag your finger up about 48 pixels before letting go. The ring turns grey and nothing happens. Releasing with a nearly empty gauge does not jump either.',
      'From the fifth island the wind blows and islands start to sink. The dotted arc bends with the wind, the flag on the next island shows its direction, and a ring around your island drains until you start charging.',
    ],
    strategy: [
      'Trust the dotted arc. It shows the first part of the real flight including the wind, so lining up where it is heading is more reliable than guessing from the gauge alone.',
      'Start pressing early. The sinking timer only runs while you are not holding, so press as soon as you land and read the arc while you charge instead of thinking first.',
      'Chase Perfects for time, not just points. A Perfect landing gives the island an extra half second before it sinks, and a streak of Perfects raises the score multiplier up to three times.',
      'Learn from the splash. When a jump fails, the game marks where you landed and how far off you were as a percentage of the gauge, so you know whether to release earlier or later next time.',
    ],
    faq: [
      { q: 'How is Plop Landing scored?', a: 'Each Good landing is worth 1 point and each Perfect is worth 2, multiplied by a streak bonus that starts at ×1 and climbs by 0.25 for every Perfect in a row, up to ×3. A Good landing lowers the streak by one step instead of wiping it. Clearing the middle island in one jump and landing on a star island, marked by a floating star, adds 4 bonus points on top of the points for the landing.' },
      { q: 'What is the difference between Daily and Practice?', a: 'Daily gives everyone the same chain of islands, winds and sky colours each UTC day, so scores are comparable with friends. Practice deals a new random course every run. Your first run on a new device is always Practice, and your best score is shared between the two.' },
      { q: 'Why did my island sink?', a: 'From the fifth island on, an island starts sinking if you have not begun charging within a few seconds of landing. The timer pauses the moment you press, and the time limit shrinks slowly as you go further, so start charging earlier rather than rushing the release.' },
    ],
  },
  {
    slug: 'slime-slide',
    game: 'slime-slide',
    title: 'Play Slime Slide Online — Draw One Line to the Flower',
    h1: 'Slime Slide',
    metaDescription:
      'Play Slime Slide free online: draw one line so Mallang slides to the golden flower past stars and poison blooms. Six daily stages with three tries each.',
    shortDescription: 'Draw one line, watch Mallang slide to the flower. Grab the stars, dodge the poison flowers, save ink.',
    howToPlay: [
      'Draw a slide for Mallang to drop onto: start your line just under or behind the jelly and lead it down to the flower. When you lift your finger, Mallang drops straight down after a very short pause, lands on your line and slides along it. If you start right under Mallang, the game adds a tiny backstop behind it so the jelly lands instead of rolling off the top of your line.',
      'You have a limited amount of ink. A thin bar along the top edge of the board drains as you draw, and the Ink % readout shows exactly how much is left. A longer line uses more ink, and the ink you have left at the end is worth bonus points. You cannot draw inside the dotted circle around Mallang.',
      'Slide through the stars for 100 points each. Touching a purple poison flower, falling off the board or getting stuck ends the try, and the board shows where it went wrong.',
      'To scroll the page, swipe on the strips along the top, bottom and sides of the board. Each stage opens with a one-line tip about its new idea. Fail once and the board marks where Mallang stopped and rings a good place to start; fail twice in a row and a dotted path appears.',
    ],
    strategy: [
      'Think about where Mallang will be going, not where it starts. A gentle slope builds speed gradually, while a steep line sends Mallang flying past the flower.',
      'Use walls as brakes. Mallang slows down when it bumps into a wall, so a line that ends against a wall is often safer than one that ends in mid-air.',
      'Chase the stars with curves, not detours. Bending your line slightly through a star costs very little ink, and the ink bonus still adds up.',
      'Draw smoothly. Shaky lines make bumps that Mallang feels, so one steady stroke usually beats a nervous zigzag.',
    ],
    faq: [
      { q: 'How is Slime Slide scored?', a: 'Each star is worth 100 points, plus up to 100 bonus points for the ink you did not use. A try that does not reach the flower scores zero.' },
      { q: 'What is the difference between Daily and Practice?', a: 'Daily is six stages played in order, with three tries on each; clearing a stage (or using up its tries) opens the next one, and your day total, the sum of your best score on each stage, goes to the leaderboard. The daily resets at your local midnight. Practice deals you a random stage from the ones today’s Daily has opened so far, and tapping Practice again rolls a new random pick, without affecting your score.' },
      { q: 'How do I beat stage 6, Jelly Hollow?', a: 'In Jelly Hollow your ink turns to jelly, so Mallang bounces off your line instead of sliding along it, and you only get enough ink for a short pad. A slide all the way to the flower is impossible here; draw a short, nearly flat pad below Mallang over the hollow and let the fall bounce Mallang up onto the high ledge.' },
      { q: 'How do hints work?', a: 'Fail once and the board marks where Mallang fell and rings a good place to start your line; fail twice and a dotted path appears, but a hinted clear scores at most two stars. A clear that used the dotted path is marked in your shared result so friends know.' },
    ],
  },
  {
    slug: 'fence-garden',
    game: 'fence-garden',
    title: 'Fence Garden — Hop-and-Fence Garden Puzzle, 12 Gardens Free',
    h1: 'Fence Garden',
    metaDescription:
      'Play Fence Garden free online: a 5×5 turn-based puzzle where Mallang hops and builds one fence per turn to protect flowers across 12 gardens.',
    shortDescription: 'Hop, then fence beside you. Keep the flowers in and the burrs out in as few turns as you can.',
    howToPlay: [
      'Every turn starts with a hop. The blue tiles are where Mallang can go, up to two tiles away. Fences and burr bushes block the way, and tapping Mallang itself means staying where you are.',
      'Then build. Press anywhere on the board and drag toward the side you want — up, right, down or left — and let go to put a fence on that side of Mallang’s tile. Slide back to where you pressed to cancel. You can also press the small dot on a side.',
      'A garden is fenced when the patch Mallang is in holds every flower and no burr. The dots under the title count your turns: each garden can be done in its fewest number of turns, with two spare turns after that.',
      'Undo takes back one step at a time and Restart starts the garden over. If you run out of turns, the board shows the red path a burr still uses to reach Mallang and the red dashed side that would have closed it.',
      'Solve a garden to open the next one. Your progress and your best turn count for each garden stay in this browser, and the garden list lets you replay any garden you have opened.',
      'Press Today, next to the garden bars, for the Daily garden: one new garden every day at midnight UTC, the same board for everyone, with two or three flowers set far apart. Solving it on consecutive days builds a day streak, and you can replay it to match the fewest turns.',
    ],
    strategy: [
      'Plan the last fence first. Find the gap that finally separates the flowers from the burrs, then work out which tile Mallang must stand on to build it and whether that tile will still be reachable.',
      'Your own fences block your hops. Building the nearest obvious fence first is the most common way to wall Mallang out of the tile it needs next, so try building the far side before the near one.',
      'Use the stone walls that are already there. The stone wall pieces count exactly like your fences, so a gap next to a stone often needs one fence where open ground would need two.',
      'Staying put is a real move. Tapping Mallang to stay and fence the side you are standing next to can save a hop for later.',
      'Count the fewest number. Gardens 1 to 6 need 3 turns and gardens 7 to 12 need 4; if you are past that, undo a step or two and look for a different order instead of adding more fences.',
    ],
    faq: [
      { q: 'What kind of game is Fence Garden?', a: 'It is a turn-based logic puzzle on a 5×5 garden. Each turn Mallang hops up to two tiles and then must build one fence on a side of its own tile. You win a garden when Mallang’s patch holds every flower and no burr.' },
      { q: 'How many gardens are there?', a: 'There are 12 gardens, played in order from easiest to hardest. Gardens 1 to 6 can be solved in 3 turns and gardens 7 to 12 in 4 turns. Every garden allows two extra turns beyond its fewest.' },
      { q: 'Is every garden actually solvable?', a: 'Yes. Every garden was checked by a solver that tries every possible sequence of hops and fences, and the fewest number of turns shown in the game is the number that solver found.' },
      { q: 'Is my progress saved?', a: 'Yes, in your browser only. The next garden you have opened and your best turn count for each garden are kept on this device, with no account needed. Clearing your browser data resets them.' },
      { q: 'Is there a daily Fence Garden puzzle?', a: 'Yes. Every day there is one Daily garden — the same board for everyone, picked by date from 364 solver-checked gardens. Solve it on consecutive days to build a streak; it changes at midnight UTC.' },
      { q: 'How is it different from other enclosure puzzles?', a: 'In most fence puzzles you can place a wall anywhere. Here a fence can only go right beside Mallang, and it also blocks Mallang’s own hops, so the answer is an order of moves, not just a set of walls.' },
    ],
  },
  {
    slug: 'garden-turf',
    game: 'garden-turf',
    title: 'Garden Turf — 2 Player Fence & Flower Board Game, Free',
    h1: 'Garden Turf',
    metaDescription:
      'Play Garden Turf free online: a 2-player local or vs-AI garden board game. Move, build fences, and claim more of the 9 flowers than your rival.',
    shortDescription: 'Move, fence, and wall more flowers into your side of the garden than your rival — with a friend on one device or against the computer.',
    playMode: ['SinglePlayer', 'MultiPlayer'],
    howToPlay: [
      'Pick a mode first: 2 players on one device (pass it back and forth) or against the computer on Easy or Normal. Mallang always moves first; against the computer you are Mallang.',
      'Each side has two pieces on a 7×7 garden with 9 flowers on it. On your turn, tap one of your pieces, then tap a blue tile to move it up to two tiles in a straight line. Tapping the same piece again keeps it where it is.',
      'Then build one fence on a side of the tile your piece is standing on: tap the dot on that side, or press anywhere on the board and drag toward the side and let go. Slide back to where you pressed to cancel. Every turn ends with exactly one fence.',
      'Pieces cannot jump fences or other pieces. When fences have split the garden so that no patch holds pieces from both sides, the game ends.',
      'Each side scores one point for every flower inside a patch its pieces are in. A patch with no piece belongs to nobody, flowers and all. Most flowers wins; on a tie, the side with more tiles wins, and if that is equal too it is a draw.',
    ],
    strategy: [
      'Play for the flowers, not the floor. Three flowers sit on the middle column, two on the middle row and four in the corners; a small patch with two flowers beats a big empty one.',
      'The corners are nearly yours from the start, because each side begins next to two of them. The middle five flowers decide most games.',
      'Watch the empty patches. A flower in a patch with no piece scores for nobody, so walk a piece in before your rival closes the door, or close it on them first.',
      'Count before the last few fences. The flower number at the top only counts flowers already fenced in; the small "+N likely (ringed)" line counts the open flowers your pieces are closer to, and those flowers wear a dashed ring in your colour.',
      'Normal computer looks two moves ahead. To beat it, set up a split that needs two fences, so one fence it blocks still leaves you the other.',
    ],
    faq: [
      { q: 'What kind of game is Garden Turf?', a: 'It is a free two-player garden board game. Each turn you move one of your two pieces up to two tiles in a straight line, then fence one side of the tile it lands on. When fences have split the two sides apart, the side that has fenced more of the garden\u2019s 9 flowers into its patches wins.' },
      { q: 'What are the rules in three lines?', a: '1. Move one of your 2 pieces up to 2 tiles in a straight line, or stay. 2. Build one fence on a side of the tile it stands on — every turn. 3. When no patch holds both sides, count the flowers in patches with your pieces — most flowers wins.' },
      { q: 'What happens on a tie?', a: 'If both sides hold the same number of flowers, the side whose patches cover more tiles wins. If that is equal too, the game is a draw.' },
      { q: 'Can I play with a friend on one phone?', a: 'Yes. Choose 2 players on one device and pass the phone or tablet between turns. Mallang uses round bases and striped turf, Tori uses diamond bases and dotted turf, so the sides are easy to tell apart.' },
      { q: 'How strong is the computer?', a: 'Easy mixes random moves with simple greedy ones. Normal looks two moves ahead; in 100 test games against Easy it won 98. Against the computer you play Mallang and move first.' },
      { q: 'Is anything saved?', a: 'No. Garden Turf keeps no record in your browser and needs no account. Each game starts fresh.' },
    ],
  },
  {
    slug: 'sprout-sums',
    game: 'sprout-sums',
    title: 'Sprout Sums — Daily Number Puzzle in a Flower Bed',
    h1: 'Sprout Sums',
    metaDescription:
      'Play Sprout Sums free online: a daily honeycomb number puzzle. Link 3 touching pots so flowing water reaches today’s bloom target on every vine.',
    shortDescription: 'Join 3 touching pots so the water makes today’s number. Find every vine before your 3 leaves wilt.',
    howToPlay: [
      'The flower bed has 10 pots in a 3-4-3 honeycomb, and every pot carries a tag such as +4, ×3, −2 or ÷2. The watering can shows today’s Start number and the flower shows today’s Bloom number.',
      'Tap 3 pots that touch each other — a straight line, a bend or a little triangle — or drag through them. Whatever order you tap them in, the water runs from the Start number through the three tags from top to bottom and left to right, one tag at a time, with no times-first rule. The numbered badges show that order.',
      'If the water lands exactly on the Bloom number, the vine sprouts. Today’s garden has 2, 3 or 4 such vines, and vines may share pots. A vine that misses wilts one of your 3 leaves; pots that do not touch, or a vine you already found, never cost a leaf.',
      'Find every vine to bring the garden into full bloom. Lose all three leaves and the garden rests until tomorrow: the vines you missed are shown on the bed, one at a time, with their sums.',
    ],
    strategy: [
      'Start from the Bloom number and work backwards. A target like 24 almost always needs a × tag somewhere in the vine, while a small target near the Start number often comes from + and − tags.',
      'Check ÷ tags early. A ÷ only works when the running total divides evenly, so many vines through a ÷ pot fail on the spot, and the ones that survive are easy to spot.',
      'Read the board in water order. The top row is always applied first, so scanning vines from the top row down keeps your mental arithmetic in the same order the game uses.',
      'Remember that vines can share pots. When you find one vine, look at the pots around it again rather than crossing them off.',
    ],
    faq: [
      { q: 'Is there a new Sprout Sums garden every day?', a: 'Yes. Everyone gets the same garden each day, changing at midnight UTC. Mondays and Tuesdays hide 2 vines, Wednesday to Friday 3, and weekends 4.' },
      { q: 'Why does the order I tap the pots not matter?', a: 'The water always flows top to bottom and left to right through the three pots, so each set of three touching pots has exactly one sum. That keeps every vine unambiguous and makes the numbered badges the same for everyone.' },
      { q: 'Can I solve it by tapping at random?', a: 'Practically no. Each garden has only 40 possible vines and three leaves, so random tapping finds every vine on fewer than 1 in 130 Monday gardens and far fewer on harder days.' },
      { q: 'Is my progress saved?', a: 'Yes, in your browser only. Today’s found vines and wilted leaves are kept, so reloading does not reset the garden, and your days-in-a-row streak counts each day you finish.' },
    ],
  },
  {
    slug: 'sunflower-drop',
    game: 'sunflower-drop',
    title: 'Sunflower Drop — Tower Puzzle: Land the Flower in the Pot',
    h1: 'Sunflower Drop',
    metaDescription:
      'Play Sunflower Drop free online: launch Mallang into petal, earth, and clay block towers so the top sunflower lands in the glowing pot in 3 jumps.',
    shortDescription: 'Bump the block tower so the sunflower falls into the glowing pot — three jumps per garden.',
    howToPlay: [
      'Each garden is a small tower of blocks standing on a cloud ledge, with a sunflower on top. Down in the garden strip one pot column glows. Your goal is to bring the sunflower down into that pot without losing it.',
      'Press the dashed pull pad under the board, drag back and let go. Mallang the jelly squashes down and jumps the opposite way: the farther you pull, the stronger the jump, and a dotted line shows the start of the path. The angle and power appear on the pad while you aim.',
      'When Mallang hits the side of a block, the block slides one tile — two on a hard hit — and carries whatever rests on it, and anything left with nothing underneath falls. A tall earth pillar hit above its base tips over. Hit a block too hard and it breaks apart instead of sliding.',
      'You have three jumps per garden. The flower blooms if it comes to rest in the glowing column below the lowest ledge. In any other column it wilts, and pushed off the edge it is gone. Try again keeps your last paths on the board as faint dotted lines.',
    ],
    strategy: [
      'Push, do not smash. The pot is usually one or two tiles from the tower, so a gentle side hit that slides the right layer is worth more than a big hit that breaks blocks or throws the flower off the board.',
      'Count the landing column first. Work out how many tiles the flower has to travel to sit above the pot, then aim for a light hit to move it one tile or a hard hit to move it two.',
      'Choose the layer. Sliding a lower block moves everything stacked on it, while sliding the top block moves only what sits there. Clay needs a firm hit, but a sliding block passes the push along its row, so striking a clay pot can still carry the petal blocks beside it.',
      'Use the faint lines. Every jump is exact — the same angle and power always give the same result — so if a path hit one block too low, raise the angle by a degree or two and try again.',
    ],
    faq: [
      { q: 'How do I make Mallang jump?', a: 'Press anywhere on the dashed pull pad under the board, drag back and let go. Pulling straight down sends Mallang straight up; pulling down and to the left sends it up and to the right. A very short pull is cancelled, so you can let go to change your mind. With a keyboard, focus the pad, aim with the arrow keys and press Enter.' },
      { q: 'Why did my sunflower wilt?', a: 'It came to rest in the garden strip but not in the glowing pot column. Only the glowing column counts, so the flower has to be moved the right number of tiles before it drops.' },
      { q: 'Is there any luck involved?', a: 'No. The blocks move tile by tile with whole-number physics, so the same angle and power always give the same result, but hitting the tower is not enough on its own. In the second garden, Two Tiles Over, 48 of the 2,093 possible jumps hit the tower; 43 of those would win if the flower could land in any column, but only 13 put it in the glowing pot. That is why your last paths stay on the board when you try again: they show exactly what to change. Our Sunflower Drop guide gives the same counts for all five gardens.' },
      { q: 'How many gardens are there?', a: 'Five, from a one-tile nudge to a heavy clay wall. You can pick any of them from the numbered buttons under the board.' },
      { q: 'Is anything saved?', a: 'No. Sunflower Drop keeps no record in your browser and needs no account. Each visit starts fresh at garden 1.' },
    ],
  },
  {
    slug: 'moss-isle',
    game: 'moss-isle',
    title: 'Moss Isle — Free Daily Merge Puzzle Game Online',
    h1: 'Moss Isle',
    metaDescription:
      'Play Moss Isle free online: drop orbiting garden pieces onto a mossy island and merge matching pairs on today’s shared 30-piece daily board.',
    shortDescription: 'Drop garden pieces onto a mossy island — two alike merge into the next stage. Keep the pile inside the dashed ring.',
    howToPlay: [
      'Moss Isle is a round merge puzzle seen from above. A mossy island sits in the middle and pulls every piece toward it. Pieces arrive from the outer orbit ring, and the dashed ring around the island is the line your pile has to stay inside.',
      'Press anywhere on the board and drag: the aim point slides around the orbit one degree at a time, and a guide line shows the straight path the piece will fall. Let go to drop it. With a keyboard, Space drops; once the board has focus (after your first drop, or when you Tab to it), the left and right arrow keys move the aim.',
      'Two pieces of the same kind that touch merge into the next stage: Seed, Leaf, Clover, Pinecone, Mushroom, Wildflower and Stump. Every new stage scores more — a Leaf is worth 2 points and a Stump 64 — and two Stumps that meet clear away for 128.',
      'A game ends early when a piece comes to rest partly past the dashed ring and stays there for half a second after everything has stopped. Today’s board has the same 30 pieces in the same order for everyone and also ends once all 30 are placed; Practice deals a new random queue that never runs out.',
    ],
    strategy: [
      'Build around the island, not up one side. The pull points to the centre from every direction, so a pile spread evenly around the island stays low, while dropping every piece in one spot stacks a tower that reaches the ring within a handful of pieces.',
      'Drop next to a twin. The piece you hold sits on the orbit at your aim point and the Next box shows the one after it, so you can line up a pair before the second piece arrives.',
      'Look for chains. A merged piece grows in place, and if it ends up touching another piece of its new stage they merge again straight away — and since each new stage scores double the one before, a chain adds up fast.',
      'Take your time. Nothing is timed, and a piece released while the board is still moving waits and drops the moment everything settles, so the same angles always give the same result.',
    ],
    faq: [
      { q: 'How do I drop a piece?', a: 'Press anywhere on the board and drag. The aim point follows your finger around the outer orbit, one degree at a time, and the guide line shows where the piece will fall. Let go to drop it. On a keyboard, Space drops. Once the board has focus (after your first drop, or when you Tab to it), the left and right arrow keys aim, and Enter or the down arrow drop too.' },
      { q: 'When does the game end?', a: 'When a piece comes to rest partly outside the dashed ring and is still there half a second after everything has stopped moving, or, on today’s board, once all 30 pieces are placed. While pieces are still falling, sliding or being pushed aside by a merge, the ring does not count. The end screen marks the piece that crossed it.' },
      { q: 'Is today’s board the same for everyone?', a: 'Yes. Each day (UTC) everyone gets the same 30 pieces in the same order. Only your first finished game of the day becomes your score for that day; replays and Practice games are not recorded.' },
      { q: 'Can I win by dropping everything in the same spot?', a: 'No. In our engine tests, a bot that dropped every piece at one fixed angle crossed the ring within five to nine pieces and scored a median of 6 points, while a bot that chose where to drop scored a median of 318 across 20 daily boards.' },
      { q: 'Is there any luck involved?', a: 'Only in which pieces you get, and on today’s board that is the same for everyone. The physics uses fixed steps and whole-degree aiming, so the same sequence of angles always gives exactly the same result.' },
      { q: 'Is anything saved?', a: 'Moss Isle keeps one record in your browser: your first finished result on today’s board, until a later day’s first result replaces it. There is no account. Like every game page here, a visit also updates the site’s recently played list and daily streak in your browser.' },
    ],
  },
  {
    slug: 'halve-it',
    game: 'halve-it',
    title: 'Halve It — Daily 50/50 Shape Slicing Geometry Puzzle',
    h1: 'Halve It',
    metaDescription:
      'Slice five escalating 2D shapes into exact 50/50 halves in one cut. Daily UTC geometry puzzle with hollow cutouts, 2.5× gold cores, and Endless mode.',
    shortDescription: 'Slice 2D shapes into exact 50/50 area and mass halves in one single cut.',
    howToPlay: [
      'Each Daily challenge serves five escalating sculptural silhouettes generated from today’s UTC date: Pure Form, Hollow Void, Gold Core, In Orbit, and Twin Relics.',
      'Press and drag straight across the shape on touch or desktop mouse, then release to make your single straight cut. Short taps or cuts that miss the silhouette are safely ignored so you can re-aim.',
      'Keyboard players can aim directly on the canvas using Left and Right arrow keys to rotate the blade angle (hold Shift for 1-degree micro-adjustments), Up and Down arrow keys to shift the cut offset, and Space or Enter to slice.',
      'After every slice, the halves separate by mass recoil, reveal their exact percentage split, and draw a dashed gold 50% parallel reference line showing how far your cut sat from perfection.',
      'Complete all five Daily rounds to inspect your Precision Scorecard and copy a spoiler-free emoji grid, or switch to Endless mode for unlimited practice silhouettes.',
    ],
    strategy: [
      'Estimate the 2D center of mass rather than the midpoint of the bounding box. Protruding arms, stepped ledges, and L-shaped toes carry far less area than thick central lobes, so bisecting the widest span usually yields an uneven 42/58 split.',
      'In Round II (Hollow Void), treat the punched cutout as negative space that shifts the remaining solid area away from the hole. Aim your blade slightly toward the fuller side opposite the empty cavity.',
      'In Round III (Gold Core), remember that brushed gold weighs 2.5× the surrounding clay density. Slicing straight through the middle of the gold core lets both halves inherit equal heavy mass, shrinking the penalty of small angle errors.',
      'In Round IV (In Orbit), choose a clean diagonal or horizontal axis you can judge reliably, then wait for the gently rotating sculpture to sweep into alignment before releasing your stroke.',
      'In Round V (Twin Relics), mentally balance the larger relic (which often carries a 2× weighted core) against the smaller terracotta companion. A line passing slightly through the larger relic toward the smaller one balances their combined mass.',
    ],
    faq: [
      {
        q: 'How is precision scored in Halve It?',
        a: 'Halve It clips every polygon analytically with half-plane geometry and computes exact signed shoelace area multiplied by material density. Your precision score is 100 minus twice the distance from 50.0% — so a 49.5% / 50.5% split scores 99.0% (S+ Razor).',
      },
      {
        q: 'What are the five Daily rounds and rank tiers?',
        a: 'Every UTC day steps through Pure Form (Round I), Hollow Void (Round II), Gold Core at 2.5× mass (Round III), In Orbit (Round IV), and Twin Relics (Round V). Ranks grade from S+ Razor (98.5%+) and S Surgical (96.0%+) through A Sharp (91.5%+), B Steady (84.0%+), and C Off-Cut.',
      },
      {
        q: 'How is Halve It different from Bisect?',
        a: 'Bisect is a one-dimensional rhythm and timing game where you tap halfway between two flashes in time. Halve It is a two-dimensional analytic geometry puzzle where you drag a straight line across irregular polygons, cutouts, and weighted gold cores to equalize area and mass.',
      },
      {
        q: 'Does Halve It save data or require an account?',
        a: 'No account is needed and the Halve It engine writes zero custom browser storage keys. Your Daily session runs in memory with an instant spoiler-free Copy Result button, and every player worldwide receives the exact same five UTC silhouettes each day.',
      },
    ],
  },
  {
    slug: 'true-hue',
    game: 'true-hue',
    title: 'True Hue — Daily OKLab Color Matching & Perception Puzzle',
    h1: 'True Hue',
    metaDescription:
      'Match five daily pigments in perceptual OKLab color space across memory shutter, Albers contrast, blend, and gel lamp twists. Free in-browser, no sign-up.',
    shortDescription: 'Match five daily pigments in perceptual OKLab space across optical illusions.',
    howToPlay: [
      'Each UTC calendar day generates the same five perceptual color challenges worldwide: Pure Swatch (Round I), Afterimage (Round II), Albers Trap (Round III), Pigment Mix (Round IV), and Gel Lamp (Round V).',
      'Drag the outer chromatic Hue Ring to dial your angle around the spectrum and drag inside the central Chroma and Lightness square to refine saturation and value.',
      'Keyboard players can focus the dial and tune Hue with ArrowLeft and ArrowRight, Lightness with ArrowUp and ArrowDown, and Saturation with [ and ] (hold Shift for 1-degree and 1% micro-steps), then press Enter or Space to lock.',
      'During Round II (Afterimage), study the target during the 1.8-second memorize window while your mix card and dial stay veiled; once the darkroom shutter closes, reconstruct the swatch from visual memory.',
      'Press Lock Color to slide both swatches together into a zero-gap seam, read your OKLab percentage and rank badge, and complete all five rounds to open your Daily Lab Report or jump into Endless mode.',
    ],
    strategy: [
      'Lock value (lightness) and hue family before agonizing over saturation. Human vision notices brightness drift along the OKLab L axis faster than subtle chroma differences, so matching perceived lightness immediately pushes most guesses past 80%.',
      'In Round II (Afterimage), avoid staring passively at the swatch during the 1.8-second peek. Name the pigment verbally in three quick tags—warm or cool bias, muted or vivid chroma, light or deep value—before the darkroom blades shut.',
      'In Round III (Albers Trap), simultaneous contrast pulls the center square toward the complement and opposite luminance of its surround frame. Squint slightly or anchor your gaze purely on the center patch so a bright yellow border does not trick you into under-saturating warm pigments.',
      'In Round IV (Pigment Mix), remember that True Hue blends both droplets linearly inside perceptual OKLab space rather than subtractive paint mixing. Complementary pairs desaturate toward neutral gray near 50/50 ratios, while adjacent hues preserve lively chroma along the chord.',
      'In Round V (Gel Lamp), mentally subtract the labeled studio gel tint before dialing: under Amber Gel, neutral and cool swatches appear warmer and brighter in red/green channels, whereas Cyan Gel cools warm pigments and shifts reds darker.',
    ],
    faq: [
      {
        q: 'How does True Hue score color accuracy?',
        a: 'True Hue converts both the target pigment and your sRGB mix through gamma linearization into perceptual OKLab coordinates (L, a, b), computes Euclidean Delta-E distance d, and maps it to a 0–100% precision score using 100 × exp(−(d / 0.24)^1.35). Ranks grade from S+ Master Eye (94%+) and S Chromatist (88%+) through A Artisan (80%+), B Observer (68%+), and C Apprentice.',
      },
      {
        q: 'Why is the dial locked during the start of Round II (Afterimage)?',
        a: 'Round II displays the target swatch for 1.8 seconds before closing the darkroom shutter. During that memorize window, Your Mix is veiled and both pointer drags and Arrow keys are locked so players cannot copy the swatch side by side before recalling it from memory.',
      },
      {
        q: 'Do all five daily colors stay distinct from each other?',
        a: 'Yes. The deterministic UTC daily generator runs an OKLab uniqueness guard requiring at least d >= 0.08 perceptual separation between every pair of target pigments on the same day, so all five rounds test genuinely distinct regions of color space.',
      },
      {
        q: 'Does True Hue store personal data or require audio?',
        a: 'No account is required and True Hue writes zero custom browser storage keys. Synthesized dial pings, shutter clicks, and reveal chords are optional and toggle cleanly with the mute button or M hotkey, leaving the entire lab 100% playable silently.',
      },
    ],
  },
  {
    slug: 'dead-level',
    game: 'dead-level',
    title: 'Dead Level — Daily Physics Balance & Fulcrum Puzzle',
    h1: 'Dead Level',
    metaDescription:
      'Balance five daily architectural sculptures on a 200 mm rail across wedges, 3× brass alloys, memory veil, and pinned counterweights. Free, no sign-up.',
    shortDescription: 'Balance five daily sculptures on a 200 mm rail by judging center of mass.',
    howToPlay: [
      'Each UTC calendar day generates the exact same five torque equilibrium rounds worldwide: Pure Form (Round I), Cantilever (Round II), Alloy (Round III), Veil (Round IV), and Counter (Round V).',
      'Drag horizontally across the archival drafting stage—or tap the ◀ and ▶ buttons on the bench dock—to slide the brass knife-edge fulcrum along the zero-tare 200 mm carbon rail until it sits directly beneath the sculpture’s true center of mass.',
      'Keyboard players can focus the balance stage and nudge with ArrowLeft and ArrowRight in 2.0 mm steps (hold Shift for 0.4 mm micro-trim), press Enter or Space to release the rail, press M to mute audio, and press Escape to close open dialogs.',
      'During Round IV (Veil), study the cork and 2× slate arrangement during the 2.8-second memorize countdown before the woven linen veil drops and unlocks the fulcrum slider.',
      'In Round V (Counter), the brass fulcrum is riveted at a fixed off-center pin: slide the underslung 3× brushed brass poise weight until its opposite torque cancels the sculpture and tethered brass bob, then press Release to watch the beam settle and reveal the emerald TRUE equilibrium line.',
    ],
    strategy: [
      'Estimate mass moments pairwise before fine-tuning. Two blocks of equal mass balance halfway between their horizontal centers, so mentally collapsing adjacent columns into one combined midpoint lets you locate the global center of mass in seconds without arithmetic.',
      'In Round II (Cantilever), watch the right-triangle wedges closely. A sloped clay wedge concentrates two-thirds of its area toward its vertical back wall, shifting its centroid one-sixth of its base width away from its midpoint toward the tall face, while circular discs remain centered and weigh pi/4 (about 78.5%) of a bounding square.',
      'In Round III (Alloy), respect the 3× density jump on Brushed Brass immediately. Even a modest brass block pulls three times harder per unit area than a tall warm cork pillar, so anchor your fulcrum estimate near the brass mass first and treat surrounding cork columns as secondary trim.',
      'In Round IV (Veil), use the 2.8-second memorize window to picture a single target tick along the 0–200 mm ruler rather than trying to remember every individual block height. Once the linen veil descends and unlocks input, glide straight to that memorized millimeter mark.',
      'In Round V (Counter), balance leverage against mass: moving the 3× brass poise weight twice as far from the pinned rivet doubles its restoring torque. Account for the tethered hanging brass bob on the sculpture side—its pentagonal profile carries an exact 0.7936 × width × height area at 3× density right beneath its suspension wire.',
    ],
    faq: [
      {
        q: 'How does Dead Level compute exact center of mass and tilt?',
        a: 'Dead Level integrates every shape analytically across the 200 mm rail using exact area and centroid geometry—including width × height for rectangles, half base × height with ±width/6 centroid shift for sloped wedges, pi × r² for discs, and exact shoelace pentagon area (0.7936 × width × height) for hanging brass bobs—weighted by material density (Cork and Clay 1×, Slate 2×, Brass 3×). Placing your fulcrum or poise weight within ±1.5 mm locks a DEAD LEVEL 0.0° equilibrium.',
      },
      {
        q: 'Why does Round IV (Veil) lock controls for 2.8 seconds?',
        a: 'Round IV displays the Cork and 2× Slate composition for 2.8 seconds beneath a shrinking brass countdown strip while pointer dragging, Arrow nudges, and Release remain locked. As soon as the linen veil drops over the sculpture, controls unlock so you position the fulcrum purely from visual memory.',
      },
      {
        q: 'How is Round V (Counter) different from Rounds I through IV?',
        a: 'Rounds I through IV let you slide the brass fulcrum beneath the entire sculpture to match its center of mass. Round V pins the fulcrum at a fixed off-center rivet (always keeping at least 0.22 rail-span initial clearance from the poise weight) and asks you to slide an underslung 3× brass counterweight until net torque equals zero.',
      },
      {
        q: 'Does Dead Level write browser storage or require audio?',
        a: 'No sign-up is required and Dead Level writes zero custom browser storage keys—Daily scores and Endless session streaks live cleanly in memory for your active visit. Optional synthesized detent ticks, brass harmonic chimes, and wooden tilt thuds mute cleanly via the top-right speaker button or M key.',
      },
    ],
  },
  {
    slug: 'tile-bloom',
    game: 'tile-bloom',
    title: 'Tile Bloom — Free 8x8 Botanical Block Blast Puzzle',
    h1: 'Tile Bloom',
    metaDescription:
      'Play Tile Bloom free in your browser: fit botanical blocks onto an 8x8 grid, trigger cross-line blooms, chain combo streaks, and master Daily UTC runs.',
    shortDescription: 'Place botanical blocks on an 8×8 grid to trigger cross-line blooms and combo streaks.',
    howToPlay: [
      'Place three ceramic botanical blocks from the lower tray onto the 8×8 carved stone grid. A fresh three-piece tray deals automatically only after all three current pieces are placed, and every newly dealt tray is verified to contain at least one fitting piece whenever any shape in the 25-piece catalog can still fit on the board.',
      'Fill every cell of any horizontal row or vertical column to bloom and clear those tiles simultaneously. Before you release a piece, every row and column that your placement would complete lights up with a warm gold preview border so you can confirm multi-line setups without guessing.',
      'Switch between Daily mode and Endless mode at any time from the top pill bar. Daily mode deals a deterministic UTC piece stream seeded from the calendar date—spanning over 1,000 verified daily seeds with a compact opening bag (five cells or fewer)—while Endless mode deals smartly weighted botanical bags for open-ended high-score runs.',
      'Drag pieces directly onto the 8×8 board with pointer or touch (touch lifts pieces 56 px above your fingertip for unobstructed sightlines), tap a tray slot and tap a board socket to place, or play entirely on keyboard using keys 1, 2, and 3 to pick a piece, Arrow keys to steer the ghost outline, and Enter or Space to place.',
      'When no remaining piece in your tray can fit on the board, you can spend your one-per-run Bloom Rescue to sweep clear the dashed center 4×4 sanctuary (plus adjacent cardinal breathing cells if a large shape still needs space), or open the summary card to copy a spoiler-free 8×8 botanical mosaic.',
    ],
    strategy: [
      'Protect the dashed center 4×4 sanctuary as your highest-value real estate. Large 3×3 square slabs, 2×3 rectangular blocks, and five-tile L brackets quickly lose legal landing spots when scattered single tiles litter the middle rows, so anchor awkward hooks along outer corners and keep one open 3×3 pocket intact.',
      'Time your line clears to sustain consecutive combo streaks rather than cashing out one isolated row early. Clearing lines on back-to-back placements multiplies your line points by ×2, ×3, ×4, and beyond—turning a single 20-point line on a ×4 streak into 80 points, or a two-line 50-point Double Bloom into 200 points.',
      'Engineer Cross Blooms whenever you can intersect a nearly full row with a nearly full column on the same drop. Clearing at least one horizontal row and one vertical column simultaneously adds a flat +30 Cross Bloom bonus before your active combo multiplier applies, making a ×3 Cross Bloom worth (50 + 30) × 3 = 240 bonus points plus placement cells.',
      'Read all three pieces in the current tray as a single mini-puzzle before placing the first block. Placing a small two-cell or three-cell connector first can open a clean line clear that immediately creates room for a wide five-cell bar or 3×3 slab waiting in the other slots.',
      'Treat your one-per-run Bloom Rescue as an intentional late-game pivot rather than an accidental safety net. Because Bloom Rescue zeroes your active streak while clearing the center sixteen cells (rows 2 through 5 and columns 2 through 5), pushing through a high streak first and rescuing right after a dry turn preserves maximum scoring momentum.',
    ],
    faq: [
      {
        q: 'How are points, Cross Blooms, streaks, and All Clears calculated in Tile Bloom?',
        a: 'Every placement earns 1 point per tile cell placed. Completing lines awards base points of 20 for 1 line, 50 for 2 lines, 100 for 3 lines, 160 for 4 lines, and 220 plus 70 per extra line for 5 or more simultaneous lines. Clearing at least one row and one column together adds +30 Cross Bloom before multiplying by your consecutive clearing streak (×1, ×2, ×3, and up). Clearing the entire 8×8 grid empty awards an additional +500 All Clear bonus.',
      },
      {
        q: 'Can Tile Bloom deal an impossible tray right when a new 3-piece bag arrives?',
        a: 'No. Whenever a fresh 3-piece tray is dealt—both in Daily mode and Endless mode—the engine scans all 25 botanical shapes against your live 8×8 board. As long as at least one shape in the catalog has a valid placement on the board, the tray generator guarantees at least one immediately placeable piece and biases toward compact four-cell or smaller helpers once occupancy exceeds 40 of 64 cells.',
      },
      {
        q: 'How does Bloom Rescue work and how many times can I use it?',
        a: 'Bloom Rescue is available once per run when no remaining tray piece can fit on the 8×8 grid. Activating it clears the dashed center 4×4 sanctuary (16 cells across rows 2–5 and columns 2–5)—and clears up to eight cardinal breathing cells along the sanctuary border if a remaining long piece still needs room—resets your active streak to zero, and lets you resume the run immediately.',
      },
      {
        q: 'Are the ceramic tiles distinguishable for colorblind players?',
        a: 'Yes. Every botanical glaze carries both a distinct hue and a crisp geometric motif etched directly onto the ceramic tile: Terracotta displays a central seed pip, Sage Jade carries twin diagonal leaves, Marigold blooms with a four-petal rosette, Berry Plum features a faceted diamond, and Slate Indigo renders a concentric ring with a central dot.',
      },
    ],
  },
  {
    slug: 'nectar-pour',
    game: 'nectar-pour',
    title: 'Nectar Pour — Free Botanical Water Sort Puzzle Online',
    h1: 'Nectar Pour',
    metaDescription:
      'Play Nectar Pour free in your browser: sort 12 botanical nectars into corked glass vials across Daily UTC puzzles and 100 solvable levels. No download.',
    shortDescription: 'Sort glowing botanical nectars into pure corked glass vials across Daily UTC boards and 100 solvable levels.',
    howToPlay: [
      'Tap or click any unsealed glass vial to lift it off the walnut apothecary shelf, then tap or click a second vial to pour. A pour transfers the entire contiguous top band of matching botanical nectar from the source vial into the destination vial—stopping automatically once the destination reaches its four-layer capacity.',
      'A pour is legal only when the destination vial is completely empty or when its topmost nectar layer matches the topmost layer of the lifted source vial. Once a single vial holds four matching layers of the same nectar, a wooden cork stopper drops into its flared glass collar, locking that vessel permanently so you can focus exclusively on the remaining blends.',
      'Switch smoothly between Daily mode and Levels mode from the top studio pill bar. Daily mode generates one shared six-nectar, eight-vial botanical puzzle every UTC calendar day across more than 1,000 forward-solver-verified daily seeds, while Levels mode climbs through 100 progressive campaign shelves scaling from three nectars (five vials) on Level 1 up to nine nectars (eleven vials) across Levels 76 through 100.',
      'Play with touch taps, mouse clicks, or full keyboard navigation: use ArrowLeft, ArrowRight, ArrowUp, and ArrowDown to move the dashed brass focus ring across rows, press Enter or Space to lift or pour the focused vial, or press number keys 1 through 9 and 0 to tap vials one through ten directly. Press Z to undo, R to restart, M to mute chimes, and Escape to deselect a lifted vial or dismiss any open modal.',
      'Every board grants unlimited Undo steps, instant Restart, and a once-per-board +1 Spare Vial button that appends an extra empty glass vessel labeled SPARE to the shelf. If you activate the spare vial and later step backward with Undo—even across moves taken before the spare arrived—your spare vial stays intact on the shelf.',
    ],
    strategy: [
      'Prioritize emptying one mixed vial completely rather than splitting partial layers across both starting buffer vessels. Maintaining at least one truly empty vial gives you a clean workbench to excavate deeply buried nectars without locking both spare slots behind incompatible single-unit caps.',
      'Watch contiguous multi-layer blocks before making your opening pours. Pouring a two-layer or three-layer matching top group onto a single matching unit seals a corked vial in one stroke and immediately frees vertical depth inside the source bottle—far more efficient than moving isolated single layers back and forth.',
      'Avoid dumping a monochrome vial into an empty vial unless doing so unlocks an immediate chain reaction. Shifting a pure partial stack from one glass cylinder into a blank cylinder leaves the canonical board state unchanged while costing one move against your par target for a three-star bottling rating.',
      'Scan buried bottom layers early on seven-nectar, eight-nectar, and nine-nectar campaign shelves (Levels 25 through 100). If three layers of Rose Hibiscus or Indigo Lavender sit near the tops of three separate bottles while the fourth layer rests at the very bottom of a crowded four-color column, target the layers sealing that bottom unit first so you do not assemble three units only to stall.',
      'Reserve your once-per-board +1 Spare Vial for genuine mid-board knots or exact deadlock recovery rather than spending it on turn two. Because every single Daily UTC puzzle and all 100 Campaign levels are verified solvable with the starting two empty vials, saving the spare vessel lets you finish tight boards cleanly or escape a deadlocked shelf without restarting.',
    ],
    faq: [
      {
        q: 'Are all 100 Campaign levels and Daily UTC puzzles in Nectar Pour guaranteed solvable without using the Spare Vial?',
        a: 'Yes. Every one of the 100 progressive Campaign levels and over 1,000 consecutive Daily UTC seeds is validated by a deterministic forward search solver before the shelf is dealt. Each generated board requires at least a minimum move depth and has a verified sequence of legal pours using only the two starting empty vials, with par calculated directly from the verified solution length.',
      },
      {
        q: 'What happens to my +1 Spare Vial if I press Undo after adding it?',
        a: 'Your unlocked +1 Spare Vial is always preserved across Undo—even if you step all the way back past the turn when you originally requested the spare vessel. Undo restores the previous nectar arrangement and move counter while keeping the extra empty SPARE vial available on the shelf; only pressing Restart resets the shelf back to its original vial count.',
      },
      {
        q: 'How do star ratings and deadlock detection work in Nectar Pour?',
        a: 'Finishing a shelf on or under its par move count awards three stars (★★★). Finishing within par plus the larger of 4 moves or 30% of par awards two stars (★★☆), and any higher move count still clears the puzzle with one star (★☆☆). Whenever zero legal pours remain on an unsolved shelf, Nectar Pour detects the exact deadlock and prompts you to Undo, add your +1 Spare Vial, or Restart.',
      },
      {
        q: 'How does Nectar Pour support colorblind players across all 12 botanical nectars?',
        a: 'Every one of the 12 botanical nectars pairs its distinct three-stop liquid gradient with an unmistakable geometric emblem etched directly into the center of every layer: Amber Honey (dot), Rose Hibiscus (four-petal flower), Jade Matcha (chevron), Indigo Lavender (ring), Terracotta Clay (diamond), Marigold Citrus (cross), Berry Fig (triangle), Glacial Mint (wave), Plum Elder (twin bars), Olive Sage (botanical leaf), Spiced Cinnamon (six-ray star), and Peach Blossom (seeded arc).',
      },
    ],
  },
  {
    slug: 'petal-stack',
    game: 'petal-stack',
    title: 'Petal Stack — Free Botanical Triple Tile Match Puzzle',
    h1: 'Petal Stack',
    metaDescription:
      'Play Petal Stack free online: match 3 layered botanical mahjong tiles in a 7-slot wooden dock across Daily UTC puzzles and 100 solvable levels.',
    shortDescription: 'Peel layered ivory-and-mahogany botanical tiles into a 7-slot wooden dock to clear triple matches across Daily UTC boards and 100 solvable levels.',
    howToPlay: [
      'Tap or click any bright, unblocked ivory tile on the stacked pyramid—or any tile resting on the Rescue Holding Shelf—to glide it down into the 7-slot carved mahogany dock. Lower tiles dimmed beneath an overlapping upper tile stay locked until every upper blocker covering them has been picked.',
      'Whenever you send a tile into the wooden dock, Petal Stack automatically groups identical botanical emblems side by side rather than forcing you to hunt across scattered slots. The instant three identical tiles gather in the dock, they flash gold, burst into petals, and vanish—freeing three slots immediately and awarding +30 points multiplied by your active streak (up to ×5 when consecutive triples clear within 7 seconds).',
      'Watch the mahogany dock rim closely: filling 5 or 6 slots illuminates an amber caution border, and occupying all 7 slots without forming a triple halts the stack. Notably, placing a 7th tile that completes a triple bursts immediately before dock-full detection runs, dropping your tray safely down to 4 occupied slots.',
      'Toggle freely between Daily mode and Levels mode in the top studio bar. Daily mode deals one deterministic three-layer UTC stack shared globally every calendar day (48 to 60 tiles across 8 to 10 emblems), while Levels mode advances across 100 progressive formations from an 18-tile, two-layer Pagoda on Level 1 up to a 96-tile, four-layer Crown featuring all 12 botanical emblems on Level 100.',
      'Use full pointer or keyboard controls interchangeably: Arrow keys or Tab cycle cleanly across unblocked tiles with a gold dashed focus outline, Space or Enter picks the highlighted tile, Z steps backward with Undo, R resets the current stack, M mutes wooden tile clacks and chimes, and Escape dismisses any open dialog.',
    ],
    strategy: [
      'Peel high-elevation crowns before clearing flat outer wings. Every tile removed from layer 3 or layer 2 can uncover up to four offset lower tiles simultaneously thanks to the 0.92-ratio half-step overlap geometry, expanding your visible triples instead of starving your matching dock.',
      'Keep your 7-slot mahogany dock below four singletons whenever possible. Holding two pairs plus one lone emblem uses five slots safely—leaving room to pick a completing third copy or dig one layer down—whereas collecting five unrelated singletons leaves zero margin for excavation.',
      'Check emblem symmetry across the five architectural formations—Pagoda, Twin Grove, Lotus, Terrace, and Crown. Because each layer is built from mirrored left-right pairs around a central spine, uncovering a rare Mushroom, Crescent, or Honeycomb on one flank strongly hints that its twin sits beneath the corresponding upper cap on the opposite wing.',
      'Sequence your clears in bursts to climb the ×5 streak ladder. If you already hold two matching pairs in the dock and spot both third copies exposed on the top layer, pick them back-to-back within the 7-second streak window to score +30, +60, +90, +120, and +150 per triple rather than spacing clears out lazily.',
      'Treat Shuffle (1× per stack) and Tray Rescue (1× per stack) as deliberate mid-game lifelines rather than panic buttons. Ejecting three mismatched tiles onto the Rescue Holding Shelf immediately drops a locked 7/7 dock back to 4/7—and because shelf tiles stay always unblocked, you can pull them back into the dock one by one the moment their matching pair surfaces.',
    ],
    faq: [
      {
        q: 'Are all 100 Campaign levels and Daily UTC boards in Petal Stack guaranteed solvable without using Rescue or Shuffle?',
        a: 'Yes. Every one of the 100 progressive Campaign formations and over 1,000 consecutive Daily UTC seeds is built with a valid top-down peeling structure and verified by our deterministic forward DFS solver before play starts. Each puzzle can be completely cleared with zero Tray Rescues and zero Shuffles.',
      },
      {
        q: 'What happens to my Tray Rescue tiles or 1× Shuffle if I press Undo?',
        a: 'Your once-per-stack Tray Rescue and Shuffle entitlements—along with every tile already resting on the 3-slot Rescue Holding Shelf—are strictly protected across Undo. Pressing Undo returns only your most recent non-cleared dock pick back to its exact pyramid coordinate (or back to its Holding Shelf slot if picked from the shelf), while leaving rescued shelf tiles untouched and never resetting your 1× Rescue or 1× Shuffle usage.',
      },
      {
        q: 'How does layered tile occlusion determine whether a tile is clickable in Petal Stack?',
        a: 'Any tile sitting on the 3-slot Rescue Holding Shelf is always unblocked. On the layered board, a tile is locked and subtly dimmed whenever another board tile sits on a strictly higher layer (z) within 0.92 grid units on both the horizontal and vertical axes. Clearing that upper tile immediately brightens and unlocks every newly exposed tile beneath it.',
      },
      {
        q: 'Are the 12 botanical emblems distinguishable for colorblind players?',
        a: 'Yes. Each of the 12 botanical tile emblems pairs a distinct high-contrast palette with an unmistakable hand-drawn vector silhouette: Leaf (veined oval), Blossom (five-petal flower), Acorn (capped nut), Mushroom (spotted toadstool), Sun (eight-ray star), Crescent (moon with four-point sparkle), Droplet (teardrop), Fern (arched frond), Berry (tri-cluster with leaves), Shell (ribbed scallop), Feather (angled quill), and Honey (triple-cell honeycomb).',
      },
    ],
  },
  {
    slug: 'meadow-peaks',
    game: 'meadow-peaks',
    title: 'Meadow Peaks — Free Botanical TriPeaks Solitaire Online',
    h1: 'Meadow Peaks',
    metaDescription:
      'Play Meadow Peaks free online: clear three botanical linen peaks with ±1 A↔K card streaks, Wild Blossom rescue, Daily UTC deals, and 100 solvable peaks.',
    shortDescription:
      'Clear three overlapping botanical card pyramids with ±1 wrap-around streaks, 1× Wild Blossom rescue, Daily UTC deals, and 100 solvable peaks.',
    howToPlay: [
      'Select any exposed face-up linen card along the three overlapping mountain pyramids whose rank sits exactly one step higher or lower than the active card resting on the bottom-right Waste foundation. Ranks wrap continuously from Ace to King and back again, meaning an Ace clears smoothly onto either a 2 or a King, while a King clears onto a Queen or an Ace.',
      'Every deal uses a standard 52-card deck divided into 28 pyramid cards (three peak tips on row 0, six cards on row 1, nine cards on row 2, and ten face-up base cards on row 3), 23 stock cards, and 1 opening Waste card. Face-down cards higher up each pyramid stay shielded until both lower cards overlapping them have been removed, at which moment the newly uncovered card flips face-up automatically.',
      'Chaining consecutive pyramid removals without drawing from the Stock pile escalates your botanical streak ladder: your first play scores +100 points, the second scores +200, the third scores +300, and each additional uninterrupted play adds another +100 increment. Clearing any of the three summit cards on row 0 awards an instant +500 Peak Bonus, while sweeping all 28 tableau cards grants a +1,000 Full Clear Bonus plus +150 for every unused card remaining in your Stock pile.',
      'Tap the face-down Stock stack (or press D) whenever no exposed pyramid card connects to the Waste rank; drawing turns a fresh foundation card and resets your active streak back to zero. Once per deal you can also invoke the golden Wild Blossom card (or press W), placing a universal wildcard atop the Waste pile so any exposed pyramid card becomes playable while keeping your streak intact.',
      'Switch effortlessly between Daily mode and Peaks campaign mode inside the studio header. Daily mode serves one shared UTC 52-card deal every calendar day across 1,000+ pre-verified dates, while Peaks mode lets you explore 100 progressively richer alpine meadows—from Sunlit Clover on Peak 1 through Botanical Crown on Peak 100—each independently proven solvable with zero Wild Blossoms required.',
    ],
    strategy: [
      'Scan the entire ten-card base row before making your opening play and trace two or three moves ahead across both ascending and descending directions. When two exposed cards share the exact same rank, prefer removing the copy that unlocks a face-down parent card—especially a card bridging two adjacent pyramids—rather than stranding an isolated branch.',
      'Treat summit clearances as momentum catalysts rather than isolated errands. Removing the cards supporting a peak tip early opens vertical sightlines into hidden ranks and lets you collect the +500 summit bonus while your streak multiplier is already running high, turning a modest run into a Par-beating cascade.',
      'Protect your Stock reserve for genuine dead ends instead of drawing impulsively after a single play. Every unused card left in the 23-card Stock stack when the final tableau card lands adds +150 points to your finishing tally, and conserving draws frequently makes the difference between Silver, Gold, and Grandmaster medals.',
      'Master Ace-to-King wrap-around pivots so sequences never stall at the ends of the deck. Spotting a Q–K–A–2–A–K hairpin across the lower slopes lets you clear six or more cards in a single breath, pushing your combo counter above ×6 where Grandmaster medals unlock alongside Par score.',
      'Save your single Wild Blossom card until either a high-value streak hangs on one missing bridge rank or the Stock pile runs dry with only a few summit cards left. Remember that Undo strictly safeguards your Wild Blossom entitlement: if a Wild branch hits an unexpected dead end, stepping back restores the golden Wild card cleanly so you can test an alternate clearing sequence.',
    ],
    faq: [
      {
        q: 'Are all 100 Campaign Peaks and Daily UTC deals in Meadow Peaks guaranteed solvable without using Wild Blossom?',
        a: 'Yes. Every single deal across all 100 Campaign Peaks and more than 1,000 consecutive Daily UTC calendar seeds is generated through constructive ±1 rank-walk synthesis over an exact 52-card unique deck and verified by deterministic forward replay before play begins. Every deal can be cleared completely from start to finish without activating Wild Blossom.',
      },
      {
        q: 'What happens to my 1× Wild Blossom card if I press Undo after playing it?',
        a: 'Undo strictly preserves your Wild Blossom entitlement. If you activate Wild Blossom, play an exposed card onto it, and then press Undo (or Z), the played card returns to its exact pyramid slot, any newly flipped parent cards fold back face-down, and the golden Wild Blossom card stays active on the Waste pile ready for another choice—never destroyed and never duplicated.',
      },
      {
        q: 'How do medals and Par scores work in Meadow Peaks?',
        a: 'Each deal derives its Par score from its verified replay score. Clearing all three peaks without activating Wild Blossom while reaching at least 115% of Par—or hitting Par alongside a ×6 or higher streak—awards the Grandmaster Medal. Reaching Par cleanly (or 110% of Par after using Wild Blossom) earns Gold, reaching 75% of Par earns Silver, and any completed sweep earns Bronze.',
      },
      {
        q: 'How does Meadow Peaks make all four card suits easy to read on small mobile screens and for colorblind players?',
        a: 'Meadow Peaks renders every card on high-DPI canvas using a four-color botanical ink deck paired with bold vector suit silhouettes: Deep Forest Charcoal Spades, Botanical Crimson Hearts, Deep Cobalt Sapphire Diamonds, and Deep Botanical Emerald Clubs. On compact screens under 44 pixels per card width, cards automatically switch to a zero-overlap stacked layout with an oversized rank above a crisp central suit emblem.',
      },
    ],
  },
  {
    slug: 'nonogram-bloom',
    game: 'nonogram-bloom',
    title: 'Nonogram Bloom — Free No-Guessing Daily Nonogram Online',
    h1: 'Nonogram Bloom',
    metaDescription:
      'Play Nonogram Bloom free online: zero-guessing daily 10×10 nonogram puzzles and 100 botanical picture logic grids (5×5, 7×7, 10×10) solved by line logic.',
    shortDescription:
      'Solve zero-guessing daily 10×10 botanical nonogram grids and 100 progressive campaign blooms using pure line-logic deduction.',
    howToPlay: [
      'Read the row numbers along the left margin and column numbers along the top edge to determine every consecutive block of filled botanical tiles in that line. A sequence such as "3 2" instructs you to shade three adjacent squares, leave at least one empty space, and then shade two adjacent squares in that exact left-to-right or top-to-bottom order.',
      'Choose between the Fill tool (forest square ■) and the Mark tool (terracotta cross ×) from the lower dock, or right-click any cell on desktop to place or erase an × mark without switching modes. Drag across neighboring squares to paint an entire run in one gesture: as soon as your finger or mouse enters a second square, the stroke automatically locks onto that row or column axis so diagonal drift never stains adjacent lines.',
      'Deduce every square strictly by logical certainty rather than guessing. Every satisfied row or column automatically dims its margin numerals and places terracotta × marks across all remaining blank squares in that line, immediately highlighting new deductions along perpendicular columns and rows.',
      'Each puzzle grants three hearts. Shading an empty square in Fill mode automatically converts that cell into a terracotta ×, triggers a brief shake, and spends one heart (mistakes cannot be undone so every heart remains meaningful). If all three hearts are spent, you can trigger your once-per-puzzle Botanical Hint to restore +1 heart and cleanly reveal one entire unsolved line.',
      'Alternate between Daily mode and Blooms campaign mode from the studio header whenever you like. Daily mode serves one shared 10×10 UTC conservatory puzzle per calendar day across 1,000+ verified dates, while Blooms mode walks through 100 progressive botanical grids—climbing from 5×5 study silhouettes on Blooms 1–20 through 7×7 herbarium plates on Blooms 21–50 to 10×10 showcase specimens on Blooms 51–100.',
    ],
    strategy: [
      'Open every grid with overlap arithmetic—often called the left-right push method. Imagine sliding a single clue block all the way to the left boundary and then all the way to the right boundary of its available span: every square covered in both extremes is guaranteed filled. On a 10×10 board, a clue of 7 forces the middle four cells immediately, while a composite clue like "4 3" leaves only two degrees of slack (4 + 1 + 3 = 8), forcing two cells in the first block and one cell in the second.',
      'Exploit edge pinning whenever an outer border cell gets shaded. If the first or last square of a row is filled and its nearest clue reads 4, you can immediately extend that contiguous block four squares inward and cap its fifth square with a terracotta ×—a fast chain reaction that collapses adjacent perpendicular clues before you even inspect the interior.',
      'Use terracotta × marks aggressively as deduction walls rather than waiting until a line finishes. Whenever two × marks squeeze an opening narrower than the smallest remaining clue in that region, every cell inside that pocket becomes an impossible fit and can be crossed off immediately, shrinking the sliding window for every remaining block in the line.',
      'Watch for split-versus-join bridges in the midgame. When two filled islands sit separated by a single blank cell, check whether joining them would create a contiguous run longer than any number listed in that line’s clue header. If joining exceeds the maximum allowable block length, that bridging square must be marked ×, cleanly separating the two blocks.',
      'Protect your three-star rating by pacing deductions before using Undo or Hints. Completing a grid within 135% of par time (0:45 on 5×5, 1:45–1:50 on 7×7, and 3:30 on 10×10) with all 3 hearts intact and zero hints earns a full 3-star seal plus the +300 Pure Logic bonus. Reserve your single Botanical Hint for genuine bottlenecks—and remember that Undo safely skips hint-locked cells while still rewinding your unlocked strokes.',
    ],
    faq: [
      {
        q: 'Are all 100 Campaign Blooms and 1,000+ Daily UTC grids in Nonogram Bloom truly solvable with zero guessing?',
        a: 'Yes. Every single puzzle across all 100 Campaign Blooms—spanning 20 curated 5×5 icons, 15 curated and 15 procedural 7×7 studies, and 12 curated and 38 procedural 10×10 plates—plus over 1,000 consecutive Daily UTC 10×10 seeds is verified by our internal constraint-propagation line solver. Every cell is uniquely determined through pure single-line deduction without bifurcation or trial-and-error guessing.',
      },
      {
        q: 'What happens if I press Undo after using my 1× Botanical Hint?',
        a: 'All cells revealed by your once-per-puzzle Botanical Hint become permanently locked with a subtle gold pip and are strictly shielded across Undo. When you apply a hint, the engine immediately prunes locked coordinates from prior undo history so pressing Undo (U or Z) never creates empty no-op steps and cleanly reverts only your earlier unlocked moves.',
      },
      {
        q: 'Does opening the How to Play guide or switching browser tabs add time to my solve clock?',
        a: 'No. Nonogram Bloom uses a pause-safe accumulating timer that freezes the instant you open the guide dialog, inspect a modal, or switch away to another browser tab. Returning to the puzzle resumes smoothly from the exact second you paused without jumping wall-clock time.',
      },
      {
        q: 'How are stars, par times, and final scores calculated in Nonogram Bloom?',
        a: 'Finishing a grid awards a base size score of 600 points for 5×5, 1,200 points for 7×7, or 2,400 points for 10×10, plus 200 points per remaining heart, up to 400 par-time bonus points (tapering by 3 points per second past par), and a 300-point Pure Logic bonus for zero mistakes and zero hints. Clearing within 135% of par with 3 hearts and no hint earns 3 stars, finishing with 2 or more hearts earns 2 stars, and any completed reveal earns 1 star.',
      },
    ],
  },
  {
    slug: 'vine-link',
    game: 'vine-link',
    title: 'Vine Link — Free Daily Numberlink & Path Connect Puzzle',
    h1: 'Vine Link',
    metaDescription:
      'Play Vine Link free online: daily 7×7 botanical Numberlink puzzles and 100 full-cover path connect gardens (5×5 to 8×8) with 12 colorblind-safe emblems.',
    shortDescription:
      'Connect matching botanical emblems across 100% of every soil tile in daily 7×7 Numberlink gardens and 100 progressive full-cover levels.',
    howToPlay: [
      'Trace an unbroken botanical stem from any colored emblem node to its matching partner across orthogonal grid steps. Twelve distinct high-contrast palettes—Fern leaf, Marigold sun, Camellia flower, Bluebell drop, Lavender diamond, Berry cluster, Lotus crescent, Olive pine, Orchid cross, Poppy heart, Ochre ring, and Cedar square—pair every hue with a crisp white vector symbol so pairs remain unmistakable regardless of color vision.',
      'Satisfy two simultaneous rules to bloom each conservatory bed: link every matching emblem pair without crossing another vine, and fill 100% of the soil tiles so zero empty squares remain. Soft tinted soil washes appear beneath every active path, giving instant peripheral awareness of uncovered pockets before you drop the final connection.',
      'Edit routes effortlessly with one-finger touch dragging, mouse swipes, or full keyboard stepping. Pull back along your own stem to undo individual tiles mid-stroke, sweep cleanly through any unlocked vine to truncate it at the intersection, or tap a completed endpoint node to clear that vine and redraw a wider detour around the perimeter.',
      'Press Reveal Vine (or key H) once per board whenever a late-stage weave stalls. Reveal Vine places the canonical path for an unsolved or misrouted pair, trims any colliding unlocked stems cleanly, and clasps both endpoints in gold-leaf pins so accidental cross-drags and Undo presses can never disturb that confirmed anchor.',
      'Switch seamlessly between Daily mode and Gardens campaign mode from the top studio pill. Daily mode presents one globally shared 7×7 UTC garden (six to eight vine pairs, par 1:30) every calendar day across more than 1,000 deterministic dates, while Gardens mode climbs across 100 numbered beds from approachable 5×5 opening trellises through sprawling 8×8 master weaves.',
    ],
    strategy: [
      'Anchor every corner and outer border cell first using corner-forcing logic. An empty corner square has only two orthogonal neighbors, which means any vine entering that corner must arrive through one neighbor and exit through the other—unless an emblem endpoint sits right inside the corner. Locking boundary hugging routes early shrinks the open interior dramatically and reveals forced corridors across the middle.',
      'Guard against isolated dead-end pockets and parity traps before committing a short direct bridge. Because Vine Link requires 100% full-cover occupancy with zero leftover soil squares, cutting straight across the center between two close endpoints often strands a single unreachable tile or creates an odd-sized cove that no remaining pair can enter and leave cleanly.',
      'Apply the 2×2 self-loop heuristic when routing long perimeter stems. Every generated Vine Link solution is strictly chordless, meaning the intended path for a single pair never folds onto itself to form a solid 2×2 block of the same color. Whenever your draft curls tightly into a redundant square clump just to burn space, unwind that detour and let a neighboring vine sweep along the outer wall instead.',
      'Read pair ordering along the outer rim to avoid topological crossings. On planar grids without bridges, if endpoints A1, B1, A2, B2 appear in alternating order around the boundary, one vine must weave around the outside of the opposite endpoint rather than cutting between them. Spotting these outer-wrap requirements on 7×7 and 8×8 gardens prevents late-board tangles.',
      'Optimize stroke count and solve rhythm for three-star conservatory seals. Sketching clean single-pass routes keeps your move tally within two strokes of the pair count while preserving the +300 efficiency bonus and +250 pure-solve bonus. Save your once-per-board Reveal Vine clasp for 7×7 or 8×8 layouts where all pairs link at 94% coverage and one hidden perimeter swap unlocks the full 100% bloom.',
    ],
    faq: [
      {
        q: 'How does Vine Link guarantee every Daily and Campaign garden has a true 100% full-cover solution?',
        a: 'Every board begins as a randomized Hamiltonian path generated through deterministic backbite Markov walks across the entire n×n soil grid, then slices that single space-filling tour into five to nine strictly chordless vine segments via dynamic programming. Every segment spans at least three tiles, keeps paired endpoints at Manhattan distance two or greater, eliminates all 2×2 self-loops, and covers 100% of grid cells across all 100 Campaign Gardens and 1,000+ Daily UTC 7×7 boards.',
      },
      {
        q: 'Why did the board not finish when all botanical pairs were connected?',
        a: 'Vine Link enforces full-cover Numberlink completion: linking every emblem pair is only half the goal, because every soil tile in the garden bed must also carry a vine. Whenever all pairs are linked with empty cells still uncovered, the coverage badge highlights in warm amber and prompts you to reroute one or more stems around the remaining blank squares until coverage reaches 100%.',
      },
      {
        q: 'What happens when I press Undo after activating my 1× Reveal Vine hint?',
        a: 'Activating Reveal Vine places a canonical route and locks both endpoints with gold-leaf clasps. The engine immediately scrubs colliding cells from prior undo snapshots and skips locked pairs during rewind, so pressing Undo (U or Z) cleanly steps back through your unlocked moves without ever erasing or corrupting the revealed gold-clasp vine.',
      },
      {
        q: 'How do grid sizes, par times, stars, and scores scale across Gardens 1–100 and Daily mode?',
        a: 'Campaign Gardens progress across four tiers: Gardens 1–20 run 5×5 grids (5 pairs, par 0:35, base 700 pts), Gardens 21–45 run 6×6 grids (5–6 pairs, par 0:55, base 1,100 pts), Gardens 46–75 run 7×7 grids (6–8 pairs, par 1:25, base 1,600 pts), and Gardens 76–100 run 8×8 grids (7–9 pairs, par 2:00, base 2,200 pts); Daily UTC boards always use 7×7 grids (6–8 pairs, par 1:30, base 1,600 pts). Final score adds up to 400 par-time points (tapering 4 points per second past par), up to 300 efficiency points (minus 20 per move over pair count), and a 250-point zero-hint bonus, awarding 3 stars when finished without hints within pair count + 2 moves and 130% of par.',
      },
    ],
  },
  {
    slug: 'honeycomb-hexa',
    game: 'honeycomb-hexa',
    title: 'Honeycomb Hexa — Free Daily Hexa Sort & Merge Puzzle',
    h1: 'Honeycomb Hexa',
    metaDescription:
      'Play Honeycomb Hexa free online: daily botanical hexa sort puzzle and 100 campaign hives (19–37 hexes) with flip-cascade merges and 7 distinct emblems.',
    shortDescription:
      'Sort 2.5D botanical hex stacks across 19 to 37 cells, trigger adjacent flip-cascade merges, and burst 10+ matching tiles in Daily UTC and 100 Campaign hives.',
    howToPlay: [
      'Select any of the three multi-layered hex stacks resting on the lower botanical tray shelf and place it onto an open parchment socket on the honeycomb board. Dragging smoothly with a finger or mouse shows a floating 2.5D tower plus dashed match lines to any neighboring stacks sharing the same top pigment, while tapping a tray pedestal followed by an empty socket delivers crisp one-handed placement on narrow phones.',
      'Whenever two touching honeycomb cells display identical top colors and botanical emblems, the engine automatically triggers a flip-cascade transfer. All contiguous top tiles of that color arc smoothly across into a single consolidated tower—prioritizing transfers that immediately hit a ten-tile burst or empty a mixed-color donor onto a pure single-color receiver.',
      'Build a contiguous top run of 10 or more matching tiles to ignite a bloom burst. Clearing a run immediately credits ten points per tile multiplied by the current cascade combo (run × 10 × combo), advances the hive tile goal counter, exposes any buried layers beneath the burst to spark follow-up chain reactions, and shatters frost-locked crystalline hexes bordering the clearing cell.',
      'Spend all three tray stacks to receive a fresh deterministic three-stack deal calibrated to stay fair against live top colors on the board. Whenever you want a tactical second opinion, tap Hint (key H) to illuminate the highest-scoring placement without altering board state, tap Undo (key U or Z) to rewind up to ten placements, or invoke your once-per-board Honey Clear rescue (Clear 1×, key C) to remove the tallest or tapped stack and deal three fresh stacks.',
      'Toggle freely between Daily mode and Levels mode from the top studio pill. Daily mode publishes a globally synchronized 19-hex hive seeded from the current UTC calendar date (5–6 colors, 2 outer frost cells, 50–65 tile goal), while Levels mode advances across 100 numbered botanical hives spanning Sunlit Hive through Royal Hive as board geometry widens from 19 through 29, 31, and 37 axial cells.',
    ],
    strategy: [
      'Protect pure single-color anchor towers near the central rings while keeping multi-layer mixed stacks on adjacent spokes. Honeycomb Hexa resolves ties by pulling mixed-stack tops onto pure single-color receivers, so parking a pure six-tile or seven-tile tower beside an empty hub lets newly dropped mixed stacks feed their top wafer straight into a bloom clear and expose their buried underside color right on cue.',
      'Engineer two-step and three-step chain cascades instead of settling for isolated single clears. Before placing a two-color or three-color tray stack, inspect both its cap pigment and its lower stratum: if transferring the cap uncovers a layer matching a second neighbor that already holds six or seven tiles, one single tray drop can produce a ×2 or ×3 multiplier burst that triples tile scoring and opens two sockets at once.',
      'Shatter outer-ring frost hexes early on Level 21+ hives and every Daily board. Frost-locked sockets always spawn at axial distance two or three along the perimeter, never in the center, and break the instant an orthogonally neighboring hex executes a 10+ bloom burst. Steering your first big Honey or Fern tower toward a frosted border cell permanently widens your breathing room before six-color and seven-color trays tighten the endgame.',
      'Read the warm gold count pill printed on every stack top whenever a run reaches seven, eight, or nine tiles. Allowing three separate eight-tile stacks of different hues to sit marooned across opposite corners chokes empty sockets rapidly; instead, bridge adjacent matching runs immediately or tap Hint (H) to locate an overlooked transfer that unlocks a buried color beneath a tall stack.',
      'Preserve your once-per-board Honey Clear rescue for true board-lock emergencies or three-star speed runs. Finishing a hive without invoking Honey Clear awards an automatic +250 pure-harvest bonus alongside up to +300 par-time bonus points, and clearing within 135% of par time with zero rescues secures a full three-star seal. If you do tap Clear 1×, click a problematic multi-color blocker first so Honey Clear removes that exact stack instead of defaulting to the tallest tower.',
    ],
    faq: [
      {
        q: 'How do board sizes, tile colors, and frost hexes scale across Honeycomb Hexa Campaign Levels 1–100 and Daily UTC mode?',
        a: 'Campaign hives advance across four deterministic axial hex topologies: Levels 1–30 use 19-hex boards, Levels 31–55 expand to 29-hex boards, Levels 56–75 reshape into 31-hex chamfered hives, and Levels 76–100 culminate on sprawling 37-hex master combs. Active botanical hues scale from 4 colors (Levels 1–15) to 5 (Levels 16–50), 6 (Levels 51–80), and all 7 emblems (Levels 81–100), while outer-ring frost-locked cells step up from 0 (Levels 1–20) to 1 (21–30), 2 (31–45), 4 (46–65), 5 (66–80), and 6 (81–100). Daily mode always deals a date-seeded 19-hex board with 5 or 6 colors, 2 outer frost cells, 4 starter stacks, and a 50–65 tile goal.',
      },
      {
        q: 'How does the flip-cascade merge rule decide which adjacent stack receives matching tiles?',
        a: 'Whenever adjacent open hexes share the same top color, Honeycomb Hexa evaluates every matching pair deterministically in priority order: first any merge whose combined top run hits the 10-tile bloom burst threshold, next transfers moving a mixed multi-color stack top onto a pure single-color tower, then larger combined runs and taller receiver runs, and finally the most recently active focus cell. Each 10+ bloom clear awards run × 10 × combo points, increments the cascade multiplier, shatters bordering frost hexes, and re-checks newly exposed underneath layers for automatic chain reactions.',
      },
      {
        q: 'Are Daily UTC boards genuinely unique without modulo repetition, and how does the fair 3-stack tray work?',
        a: 'Yes. Every Daily hive hashes its exact YYYY-MM-DD UTC date string through a deterministic 32-bit FNV-1a and Mulberry32 PRNG sequence, verified across 1,000 consecutive calendar dates with zero seed collisions and zero modulo board aliasing. Each time you place all three stacks from the lower tray, the engine deals a deterministic replacement trio where slot 1 is guaranteed to top-match a live color currently sitting on the board, keeping every run tactical rather than luck-locked.',
      },
      {
        q: 'What happens to Undo history after using Honey Clear (1×) or checking Hint?',
        a: 'Pressing Hint (H) is purely advisory and never mutates board state, score, or Undo snapshots. Invoking Honey Clear (Clear 1×, key C) removes your tapped stack (or the tallest open stack by default), deals a fresh three-stack tray, marks the once-per-board rescue spent, and intentionally clears pre-rescue Undo snapshots so rewinding can never restore the removed blocker or reset your 1× rescue charge—while subsequent placements after the rescue remain fully undoable up to 10 steps.',
      },
    ],
  },
  {
    slug: 'dewdrop-pop',
    game: 'dewdrop-pop',
    title: 'Dewdrop Pop — Free Online Daily Bubble Shooter Game',
    h1: 'Dewdrop Pop',
    metaDescription:
      'Play Dewdrop Pop free online: daily bubble pop game and 100 botanical conservatories with wall-bounce aiming, avalanche drops, and 7 colorblind emblems.',
    shortDescription:
      'Aim wall-bounced glass dewdrops across an offset hex conservatory, pop 3+ matches, and drop floating islands in Daily UTC and 100 Campaign levels.',
    howToPlay: [
      'Aim anywhere inside the conservatory playfield using a mouse, finger, or keyboard to project a live dotted bank-shot trajectory plus a translucent target ring marking the exact empty socket where your dewdrop will latch. Dragging and releasing fires smoothly along that angle, while tapping a destination launches immediately; pulling your pointer beneath the launcher cancels an aim without wasting a shot.',
      'Pop any connected group of three or more identical glass dewdrops to score 25 points per orb multiplied by your consecutive streak multiplier (up to ×5). Every orb color pairs a distinct luminous glaze with a crisp white botanical icon so matching clusters stand out at a glance under any lighting.',
      'Target upper anchor bridges whenever possible: after every pop, Dewdrop Pop runs a ceiling breadth-first scan starting from row zero and immediately drops every hanging island severed from the top beam. Detached avalanche orbs tumble downward under gravity for double 50 points each multiplied by your live streak.',
      'Manage your smart launcher queue and Drop Pips beside the pedestal. The launcher only deals pigments still present on the playfield; click or tap the NEXT orb dock, hit the Swap button, or press S to switch between your active and queued spheres. Non-popping shots spend one green Drop Pip, and depleting the last pip lowers a fresh ceiling row while alternating horizontal row parity so existing spheres never shift sideways.',
      'Switch anytime between Daily mode and Levels mode from the header pill. Daily mode generates a shared date-hashed conservatory each UTC day across five or six hues, five or six opening rows, and five Drop Pips. Levels mode progresses across 100 deterministic conservatories cycling through Archway, Blossom, Honeycomb, Vine Spiral, Dew Canopy, and Chandelier silhouettes—and a single-use Sunbeam Clear (key C) vaporizes the lowest two occupied rows whenever orbs creep toward the Row 12 Danger Line.',
    ],
    strategy: [
      'Prioritize ceiling-anchor severing over easy bottom-edge triples. A bottom match of three orbs yields 75 base points, whereas bouncing a single shot off the left or right greenhouse wall to break a two-orb stem holding ten suspended spheres produces a massive avalanche paying 50 × streak points per dropped sphere and dramatically cuts your total shot count below par.',
      'Read the live wall-bank guide carefully when angles approach the side glass at x = 1 or x = 21. Because the offset hex lattice alternates eleven even-row columns with ten indented odd-row columns, a steep single-bank or double-bank angle often threads cleanly through a half-orb corridor that looks blocked from a straight vertical line—especially inside Archway vaults and narrow Chandelier stems.',
      'Use Next-Orb Swap relentlessly to preserve consecutive pop streaks. Streak multipliers climb from ×1 up to ×5 across back-to-back scoring shots, boosting both direct pops and falling avalanche spheres while also protecting your Drop Pips from draining. Checking whether your queued sphere finishes an upper triple before firing a dead setup orb can easily double your final conservatory score.',
      'Watch the remaining Drop Pips whenever a formation reaches six or seven starting rows on upper campaign levels where the miss allowance shrinks to four pips. A ceiling descent toggles row parity cleanly and spawns a full top row drawn from active board colors, pushing low-hanging tendrils perilously close to the dashed Danger Line at row twelve—so eliminate scarce hues early to shrink the launcher color pool.',
      'Hold Sunbeam Clear for genuine Danger Line emergencies or keep it unused to earn a spotless three-star rating. Completing a conservatory without invoking Sunbeam Clear adds +250 purity points on top of up to +400 par-shot bonus points (tapering 18 points for each shot above par), and staying within 125% of par shots with zero rescues unlocks all three gold stars.',
    ],
    faq: [
      {
        q: 'How does the offset hex grid work during wall bounces and ceiling drops in Dewdrop Pop?',
        a: 'Dewdrop Pop arranges orbs on a thirteen-row offset hex lattice where even rows hold eleven columns and indented odd rows hold ten columns, spaced √3 radii vertically. The raycaster steps 0.08 orb-radii per increment between clamped launch angles (-π + 0.14 to -0.14 rad), reflects cleanly off both side walls, detects contact within 1.78 radii, and snaps onto the nearest ceiling-anchored empty neighbor. When Drop Pips empty and a new ceiling row descends, row parity flips (0 ↔ 1) so every existing orb shifts down one row while keeping its exact horizontal X coordinate.',
      },
      {
        q: 'How are 3+ pops, floating-island avalanches, and star ratings scored?',
        a: 'Matching three or more identical orbs awards 25 × popped × min(5, streak) points, and any disconnected cluster severed from row zero falls for 50 × dropped × min(5, streak) avalanche points. Clearing the final orb adds up to +400 shot efficiency points (full +400 at or under par, minus 18 per extra shot) plus +250 purity points when Sunbeam Clear goes unused. Zero-rescue clears within 125% of par shots earn three stars, clears within 185% of par or with a ×3+ peak streak earn two stars, and all other clears earn one star.',
      },
      {
        q: 'How do Campaign Levels 1–100 differ from Daily UTC conservatories?',
        a: 'Campaign mode advances through 100 deterministic boards cycling across six botanical silhouettes—Archway, Blossom, Honeycomb, Vine Spiral, Dew Canopy, and Chandelier—scaling active colors from 4 (Levels 1–20) to 5 (21–45), 6 (46–75), and 7 (76–100), initial rows from 4 to 7, and Drop Pips from 6 down to 4. Daily UTC mode hashes the exact YYYY-MM-DD calendar date via FNV-1a and Mulberry32 across 1,000+ unique dates with zero modulo repetition, dealing 5–6 colors, 5–6 rows, and 5 Drop Pips.',
      },
      {
        q: 'What does Sunbeam Clear (1×) do, and how does Undo interact with it?',
        a: 'Triggering Sunbeam Clear (key C) sweeps a golden beam across the lowest two occupied rows, vaporizing every orb there and immediately dropping any clusters detached above them for +50 points per falling orb while resetting Drop Pips to zero. Sunbeam Clear can be used once per conservatory and intentionally clears pre-rescue Undo history so rewinding cannot restore vaporized rows or recharge the 1× rescue; shots fired afterward remain undoable up to 10 steps.',
      },
    ],
  },
  {
    slug: 'bloom-cascade',
    game: 'bloom-cascade',
    title: 'Bloom Cascade — Free Online Daily Botanical Match-3 Game',
    h1: 'Bloom Cascade',
    metaDescription:
      'Play Bloom Cascade free online: daily 8×8 botanical match-3 & 100 gardens with striped petals, blossom bombs, cascade combos, and 6 colorblind emblems.',
    shortDescription:
      'Swap botanical tiles on an 8×8 conservatory bed to craft Striped Petals, Blossom Bombs, and Rainbow Sunbursts across Daily UTC and 100 Campaign gardens.',
    howToPlay: [
      'Swipe a gemstone tile toward an orthogonal neighbor or tap two touching squares to swap their positions and align three or more matching botanical blooms horizontally or vertically. Every valid swap deducts one move, dissolves the aligned blossoms, damages any crystalline frost sitting underneath those squares, and lets upper tiles tumble smoothly downward under gravity.',
      'Craft special garden boosters by shaping larger matches during either direct swaps or falling gravity waves. Linking four identical blossoms in a straight line produces a Striped Petal oriented along the sweep axis (+120 creation bonus) that clears an entire row or column when activated. Intersecting horizontal and vertical runs in an L-shape or T-shape forges a pulsing Blossom Bomb (+180 bonus) that blasts a 3×3 neighborhood, while aligning five straight blooms yields a spinning Rainbow Sunburst (+300 bonus) capable of clearing every tile of one hue.',
      'Combine any two touching special boosters by swapping them directly—even when their base pigments differ—to trigger six dramatic board-clearing reactions. Pairing two Striped Petals fires a full-board Petal Cross; Striped plus Bomb unleashes a three-row by three-column Mega Cross; double Bombs detonate a massive 5×5 Super Blossom; Sunburst paired with Striped or Bomb transforms every tile of that emblem across the grid into active boosters before firing them all; and twin Sunbursts sweep all sixty-four cells simultaneously.',
      'Track the live stage banner resting just above the 8×8 bed to match each garden’s win objective before your move counter reaches zero. Gardens alternate rhythmically across three goal families: shattering every crystalline Frost pane (including reinforced double-layer ice starting on Campaign Garden 34), harvesting paired Petal quotas for two featured botanical hues, or reaching a crisp Target Score benchmark.',
      'Switch seamlessly between today’s globally shared Daily UTC puzzle and the 100-stage Gardens campaign using the top pill toggle. Whenever a layout tightens, tap Hint (key H) to spotlight the highest-priority swap or booster combo, press Undo (key Z or U) to step back up to ten moves, or activate your once-per-board +5 & Bomb rescue (key B) to gain five extra moves alongside a freshly placed Blossom Bomb.',
    ],
    strategy: [
      'Hunt for bottom-half swaps before touching quiet top-row triples. Clearing blossoms near rows five through seven forces tall vertical columns to drop through the middle of the matrix, creating far more spontaneous secondary gravity matches—where every consecutive cascade wave climbs the scoring multiplier from ×1 up to ×6 for both tile clears (20 × wave) and frost shatters (60 × wave).',
      'Treat isolated Striped Petals and Blossom Bombs as ingredients rather than immediate firecrackers. Waiting one turn to slide an adjacent Sunburst or second booster next to an existing special unlocks exponentially higher value: a single Striped + Bomb Mega Cross strikes up to thirty-nine squares and cracks thick two-layer frost down by one layer across every crossed cell in one sweep, often saving six or seven individual turns on late campaign beds.',
      'Study frost geometry early on Clear Frost stages, especially Corner Glass, Greenhouse Frame, and Royal Lattice layouts where edge squares resist accidental cascades. Because gravity refills strictly vertically, lower corner frost panes receive very little passive churn—so aim horizontal Striped Petals along row seven or drop a Blossom Bomb near corner pockets well before your final five moves.',
      'Respect the move-conservation bonus on Collect Petals and Target Score gardens. Finishing a stage early converts every remaining turn into +150 bonus points on top of a +250 purity reward whenever you finish without invoking +5 & Bomb. On petal-harvest runs, sweeping a Rainbow Sunburst into whichever target emblem currently dominates the board can clear a dozen quota petals in a single turn while thinning the grid for rapid chain reactions.',
      'Use Undo deliberately to test whether a four-match or L-shape setup drops an even stronger booster on the follow-up wave, and remember that +5 & Bomb intentionally targets frosted central squares when choosing where to spawn its Blossom Bomb. Saving that single charge until four or fewer moves remain lets you convert a narrow near-miss into a clean garden finish—or keep it unused for a pristine three-star scorecard.',
    ],
    faq: [
      {
        q: 'How are Striped Petals, Blossom Bombs, Rainbow Sunbursts, and booster combos triggered in Bloom Cascade?',
        a: 'Matching four straight blooms spawns a Striped Petal that clears its full row or column (+120 bonus), an L-shape or T-shape intersection spawns a 3×3 Blossom Bomb (+180 bonus), and five straight blooms spawn a Rainbow Sunburst (+300 bonus). Swapping any two adjacent boosters activates a special combo regardless of color: Striped+Striped fires a Petal Cross (+320), Striped+Bomb fires a 3×3 Mega Cross (+480), Bomb+Bomb blasts a 5×5 Super Blossom (+520), Sunburst+Striped or Sunburst+Bomb upgrades every tile of that color into boosters (+600 / +650), and Sunburst+Sunburst executes a full 64-tile Solar Sweep (+800).',
      },
      {
        q: 'How do cascade multipliers, frost layers, and three-star ratings work?',
        a: 'Every wave inside a chain reaction multiplies cleared tiles by 20 × min(6, wave) points and shattered frost layers by 60 × min(6, wave) points. Clearing a garden adds +150 points per remaining move plus +250 purity points if you never used +5 & Bomb. Zero-rescue clears with at least five leftover moves or 3,200+ final points earn three gold stars; finishing with two or more leftover moves or achieving a ×3+ peak cascade earns two stars; all other completed gardens earn one star.',
      },
      {
        q: 'Can a Bloom Cascade board ever deadlock with no valid swaps?',
        a: 'No. Both initial generation and post-cascade settlement verify playable swaps automatically. Every starting board across all 100 Campaign Gardens and 1,000+ Daily UTC dates opens with zero pre-existing matches and at least one legal move. If cascades ever leave zero valid swaps, the engine performs a deterministic anti-deadlock shuffle that preserves every Striped Petal, Blossom Bomb, and Rainbow Sunburst already on the bed while guaranteeing a fresh legal opening.',
      },
      {
        q: 'What is the difference between Daily UTC mode and the 100 Campaign Gardens?',
        a: 'Daily mode hashes the exact YYYY-MM-DD UTC calendar date with FNV-1a and Mulberry32 across more than a thousand consecutive dates with zero cycle aliasing, cycling Clear Frost, Collect Petals, and Target Score across five or six emblems and 20–23 moves. Campaign Gardens unfold across 100 deterministic stages—moving from five hues on Gardens 1–24 to six hues on Gardens 25–100, introducing reinforced two-layer thick frost from Garden 34 onward across all six frost patterns and six garden titles.',
      },
    ],
  },
  {
    slug: 'botanical-mahjong',
    game: 'botanical-mahjong',
    title: 'Botanical Mahjong — Free Daily Shanghai Solitaire Game',
    h1: 'Botanical Mahjong',
    metaDescription:
      'Play Botanical Mahjong free online: 100% solvable 3D Shanghai mahjong solitaire with 100 campaign gardens, daily UTC boards, and colorblind-safe tiles.',
    shortDescription:
      'Clear layered 3D ivory-and-jade botanical mahjong tiles across six Shanghai formations, 100 Campaign Gardens, and 108-tile Daily UTC deals.',
    howToPlay: [
      'Inspect the three-dimensional botanical tabletop and tap or click any two open matching tiles to lift them off the stack with a crisp ceramic clack. Under authentic Shanghai half-unit occlusion rules, a tile is playable whenever zero pieces sit above any quarter of its footprint and at least one horizontal edge—either its left edge or its right edge on the same elevation layer—remains completely unobstructed.',
      'Pair identical faces across the five standard families of the 144-tile botanical deck: Bamboo stalks numbered 1 through 9 (with Bamboo 1 carrying a jade blossom crest), blue Seeds medallions numbered 1 through 9, crimson Petals serif seals numbered 1 through 9, purple compass Winds (N, E, S, and W), and the three elemental Dragons—Sun (Su), Dew (Dw), and Moss (Ms).',
      'Watch closely for the two special wildcard bonus groups marked with tinted corner pills. Any of the four golden Season tiles—Spring (S1), Summer (S2), Autumn (S3), or Winter (S4)—pairs legally with any other Season tile, and any of the four rose Blossom tiles—Plum (F1), Orchid (F2), Lotus (F3), or Mum (F4)—pairs legally with any other Blossom tile, awarding a higher 160-point base payout.',
      'Build consecutive clears to climb your streak bonus while peeling upper strata down to the linen base. Standard matches pay 100 base points and bonus Season or Blossom matches pay 160 base points; each consecutive match adds +20 streak points (capped at eight streak steps for +160), plus an elevation bonus equal to the combined layer heights of both cleared tiles multiplied by 15.',
      'Switch effortlessly between today’s synchronized 108-tile Daily UTC challenge and the 100-stage Gardens campaign using the top pill control. Toggle Free (key F) to dim every blocked piece for instant contrast, press Hint (key H) to spotlight the highest-elevation open match, step backward up to 80 moves with Undo (keys Z or U), or invoke your once-per-board Sunbeam Shuffle (key S) to re-deal remaining tiles into a forward-verified solvable arrangement.',
    ],
    strategy: [
      'Prioritize upper-elevation peaks and long horizontal rows before harvesting comfortable corner duplicates on layer zero. Because every tile on layer z+1 can lock up to four half-offset neighbors underneath it, peeling high stacks early multiplies your branching choices—and earns extra (zA + zB) × 15 elevation points on every high-tier pair.',
      'Pause whenever three copies of the same face sit exposed at once. Clearing the wrong two leaves the third stranded until its fourth twin surfaces beneath a deep pyramid. Compare which two open copies unlock buried upper-layer tiles or shorten a dense horizontal line, and always clear the pair that exposes fresh faces rather than the pair sitting harmlessly on the rim.',
      'Treat four-of-a-kind exposures as immediate safe clears. Whenever all four copies of a Bamboo, Seed, Petal, Wind, or Dragon face—or all four Seasons (S1–S4) or all four Blossoms (F1–F4)—stand free simultaneously, removing both pairs carries zero risk of stranding a partner and rapidly opens congested edges across Pagoda Courtyard and Botanical Turtle.',
      'Protect your pure-clear rating and speed bonus on timed sanctuaries. Finishing without using Sunbeam Shuffle awards a +400 purity bonus alongside a speed bonus of three points per second under 3.5 seconds per starting tile, and clearing with zero shuffles and at most one hint secures all three gold stars. If you spot a trap two moves late, Undo rewinds cleanly without spending your shuffle charge.',
      'Use the Free highlight button (key F) during dense mid-game positions on 120-tile Pagoda Courtyard or 144-tile Botanical Turtle boards. Dimming blocked pieces instantly exposes half-unit overhangs where a single offset tile quietly pins two neighbors along the center ridge, letting you dismantle bottleneck shelves in strict top-down order.',
    ],
    faq: [
      {
        q: 'Are all 100 Campaign Gardens and every Daily UTC board in Botanical Mahjong guaranteed solvable?',
        a: 'Yes. Every single Campaign Garden (Levels 1 through 100) and every Daily UTC deal is constructed using a reverse-pair top-down peeler and then verified independently by a forward occlusion-graph solver that has zero knowledge of the construction order. Each opening layout also guarantees at least three immediately open matching pairs, and the six formations pair with seven coprime garden titles (gcd of 6 and 7 equals 1) so all 42 formation-and-title combinations appear evenly with zero modulo aliasing.',
      },
      {
        q: 'How do the 3D free-tile occlusion rules and Season/Blossom wildcard pairs work?',
        a: 'Each tile occupies a 2×2 half-unit footprint on its elevation layer. A tile is free only when no active tile on the layer directly above overlaps any part of its footprint and either its left edge or its right edge on the same layer is completely open. Standard suits—Bamboo 1–9, Seeds 1–9, Petals 1–9, Winds N/E/S/W, and Sun/Dew/Moss Dragons—require identical matches, while any Season (S1–S4) matches any Season and any Blossom (F1–F4) matches any Blossom.',
      },
      {
        q: 'What happens if I run out of open pairs, and how does Sunbeam Shuffle work?',
        a: 'Because removing pairs in a suboptimal order can still strand matching twins underneath each other, you have two recovery tools. Undo steps backward up to 80 moves so you can try a different branch before a trap forms. Once per board, Sunbeam Shuffle & Reveal (key S) collects all remaining active tiles, redistributes their exact pairs into a guaranteed forward-solvable arrangement—even unstacking pathological vertical towers—and immediately highlights an open pair. Once spent, Sunbeam Shuffle stays used even if you undo later moves.',
      },
      {
        q: 'How are scores, bonuses, and three-star ratings calculated in Botanical Mahjong?',
        a: 'Standard pairs award 100 base points and Season or Blossom pairs award 160 base points, plus +20 per consecutive match step (up to +160 at streak 9+) and (layerA + layerB) × 15 elevation bonus. Clearing the entire board adds a +400 no-shuffle purity bonus plus a speed bonus equal to max(0, round((totalTiles × 3.5 − elapsedSeconds) × 3)). Three stars require zero shuffles and at most one hint; two stars require either zero shuffles or at most three hints; all other clears earn one star.',
      },
    ],
  },
  {
    slug: 'meadow-freecell',
    game: 'meadow-freecell',
    title: 'Meadow FreeCell — Free Daily Botanical Solitaire Game',
    h1: 'Meadow FreeCell',
    metaDescription:
      'Play Meadow FreeCell free online: 100% solvable 52-card botanical FreeCell solitaire with 100 campaign deals, daily UTC boards, and smart supermoves.',
    shortDescription:
      'Solve 100% verified 52-card botanical FreeCell solitaire across 100 Campaign Gardens and Daily UTC deals with smart supermoves and a 1× 5th Gold FreeCell.',
    howToPlay: [
      'Start every Meadow FreeCell deal with all 52 standard playing cards dealt face-up into eight tableau cascades—four columns of seven cards on the left and four columns of six cards on the right. Because every card is visible from move one, pure tactical foresight replaces hidden-deck guesswork. Your objective is to assemble all four suit foundations in ascending order from Ace through King across Spades (♠), Hearts (♥), Clubs (♣), and Diamonds (♦).',
      'Build descending alternating-color runs across the eight tableau cascades by placing Warm suits (Hearts ♥ and Diamonds ♦) onto Cool suits (Spades ♠ and Clubs ♣), or Cool onto Warm, stepping down strictly by one rank—for instance, resting a six of Hearts onto a seven of Clubs or seven of Spades. Any single exposed top card may also rest temporarily inside one of the four open FreeCell wells along the upper-left ledge.',
      'Move multi-card ordered sequences in a single gesture using authentic Smart Supermove arithmetic. The engine automatically computes your exact legal stack capacity using (1 + emptyFreeCells) × 2^(emptyTargetableCascades): whenever you drop a sequence onto an occupied cascade, every empty cascade doubles your transfer power; whenever you drop a sequence into an empty cascade, that destination column cannot act as a staging buffer, reducing the exponent by one.',
      'Enjoy brisk, safe pacing thanks to Safe Auto-Foundation Glide. Aces and 2s glide automatically to their home wells the moment they become exposed, while cards of rank three or higher auto-glide only after both opposite-color foundations have already reached at least rank minus one—ensuring an automatic promotion never steals a card you still need as a tableau stepping stone. Tap any playable card or run for 1-Tap Smart Move, or drag stacks directly with live green target halos.',
      'Switch between today’s globally synchronized Daily UTC deal and the 100-stage Gardens campaign using the top pill switch. Toggle the 4-Color Botanical Deck (button 4-Col or key C) to color-code all four suits independently, press Hint (key H) to highlight the strongest heuristic play, rewind freely with unlimited Undo (keys Z or U), or activate your once-per-deal 5th Gold FreeCell (key G) to unlock a gleaming fifth reserve slot and reveal the top move.',
    ],
    strategy: [
      'Keep at least two FreeCells open throughout the opening and mid-game whenever possible. Each occupied FreeCell shrinks your Smart Supermove ceiling dramatically—dropping from four empty cells (capacity five with zero empty columns) down to zero empty cells (capacity one) locks multi-card transfers immediately. Park cards in FreeCells only when doing so unburies a low Ace, two, or three, or opens an empty cascade column.',
      'Race to vacate your first empty cascade column early, then guard it like a vault. Remember the exponential power of the supermove formula: one empty cascade doubles your movable sequence size, and two empty cascades quadruple it. Resist dumping an uncoordinated mid-rank card into an open column unless it directly chains into a foundation ascent or lets you park a King carrying a long alternating run.',
      'Audit buried Aces and 2s during your very first scan before touching a single card. Identify which column traps the deepest Ace or 2—especially inside Grand Arboretum deals (Levels 76 through 100), where low cards sit deliberately deep—and map a three-to-five-move excavation lane toward that column rather than chasing surface pairings that merely shuffle upper cards sideways.',
      'Watch Safe Auto-Foundation thresholds when deciding whether to promote a three, four, or five manually. Because Meadow FreeCell auto-glides a card of rank three or higher only after both opposite-color foundations reach rank minus one, keeping a red four temporarily on the tableau lets you catch a stranded black three if needed. Conversely, evening out both opposite-color foundations unlocks cascading automatic glides that clear cluttered tables rapidly.',
      'Aim for pure four-cell clears under 120 moves to capture three gold stars and peak leaderboard scores. Finishing without activating the 5th Gold FreeCell earns a +500 pure mastery bonus alongside an efficiency bonus of ten points per move under 115 and a speed bonus of three points per second under six minutes. Whenever an aggressive line backfires, unlimited Undo lets you step back cleanly without touching your fifth cell.',
    ],
    faq: [
      {
        q: 'Are all 100 Campaign Gardens and every Daily UTC deal in Meadow FreeCell guaranteed solvable without the 5th Gold FreeCell?',
        a: 'Yes. Every single Campaign deal from Level 1 through Level 100 and more than 1,000 consecutive Daily UTC deals are generated deterministically via FNV-1a and Mulberry32 and independently verified by an automated best-first FreeCell solver using only the four standard FreeCells—zero 5th Gold FreeCell rescue required. Four progressive tiers (Meadow Breeze, Sunlit Terrace, Botanical Grove, and Grand Arboretum) pair with seven coprime garden titles so all 28 tier-and-title combinations rotate evenly with zero modulo aliasing.',
      },
      {
        q: 'How does the exact Smart Supermove capacity formula differ between occupied and empty destination cascades?',
        a: 'Meadow FreeCell calculates maximum movable run length with the exact FreeCell rule (1 + emptyFreeCells) × 2^(emptyTargetableCascades). When moving a valid alternating descending sequence onto an occupied cascade, every empty cascade acts as a temporary buffer. When moving into an empty cascade, that target column cannot simultaneously serve as a staging buffer, so the engine subtracts one empty column from the exponent—preventing illegal over-sized transfers into blank columns.',
      },
      {
        q: 'When does Safe Auto-Foundation Glide trigger, and can it ever ruin a tableau move?',
        a: 'Safe Auto-Foundation Glide never breaks a needed tableau parent. Aces (rank 1) and 2s (rank 2) glide home automatically as soon as their suit foundation is ready. Any card of rank 3 or higher auto-glides strictly when both opposite-color foundations have already reached at least rank minus one—meaning neither opposite-color card one rank lower can still exist on the tableau needing that card as a landing spot.',
      },
      {
        q: 'How do unlimited Undo, the 5th Gold FreeCell Rescue, and scoring stars interact?',
        a: 'Undo (keys Z or U) lets you step backward across your entire move history without any move cap. Once per deal, activating the 5th Gold FreeCell (key G) opens a fifth reserve slot for the remainder of that deal and spotlights the strongest available move; once unlocked, that fifth cell remains monotonically active even if you undo back to earlier moves. Live board score equals 100 points per foundation card plus 15 points per ordered cascade pair; clearing adds +500 pure four-cell bonus, max(0, (115 − moves) × 10) efficiency bonus, and max(0, round((360 − elapsedSeconds) × 3)) speed bonus. Three stars require zero rescue and at most 120 moves; two stars require either zero rescue or at most 145 moves.',
      },
    ],
  },
  {
    slug: 'spider-bloom',
    game: 'spider-bloom',
    title: 'Spider Bloom — Free Daily Botanical Spider Solitaire',
    h1: 'Spider Bloom',
    metaDescription:
      'Play Spider Bloom free online: 104-card botanical Spider Solitaire with 1, 2, and 4-suit modes, 100 campaign gardens, daily deals & Golden Pocket.',
    shortDescription:
      'Master 104-card botanical Spider Solitaire across 1, 2, and 4-suit tiers, 100 Campaign Gardens, and Daily UTC deals with smart moves and a 1× Golden Pocket.',
    howToPlay: [
      'Begin every Spider Bloom deal with 104 playing cards drawn from two complete decks (eight sets of thirteen ranks from Ace through King). Fifty-four cards populate ten tableau columns at opening—six cards each in the four leftmost columns and five cards each in the six rightmost columns, with every column’s top card revealed and the remaining forty-four cards face-down—while fifty Stock cards wait in five ten-card rows in the upper-left stack. Your objective is to assemble all eight complete King-through-Ace same-suit runs.',
      'Build descending stacks across the ten tableau lanes by moving any exposed card onto a card exactly one rank higher regardless of suit, or into any blank column. Whenever multiple face-up cards form a contiguous descending sequence of the exact same suit—such as ten, nine, and eight of Emerald Leaf Spades—the entire matched chain glides together as one movable unit. Dimmed face-up cards above a suit break stay parked until you clear the cards resting over them.',
      'Complete a contiguous thirteen-card same-suit run from King down to Ace and watch it automatically blossom into one of the eight golden Trophy slots across the upper rail, rewarding an immediate +250 score burst and flipping any hidden card newly uncovered beneath that column. Clearing all eight trophy slots wins the deal and triggers a celebratory botanical card waterfall.',
      'Tap the Stock pile, click Deal, or press D whenever you need fresh cards to distribute ten face-up cards—one onto each column. Following classic Spider discipline, all ten tableau columns must hold at least one card before a Stock row can be dealt whenever ten or more cards occupy the tableau; any empty column flashes gold with a FILL cue if you attempt to deal prematurely. In a late seven-run endgame where fewer than ten tableau cards remain, dealing is permitted immediately so no board can ever deadlock.',
      'Switch effortlessly between today’s synchronized Daily UTC challenge and the 100-stage Gardens campaign using the top pill switch. Inside Gardens, navigate Levels 1–35 (1-Suit Emerald, eight sets of Spades), Levels 36–75 (2-Suit Leaf & Rose, four Spades and four Hearts), and Levels 76–100 (4-Suit Royal Bloom, two sets of all four suits)—or press S to leap straight to the next suit tier. Use Hint (H) for heuristic guidance, unlimited Undo (U or Z) to rewind any step, or ★ Pocket (G) once per board to unlock the Golden Pocket reserve slot for any single top card.',
    ],
    strategy: [
      'Prioritize turning over face-down cards ahead of neat-looking horizontal shuffles. Every newly exposed card expands your information horizon, creates fresh landing ranks, and brings you closer to opening an empty column—the single most powerful tactical asset in two-deck Spider Solitaire. When choosing between two equally ranked landing spots, always favor the move that flips a hidden card or extends a pure same-suit chain.',
      'Treat open tableau columns like precious conservatory workbenches rather than permanent King parking lots. Moving an off-suit run temporarily into an empty column lets you split tangled ranks, marry matching suits into long movable chains, and then vacate that column again before the next Stock deal. Only park a King in a blank lane when it anchors a substantial same-suit run or when no lower off-suit cards still need sorting space.',
      'Build same-suit sequences whenever possible, especially in 2-Suit Leaf & Rose and 4-Suit Royal Bloom boards. Mixed-suit descending piles keep cards tidy on the surface but freeze every card beneath the suit seam until you relocate the upper tail elsewhere. If you must make an off-suit placement to expose a face-down card, prefer stacking a higher-rank sequence onto a column that already holds an off-suit break rather than polluting a pristine single-suit pillar.',
      'Milk every productive tableau reorganization before pressing Deal on one of your five Stock rows. Dealing ten random-rank cards across all ten lanes simultaneously buries active sequences and multiplies suit breaks; spending two extra moves beforehand to consolidate same-suit chains or finish a near-complete K→A run often prevents a messy mid-game jam.',
      'Target pure, no-pocket victories near or under par to capture three gold stars and maximum scores. Completing a board without unlocking the Golden Pocket earns a +600 pure mastery bonus on top of 250 points per K→A run, 15 points per same-suit link, 5 points per revealed card beyond the opening ten, an efficiency bonus of max(0, (par + 35 − moves) × 12), and a speed bonus of max(0, round((480 − elapsedSeconds) × 2.5)). Save the once-per-board Golden Pocket strictly for genuine late-game bottlenecks after all five Stock deals are spent.',
    ],
    faq: [
      {
        q: 'How are the 104 cards distributed across 1-Suit, 2-Suit, and 4-Suit modes in Spider Bloom?',
        a: 'Every Spider Bloom deal contains exactly 104 cards (eight complete Ace-to-King sequences), dealt as 54 tableau cards across ten columns (four columns of six cards and six columns of five cards, top card face-up) plus 50 Stock cards in five ten-card deals. 1-Suit Emerald (Gardens Levels 1–35) uses eight sets of Spades; 2-Suit Leaf & Rose (Levels 36–75) splits evenly into four sets of Spades and four sets of Hearts; 4-Suit Royal Bloom (Levels 76–100) deals two sets each of Spades, Hearts, Clubs, and Diamonds.',
      },
      {
        q: 'Why does dealing from the Stock sometimes flash empty columns with a FILL cue?',
        a: 'Spider Bloom enforces the authentic Spider Stock rule: whenever ten or more cards occupy the tableau, every one of the ten columns must contain at least one card before dealing a ten-card Stock row. If any column is blank, tapping Stock or Deal highlights the empty lane in amber with a FILL cue until you place a card there. Only in the rare late-game scenario where fewer than ten total cards remain on the tableau does the engine permit dealing directly so you can never get deadlocked.',
      },
      {
        q: 'Are all 100 Campaign Gardens and Daily UTC deals deterministic and genuinely solvable?',
        a: 'Yes. Every Campaign Garden (Levels 1 through 100) and more than 1,000 consecutive Daily UTC deals are generated deterministically via FNV-1a and Mulberry32 using reverse-constructive Spider synthesis—starting from eight completed K→A runs and reversing legal moves and five Stock pulls into the exact opening deal. Daily UTC editions pair three suit tiers with seven coprime conservatory titles so all 21 tier-and-title combinations cycle evenly with zero modulo aliasing.',
      },
      {
        q: 'How do unlimited Undo, the Golden Pocket Rescue, and star ratings work together?',
        a: 'Undo (keys U or Z) rewinds your entire move history with no cap, faithfully restoring moved runs, newly hidden face-down cards, dealt Stock rows, and collapsed K→A trophy sequences with exact 104-card conservation. Activating ★ Pocket (key G) once per board unlocks a single reserve slot for any top tableau card and highlights the strongest play; once unlocked, the Golden Pocket remains monotonically active across subsequent undos and resets only when you start or restart a deal. Three stars require zero Golden Pocket use and moves at or below par + 25; two stars require either zero rescue or moves at or below par + 65.',
      },
    ],
  },
  {
    slug: 'meadow-sudoku',
    game: 'meadow-sudoku',
    title: 'Meadow Sudoku — Free Daily Zero-Guessing Botanical Sudoku',
    h1: 'Meadow Sudoku',
    metaDescription:
      'Play Meadow Sudoku free: zero-guessing 9×9 botanical Sudoku with 100 campaign gardens, daily UTC boards, auto-pruning pencil marks, and logic hints.',
    shortDescription:
      'Solve zero-guessing 9×9 botanical Sudoku across 100 Campaign Gardens and Daily UTC boards with auto-pruning pencil marks, Smart Logic Hints, and 1× Sunbeam Reveal.',
    howToPlay: [
      'Complete the classic 9×9 botanical grid so every horizontal row, every vertical column, and each bold-bordered 3×3 garden box contains the digits 1 through 9 with zero repeats. Starting givens appear in bold serif charcoal on warm stone cells and remain permanently locked, while your own entries appear in crisp forest green on ivory squares so you can always distinguish fixed clues from deduced placements at a glance.',
      'Select any open square by tapping it on the canvas or steering across the grid with Arrow keys or WASD, then enter a digit using the tactile number pad or keys 1 through 9. Selecting a cell immediately tints its peer row, column, and 3×3 box in soft sage and highlights every matching digit across the entire board—along with matching micro-digits inside pencil-mark cells—making cross-hatching fast and calm.',
      'Switch on Notes (key N) whenever you want to jot 3×3 pencil-mark candidates inside empty squares without committing a final answer. Whenever you later place a confirmed digit in any square, Meadow Sudoku automatically prunes that digit from every unlocked peer note in the same row, column, and 3×3 box—and restores those exact notes cleanly if you press Undo (U, Z, or Ctrl+Z).',
      'Watch the remaining-count pip beneath each numeral button on the pad count down toward zero; once all nine accurate placements of a digit stand on the grid, that button settles into a calm dimmed state marked with a checkmark. If an entry conflicts with a peer or disagrees with the unique solution, the cell flashes soft rose with a gentle horizontal shake and logs a mistake without locking you out from erasing (E, Backspace, Delete, or ⌫) or undoing.',
      'Flip between today’s synchronized Daily UTC board and the 100-stage Gardens campaign using the upper mode switch. Campaign Gardens progress smoothly through Gentle (Levels 1–25, 38–42 givens, 5:00 par), Meadow (Levels 26–55, 32–36 givens, 8:00 par), Canopy (Levels 56–85, 28–31 givens, 11:00 par), and Master (Levels 86–100, 24–27 givens, 15:00 par). Press Hint (H) for a non-mutating deduction explanation or tap Sunbeam Reveal (B, once per board) to lock one logically forced cell with golden petals.',
    ],
    strategy: [
      'Open every board with systematic digit-by-digit cross-hatching before scribbling full candidate lists. Tap an already placed digit—or select a square holding that numeral—to light up all matching instances across the grid, then scan the remaining 3×3 boxes to see where two rows and two columns squeeze that numeral into a single Hidden Single square.',
      'Keep your pencil marks disciplined by entering notes mainly inside boxes where a numeral fits only two or three squares (often called Snyder notation). Because Meadow Sudoku highlights matching micro-digits whenever you focus a matching numeral and automatically clears peer notes upon placement, clean sparse notation makes Pointing Pairs and Box-Line Reductions jump right off the parchment.',
      'When singles dry up on Meadow, Canopy, or Master gardens, inspect intersections between 3×3 boxes and lines before scanning whole rows for pairs. If all remaining spots for a digit inside one box sit along a single row or column, that Pointing Pair or Triple forbids the digit elsewhere along that line; conversely, if a row or column confines a digit solely to one box, Box-Line Reduction clears that digit from the rest of the box.',
      'Look for Naked Pairs—two open cells sharing the exact same two candidates inside a shared row, column, or 3×3 box—whenever Canopy or Master puzzles tighten. Even though you do not yet know which cell holds which numeral, locking both digits to those two squares strips them from every other peer in that house and frequently cascades straight into fresh Naked Singles.',
      'Aim for pure, zero-mistake finishes within par to capture three gold stars and peak scores. Each accurate player placement adds 50 points, every completed row, column, or 3×3 box awards a 150-point ripple bonus, and mistakes subtract 40 points. Finishing without Sunbeam Reveal grants a 400-point pure-logic bonus, zero mistakes add a 350-point clean bonus, and finishing ahead of your tier par adds two speed points per saved second. Save Sunbeam Reveal strictly as an emergency nudge—once spent, its locked cell remains fixed even if you undo earlier steps.',
    ],
    faq: [
      {
        q: 'Are all 100 Campaign Gardens and Daily UTC boards genuinely zero-guessing with a single unique solution?',
        a: 'Yes. Every single Campaign Garden (Levels 1 through 100) and more than 1,000 consecutive Daily UTC editions are synthesized deterministically and verified by both an exact backtracking uniqueness counter (strictly 1 solution) and a pure human-logic solver restricted to Naked Singles, Hidden Singles, Pointing Pairs/Triples, Box-Line Reduction, and Naked Pairs—never guessing or bifurcation.',
      },
      {
        q: 'How do the four difficulty tiers and seven garden titles scale across Campaign and Daily modes?',
        a: 'Campaign Gardens advance across Gentle (Levels 1–25, 38–42 givens, 300s par), Meadow (Levels 26–55, 32–36 givens, 480s par), Canopy (Levels 56–85, 28–31 givens, 660s par), and Master (Levels 86–100, 24–27 givens, 900s par). Both modes pair those four tiers with seven coprime botanical titles—Clover Meadow, Sunlit Conservatory, Willow Brook, Wildflower Glade, Cedar Solarium, Amber Orchard, and Fern Hollow—producing all 28 rotating combinations with zero cycle aliasing.',
      },
      {
        q: 'How do Smart Logic Hints differ from the once-per-board Sunbeam Reveal?',
        a: 'Smart Logic Hint (key H) never mutates the grid: it first flags any incorrect player entry, then highlights the exact cells and unit for the next logical deduction—naming whether it is a Naked Single, Hidden Single, Pointing Pair, Box-Line Reduction, or Naked Pair. Sunbeam Reveal (key B, once per board) commits and permanently locks one logically forced cell with a golden sunbeam pip and prunes conflicting peer notes; once activated, it remains monotonically used and locked across subsequent Undo steps until you reset or switch boards.',
      },
      {
        q: 'Does placing a digit automatically clean up pencil-mark notes, and does Undo restore them?',
        a: 'Yes. Whenever you enter a digit on an open square, Meadow Sudoku automatically removes that numeral from all unlocked pencil-mark notes in the same row, column, and 3×3 box. Pressing Undo (U, Z, or Ctrl+Z) has no move cap and restores both the erased cell and every peer note that placement had pruned, while keeping your mistake counter fair and preserving any Sunbeam-revealed locked cell.',
      },
    ],
  },
  {
    slug: 'clover-klondike',
    game: 'clover-klondike',
    title: 'Clover Klondike — Free Daily Botanical Klondike Solitaire',
    h1: 'Clover Klondike',
    metaDescription:
      'Play Clover Klondike free: 52-card Draw-1 and Draw-3 botanical solitaire with 100 winnable deals, daily UTC boards, smart hints, and 1× Golden Pocket.',
    shortDescription:
      'Play authentic 52-card Draw-1 and Draw-3 Klondike Solitaire across 100 guaranteed-winnable botanical gardens and daily UTC deals with 4-color linen cards and 1× Golden Pocket.',
    howToPlay: [
      'Arrange a full 52-card deck onto four upper-right suit foundations ascending from Ace through King for Spades, Hearts, Clubs, and Diamonds. Each opening deal places 28 cards across seven sloped tableau columns holding one through seven cards left to right—with the bottom zero through six cards hidden face down and the top card exposed—while the remaining 24 face-down cards wait inside the upper-left Stock pile.',
      'Build descending alternating-color sequences across the seven tableau lanes by placing warm suits (Hearts and Diamonds) atop cool suits (Spades and Clubs) one rank higher, such as a Crimson Rose Queen beneath an Emerald Leaf King. Any contiguous face-up alternating run transfers together as a single stack, revealing buried face-down cards automatically whenever you vacate the card resting above them. Empty tableau columns strictly accept only Kings or King-headed alternating runs.',
      'Tap the Stock pile, click Draw, or press key D to turn cards into the Waste pile according to the active tier rule: Sunlit Meadow (Campaign Levels 1–50) deals crisp Draw-1 singles, whereas Royal Conservatory (Campaign Levels 51–100) deals fanned Draw-3 triples where only the rightmost top waste card is playable while exposed left strips show both rank and suit pip cleanly. Clicking an empty Stock recycles the entire Waste back into Stock in exact original order with unlimited passes.',
      'Move cards effortlessly with 1-Tap Smart Move—tapping any playable waste, pocket, or tableau card sends it to its highest-value legal destination automatically—or drag single cards and valid alternating stacks directly onto highlighted green landing targets. Safe Auto-Foundation Glide promotes Aces, Twos, and protected higher ranks whose opposite-color parents already rest on foundations, and once every face-down card flips open and the deck is cleanly sweepable, an Auto-Complete button sweeps all remaining cards home.',
      'Toggle freely between today’s shared UTC calendar challenge and the 100-stage campaign ladder via the header selector. Tap Hint (key H) to spotlight a strong legal play without altering cards, tap Undo (keys U, Z, or Ctrl+Z) with unrestricted history to test alternate lines, press C to swap between 4-Color Botanical and Classic 2-Color suit palettes, or unlock the single-use Golden Pocket (key G) to shelter any exposed tableau or waste card.',
    ],
    strategy: [
      'Prioritize moves that uncover face-down tableau cards over cosmetic transfers between exposed stacks, especially inside the deepest right-hand columns holding five or six hidden cards. Opening buried ranks early expands your active card pool, exposes low Aces and Twos sooner, and prevents late-game bottlenecks where a crucial mid-rank card stays trapped beneath a tall face-down column.',
      'Resist emptying a tableau column prematurely unless a reachable King—either sitting atop a buried column or resting cleanly in the Waste pile—is ready to claim the vacancy immediately. Leaving a bare column empty without a King gains no holding power under authentic Klondike rules, whereas moving a King off a hidden card into an empty lane unlocks both a fresh face-down reveal and a permanent 13-rank anchor.',
      'In Draw-3 Royal Conservatory deals (Levels 51–100 and alternating Daily UTC boards), treat the 24-card Stock as an ordered cycle of triplets rather than isolated cards. Playing a single card from the Waste shifts the alignment of every downstream triplet on the next recycle pass—so when two choices exist, favor the Waste play that brings a blocked Ace, King, or needed alternating parent into the third exposed slot on the following pass.',
      'Keep both opposite-color foundations advancing at a balanced tempo instead of rushing one suit far ahead of the others. Clover Klondike’s Safe Auto-Foundation Glide intentionally leaves mid-rank cards on the tableau whenever an opposite-color card one rank lower still needs a landing perch—mirror that discipline manually before sending a 6, 7, or 8 upward so you never strand a critical cross-color link.',
      'Pursue clean, par-beating solves without touching the Golden Pocket to maximize both your point total and star badge. Live scoring awards +100 points per foundation card (up to 5,200), +20 points for every face-up reveal beyond the opening seven cards, and +10 points per valid alternating tableau pair. Clearing without Golden Pocket earns a +500 pure bonus, beating par + 30 adds 12 efficiency points per saved move, and finishing under 360 seconds adds 3 speed points per second—with 3 stars awarded for pure finishes within par + 25 moves.',
    ],
    faq: [
      {
        q: 'Are every one of the 100 campaign deals and UTC calendar Klondike boards guaranteed winnable without Golden Pocket?',
        a: 'Yes. Every single stage across the 100-level campaign (Levels 1–50 Draw-1 Sunlit Meadow and Levels 51–100 Draw-3 Royal Conservatory) alongside over a thousand sequential UTC calendar layouts is synthesized deterministically by unwinding finished foundations backward and re-checked forward under strict 52-card Klondike legality—including King-only empty columns and exact-order Stock recycles—confirming 100% clean solvability without ever opening the Golden Pocket.',
      },
      {
        q: 'How do Draw-1 Sunlit Meadow and Draw-3 Royal Conservatory differ across Campaign and Daily play?',
        a: 'Draw-1 deals one Stock card at a time into the Waste pile with campaign pars ranging from 90 to 102 moves across Levels 1–50, while Draw-3 fans up to three cards per Stock pull (only the rightmost top card playable, with rank and suit visible on the left strips) and carries campaign pars of 118 to 130 moves across Levels 51–100. Daily UTC boards alternate Draw-1 and Draw-3 day by day across seven coprime conservatory names—Clover Veranda, Sunlit Glasshouse, Dewdrop Terrace, Amber Orangery, Fern Courtyard, Rosewood Pavilion, and Botanical Atrium—producing all 14 tier-title pairings with zero modulo aliasing.',
      },
      {
        q: 'How does the once-per-deal Golden Pocket work, and what happens if I press Undo afterward?',
        a: 'Activating Golden Pocket (button ★ Pocket or key G/P) opens one temporary golden reserve slot in the upper dock capable of holding any single top tableau card or playable top waste card whenever a tight line needs one extra buffer. Once unlocked, Golden Pocket remains monotonically used and open across subsequent unlimited Undo steps—restoring every card cleanly with exact 52-card conservation without allowing a second free rescue on the same deal.',
      },
      {
        q: 'Can I switch between the 4-Color Botanical Deck and Classic 2-Color cards, and when does Auto-Complete appear?',
        a: 'Yes. Press key C, tap the desktop 4-Col/2-Col toolbar button, or toggle the deck switch inside the Help dialog to flip instantly between 4-Color Botanical ink (Emerald Leaf Spades, Crimson Rose Hearts, Slate Clover Clubs, Amber Sunburst Diamonds) and Classic 2-Color ink while preserving identical alternating warm-on-cool stacking rules. Auto-Complete appears automatically once every tableau card is face up and the Stock/Waste is empty or cleanly sweepable in Draw-1 or single-card Waste endgames.',
      },
    ],
  },
  {
    slug: 'meadow-2048',
    game: 'meadow-2048',
    title: 'Meadow 2048 — Free Daily Botanical 2048 Merge Puzzle',
    h1: 'Meadow 2048',
    metaDescription:
      'Play Meadow 2048 free: botanical 2048 merge puzzle with 100 campaign gardens, daily UTC goals, Classic Endless, smart hints, undo, and 1× Sunbeam Prune.',
    shortDescription:
      'Slide and merge matching botanical tiles from Seed 2 to Golden Lotus 2048 and Eternal Canopy 8192 across 100 campaign gardens, daily UTC goals, and Classic Endless.',
    howToPlay: [
      'Slide every movable tile across the greenhouse bed together in one cardinal direction by swiping anywhere on the board, dragging with a mouse, or pressing Arrow keys or WASD. Whenever two matching tiles collide along the slide direction, they fuse into the next botanical tier along the 13-stage ladder: Seed 2, Sprout 4, Clover 8, Fern 16, Daisy 32, Tulip 64, Poppy 128, Iris 256, Orchid 512, Magnolia 1024, Golden Lotus 2048, Solar Crown 4096, and Eternal Canopy 8192.',
      'Strict 2048 single-merge discipline applies on every turn: each tile can fuse at most once per swipe, so a row holding [2, 2, 2, 2] compacts left into [4, 4, 0, 0] rather than collapsing into an 8. Every valid swipe that changes at least one tile position plants a fresh Seed 2 (90% probability) or Sprout 4 (10% probability) into an open plot via a deterministic per-board Mulberry32 stream.',
      'Explore three distinct modes directly from the top mode pill without losing in-progress session runs. Shared Daily UTC goals rotate cleanly through Orchard Daily (4×4, goal 512), Canopy Daily (5×5 with 1 Mossy Stone, goal 1024), and Lotus Daily (5×5 with 1 Mossy Stone, goal 2048); the 100-level Campaign climbs through Meadow (Levels 1–25, 4×4, goal 128 then 256), Orchard (Levels 26–55, 4×4, goal 512), Canopy (Levels 56–85, 5×5 with 2 Mossy Stones, goal 1024), and Master (Levels 86–100, 5×5 with 1 Mossy Stone, goal 2048); and Classic Endless runs a pure 4×4 garden past 2048, 4096, 8192, and 16384 milestones.',
      'Mossy Stones on 5×5 Canopy, Master, and Daily boards act as stationary granite garden boulders that split rows and columns into separate sliding segments—tiles pack cleanly against stones without shifting or merging across them, while board generation guarantees zero dead single-cell pockets and keeps corners stone-free.',
      'Keep momentum flowing with three tactical garden tools built into the action dock: Hint (key H) runs a two-ply evaluation across all four cardinal slides and names the highest-scoring move in the dedicated status strip; multi-step Undo (keys U, Z, or Ctrl+Z, up to 60 steps) restores the exact board, score, move tally, and PRNG seed stream; and once-per-board Sunbeam Prune clears every tile of the lowest active value whenever a garden tightens.',
    ],
    strategy: [
      'Anchor your highest botanical tile firmly inside one chosen corner and restrict almost all slides to the two primary directions that push toward that corner. On standard 4×4 Meadow, Orchard, and Classic Endless grids, building a descending snake along the home edge lets newly spawned Seeds climb steadily into Sprouts, Clovers, and Daisies before folding seamlessly into your anchor chain without displacing the leader.',
      'Keep the home row or column completely filled before sliding perpendicular to your anchor edge so the corner tile never drifts into the center. Accidentally pulling a 256 Iris or 512 Orchid away from its corner opens a gap where a fresh Seed 2 can sprout behind your tallest tile—forcing costly recovery turns that burn through your par budget.',
      'On 5×5 Canopy, Master, and Daily grids containing one or two Mossy Stones, treat each boulder as an extra interior corner rather than a nuisance. Because tiles halt cleanly against stone edges, you can park a high-tier Magnolia 1024 or Orchid 512 safely against a boulder face and feed mid-tier merges into it from perpendicular lanes.',
      'Use Smart Hint (key H) proactively when deciding between two merge directions rather than waiting until the grid is nearly full. The hint heuristic balances empty plot count, row and column monotonicity, neighbor smoothness, corner anchoring, and immediate two-ply merge points—revealing when a quieter zero-merge slide preserves vital breathing room over a greedy merge that breaks your gradient.',
      'Aim for pure, par-beating blooms to maximize your final rating and earn all three stars. Every merge adds the newly formed tile value to your live score, while clearing a Daily or Campaign target awards a +500 pure bonus whenever Sunbeam Prune stayed unused plus +10 par bonus points for each move saved under par. Earning 3 stars requires finishing within par using zero Undo steps and zero Sunbeam Prunes.',
    ],
    faq: [
      {
        q: 'How are the 100 Campaign gardens and Daily UTC Meadow 2048 boards generated?',
        a: 'Every board is synthesized deterministically via 32-bit FNV-1a hashing and Mulberry32 randomness, guaranteeing valid opening moves, zero dead cells boxed in by boulders, and opening sums below one-quarter of the goal tile. All 100 Campaign levels hold unique board signatures and 100 unique conservatory names across Meadow, Orchard, Canopy, and Master tiers, while Daily UTC boards pair three rotating Daily tiers with seven coprime titles (Morning Dew, Bee Trail, Sun Dial, Rain Garden, Moon Bloom, Wild Hedge, and Lotus Pond) plus three de-aliased par-slack rhythms across 1,000+ consecutive days with zero modulo aliasing.',
      },
      {
        q: 'How does the once-per-board Sunbeam Prune work, and how does it interact with Undo?',
        a: 'Activating Sunbeam Prune removes every tile matching the lowest active positive value on the board—such as clearing all 2-value Seeds in one burst—so a jammed grid opens up immediately. If every active tile happens to share that single lowest value, Sunbeam Prune removes only the one lowest tile closest to a corner so the board is never emptied. Triggering Sunbeam Prune seals pre-prune history by clearing the Undo stack and latches rescueUsed permanently for that board, so later Undo steps can never re-grant a second free prune.',
      },
      {
        q: 'Does multi-step Undo replay the same spawned tiles deterministically?',
        a: 'Yes. Each Undo snapshot (up to 60 steps deep via U, Z, or Ctrl+Z) captures the exact board array, score, move counter, max tile, and uint32 Mulberry32 generator state. Stepping back and repeating the exact same directional slide produces the identical spawned tile location and value, while trying a different swipe explores an alternate branch cleanly.',
      },
      {
        q: 'When does a Meadow 2048 board jam or end in a loss?',
        a: 'A board jams only when zero empty cells remain and zero orthogonally adjacent matching positive tiles exist anywhere on the grid (Mossy Stones never merge with tiles). When jammed with Sunbeam Prune still available, a rescue banner offers one-tap Sunbeam Prune, Undo, or Reset; if the grid jams again after Sunbeam Prune has already been spent, the garden withers cleanly and invites a fresh reset.',
      },
    ],
  },
]
