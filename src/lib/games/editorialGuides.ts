import type { GamePage } from '@/lib/games/registry'

export interface DailyCrossLink {
  /** 내부 경로 (예: '/moss-isle', '/daily') */
  href: string
  /** 링크 표시 이름 */
  label: string
  /** 이 클래식과 왜 이어서 해 볼 만한지 짧은 맥락 설명 */
  note: string
}

export interface GameEditorialGuide {
  /** VideoGame JSON-LD용 세분화 장르 (미지정 시 카탈로그/gameMeta 폴백) */
  genre?: string
  /** 게임별 고유 조작·키보드·제스처 해설 소제목 */
  controlsTitle: string
  /** 실제 컴포넌트 코드 기반 조작·취소·키보드 단축키 설명 */
  controls: string
  /** 게임별 고유 규칙·점수·데일리 루프 심화 소제목 */
  mechanicsTitle: string
  /** 실제 엔진 수치·점수식·데일리/연습 차이 해설 */
  mechanics: string
  /** 접근성·모션 감소·저장 정책 소제목 */
  accessibilityTitle: string
  /** prefers-reduced-motion·터치 영역·브라우저 저장 정책 해설 */
  accessibility: string
  /** 기존 page.faq와 겹치지 않는 추가 FAQ (가시 FAQ와 FAQPage JSON-LD에 100% 동시 반영) */
  extraFaq?: readonly { q: string; a: string }[]
  /** 하단(below-the-fold) 세션 확장용 오리지널 데일리 게임 + /daily 맥락 교차 링크 */
  dailyCrossLinks?: readonly DailyCrossLink[]
}

/**
 * 허브 주력 오리지널 게임의 하단(below-the-fold) 고유 에디토리얼 필드 가이드.
 * 각 항목은 실제 게임 컴포넌트·엔진 구현(키보드 이벤트, 감속 모션 분기, 결정론 물리,
 * 데일리 시드, 저장 정책)에 근거해 게임별로 독립 집필하며, 복붙 템플릿 문구를 쓰지 않는다.
 */
export const EDITORIAL_GUIDES: Readonly<Record<string, GameEditorialGuide>> = {
  'sunflower-drop': {
    controlsTitle: 'Slingshot aiming, keyboard precision, and shot memory',
    controls:
      'Drag backward on the dashed pull pad beneath the tower to stretch Mallang into a launch; releasing inside the short cancel zone aborts the jump cleanly so a stray thumb never wastes one of your three tries. On desktop, Tab onto the pull pad and dial in exact shots with ArrowLeft and ArrowRight for angle and ArrowUp and ArrowDown for launch power, then fire with Enter or Space (holding Enter never double-fires) or press Escape to clear the aim. After each attempt, the board keeps your previous keyboard angle and leaves faint dotted arcs across the sunset sky so you can nudge a shot by a single degree instead of guessing from scratch.',
    mechanicsTitle: 'Block weight classes, chain pushes, and deterministic physics',
    mechanics:
      'Every tower in Sunflower Drop resolves on whole-number tile physics rather than jittery ragdoll randomness, which means repeating an identical angle and power reproduces the exact same cascade. Light petal bundles slide readily on glancing hits, dense earth clods demand steeper momentum and topple when struck above their base, and heavy clay pots absorb glancing taps unless you transfer kinetic force along a row of sliding neighbors. Because each of the five gardens grants only three jumps and the sunflower must settle specifically inside the glowing pot column rather than anywhere on the grass strip, winning turns on controlled nudges rather than brute-force smashes.',
    accessibilityTitle: 'Calm motion mode, audio cues, and stateless sessions',
    accessibility:
      'Sunflower Drop honors prefers-reduced-motion by pausing drifting clouds, disabling confetti bursts and bouncy settle hops, skipping stage curtain wipes, and switching victory feedback to calm static highlights. The pull pad exposes an accessible label explaining both touch drag and keyboard keys, while synthesized bloom and bounce audio can be muted directly from the HUD without leaving the board. No cookies, accounts, or browser storage keys are written, so every visit boots cleanly at Garden 1 with any of the five layouts open to replay.',
    extraFaq: [
      {
        q: 'Can I play Sunflower Drop with a keyboard only?',
        a: 'Yes. Focus the pull pad below the board, use ArrowLeft and ArrowRight to tune launch angle, ArrowUp and ArrowDown to adjust power, Escape to cancel an aim, and Enter or Space to jump. Your last keyboard angle stays selected between retries so small one-degree adjustments are effortless.',
      },
    ],
  },
  'fence-garden': {
    controlsTitle: 'Two-phase turns, drag-to-fence, and keyboard shortcuts',
    controls:
      'Every turn in Fence Garden splits cleanly into movement and construction: tap any highlighted blue tile up to two orthogonal steps away (or tap Mallang itself to hold ground), then press anywhere on the 5×5 plot and drag toward the north, east, south, or west edge to drop a wooden fence beside your tile. Sliding back toward your initial touch point cancels the fence without spending the turn, and tapping the small edge dot works identically on trackpads. Keyboard players can step back one move at a time with Z or Backspace, reset the current garden with R, toggle cozy synth audio with M, or dismiss overlays with Escape.',
    mechanicsTitle: 'Par budgets, solver-verified gardens, and UTC Daily streaks',
    mechanics:
      'Unlike classic enclosure puzzles where walls drop freely anywhere on the grid, Fence Garden ties construction directly to Mallang’s current tile—and your own wooden planks immediately block future hops. Gardens 1 through 6 are verified solvable in 3 turns and Gardens 7 through 12 in 4 turns, each with two spare turns as breathing room; when a run falls short, the board traces the exact red leak path a burr still uses and highlights the missing closing edge. Switching to Today loads one of 364 solver-checked UTC Daily gardens shared across all players, letting you chase par turns and build a consecutive-day streak.',
    accessibilityTitle: 'Reduced-motion parity, 44px controls, and local-only saves',
    accessibility:
      'When prefers-reduced-motion is active, Fence Garden tones down hop arcs, idle life motion, and celebration sparkles while keeping reachable-tile blues, burr leak paths, and dashed hint edges crisp and legible. Sound is off-friendly—every state transition communicates visually without requiring audio—and the HUD audio toggle meets 44px touch sizing on 390px mobile screens. Only your unlocked garden index, best turn counts, and daily streak stay in your browser; nothing is transmitted to an external account.',
    extraFaq: [
      {
        q: 'What keyboard shortcuts work in Fence Garden?',
        a: 'Press Z or Backspace to undo one step, R to restart the current garden, M to mute or unmute the synthesized garden audio, and Escape to close an open dialog or cancel an active action.',
      },
    ],
  },
  'plop-landing': {
    controlsTitle: 'Single-input charge ring, cancel drag, and global hotkeys',
    controls:
      'Plop Landing strips platforming down to one analog gesture: press and hold anywhere on the sky canvas to squash Mallang while the circular power ring breathes up and down, then release to launch along the wind-curved dotted preview. If you misjudge a cycle, slide your finger roughly 48 pixels upward before lifting to turn the ring grey and cancel the jump safely. Desktop players have full global keyboard parity—hold Space or Enter to charge, release to leap, press Escape mid-charge to abort, hit R for an instant restart, and press M to toggle the synced splash and streak audio.',
    mechanicsTitle: 'Wind drift, sinking timers, and Perfect streak multipliers',
    mechanics:
      'The first four islands let you calibrate jump distance in calm air; starting at island five, crosswinds bend both your trajectory and the preview dots while a shrinking ring warns that the cloud island is beginning to sink. Because the sink timer pauses the instant you begin holding, starting your charge right upon touchdown buys calm aiming time. Good landings award 1 point and soften your streak by one notch rather than resetting it, whereas bullseye Perfects score 2 points, add half a second of island buoyancy, and climb a multiplier by +0.25 per streak up to ×3—plus +4 bonus points when a long leap skips straight onto a floating star island.',
    accessibilityTitle: 'One-button ergonomics, visual wind cues, and Daily seeds',
    accessibility:
      'Because the entire game operates through a single hold-and-release input, Plop Landing plays comfortably one-handed on 390px phones or via a single switch/Spacebar on desktop. Wind direction is always readable from both the island flag and the bent trajectory arc rather than audio cues alone, and prefers-reduced-motion softens ambient cloud drift and splash particles. Daily mode generates an identical island sequence, wind table, and sunset palette from the UTC date seed so friends compare runs fairly, while Practice deals fresh courses on demand.',
    extraFaq: [
      {
        q: 'Can I cancel a jump or use keyboard shortcuts in Plop Landing?',
        a: 'Yes. On touch or mouse, drag upward about 48 pixels before releasing so the charge ring turns grey and cancels cleanly. On a keyboard, hold Space or Enter to charge, press Escape to cancel a charge, R to restart immediately, and M to mute or unmute audio.',
      },
    ],
  },
  'slime-slide': {
    controlsTitle: 'Single-stroke ink drawing, exclusion ring, and safe scroll strips',
    controls:
      'Draw one uninterrupted slope from just underneath or behind Mallang toward the golden flower; lifting your finger releases the jelly after a brief beat so it drops onto your ink and glides with momentum. You cannot sketch inside the dotted exclusion ring around Mallang, and starting directly beneath the jelly automatically adds a subtle backstop so it never rolls backward off the tip. On narrow mobile viewports, dedicated scroll strips border the canvas so swiping to read the page never collides with drawing a line.',
    mechanicsTitle: 'Ink economy, six-stage Daily ladder, and Jelly Hollow bounce physics',
    mechanics:
      'Every collected star banks 100 points and leftover ink converts into up to 100 bonus points, rewarding economical curves over sprawling scribbles. Each local day serves six ordered stages with three tries apiece, culminating in Stage 6 (Jelly Hollow), where ink turns springy and forces a compact launch pad instead of a long ramp. Progressive scaffolding keeps frustrating walls rare: one miss marks where Mallang stalled and highlights a solid starting zone, while two consecutive misses reveal a dotted guide path (capped at two stars and tagged on shared result cards).',
    accessibilityTitle: 'In-app webview smoothness and reduced-motion respect',
    accessibility:
      'Slime Slide uses direct single-finger pointer capture with crisp visual readouts for Ink % and hazard feedback, making it feel natural inside mobile browsers and embedded webviews alike. When prefers-reduced-motion is enabled in your OS, ambient decorative motion settles down while physics readability stays exact. Practice mode deals random stages from whichever Daily levels you have unlocked today without touching your leaderboard total.',
    extraFaq: [
      {
        q: 'Why can I not draw right on top of Mallang in Slime Slide?',
        a: 'A dotted exclusion circle surrounds Mallang so your stroke cannot trap or launch the jelly inside solid ink at spawn. Start just outside that ring—either slightly below or behind Mallang—and the engine adds a small catch lip when needed so the drop onto your ramp stays smooth.',
      },
    ],
  },
  'moss-isle': {
    controlsTitle: '360-degree orbit aiming and hybrid touch-or-keyboard drops',
    controls:
      'Press and drag anywhere across the circular pond to sweep your drop marker around the outer orbit ring in exact one-degree increments, using the straight guide line to preview contact before releasing. Keyboard players can drop immediately with Space; once the board has focus via click or Tab, ArrowLeft and ArrowRight rotate the orbit in crisp 3-degree steps while Space, Enter, or ArrowDown release the current piece. Releasing a piece while the pile is still settling queues it cleanly rather than dropping it out of rhythm.',
    mechanicsTitle: 'Radial gravity, 7-tier merge ladder, and the 30-piece Daily deck',
    mechanics:
      'Rather than stacking inside a rectangular box, Moss Isle pulls every garden piece inward toward the mossy center island so piles bloom outward in 360 degrees. Matching pairs fuse in place through seven escalating stages—Seed, Leaf (2), Clover (4), Pinecone (8), Mushroom (16), Wildflower (32), and Stump (64)—and two Stumps touching clear for a 128-point burst while freeing precious ring space. The dashed boundary ring checks overflow only after motion halts for half a second, preventing unfair mid-bounce knockouts while rewarding balanced radial placement across today’s shared 30-piece UTC deck.',
    accessibilityTitle: 'Text-free canvas clarity and deterministic fixed-step physics',
    accessibility:
      'The circular game canvas renders distinct silhouettes and botanical stages with zero embedded canvas text, keeping the playfield uncluttered from 390px touchscreens up to desktop monitors. Fixed-step simulation paired with whole-degree aiming guarantees that identical drop angles always produce the same chain reactions, and only your first completed UTC Daily score is stored locally on-device—Practice mode remains unlimited and unrecorded.',
    extraFaq: [
      {
        q: 'What are the exact point values for every merge stage in Moss Isle?',
        a: 'Merging two Seeds creates a Leaf for 2 points, and each higher tier doubles the reward: Clover scores 4, Pinecone 8, Mushroom 16, Wildflower 32, and Stump 64. Bringing two Stumps together clears both pieces from the island for a 128-point bonus.',
      },
    ],
  },
  'garden-turf': {
    controlsTitle: 'Pass-and-play turn flow, piece selection, and fence dragging',
    controls:
      'Tap either of your two pieces on the 7×7 garden to illuminate legal straight-line moves up to two tiles away (or tap the active piece again to stay put), then drag from anywhere on the board toward a side—or tap its edge dot—to place your mandatory turn fence. Sliding back to your press point cancels the fence cleanly before release so mis-taps on a shared phone never give away a flower patch.',
    mechanicsTitle: 'Nine-flower territory split and two-ply Normal AI',
    mechanics:
      'Play continues until fences separate every patch containing Mallang pieces from every patch containing Tori pieces; unowned enclosures score zero even if they hold flowers. Four corner flowers usually split early, making the five central cross flowers the real strategic battleground. Against the computer, Normal mode evaluates two moves ahead (winning 98 of 100 benchmark games against Easy), and the live "+N likely (ringed)" indicator marks contested open flowers by shortest piece distance.',
    accessibilityTitle: 'Shape-coded factions and zero-storage local matches',
    accessibility:
      'Mallang uses round bases with striped turf while Tori uses diamond bases with dotted turf, giving color-independent clarity on every device. Matches store nothing in browser storage and require no login, making Garden Turf instant to hand across a table.',
  },
  'sprout-sums': {
    controlsTitle: 'Honeycomb tapping, drag paths, and unambiguous water order',
    controls:
      'Select any three mutually touching terracotta pots across the 3-4-3 honeycomb by tapping individually or dragging one smooth path through them. Regardless of the sequence your finger visits the pots, water always flows top-to-bottom and left-to-right through their operator tags (+, −, ×, ÷) sequentially with no multiplication-first precedence, and numbered badges preview the exact order.',
    mechanicsTitle: 'Weekly vine scaling, three-leaf budget, and shared-pot overlap',
    mechanics:
      'Each UTC day serves one shared Start-to-Bloom flower bed hiding 2 vines on Mondays and Tuesdays, 3 from Wednesday to Friday, and 4 on weekends. Because vines frequently share key multiplier or divisor pots, finding an early vine narrows remaining candidates rather than removing pots from play, while three leaves protect against blind guessing (random tapping clears fewer than 1 in 130 Monday boards).',
    accessibilityTitle: 'Interactive first-visit walkthrough and exact miss readouts',
    accessibility:
      'New visitors can test one winning vine and one miss on a separate practice bed before starting today’s puzzle, and the ? button reopens that walkthrough anytime. Every wrong guess prints the exact resulting total so mental arithmetic stays transparent, while only today’s progress and day streak stay saved locally.',
  },
  'acorn-hop': {
    controlsTitle: 'Left-right recoil hops, wall bounces, and dotted trajectory preview',
    controls:
      'Tap the left or right half of the night sky (or use the arrow keys on desktop) to fire an acorn downward and kick Tori upward toward that side. A faint dotted arc previews your next recoil trajectory before you spend an acorn, and bouncing off the left or right walls preserves height without costing extra ammo.',
    mechanicsTitle: 'Ten-acorn fuel economy, rest islands, and seeded Daily climbs',
    mechanics:
      'Every hop spends 1 acorn from a 10-acorn pouch, turning vertical climbing into a calm resource puzzle: floating acorns replenish 4 shots, mossy rest islands appear roughly every 630 pixels to top off your pouch, and gold stars boost your height score while static bramble balls and drifting storm clouds end the run on contact. Daily mode fixes the sky seed by UTC date so every player climbs the same layout.',
    accessibilityTitle: 'One-thumb mobile pacing and keyboard parity',
    accessibility:
      'Acorn Hop needs only two broad tap halves on 390px screens or left/right keys on desktop, with zero twitchy combo chords. High visual contrast separates safe mossy rest ledges and golden stars from spiky brambles and storm clouds.',
  },
  '2048': {
    genre: 'Sliding Tile Number Puzzle',
    controlsTitle: 'Arrow-key input queueing, PlayZone swipes, and crisp slide settling',
    controls:
      'Slide every tile across the 4×4 garden bed with the Arrow keys on desktop or a quick swipe of at least 24 pixels inside the central PlayZone on touchscreens, leaving the outer screen margins free for natural page scrolling. Rapid directional bursts queue up to three moves and flush the 130-millisecond slide immediately on the next keystroke, so fast players never drop inputs while chaining corners. When you reach 2048, the victory sheet pauses input briefly before offering Keep going for endless score hunting.',
    mechanicsTitle: '90/10 tile spawns, single-merge turns, and Bloom chains',
    mechanics:
      'Each new game begins with two tiles on the 4×4 board, and every move that shifts at least one tile spawns a 2 ninety percent of the time or a 4 ten percent of the time on a random open square. Tiles merge at most once per turn—so sliding 2-2-4 left yields 4-4 rather than collapsing straight to 8—and every merge adds the combined tile value directly to your score. Stringing together consecutive merging turns builds a visible Bloom chain counter with ascending harmonic pitches, rewarding tidy monotonic rows over panicked swipes.',
    accessibilityTitle: 'High-contrast botanical tile stages, reduced motion, and local bests',
    accessibility:
      'Every tile tier from 2 through 2048 grows visually from cream seeds through sprout and leaf greens, blush pink buds, and rose-plum blossoms to golden 2048 sunflowers, calibrated above 4.5:1 text contrast with bold sunflower borders highlighting 1024 and 2048 milestones. Turning on prefers-reduced-motion bypasses the 130-millisecond slide, pop scaling, and merge burst particles in favor of instant state updates, while audio cues and gentle haptics follow the single HUD mute button and only your personal best stays saved in your browser.',
    extraFaq: [
      {
        q: 'Does 2048 drop fast keyboard inputs or support reduced motion?',
        a: 'No inputs are lost during fast play: up to three directional moves queue ahead and finish the 130-millisecond slide immediately when you press the next Arrow key. With prefers-reduced-motion enabled, slides and particle bursts turn off so every move snaps cleanly into place.',
      },
    ],
    dailyCrossLinks: [
      { href: '/moss-isle', label: 'Moss Isle', note: '360° radial merge with a 30-piece daily deck' },
      { href: '/sprout-sums', label: 'Sprout Sums', note: 'daily honeycomb number puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'fresh seeded boards every UTC day' },
    ],
  },
  tetris: {
    genre: 'Falling Block Puzzle Arcade',
    controlsTitle: 'Arrow navigation, clockwise wall kicks, and 44px mobile controls',
    controls:
      'Shift active pieces with Left and Right arrow keys, rotate clockwise with Up arrow—backed by horizontal wall-kick tests at 0, −1, +1, −2, and +2 columns—soft-drop with Down arrow for 1 point per row, hard-drop with Space for 2 points per row, and pause anytime with P. On the initial Ready gate, pressing Space starts the match cleanly instead of slamming the opening piece into the floor, while touch devices show five equal-width 44px+ buttons (Left, Rotate, Right, Soft drop, Hard drop) right beneath the 10×20 well.',
    mechanicsTitle: '7-bag piece fairness, level gravity floor, and Today’s blocks Daily',
    mechanics:
      'Every seven pieces deal from a shuffled 7-bag so all seven shapes appear once before any repeats, eliminating unfair droughts of long I-bars. Line clears score 40 for a single, 100 for a double, 300 for a triple, and 1,200 for a four-line Quad multiplied by your current level; every 10 lines raises the level and trims drop intervals by 65 milliseconds from 800 milliseconds down to the 80-millisecond floor at level 13 (120 lines), while back-to-back clearing locks grow a Bloom chain. Switching to Today’s blocks feeds a UTC date-seeded generator into the same 7-bag shuffler so everyone gets the identical piece sequence without touching Classic best scores.',
    accessibilityTitle: 'Always-visible landing ghost, distinct stone textures, and calm motion',
    accessibility:
      'Because the dotted landing ghost carries essential placement information, it stays visible even when prefers-reduced-motion is active, while hard-drop bounce, dust clouds, and blocked-rotation nudges switch off cleanly. Seven garden stone and timber materials pair distinct silhouettes with crisp edge joins, and both Classic high scores and Daily completions remain strictly on-device.',
    extraFaq: [
      {
        q: 'How does Today’s blocks Daily mode differ from Classic?',
        a: 'Today’s blocks injects a shared UTC date seed into the 7-bag piece shuffler so every player faces the exact same piece order that day and can compare lines cleared and longest Bloom chain, while leaving your Classic high score untouched.',
      },
    ],
    dailyCrossLinks: [
      { href: '/plop-landing', label: 'Plop Landing', note: 'daily one-button sunset timing arcade' },
      { href: '/acorn-hop', label: 'Acorn Hop', note: 'seeded daily vertical climb' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'shared daily boards and streaks' },
    ],
  },
  minesweeper: {
    genre: 'Logic Deduction Puzzle',
    controlsTitle: 'Dig/Flag thumb switch, long-press flagging, and number chording',
    controls:
      'Tap or left-click any closed square to dig, or right-click on desktop and long-press for 350 milliseconds on touchscreens to drop a flag (sliding more than 10 pixels cancels the press so scrolling never mis-flags a tile). On phones and tablets, the Dig / Flag switch under the board lets you plant flags with single taps and tap Dig to go back to revealing. Once a revealed number already touches that exact count of flags, tapping or clicking the number chords every remaining unflagged neighbor open at once—even while Flag mode is selected.',
    mechanicsTitle: 'First-click safety, 9×9 minefield math, and accidental-restart guard',
    mechanics:
      'Mines are generated only after your opening tap and explicitly exclude that first coordinate, guaranteeing you never detonate on move one across the 9×9 grid of 10 mines and 71 safe cells. Uncovering an empty zero automatically flood-fills every connected safe pocket, and pressing New Game during an active board turns into a 3-second Restart confirmation so a stray thumb never wipes a careful solve. If you trip a mine, the board pauses 900 milliseconds before opening the summary so you can see the exact triggered tile and any misplaced flags.',
    accessibilityTitle: 'Shape-coded clue frames, monochrome clarity, and on-device best times',
    accessibility:
      'Numbers 1 through 8 combine high-contrast ink colors with escalating font weights and built-in geometric markers—underlines, squares, circles, dashed borders, and double frames—so risk levels stay legible even in grayscale. Enabling prefers-reduced-motion disables flood-fill ripple delays, muting silences both audio and haptics, and your fastest clear time saves locally in your browser.',
    extraFaq: [
      {
        q: 'Does Minesweeper support chording on revealed numbers?',
        a: 'Yes. Once the flags around a revealed number match its value, click or tap that number to open all remaining unflagged neighbors in a single move—faster than tapping each safe cell individually.',
      },
    ],
    dailyCrossLinks: [
      { href: '/fence-garden', label: 'Fence Garden', note: '364 solver-checked daily enclosure puzzles' },
      { href: '/sprout-sums', label: 'Sprout Sums', note: 'daily honeycomb logic and arithmetic' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'today’s seeded logic challenges' },
    ],
  },
  sudoku: {
    genre: 'Number Placement Logic Puzzle',
    controlsTitle: 'Arrow grid navigation, pencil notes, and single-key shortcuts',
    controls:
      'Select any square on the 9×9 paper board by tap or click, or roam across rows and columns with the Arrow keys; enter digits 1 through 9 via keyboard or the on-screen number pad and clear mistakes with Backspace or Erase. Press N to toggle pencil-mark candidate notes, Z to undo a step, H for a targeted logical hint, and P to pause the timer behind an anti-peek curtain that covers the grid and keeps your board progress safe until you resume. Entering a confirmed digit automatically strips that candidate from pencil notes in the same row, column, and 3×3 box.',
    mechanicsTitle: 'Unique-solution carving, clue targets, and instant conflict highlighting',
    mechanics:
      'Every new board starts from a complete randomized 9×9 solution and carves clues away one by one only when the backtracking solver confirms exactly one unique solution remains. Clue targets sit at 43 givens on Easy, 34 on Medium, and 28 on Hard, and any duplicate digit inside a row, column, or 3×3 box highlights immediately in red so contradictions surface before they derail the rest of the grid.',
    accessibilityTitle: 'Peer highlights, reduced-motion calm, and per-difficulty best times',
    accessibility:
      'Selecting a cell shades its entire row, column, and 3×3 box while accenting matching digits elsewhere on the board, paired with high-contrast inset focus rings for keyboard-only play. Activating prefers-reduced-motion disables pop and shake animations across cells, audio mutes cleanly from the top bar, and fastest solve times store separately for Easy, Medium, and Hard in your browser.',
    extraFaq: [
      {
        q: 'What keyboard shortcuts and pencil-note tools work in Sudoku?',
        a: 'Use the Arrow keys to move across the 9×9 grid, digits 1 through 9 to place values, Backspace to erase, N to toggle pencil notes, Z to undo, H for a hint, and P to pause. Placing a digit also cleans matching pencil notes from its row, column, and 3×3 box automatically.',
      },
    ],
    dailyCrossLinks: [
      { href: '/sprout-sums', label: 'Sprout Sums', note: 'daily mental-math honeycomb puzzle' },
      { href: '/fence-garden', label: 'Fence Garden', note: 'turn-based daily spatial deduction' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'more daily brain teasers' },
    ],
  },
  solitaire: {
    genre: 'Klondike Card Solitaire',
    controlsTitle: 'Smooth card dragging, smart taps, and complete keyboard shortcuts',
    controls:
      'Drag single cards or face-up alternating runs smoothly between the seven tableau columns and four suit foundations with live drop-zone highlights, or tap a card and tap its target column (smart double-taps send eligible cards straight up). Keyboard players can draw from the stock with D or Space, undo up to 250 moves with Z or U, highlight a suggested move with H, run Auto-Finish with A once unlocked, toggle 2-Color and 4-Color decks with C, pause with P, replay the exact deal with R, start a new deal with N, or clear selection with Escape.',
    mechanicsTitle: 'Draw 3 and Draw 1 modes, foundation scoring, and one-tap Auto-Finish',
    mechanics:
      'Klondike deals 28 cards into seven ascending tableau piles and 24 into the stock, defaulting to classic Draw 3 with an in-table toggle to switch between Draw 3 and Draw 1 (protected by a mid-deal confirmation so active hands are never lost by accident). Each card placed on a foundation earns 100 points plus a 2,000-point completion bonus when all 52 cards reach home; once the stock and waste are empty and every tableau card sits face-up, one tap on Auto-Finish sweeps the rest of the deck onto the foundations.',
    accessibilityTitle: '4-Color suit visibility, reduced-motion victory mode, and browser stats',
    accessibility:
      'Switching to the 4-Color deck gives clubs and diamonds their own distinct ink hues alongside spades and hearts, cutting suit misreads on 390px mobile screens. Under prefers-reduced-motion, card flight animations and the victory bounce cascade switch off automatically for calm instant updates, while win totals stay stored strictly on your device.',
    extraFaq: [
      {
        q: 'Does Solitaire include a 4-Color deck and keyboard shortcuts?',
        a: 'Yes. Tap the 2-Color / 4-Color toggle on the table—or press C on a keyboard—to give all four suits distinct colors. You can also press D or Space to draw, Z or U to undo up to 250 moves, H for a hint, A to Auto-Finish when ready, and P to pause.',
      },
    ],
    dailyCrossLinks: [
      { href: '/fence-garden', label: 'Fence Garden', note: 'calm daily turn-based garden puzzle' },
      { href: '/moss-isle', label: 'Moss Isle', note: '30-piece daily circular merge puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'fresh daily puzzles without an account' },
    ],
  },
  'word-search': {
    genre: 'Word Find Grid Puzzle',
    controlsTitle: 'Eight-way drag snapping, roving keyboard cursor, and instant hints',
    controls:
      'Press and drag across letters along any horizontal, vertical, or 45-degree diagonal axis—forward or backward—and the board snaps your highlight cleanly to the nearest straight line. Keyboard players can step across the grid with Arrow keys or WASD, press Space or Enter to anchor the first letter, extend straight to the last letter, and press Space or Enter again to submit (or Escape to cancel), while H reveals a hint and P pauses the clock.',
    mechanicsTitle: 'Three grid sizes, eight themed word packs, and Daily mode',
    mechanics:
      'Choose Easy (8×8 grid with 6 forward-only words), Normal (10×10 with 7 words including reverse directions), or Hard (12×12 with 9 words including reverse directions) across eight curated word packs: Botanical Garden, Tidal Cove, Starlight Sky, Bakery Table, Evening Concert, Postcard Trail, Woodland Walk, and Sky & Seasons. Placed words cross and share matching letters from a deterministic seeded generator, and Daily mode serves a shared board each day alongside theme completion progress.',
    accessibilityTitle: 'Outlined word capsules, scroll-safe borders, and reduced motion',
    accessibility:
      'Each found word locks in inside its own outlined translucent capsule so intersecting letters stay legible at a glance, while PlayZone margins keep vertical page scrolling separate from letter drags on mobile screens. Enabling prefers-reduced-motion turns off cell pops, preview shakes, and hint pulses cleanly, and fastest solve times save only in your browser.',
    extraFaq: [
      {
        q: 'What grid sizes and themed word packs are included in Word Search?',
        a: 'You can switch between Easy (8×8, 6 forward-only words), Normal (10×10, 7 words including reverse), and Hard (12×12, 9 words including reverse) across eight themed packs—from Botanical Garden and Tidal Cove to Starlight Sky and Woodland Walk—plus a shared Daily mode.',
      },
    ],
    dailyCrossLinks: [
      { href: '/sprout-sums', label: 'Sprout Sums', note: 'daily honeycomb number puzzle' },
      { href: '/slime-slide', label: 'Slime Slide', note: 'six-stage daily single-stroke puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'explore all daily challenges' },
    ],
  },
  snake: {
    genre: 'Classic Grid Arcade',
    controlsTitle: 'Two-step turn queue, swipe steering, and thumb-friendly D-pad',
    controls:
      'Start moving and steer across the 20×20 garden grid with Arrow keys on desktop, board swipes, or the on-screen mobile D-pad beneath the playfield; once the game-over card appears, press Space or Enter to restart cleanly. A two-move input queue buffers quick cornering pairs such as Up-then-Left inside a single 130-millisecond tick while still blocking fatal 180-degree reversals, and switching browser tabs automatically pauses movement so you never crash off-screen.',
    mechanicsTitle: 'Steady 130ms cadence, blooming trail, and Today’s apples Daily',
    mechanics:
      'Classic mode starts with a length-three snake in the center moving right at a constant 130 milliseconds per step, adding one body segment and leaving a blooming flower each time you collect an apple, with rising audio pitches on rapid pickups. Daily mode ("Today’s apples") fixes every apple’s coordinate order from the UTC date so everyone plays the same sequence toward 8-, 16-, and 25-apple flower tiers, tracking Daily bests and streaks independently from Classic high scores.',
    accessibilityTitle: 'Directional pitch cues, impact pause, and reduced-motion parity',
    accessibility:
      'Turns trigger subtle direction-mapped audio pitches and brief haptics (both silenced by the HUD mute toggle), and crashing holds the board for 600 milliseconds so you see the exact wall or tail impact before the result overlay opens. Enabling prefers-reduced-motion removes interpolation delays and displays the finish card right away, keeping Classic and Daily scores strictly on-device.',
    extraFaq: [
      {
        q: 'Why do rapid two-key corner turns work cleanly without reversing into myself?',
        a: 'The engine buffers up to two queued direction changes per 130-millisecond tick, checking each against the last queued turn so quick sequences like Up-then-Left execute smoothly across two ticks while 180-degree self-reversals stay blocked.',
      },
    ],
    dailyCrossLinks: [
      { href: '/plop-landing', label: 'Plop Landing', note: 'daily sunset one-button arcade' },
      { href: '/acorn-hop', label: 'Acorn Hop', note: 'seeded daily vertical climb' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'play every daily arcade & puzzle board' },
    ],
  },
  checkers: {
    genre: 'Strategy Board Game',
    controlsTitle: 'Tap-or-keyboard A1–H8 board, jump previews, and 60-step undo',
    controls:
      'Command the 12 red pieces from the bottom of the 8×8 dark-square board by tapping a piece and selecting its glowing landing dot, or step across coordinates with the Arrow keys and confirm with Enter or Space. Global shortcuts let you undo up to 60 turns with Z or U, show a tactical move hint with H, restart with R, or clear your current selection with Escape, while A1–H8 coordinate labels announce every square clearly.',
    mechanicsTitle: 'Mandatory multi-jumps, king-row stop rule, and three AI tiers',
    mechanics:
      'Built on standard American checkers rules: whenever any capture exists, jumping is mandatory, and multi-jump chains must continue until that piece has no further jump available. If a regular man lands on the far row mid-jump, it crowns immediately and ends the turn per American rules rather than jumping backward on the same move. Pick Easy for casual legal moves, Normal for 2-ply tactical play, or Hard for a 4-ply alpha-beta minimax opponent weighing men (100), kings (175), forward progress, and center control.',
    accessibilityTitle: 'Forced-jump indicators, board inspection, and reduced-motion calm',
    accessibility:
      'When a capture is mandatory, every eligible jumping piece pulses distinctly and legal capture squares stand apart from simple diagonal moves, while the post-game View Board button lets you study the final position before starting a rematch. Turning on prefers-reduced-motion removes slide and crown-pop animations and shortens the computer’s reply pause, with your win-loss tally stored only in your browser.',
    extraFaq: [
      {
        q: 'What happens if a piece reaches the king row during a multi-jump?',
        a: 'Following American checkers rules, a regular piece that reaches the far row on a jump promotes to a king immediately and its turn ends—it cannot continue capturing backward on the same turn.',
      },
    ],
    dailyCrossLinks: [
      { href: '/garden-turf', label: 'Garden Turf', note: '7×7 territory enclosure strategy' },
      { href: '/fence-garden', label: 'Fence Garden', note: 'turn-based daily spatial puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'daily strategy & puzzle boards' },
    ],
  },
  'halve-it': {
    genre: '2D Geometry Precision Puzzle',
    controlsTitle: 'Direct pointer slicing, intersection markers, and isolated keyboard aiming',
    controls:
      'Press anywhere across the drafting canvas and drag straight through the silhouette to preview your blade; live golden dots mark the exact entry and exit intersections along the outer boundary before you lift your finger or mouse button. Short strokes under 22 pixels or cuts that leave less than 0.4% mass on either side are safely discarded with a gentle nudge so stray touches never burn your single cut. Desktop keyboard players can rotate a virtual guide line with ArrowLeft and ArrowRight in 4-degree steps (hold Shift for 1-degree micro-nudges), translate the line perpendicularly with ArrowUp and ArrowDown, and press Space or Enter to slice or advance—while strict focus checks ensure pressing Space or Enter on focused buttons like Daily, Endless, or Mute never triggers an accidental cut.',
    mechanicsTitle: 'Analytic polygon clipping, 26-step gold reference solver, and Endless seeds',
    mechanics:
      'Every slice evaluates exact vertex intersections for outer hulls, subtracted negative-weight holes, and positive-weight gold cores (2.5× in Round III and 2× in Round V), converting mass error directly into a 0–100% precision score via 100 minus twice the deviation from 50%. Alongside the animated recoil split, a 26-iteration binary search locates the exact parallel offset at your chosen angle that achieves a 50.0% / 50.0% mass balance and draws it as a dashed gold reference line anchored by a perpendicular offset tick. Switching to Endless cycles deterministically through all five twist families with a running session average.',
    accessibilityTitle: 'Reduced-motion calm, procedural audio mute, and zero-storage sessions',
    accessibility:
      'Halve It renders at crisp devicePixelRatio scaling with 44px+ buttons from 360px phones up to widescreen monitors and respects prefers-reduced-motion by dialing back orbital speed, hit-stop shake, recoil rotation, and confetti particle bursts while keeping percentage pills and the 50% gold reference line fully legible. Synthesized drag tones and rank-graded precision chimes can be muted anytime via the top-right toggle or M hotkey, leaving the puzzle 100% playable silently with zero browser storage writes.',
    extraFaq: [
      {
        q: 'What does the dashed gold 50% line mean after I cut?',
        a: 'After each slice, Halve It runs a 26-step binary search parallel to your exact blade angle to find the line that splits total mass into an exact 50.0% / 50.0% balance, then draws it as a dashed gold line with a perpendicular offset tick from your cut seam so you can calibrate your eye for the next round.',
      },
    ],
    dailyCrossLinks: [
      { href: '/moss-isle', label: 'Moss Isle', note: '360° radial merge with a 30-piece daily deck' },
      { href: '/fence-garden', label: 'Fence Garden', note: 'turn-based daily spatial enclosure puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'true-hue': {
    genre: 'Perceptual Color Matching Puzzle',
    controlsTitle: 'Retina chromatic dial, Shift micro-tuning, and strict button focus isolation',
    controls:
      'Press and drag around the cached high-DPI outer Hue Ring to sweep smoothly across all 360 degrees, or drag inside the rounded Saturation-and-Lightness square to tune chroma and brightness in real time. Full keyboard parity lets you adjust Hue with ArrowLeft and ArrowRight in 4-degree steps, Value with ArrowUp and ArrowDown in 4% steps, and Saturation with [ and ] in 4% steps—holding Shift switches every axis to razor-fine 1-degree or 1% increments. Pressing Enter or Space locks your color or advances to the next round only when focus is outside interactive toolbar buttons, so pressing Enter or Space on Daily, Endless, Info, or Mute never locks a round by mistake.',
    mechanicsTitle: 'OKLab Delta-E math, 1.8s Afterimage input lock, and Endless color studio',
    mechanics:
      'Unlike naive RGB distance formulas that over-penalize green shifts and under-penalize blue shifts, True Hue transforms linearized sRGB into perceptual OKLab (L, a, b) coordinates and grades every submission with 100 × exp(−(d / 0.24)^1.35). During Round II (Afterimage), the 1.8-second memorize window actively locks pointer drags, disables Arrow adjustments, dims the dial, and disables the Lock Color button until the darkroom shutter closes—enforcing genuine recall. After completing all five shared UTC rounds, open the Daily Lab Report to copy a spoiler-free emoji bar (with an inline fallback text box if clipboard access is blocked) or switch to Endless mode for unlimited deterministic color drills.',
    accessibilityTitle: 'Calm reduced-motion transitions, optional procedural audio, and zero storage',
    accessibility:
      'True Hue adapts its darkroom stage and chromatic dial cleanly from 360px phones up to desktop monitors with 44px+ controls throughout and zero layout shifts. When prefers-reduced-motion is active, the touching-seam reveal, shutter blades, and celebratory confetti particles switch to immediate calm states without hiding the target pigment name, accuracy badge, or ring truth marker. Synthesized pentatonic dial pings, shutter clicks, and reveal chords mute cleanly via the top-right button or M shortcut, and the game writes zero custom browser storage keys.',
    extraFaq: [
      {
        q: 'Can I play True Hue using only a keyboard?',
        a: 'Yes. Use ArrowLeft and ArrowRight to rotate Hue, ArrowUp and ArrowDown to adjust Lightness, [ and ] to tune Saturation, hold Shift for 1-degree or 1% micro-steps, press Enter or Space to lock and advance, M to mute audio, and Escape to close open dialogs.',
      },
    ],
    dailyCrossLinks: [
      { href: '/halve-it', label: 'Halve It', note: '5-round daily 50/50 geometry slicing puzzle' },
      { href: '/moss-isle', label: 'Moss Isle', note: '360° radial merge with a 30-piece daily deck' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'dead-level': {
    genre: 'Torque Equilibrium & Center-of-Mass Physics Puzzle',
    controlsTitle: 'Fluid brass fulcrum dragging, Shift millimeter trim, and focus isolation',
    controls:
      'Press and drag anywhere along the Retina archival drafting bench to glide the brass knife-edge fulcrum—or the underslung 3× poise carriage in Round V—smoothly across the 200 mm rail while watching the live millimeter readout update to the tenth of a millimeter. Tap the ◀ and ▶ dock buttons for crisp 1.0 mm steps, or focus the balance canvas and steer with ArrowLeft and ArrowRight in 2.0 mm increments (hold Shift for 0.4 mm micro-trim). Pressing Enter or Space releases the rail or advances to the next round only when focus is outside interactive toolbar buttons, guaranteeing that activating Daily, Endless, Info, Mute, or nudge controls via keyboard never drops a beam prematurely.',
    mechanicsTitle: 'Analytical shoelace torque math, memorize & settling locks, and Endless lab',
    mechanics:
      'Every submission is graded continuously from its normalized rail error delta using 100 × exp(−(|delta| / 0.145)^1.45), locking a DEAD LEVEL 0.0° reading whenever |error| <= 1.5 mm and otherwise tilting the beam proportionally to net torque up to ±26° while the glass spirit-level bubble drifts toward the raised end. Both the 2.8-second Veil memorize window in Round IV and the damped spring settling animation after release enforce strict phase locks on pointer drags, Arrow nudges, and Release triggers. Finish all five shared UTC rounds to open the Equilibrium Report, copy a spoiler-free emoji summary (with a visible fallback textarea if clipboard permission is restricted), or switch to Endless mode for unlimited deterministic equilibrium plates.',
    accessibilityTitle: 'Reduced-motion settling, optional procedural chimes, and zero storage',
    accessibility:
      'Dead Level maintains a fixed 500px studio bench from 360px phones to desktop displays with 44px+ buttons, non-overlapping toasts layered above dialogs, and zero layout shift during loading or scorecard review. When prefers-reduced-motion is enabled, spring oscillation and celebration sparks switch to a calm 140ms settle without hiding the emerald TRUE hairline, signed millimeter offset, or tilt degree readout. Optional WebAudio detent ticks, harmonic brass chimes, and wooden thuds mute cleanly with the speaker button or M key, and the game writes zero custom browser storage keys.',
    extraFaq: [
      {
        q: 'Can I play Dead Level completely with a keyboard?',
        a: 'Yes. Focus the balance bench canvas and use ArrowLeft or ArrowRight to slide in 2.0 mm steps, hold Shift for 0.4 mm micro-adjustments, press Enter or Space to release and advance, press M to toggle audio, and press Escape to close any open modal.',
      },
    ],
    dailyCrossLinks: [
      { href: '/halve-it', label: 'Halve It', note: '5-round daily 50/50 geometry slicing puzzle' },
      { href: '/true-hue', label: 'True Hue', note: '5-round daily OKLab perceptual color matching lab' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'tile-bloom': {
    genre: '8×8 Botanical Block-Blast & Combo Line-Clear Puzzle',
    controlsTitle: 'Lifted touch drag-and-drop, gold clear previews, and full keyboard play',
    controls:
      'Pick up any piece from the three-slot ceramic tray and drag it smoothly onto the 8×8 stone grid: touch inputs automatically lift the floating block 56 pixels above your thumb so your finger never hides the target socket, while magnetic snap tolerance within 0.75 cells locks cleanly onto the nearest valid anchor. Desktop and mobile players can also tap a tray slot and click or tap a board coordinate to place directly. For full keyboard play, press 1, 2, or 3 to select a tray piece and focus the grid, steer the ghost placement outline with ArrowUp, ArrowDown, ArrowLeft, and ArrowRight, press Enter or Space to place (strictly isolated so focused toolbar buttons never misfire a drop), press M to toggle chimes, and press Escape to close any open modal—even while inspecting the read-only mosaic box.',
    mechanicsTitle: 'Smart guaranteed-placeable trays, Cross Bloom math, and 4×4 sanctuary rescue',
    mechanics:
      'Tile Bloom computes simultaneous horizontal and vertical line completions on every drop without double-counting shared intersection squares, flashing cleared lines in warm amber and scattering gentle botanical petals across the stone bed. Consecutive clearing moves climb an uncapped streak multiplier (×2, ×3, ×4, and beyond) that amplifies both line-clear base values and the +30 Cross Bloom bonus, whereas any non-clearing drop resets the streak back to zero. If a board fills until none of the remaining tray pieces can fit, the one-per-run Bloom Rescue button sweeps clear the dashed center 4×4 zone (rows 2–5, columns 2–5) plus cardinal border cells if needed to restore a valid move.',
    accessibilityTitle: 'Colorblind botanical motifs, fixed-height layout, and zero custom storage',
    accessibility:
      'Every glaze pairs high-contrast ceramic shading with an etched botanical motif—seed pip, twin leaves, four-petal rosette, faceted diamond, and concentric bloom ring—so every tile remains legible regardless of color vision. The studio cabinet holds an exact fixed height (500 px on phones, 560 px on wider displays) with 44 px+ interactive buttons, inline summary and help dialogs that never shift the page below, reduced-motion fallbacks that disable board shake and petal bursts, and optional WebAudio pentatonic kalimba chimes that mute cleanly. Daily and Endless session scores live strictly in active memory with zero custom browser storage keys.',
    extraFaq: [
      {
        q: 'Does Tile Bloom work smoothly on mobile screens and keyboards without saving tracking cookies?',
        a: 'Yes. Tile Bloom fits cleanly on 360 px and 390 px mobile viewports with zero horizontal overflow, 44 px+ touch buttons, and a 56 px thumb-lift offset during drag-and-drop. Keyboard players have full parity via 1–3, Arrow keys, Enter/Space, M, and Escape, and the game writes zero custom browser storage keys or tracking cookies.',
      },
    ],
    dailyCrossLinks: [
      { href: '/dead-level', label: 'Dead Level', note: '5-round daily brass torque equilibrium lab' },
      { href: '/halve-it', label: 'Halve It', note: '5-round daily 50/50 geometry slicing puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'nectar-pour': {
    genre: 'Botanical Apothecary Water & Liquid Sort Puzzle',
    controlsTitle: 'Tap-to-pour glass vials, number hotkeys, and isolated keyboard focus',
    controls:
      'Tap or click any active glass vial to lift it above the shelf, then tap or click a receiving vial to stream every contiguous matching top layer that fits inside its four-unit capacity. Keyboard players enjoy complete parity: move the dashed brass focus outline across one-row or two-row shelves with ArrowLeft, ArrowRight, ArrowUp, and ArrowDown, press Space or Enter to lift or pour (strictly isolated so focused toolbar buttons never trigger stray pours), or press digits 1 through 9 and 0 to tap vials one through ten directly. Press Z to undo, R to restart, M to toggle harmonic glass chimes, and Escape to deselect a vial or close any dialog—even while inspecting the read-only share card.',
    mechanicsTitle: 'Forward-solver verification, Spare Vial Undo preservation, and exact deadlock checks',
    mechanics:
      'Every Daily UTC board (six nectars across eight vials) and all 100 Campaign levels (scaling from three to nine nectars across five to eleven vials) are verified solvable by an internal forward best-first solver before play starts, anchoring each par benchmark to a real solution path. When a shelf tightens, tapping +1 Spare Vial appends one extra empty glass vessel (expanding nine-nectar campaign shelves up to twelve vials on two balanced rows). Stepping backward with Undo always preserves an already-unlocked spare vial even across pre-spare snapshots, while exact deadlock detection flags any unsolved shelf with zero remaining legal pours.',
    accessibilityTitle: 'Twelve colorblind-safe botanical emblems, fixed studio cabinet, and zero custom storage',
    accessibility:
      'All 12 plant extracts pair distinct shading with etched geometric emblems—dot, four-petal blossom, chevron, ring, diamond, cross, triangle, wave, twin bars, leaf, six-ray star, and seeded arc—so every band stays legible without relying on hue alone. The apothecary cabinet holds a fixed height (500 px on phones, 560 px on wider displays) with 44 px+ touch buttons, inline win and guide dialogs, reduced-motion instant pours without particle bursts, and WebAudio chimes that mute cleanly. Session moves, undo stacks, and ratings remain purely in active memory with zero custom browser storage keys or tracking cookies.',
    extraFaq: [
      {
        q: 'Can I play Nectar Pour comfortably on small phones and keyboards with zero tracking cookies?',
        a: 'Yes. Nectar Pour adapts cleanly down to 360 px mobile screens—even on full 12-vial two-row boards with the SPARE label cleanly cleared above the lower dock—while keeping all buttons at 44 px or taller and horizontal overflow at zero. Full keyboard controls (Arrow keys, 1–9/0, Space/Enter, Z, R, M, Escape) work out of the box, and the game stores zero custom browser storage keys or third-party trackers.',
      },
    ],
    dailyCrossLinks: [
      { href: '/tile-bloom', label: 'Tile Bloom', note: '8×8 daily botanical block-blast combo puzzle' },
      { href: '/dead-level', label: 'Dead Level', note: '5-round daily brass torque equilibrium lab' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'petal-stack': {
    genre: 'Layered Botanical Triple-Tile Mahjong Match Puzzle',
    controlsTitle: 'Tap-to-pick pyramid tiles, Arrow & Tab cycling, and isolated keyboard focus',
    controls:
      'Tap or click any bright unblocked ivory tile on the pyramid—or any rescued tile resting on the 3-slot Holding Shelf—to glide it smoothly into the 7-slot mahogany dock. Keyboard players have complete control: use ArrowLeft, ArrowRight, ArrowUp, ArrowDown, or Tab (when the board is focused) to step a dashed gold highlight across every currently unblocked tile, then press Space or Enter to pick it—strictly isolated so focused toolbar buttons never trigger accidental tile picks. Press Z to undo a non-cleared dock pick, R to reset the stack, M to mute wooden tile clacks and harmonic triple chimes, and Escape to dismiss any open modal even while selecting text inside the read-only share summary.',
    mechanicsTitle: '0.92-ratio layer occlusion, solver-replay verification, and Rescue Undo protection',
    mechanics:
      'Each formation stacks mirrored botanical tiles on half-stepped tiers where an upper layer occludes any tile beneath it within 0.92 grid units on both axes. Every single Daily UTC puzzle across 1,000+ consecutive calendar dates and all 100 Campaign levels is independently checked by a deterministic forward DFS solver so a pure zero-rescue solution always exists. Picking matching emblems auto-groups them inside the 7-slot dock and bursts triples for +30 × Streak points (escalating up to ×5 within a 7-second cadence). Finishing without Tray Rescue under par time or with a ×3+ streak awards three stars (★★★), while Undo strictly preserves any used 1× Tray Rescue, Holding Shelf tiles, and 1× Shuffle state.',
    accessibilityTitle: 'Twelve high-contrast botanical silhouettes, fixed 500/560 px frame, and zero custom storage',
    accessibility:
      'All 12 botanical emblems—Leaf, Blossom, Acorn, Mushroom, Sun, Crescent, Droplet, Fern, Berry, Shell, Feather, and Honey—combine high-contrast color separation with distinct vector geometry, paired with clear brightness dimming on covered layers so unblocked tiles stand out immediately. The studio frame maintains fixed exact dimensions (500 px mobile, 560 px desktop) with 44 px+ touch buttons, inline win and dock-full modals, reduced-motion instant transitions without particle bursts, and WebAudio wood-block feedback that mutes cleanly. Active boards, timers, scores, and undo history stay purely in session memory with zero custom browser storage keys or tracking cookies.',
    extraFaq: [
      {
        q: 'How do star ratings and session privacy work in Petal Stack?',
        a: 'Clearing a formation without Tray Rescue either within par time or while reaching a ×3 or higher triple-clear streak earns three stars (★★★); clearing without Rescue over par time or finishing within 1.5× par after Rescue earns two stars (★★☆); any completed stack earns at least one star (★☆☆). Scores, elapsed timers, and undo stacks remain strictly in active session memory with zero custom browser storage keys, sign-ups, or third-party trackers.',
      },
    ],
    dailyCrossLinks: [
      { href: '/nectar-pour', label: 'Nectar Pour', note: 'daily botanical glass-vial liquid sort puzzle' },
      { href: '/tile-bloom', label: 'Tile Bloom', note: '8×8 daily botanical block-blast combo puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'meadow-peaks': {
    genre: 'Botanical 52-Card TriPeaks Solitaire Card Puzzle',
    controlsTitle: 'Tap-to-play cards, Stock draw, Arrow & Tab stepping, and isolated keyboard shortcuts',
    controls:
      'Tap or click any exposed face-up pyramid card that is ±1 rank from the active Waste card (with full Ace-to-King wrap-around) to glide it smoothly onto the foundation, or tap the face-down Stock pile to turn a fresh card. Full keyboard play is built in: press ArrowLeft, ArrowRight, ArrowUp, ArrowDown, or Tab (when the canvas holds focus) to step a golden dashed outline across exposed cards, then press Space or Enter to play the highlighted card—strictly isolated so focused toolbar buttons never trigger stray card plays. Press D to draw from Stock, W to invoke your 1× Wild Blossom card, Z to undo, R to restart the current deal, M to toggle linen card-flick and pentatonic harp audio, and Escape to close any open modal even while selecting text inside the read-only share card.',
    mechanicsTitle: 'Exact 52-card constructive synthesis, ascending streak ladders, and Wild Undo protection',
    mechanics:
      'Every board distributes all 52 unique standard playing cards across 28 pyramid slots (3 + 6 + 9 + 10), 23 Stock cards, and 1 opening Waste card, verified 100% solvable without Wild Blossom across all 100 Campaign Peaks and 1,000+ Daily UTC dates. Uninterrupted tableau plays pay +100 × current streak (+100, +200, +300…), clearing any row-0 peak tip adds +500 immediately, and finishing all 28 cards awards +1,000 plus +150 for every unused Stock card. Activating Wild Blossom places a glowing golden wildcard onto the Waste pile without resetting your streak, and Undo strictly restores Wild entitlement whenever you step back past a Wild play.',
    accessibilityTitle: 'Four-color botanical suit deck, responsive zero-overlap mobile typography, and session-only privacy',
    accessibility:
      'Spades (deep charcoal), Hearts (crimson), Diamonds (cobalt sapphire), and Clubs (botanical emerald) combine WCAG-verified high-contrast colors with distinct vector suit geometry, paired with responsive compact card typography on narrow 360-pixel screens so every rank and suit remains crisp. The studio cabinet preserves exact fixed heights (500 px mobile, 560 px desktop) with 44 px+ action buttons, inline completion and rescue dialogs, reduced-motion instant transitions without particle bursts, and WebAudio feedback that mutes cleanly. Deals, scores, elapsed timers, and undo histories remain strictly in active session memory with zero custom browser storage keys or tracking cookies.',
    extraFaq: [
      {
        q: 'Does Meadow Peaks work offline-friendly in my browser without accounts or custom storage cookies?',
        a: 'Yes. Every Daily UTC deal and all 100 Campaign Peaks are generated deterministically right in your browser with zero external font CDNs, zero sign-ups, and zero custom browser storage or tracking cookie keys. When you clear all three peaks, a compact inline scorecard lets you copy a spoiler-free share summary—with a non-jumping read-only fallback box if clipboard access is restricted.',
      },
    ],
    dailyCrossLinks: [
      { href: '/petal-stack', label: 'Petal Stack', note: 'daily layered botanical triple-tile mahjong puzzle' },
      { href: '/nectar-pour', label: 'Nectar Pour', note: 'daily botanical glass-vial liquid sort puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'nonogram-bloom': {
    genre: 'Botanical Zero-Guessing Nonogram & Daily Picture Logic Puzzle',
    controlsTitle: 'Axis-locked drag painting, desktop right-click marking, and full keyboard controls',
    controls:
      'Tap or drag across grid cells to apply either the forest Fill tool or terracotta Mark × tool, with single-gesture locking ensuring every stroke paints or erases consistently along one row or column axis until you lift your finger or mouse button. On desktop browsers, right-clicking any cell immediately places or clears an × mark without changing your active dock tool. Keyboard players enjoy complete parity: move the gold cell cursor with Arrow keys or WASD, press Space to fill the highlighted tile, press X to place or clear an × mark directly at the cursor (or toggle the active tool when browsing by mouse), press F for Fill mode, U or Z to Undo, H to trigger Botanical Hint, R to restart, M to mute kalimba audio, and Escape to close any open modal cleanly—even while inspecting the read-only share box.',
    mechanicsTitle: 'Pure line-logic verification, hint-locked Undo integrity, and pause-safe timing',
    mechanics:
      'Every Nonogram Bloom puzzle is validated through recursive bitmask line enumeration that intersects all legal placements of each row and column clue until every coordinate is forced either filled or empty—guaranteeing zero ambiguous 2×2 switch patterns across all 100 Campaign Blooms (5×5, 7×7, and 10×10) and 1,000+ Daily UTC 10×10 seeds. Completing any line dims its margin numerals and automatically places × markers on remaining blank cells, while wrong fills immediately stop an active drag stroke so one slip never drains multiple hearts. Invoking your 1× Botanical Hint solves the unsolved row or column holding the most remaining target cells, locks those squares against accidental reversal, and prunes locked coordinates from the undo history so prior unlocked strokes still rewind cleanly. An accumulating run clock pauses immediately whenever you open the help dialog or switch browser tabs.',
    accessibilityTitle: 'High-contrast botanical ink, 5-cell quadrant dividers, and zero-storage privacy',
    accessibility:
      'Nonogram Bloom pairs deep forest ink against warm ivory parchment with clear 5-cell quadrant shading and bold 5-row/5-column divider lines on 10×10 grids so long runs stay easy to count without squinting, even down to 360-pixel mobile screens. Interactive controls hold 44-pixel minimum touch heights inside a fixed-height studio frame (500 px mobile, 560 px desktop) that prevents layout shift when dialogs open or close. Reduced-motion settings replace radial bloom cascades and petal bursts with crisp instant reveals, WebAudio tones stay gesture-gated and mutable, and all active session state lives strictly in browser memory without custom persistent storage keys or external tracking scripts.',
    extraFaq: [
      {
        q: 'Can I play Nonogram Bloom offline-friendly on mobile or keyboard without accounts or tracking cookies?',
        a: 'Yes. Every Daily UTC 10×10 grid and all 100 Campaign Blooms generate deterministically inside your browser with zero sign-ups, zero external font CDNs, and zero custom persistent browser storage keys or tracking cookies. Touch dragging stays axis-locked on small phones, keyboard navigation works across every tool and modal, and the victory summary copies a spoiler-free share card with a non-jumping read-only fallback box.',
      },
    ],
    dailyCrossLinks: [
      { href: '/meadow-peaks', label: 'Meadow Peaks', note: 'daily botanical TriPeaks solitaire puzzle' },
      { href: '/petal-stack', label: 'Petal Stack', note: 'daily layered botanical triple-tile mahjong puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'vine-link': {
    genre: 'Botanical Full-Cover Numberlink & Path Connect Logic Puzzle',
    controlsTitle: 'One-finger vine dragging, instant backtracking, cross-cut trimming, and full keyboard routing',
    controls:
      'Press any botanical emblem node or mid-stem tile and drag orthogonally to grow a glowing vine across the loam grid. Straight two-cell fast swipes interpolate smoothly without skipping tiles, reversing along your active stem backtracks step by step, sweeping across an unlocked vine cleanly trims it at the crossing square, and tapping any completed endpoint clears that vine so you can reshape its path immediately. Keyboard play offers complete parity: press Arrow keys or WASD to move the golden cell cursor, press Space or Enter to grab or commit a vine at the highlighted square (strictly isolated when toolbar buttons hold focus), guide the active stem orthogonally with Arrows or WASD, press U or Z to Undo, H to invoke your 1× Reveal Vine clasp, R to restart the garden, M to mute WebAudio botanical chimes, and Escape to close open dialogs cleanly.',
    mechanicsTitle: 'Hamiltonian backbite synthesis, chordless DP partitioning, and gold-clasp Undo safety',
    mechanics:
      'Every Vine Link board is constructed from a space-filling Hamiltonian tour produced by deterministic backbite Markov steps, then partitioned via dynamic programming into five to nine strictly chordless vine segments. That guarantees every Daily 7×7 UTC board (across more than 1,000 consecutive dates) and all 100 Campaign Gardens (5×5, 6×6, 7×7, and 8×8) hold a valid 100% full-cover solution with zero 2×2 self-loops, minimum path length three, and endpoint separation of at least two grid steps. Linking all pairs while leaving bare soil tiles turns the coverage meter warm amber until every square is occupied. Triggering Reveal Vine locks one canonical route in gold-leaf pins and prunes conflicting coordinates from prior undo history so pressing Undo never corrupts the revealed anchor, while an accumulating solve clock pauses cleanly whenever you open the guide dialog or switch tabs.',
    accessibilityTitle: 'Twelve colorblind-safe botanical emblems, fixed-height layout stability, and zero-storage privacy',
    accessibility:
      'Rather than relying on hue alone, Vine Link stamps twelve distinct white vector emblems inside every endpoint circle—Fern, Marigold, Camellia, Bluebell, Lavender, Berry, Lotus, Olive, Orchid, Poppy, Ochre, and Cedar—paired with subtle alternating leaf buds and soil tints so every vine stays legible for all players on compact 360-pixel screens and desktop displays alike. The studio cabinet preserves an exact fixed height (500 px mobile, 560 px desktop) with 44-pixel minimum touch targets and inline dialogs that eliminate layout shift. Reduced-motion settings disable pulse rings and celebration particle bursts, audio stays muted-safe and gesture-gated, and all game state lives purely in active browser memory with zero custom browser storage keys or tracking cookies.',
    extraFaq: [
      {
        q: 'Does Vine Link pause my solve timer when I check the rules or play without accounts and storage cookies?',
        a: 'Yes. Vine Link uses a pause-safe accumulating run clock that freezes immediately whenever you open the How to Play dialog or switch away to another browser tab, resuming cleanly from the exact elapsed second when you return. All 100 Campaign Gardens and 1,000+ Daily UTC boards generate deterministically in your browser with zero accounts, zero external font CDNs, and zero custom persistent browser storage keys or tracking cookies.',
      },
    ],
    dailyCrossLinks: [
      { href: '/nonogram-bloom', label: 'Nonogram Bloom', note: 'zero-guessing daily botanical nonogram puzzle' },
      { href: '/meadow-peaks', label: 'Meadow Peaks', note: 'daily botanical TriPeaks solitaire puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'honeycomb-hexa': {
    genre: 'Botanical 2.5D Hexa Stack-Sort & Flip-Cascade Merge Puzzle',
    controlsTitle: 'Drag-and-drop placement, tap-tray-to-hex play, and complete keyboard mastery',
    controls:
      'Drag any of the three stacked hex wafers from the recessed lower tray shelf onto an open honeycomb cell to preview live dashed neighbor connections before release, or simply tap a tray slot and tap your chosen empty socket for relaxed one-thumb play. Tapping an occupied board tower marks it in crimson as a custom target if you later trigger Honey Clear. Full keyboard play mirrors every touch action with strict focus isolation: press 1, 2, or 3 to pick a tray stack, use Arrow keys or WASD to navigate the honeycomb cursor across axial rings, press Space or Enter to drop the selected stack onto the highlighted socket (safely ignored while toolbar buttons hold focus), press U or Z to undo, H to display a golden Hint arc, C to trigger your 1× Honey Clear rescue, R to reset the hive, M to mute marimba chimes, and Escape to close open dialogs.',
    mechanicsTitle: 'Axial 19→37 topology, deterministic flip-cascade resolution, and frost shattering',
    mechanics:
      'Every Honeycomb Hexa layout renders in back-to-front screen-Y painter order across four mathematical axial board sizes—19 cells on Levels 1–30 and every Daily UTC hive, 29 cells on Levels 31–55, 31 chamfered cells on Levels 56–75, and 37 full radius-3 cells on Levels 76–100. When a placement creates adjacent matching top colors, the deterministic cascade resolver prioritizes 10+ bloom bursts and mixed-to-pure consolidations first, awarding run × 10 × combo points per clear and shattering bordering outer-ring frost hexes. Finishing a hive adds up to 300 par-time bonus points (tapering 2 points per second past par) plus a 250-point pure-harvest bonus when Honey Clear goes unused, awarding three stars for zero-rescue finishes within 135% of par time.',
    accessibilityTitle: 'Seven colorblind-safe botanical emblems, zero layout shift, and zero-storage privacy',
    accessibility:
      'All seven botanical tile hues pair high-contrast beveled wafers with distinct crisp white vector icons—Honey sun, Fern leaf, Camellia four-petal blossom, Bluebell droplet, Lavender diamond, Lotus crescent moon, and Berry triad—so stacks remain immediately distinguishable for color-vision-deficient players even on compact 360-pixel screens. The studio cabinet locks to an exact fixed height (500 px mobile, 560 px desktop) with single-line 44-pixel minimum dock buttons and inline dialogs for 0.000000 cumulative layout shift. Reduced-motion preferences suppress flying arcs and petal bursts, Web Audio stays muted-safe until user interaction, and every board runs purely in active browser memory with zero custom browser storage keys or tracking cookies.',
    extraFaq: [
      {
        q: 'Does Honeycomb Hexa pause my timer when opening the help modal, and can I play without sign-up or storage cookies?',
        a: 'Yes. Honeycomb Hexa tracks elapsed solve time with a pause-safe accumulating clock that stops the instant you open the How to Play dialog or switch away to another tab, syncing the HUD immediately and resuming cleanly from the exact paused second without wall-clock jumps. All 100 Campaign hives and 1,000+ Daily UTC boards run deterministically in your browser with zero accounts, zero external font CDNs, and zero custom browser storage keys or tracking cookies.',
      },
    ],
    dailyCrossLinks: [
      { href: '/vine-link', label: 'Vine Link', note: 'full-cover daily botanical Numberlink puzzle' },
      { href: '/nonogram-bloom', label: 'Nonogram Bloom', note: 'zero-guessing daily botanical nonogram puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'dewdrop-pop': {
    genre: 'Botanical Offset-Hex Bubble Shooter & Daily Aim Puzzle',
    controlsTitle: 'Wall-bounce drag aiming, direct tap launch, Next-orb swap, and keyboard fine-tuning',
    controls:
      'Glide your cursor or hold a finger anywhere across the conservatory glass to bend the live dotted wall-bounce preview onto your target socket, then release to launch—or simply tap a spot above the launcher for brisk one-hand shooting. Pulling the pointer noticeably below the pedestal aborts aim cleanly, and tapping the recessed NEXT orb dock beside the launcher swaps active and queued colors without firing. Desktop keyboard play matches pointer precision with focus-safe button isolation: tap ArrowLeft, ArrowRight, A, or D to steer (hold Shift for ultra-fine 0.025-radian steps), press ArrowUp, Space, or Enter to shoot while the stage holds focus, S to swap spheres, Z or U to undo, C to activate Sunbeam Clear, R to restart, M to mute glassy chimes, and Escape to dismiss open modals.',
    mechanicsTitle: 'Exact raycast wall reflections, parity-safe ceiling drops, and double-point avalanches',
    mechanics:
      'Dewdrop Pop models thirteen offset hex rows (11 even columns alternating with 10 indented odd columns) inside a 22-unit wide glass frame. Every preview and live launch shares one deterministic raycast stepping 0.08 radii per increment, reflecting accurately off left and right panes at x = 1 and x = 21 before snapping onto the nearest ceiling-anchored empty neighbor within 1.78 radii. Pops of three or more score 25 × popped × streak (capped at ×5), immediately followed by a row-zero connectivity sweep that drops detached floating clusters for 50 × dropped × streak avalanche points. Depleting the green Drop Pips adds a seeded ceiling row while flipping row parity so standing spheres keep exact horizontal positions, and crossing Row 12 triggers Danger Line recovery.',
    accessibilityTitle: 'Seven colorblind-ready dewdrop emblems, locked stage dimensions, and session-only privacy',
    accessibility:
      'Each botanical glaze embeds a crisp white vector symbol—sunburst, leaf, four-petal blossom, teardrop, diamond, crescent moon, or three-berry cluster—ensuring effortless match recognition for players with color vision deficiency on compact 360-pixel screens. Fixed cabinet geometry (500 px handheld, 560 px wide) with single-line 44-pixel dock buttons and contained dialogs eliminates cumulative layout shift completely. Reduced-motion settings skip flying travel arcs and sparkle bursts, Web Audio unlocks strictly after input and mutes cleanly, and every conservatory board executes locally in volatile tab memory with zero browser storage entries, accounts, or tracking scripts.',
    extraFaq: [
      {
        q: 'Does Dewdrop Pop pause the run clock during the help overlay, and can I play free without sign-up or cookies?',
        a: 'Yes. The conservatory timer accumulates only active play seconds, freezing immediately whenever you open the How to Play guide or background the browser tab and resuming cleanly without elapsed jumps. All 100 Campaign conservatories and every Daily UTC board run completely free in your browser with no account registration, no external font requests, and no browser storage keys or tracking cookies.',
      },
    ],
    dailyCrossLinks: [
      { href: '/honeycomb-hexa', label: 'Honeycomb Hexa', note: '2.5D daily botanical hexa stack-sort puzzle' },
      { href: '/vine-link', label: 'Vine Link', note: 'full-cover daily botanical Numberlink puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'bloom-cascade': {
    genre: 'Botanical 8×8 Swap Match-3 & Cascade Combo Puzzle',
    controlsTitle: 'Fluid pointer swiping, tap-to-swap tiles, and full keyboard cursor control',
    controls:
      'Swipe any gemstone across a neighboring border with a mouse or finger to swap immediately, or tap one blossom to frame it in warm gold and tap an adjacent square to exchange them. Invalid swaps bounce softly back without consuming moves or cluttering undo history. Desktop keyboard play mirrors touch speed cleanly: move the dashed emerald focus reticle with Arrow keys, press Space or Enter to select a blossom, tap an Arrow key while selected to swap in that direction, hit H to highlight the strongest legal move, Z or U to undo up to ten turns, B to trigger +5 Moves & Blossom Bomb, R to reset the bed, M to toggle pentatonic audio, and Escape to clear selection or dismiss open overlays.',
    mechanicsTitle: 'Deterministic gravity cascades, special booster synthesis, and deadlock-proof beds',
    mechanics:
      'Bloom Cascade simulates a 64-tile 8×8 matrix where every match wave resolves sequentially up to forty bounded cascade steps. Match-4 lines synthesize directional Striped Petals (+120), intersecting L/T shapes forge 3×3 Blossom Bombs (+180), and five-in-a-row alignments create color-sweeping Rainbow Sunbursts (+300). Swapping any adjacent special pair ignites six bespoke reactions—Petal Cross, Mega Cross, 5×5 Super Blossom, Sunburst Stripes, Sunburst Bombs, and 64-cell Solar Sweep—while wave multipliers climb from ×1 to ×6 across tile clears (20 × wave) and frost layers (60 × wave). Seeded refill streams drop fresh tiles cleanly from above, and any deadlocked arrangement triggers an automatic shuffle that keeps all crafted boosters intact.',
    accessibilityTitle: 'Six colorblind-friendly floral crests, locked zero-shift layout, and zero-cookie privacy',
    accessibility:
      'Every gemstone hue pairs distinct warm shading with a bold white silhouette—five-petal Rose, eight-ray Sunburst, veined Fern leaf, hanging Bluebell, four-point Lavender star, and capped Amber Acorn—so players with color vision deficiency distinguish every match and booster chevron effortlessly even on 360-pixel screens. Fixed cabinet proportions (500 px mobile, 560 px wide), single-row 44-pixel dock buttons, and contained inline modals keep cumulative layout shift strictly at zero. Reduced-motion preferences suppress confetti bursts and spinning animations, Web Audio initializes strictly on player gesture, and every garden runs purely inside volatile tab memory with zero browser storage keys or tracking cookies.',
    extraFaq: [
      {
        q: 'Does Bloom Cascade pause the elapsed clock when I open Help or switch tabs, and is it completely free without sign-up?',
        a: 'Yes. The garden clock counts only active play seconds, freezing immediately whenever you open the How to Play dialog, reach the win/out-of-moves summary, or switch browser tabs, then resuming smoothly with zero elapsed jumps. All 100 Campaign Gardens and every Daily UTC puzzle play 100% free in your browser with no account creation, no third-party fonts, and no cookies or browser storage entries.',
      },
    ],
    dailyCrossLinks: [
      { href: '/dewdrop-pop', label: 'Dewdrop Pop', note: 'daily botanical wall-bounce bubble shooter' },
      { href: '/honeycomb-hexa', label: 'Honeycomb Hexa', note: '2.5D daily botanical hexa stack-sort puzzle' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'botanical-mahjong': {
    genre: '3D Botanical Shanghai Mahjong Solitaire & Daily Tile-Pair Puzzle',
    controlsTitle: 'Reverse painter-order tapping, Free-tile contrast toggle, and full keyboard navigation',
    controls:
      'Tap or click any unobstructed ivory tile to lift it in a warm golden selection ring, then tap a matching free tile to clear the pair immediately; tapping a non-matching free tile smoothly switches your selection, while tapping a blocked tile triggers a brief shake cue without breaking your streak. On desktop keyboards, pressing Arrow keys focuses the canvas automatically and glides a dashed emerald reticle spatially across free tiles, Tab and Shift+Tab cycle every open piece in reading order, and Space or Enter selects or clears pairs. Dedicated single-key shortcuts keep pace effortless: F toggles blocked-tile dimming, H highlights the top-layer open pair, Z or U rewinds up to 80 moves, S fires Sunbeam Shuffle & Reveal once per sanctuary, R resets the layout, M mutes Web Audio chimes, and Escape clears selection or closes modals.',
    mechanicsTitle: 'Half-unit 2.5D occlusion graph, reverse-pair generation, and forward solvability proof',
    mechanics:
      'Botanical Mahjong models each ceramic piece on a half-unit 2.5D grid spanning [x, x+2) × [y, y+2) at height z, matching classic Shanghai overhang physics down to single-corner overlaps. A tile unlocks strictly when zero active pieces on z+1 intersect its footprint and either x−2 or x+2 on layer z is clear across its vertical span. Six sculpted layouts—Seedbed (72), Greenhouse (84), Lotus Terrace (96), Garden Bridge (108), Pagoda Courtyard (120), and five-tier Botanical Turtle (144)—rotate across 100 deterministic Campaign Gardens and 108-tile Daily UTC challenges hashed with FNV-1a and Mulberry32. Every deal is peeled top-down in solvable pairs and verified by an independent forward solver before play begins, and the once-per-board Sunbeam Shuffle re-solves any remaining tiles (even unstacking vertical towers) while keeping shuffle usage monotonic across subsequent undos.',
    accessibilityTitle: 'Colorblind-safe 42-face botanical iconography, zero-shift cabinet, and pause-safe clock',
    accessibility:
      'Every tile family combines high-contrast ink tones with unmistakable geometric silhouettes and bold corner indices: vertical green Bamboo stalks, ringed cobalt Seeds, crimson Petals numeral medallions with three dots, violet compass-cross Winds (N/E/S/W), Sun rays, Dew teardrop, and Moss trefoil Dragons, plus gold-badged Seasons (S1–S4) and rose-badged Blossoms (F1–F4). Fixed cabinet proportions (500 px mobile, 560 px wide), single-row 45-pixel dock buttons, and contained inline modals maintain strict zero cumulative layout shift from 360-pixel screens to wide desktop monitors. Reduced-motion settings disable burst particles and shake oscillations, Web Audio stays silent until gesture, and every session runs purely in tab memory with zero cookies or browser storage writes.',
    extraFaq: [
      {
        q: 'Does Botanical Mahjong pause the timer during Help or tab switches, and is it free with no sign-up?',
        a: 'Yes. The elapsed timer accumulates active play milliseconds only, freezing immediately when you open the How to Play dialog, view the win or deadlock summary, or switch browser tabs, then resuming seamlessly with zero clock jump. All 100 Campaign Gardens and every Daily UTC deal play 100% free in your browser with no account, no external scripts, and zero cookies or browser storage keys.',
      },
    ],
    dailyCrossLinks: [
      { href: '/bloom-cascade', label: 'Bloom Cascade', note: 'daily 8×8 botanical match-3 cascade puzzle' },
      { href: '/meadow-peaks', label: 'Meadow Peaks', note: 'daily botanical TriPeaks card solitaire' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'meadow-freecell': {
    genre: '52-Card Botanical FreeCell Solitaire & Daily Strategy Card Puzzle',
    controlsTitle: '1-Tap Smart Move, lifted stack dragging, and complete keyboard table command',
    controls:
      'Tap or click any exposed card or valid alternating descending sequence to launch 1-Tap Smart Move along a crisp four-step priority ladder: suit foundation first, longest matching ordered cascade second, an empty column third (skipping pointless whole-column shuffles), and an open FreeCell fourth. Prefer direct manipulation? Drag any legal card or supermove run across the table and watch valid landing wells glow emerald. Keyboard players enjoy zero-mouse ergonomics: pressing Arrow keys from the page body focuses the card table automatically and glides a dashed emerald reticle between FreeCells (ArrowUp) and cascades (ArrowDown); keys 1 through 8 select or target tableau columns (repeating a column key extends a valid run upward card by card); Q, W, E, R, and T address FreeCells one through five; A, Space, or Enter fires Smart Move (while respecting focused toolbar buttons); C switches 4-Color and 2-Color decks; H highlights a Smart Hint; Z or U performs unlimited Undo; G unlocks the 5th Gold FreeCell; Shift+R resets; M mutes audio; and Escape clears selections or closes dialogs.',
    mechanicsTitle: 'Exact supermove arithmetic, protected auto-glides, and solver-proven deals',
    mechanics:
      'Meadow FreeCell enforces pure 52-card conservation across eight cascades (4×7 plus 4×6 cards), four standard reserve cells, and four ascending suit foundations. Multi-card transfers obey the exact FreeCell supermove formula (1 + emptyFreeCells) × 2^(emptyTargetableCascades), automatically deducting one staging column whenever the destination column itself is empty so oversized runs never sneak into blank slots. Safe Auto-Foundation Glide accelerates routine cleanups by sending Aces and 2s home immediately and promoting rank three or higher solely when both opposite-color foundations have reached rank minus one. All 100 Campaign deals across Meadow Breeze, Sunlit Terrace, Botanical Grove, and Grand Arboretum plus 1,000 consecutive Daily UTC editions pass an independent best-first solver using only four standard FreeCells—while a once-per-board 5th Gold FreeCell remains monotonically unlocked across Undo whenever players opt for tactical breathing room.',
    accessibilityTitle: 'Colorblind-safe four-color botanical suits, locked zero-shift cabinet, and pause-safe clock',
    accessibility:
      'Default 4-Color Botanical Deck styling pairs unmistakable custom suit geometry—pointed Spade leaf, crimson Heart, three-leaf clover Club, and sharp Diamond—with distinct high-contrast hues (forest slate, crimson rose, emerald clover, and amber marigold) plus matching top card accent bars so every Warm-on-Cool alternation reads instantly even at 360-pixel handheld widths. Players who prefer traditional crimson-and-ink contrast can switch to Classic 2-Color mode in one tap or press C. Fixed cabinet height (500 px handheld, 560 px wide), single-row 45-pixel dock buttons, and contained inline overlays keep cumulative layout shift strictly at zero. Reduced-motion settings suppress flying arcs, victory waterfalls, and particle bursts, Web Audio unlocks strictly after player input, and every deal runs purely inside tab memory with zero cookies or browser storage keys.',
    extraFaq: [
      {
        q: 'Does Meadow FreeCell pause the elapsed clock during Help or tab switches, and is it completely free with no sign-up?',
        a: 'Yes. The elapsed deal timer records active play milliseconds only, pausing the instant you open the How to Play overlay, view the victory or no-moves summary, or background the browser tab, then resuming with zero clock jump. All 100 Campaign Gardens and every Daily UTC deal run 100% free in your browser with no account, no external scripts or fonts, and zero cookies or browser storage writes.',
      },
    ],
    dailyCrossLinks: [
      { href: '/botanical-mahjong', label: 'Botanical Mahjong', note: 'daily 3D botanical Shanghai mahjong solitaire' },
      { href: '/meadow-peaks', label: 'Meadow Peaks', note: 'daily botanical TriPeaks card solitaire' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'spider-bloom': {
    genre: '104-Card Botanical Spider Solitaire & Daily 1/2/4-Suit Card Strategy',
    controlsTitle: '1-Tap Smart Move, same-suit run dragging, and complete keyboard conservatory controls',
    controls:
      'Tap or click any exposed card or contiguous same-suit descending chain to invoke 1-Tap Smart Move, which ranks destinations from automatic King-to-Ace completions first, longest same-suit extensions second, off-suit rank matches third, empty lanes fourth (ignoring redundant full-column transfers), and an open Golden Pocket fifth. Dragging any valid same-suit chain lifts the stack smoothly while a glowing emerald drop halo highlights the hovered legal destination column or pocket slot. Keyboard navigation works straight from the page body: pressing Arrow keys automatically focuses the card table and steers a dashed golden reticle between the top Stock/Pocket rail (ArrowUp) and all ten columns (ArrowDown, ArrowLeft, ArrowRight); keys 1 through 9 and 0 address columns one through ten (repeating a column key walks selection upward across the movable run); Space or Enter triggers Smart Move without overriding focused toolbar buttons; D deals ten Stock cards; H spotlights a Smart Hint; U or Z fires unlimited Undo; G unlocks or parks/retrieves the Golden Pocket; S cycles suit tiers inside Gardens (1-Suit Level 1, 2-Suit Level 36, 4-Suit Level 76); Shift+R resets; M mutes audio; and Escape clears selection or dismisses modals.',
    mechanicsTitle: 'Strict 104-card conservation, automatic K→A collapses, and constructive solvable deals',
    mechanics:
      'Spider Bloom conserves every one of its 104 cards across ten tableau lanes (4×6 plus 6×5 opening layout), five ten-card Stock deals, eight Trophy slots, and the optional Golden Pocket. Only contiguous same-suit descending sequences travel together, yet any rank-plus-one exposed card of any suit accepts a landing run—creating the signature Spider tension between unlocking hidden cards via off-suit links and keeping columns fluid with pure same-suit runs. Finishing a face-up thirteen-card King-through-Ace sequence of one suit automatically harvests the run to a Trophy slot (+250 points) and flips any face-down card underneath. Every Campaign Garden from Level 1 through Level 100 and 1,000 consecutive Daily UTC deals are synthesized deterministically in reverse from eight completed runs, guaranteeing mathematical solvability while rotating three suit tiers against seven coprime conservatory titles with zero cycle aliasing.',
    accessibilityTitle: 'Distinct four-color botanical emblems, zero-shift 500/560px cabinet, and pause-safe timer',
    accessibility:
      'Every playing card renders on a high-DPI canvas with crisp four-color botanical styling—Emerald Leaf Spades (#145c38), Crimson Rose Hearts (#b81d38), Indigo Clover Clubs (#243b8c), and Amber Sun Diamonds (#b85a08)—reinforced by unique geometric suit silhouettes, matching top accent ribbons, and subtle dimming on non-movable upper cards so ten columns stay readable down to 360-pixel handheld screens. Fixed cabinet geometry (500 px handheld, 560 px wide), single-row 45-pixel dock buttons, non-overlapping bottom-band toast alerts, and compact inline overlays guarantee zero cumulative layout shift. Reduced-motion preferences suppress flying card arcs, particle bursts, and victory waterfalls, synthesized Web Audio initializes strictly on player interaction, and every deal executes purely inside tab memory with zero cookies or tracking scripts.',
    extraFaq: [
      {
        q: 'Does Spider Bloom pause the timer when opening Help or switching tabs, and does it require an account?',
        a: 'Yes, the deal timer accumulates active play milliseconds only—pausing immediately whenever you open the How to Play overlay, view the victory summary, or switch away from the browser tab, and resuming with zero clock jump. All 100 Campaign Gardens across 1-Suit, 2-Suit, and 4-Suit tiers plus every Daily UTC deal play 100% free in your browser with no sign-up, no downloads, and zero cookies or external scripts.',
      },
    ],
    dailyCrossLinks: [
      { href: '/meadow-freecell', label: 'Meadow FreeCell', note: 'daily 52-card botanical FreeCell solitaire' },
      { href: '/meadow-peaks', label: 'Meadow Peaks', note: 'daily botanical TriPeaks card solitaire' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'meadow-sudoku': {
    genre: 'Zero-Guessing Botanical 9×9 Classic Sudoku & Daily Pure-Logic Puzzle',
    controlsTitle: 'Tap-to-fill canvas, auto-pruning pencil marks, and complete keyboard grid navigation',
    controls:
      'Tap or click any square inside the 9×9 botanical grid to focus it and highlight its peer row, column, 3×3 box, matching numerals, and matching micro-digit notes simultaneously. Use the responsive number pad—organized as a balanced 5×2 touch grid (digits 1–9 plus Erase) on compact screens and a single 10-key strip on wide displays—or drive the entire puzzle straight from the page body with your keyboard. Arrow keys or WASD automatically focus the canvas and step across rows and columns with clean wraparound; keys 1 through 9 place digits or toggle 3×3 pencil marks when Notes mode is enabled; N toggles Notes; Backspace, Delete, or E erases an open cell; U, Z, or Ctrl+Z fires unlimited Undo; H triggers a Smart Logic Hint; B activates the once-per-board Sunbeam Reveal; R resets the puzzle; M mutes Web Audio chimes; question mark opens the How to Play guide; and Escape dismisses dialogs or clears active hint outlines while preserving standard Space and Enter behavior on focused toolbar controls.',
    mechanicsTitle: 'Proven unique-solution synthesis, pure human-logic solver, and monotonic Sunbeam Reveal',
    mechanics:
      'Every Meadow Sudoku board is carved deterministically from a seeded 9×9 Latin solution via symmetric cell-pair digging while an internal human-logic verifier confirms full solvability using only Naked Singles, Hidden Singles, Pointing Pairs/Triples, Box-Line Reduction, and Naked Pairs—never guessing or brute-force trial. Independent backtracking uniqueness checks guarantee strictly one valid completion across all 100 Campaign Gardens (Gentle 38–42 givens, Meadow 32–36, Canopy 28–31, Master 24–27) and over 1,000 consecutive Daily UTC boards. Placing a digit automatically removes matching pencil marks across all 20 peer squares and awards +50 points per accurate player entry plus +150 per newly completed row, column, or box, while mistakes deduct 40 points and flag conflicts in soft rose. Activating the 1× Sunbeam Reveal locks one logically forced cell with a golden sunbeam dot, prunes conflicting peer notes, and stays monotonically locked across subsequent Undo actions so exploratory backtracking never undoes the rescue.',
    accessibilityTitle: 'WCAG AAA numeral contrast, zero-shift 540/620px studio cabinet, and pause-safe timer',
    accessibility:
      'High-DPI canvas rendering draws crisp half-pixel inner borders, bold 3×3 botanical dividers, serif charcoal givens (#17261d on #f0ecdc), deep emerald player entries (#0c4226 on #fffef9), rich amber Sunbeam-revealed digits (#542e00 on #fdf2cf), deep crimson conflict accents (#7a0c1e on #fde2e6 and #f9c8d0), and crisp pencil-mark notes (#213327 and #0a351e) exceeding 7.0:1 WCAG AAA contrast across every cell state from 360-pixel phones to 1440-pixel monitors. Each numpad key pairs a live remaining counter with a checkmark state when all nine true instances of a digit are placed, a dedicated non-overlapping hint bar displays complete deduction messages cleanly below the grid, and fixed cabinet heights (540 px handheld, 620 px desktop) plus single-row 45-pixel action buttons eliminate layout shift completely. Reduced-motion settings suppress placement pulses, wave ripples, horizontal error shakes, and victory petals; synthesized Web Audio unlocks strictly on user gesture; and the pause-safe millisecond clock freezes whenever How to Play, the completion summary, or another browser tab takes focus—all inside tab memory with zero cookies or third-party scripts.',
    extraFaq: [
      {
        q: 'Does Meadow Sudoku pause the clock when opening Help or switching tabs, and does it require an account?',
        a: 'Yes. The puzzle timer accumulates active play milliseconds only—freezing immediately whenever you open the How to Play overlay, view the victory summary, or switch away from the browser tab, and resuming with zero clock jump. All 100 Campaign Gardens across Gentle, Meadow, Canopy, and Master tiers plus every Daily UTC board play 100% free in your browser with no sign-up, no downloads, and zero cookies or tracking scripts.',
      },
    ],
    dailyCrossLinks: [
      { href: '/nonogram-bloom', label: 'Nonogram Bloom', note: 'daily zero-guessing botanical picross logic' },
      { href: '/spider-bloom', label: 'Spider Bloom', note: 'daily 104-card botanical Spider Solitaire' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'clover-klondike': {
    genre: 'Botanical 52-Card Classic Draw-1 & Draw-3 Klondike Solitaire',
    controlsTitle: '1-Tap Smart Move, direct drag-and-drop runs, and full keyboard table control',
    controls:
      'Click or tap any eligible waste card, reserve pocket card, or face-up tableau sequence to send it via 1-Tap Smart Move to its strongest legal destination, or drag single cards and contiguous alternating-color runs directly onto glowing green drop targets. You can also command the entire card table immediately from document focus without reaching for a pointer: Arrow keys focus the canvas smoothly and glide the dashed gold cursor across Stock, Waste, Golden Pocket, all four Suit Foundations, and tableau columns 1 through 7; number keys 1 through 7 select a column (pressing the same column repeatedly walks selection upward along a movable alternating run before clearing); Space or Enter activates the focused slot or dispatches a smart move while preserving native button activation on focused toolbar controls; D draws one or three cards from Stock or recycles Waste; H displays a Smart Hint in the dedicated status strip; U, Z, or Ctrl+Z steps backward through unrestricted Undo history; G or P unlocks or uses the 1× Golden Pocket; C toggles 4-Color Botanical versus Classic 2-Color ink; T jumps between Level 1 Draw-1 and Level 51 Draw-3 in Gardens mode; R resets the active deal; M silences synthesized Web Audio harp tones; ? reveals the rules reference overlay; and Escape closes dialogs or clears selection.',
    mechanicsTitle: 'Reverse-constructed 52-card solvability, Draw-3 fan parity, and monotonic Golden Pocket',
    mechanics:
      'Every Clover Klondike layout across the 100-stage campaign (Levels 1–50 Draw-1 Sunlit Meadow with par 90–102 and Levels 51–100 Draw-3 Royal Conservatory with par 118–130) alongside 1,000 sequential UTC calendar layouts starts as four completed Ace-to-King suit stacks unwound deterministically through legal Klondike draws, recycles, and alternating transfers into the authentic 28-card sloped tableau plus 24-card Stock. Independent clean-room forward replay proves exact 52-card conservation and 100% winnability without Golden Pocket. Moving off a hidden card flips the exposed leaf automatically, Safe Auto-Foundation Glide advances Aces, Twos, and protected ranks whose opposite-color parents already stand on foundations, and Auto-Complete sweeps uncovered sweepable endgames to 52/52. Scoring awards +100 per foundation card (5,200 maximum), +20 per newly revealed card beyond the opening seven, and +10 per valid alternating tableau pair, topped by a +500 pure no-rescue bonus, up to (par + 30 − moves) × 12 efficiency points, and up to (360 − elapsed seconds) × 3 speed points. Unlocking the 1× Golden Pocket opens one reserve slot for a single top card and remains monotonically latched across unlimited Undo steps.',
    accessibilityTitle: 'WCAG AAA 7.21:1+ contrast palette, non-overlapping hint strip, and zero-shift cabinet',
    accessibility:
      'High-DPI canvas rendering enforces mathematically verified WCAG AAA contrast strictly above 7.0:1 across every card stop (#fffef9, #faf5e8, #f2ead6), tinted center medallion, dimmed fanned Draw-3 waste strip, greenhouse felt surface (#21543a to #113423), and status bar—pairing Emerald Leaf Spades (#0e4729, 7.88:1–10.65:1), Crimson Rose Hearts (#820d23, 7.57:1–10.24:1), Slate Clover Clubs (#1c2d42, 10.23:1–13.83:1), Amber Sunburst Diamonds (#6e2e00, 7.49:1–10.13:1), Classic 2-Color ink (#17241c, 13.42:1 on #f2ead6), Stock badge (#fcebc4 on #102418, 13.84:1), unlocked Golden Pocket (#4d2800 on #ecd286–#fef4d4, 8.73:1–11.80:1), felt labels (#f4faf5 and #fae8b4, >= 7.21:1), and status strip text (#17261d and #314431 on #fffef8, 15.61:1 and 10.38:1). Transient Smart Hints wrap inside a dedicated fixed-height strip (34 px handheld, 30 px desktop) strictly below the canvas so hints never overlap cards or truncate on 360-pixel screens, while fixed 512 px / 580 px cabinet geometry keeps Cumulative Layout Shift at 0.000000. Reduced-motion mode suppresses flights, ripples, particles, win waterfalls, shakes, and pulsing outlines with zero idle animation frames, while an active-play millisecond timer halts whenever the rules overlay, completion card, or background tab takes focus—keeping state wholly in memory without cookies or analytics.',
    extraFaq: [
      {
        q: 'Will the elapsed clock freeze during rules review or tab switches, and is registration needed?',
        a: 'Yes. The elapsed timer measures live card-table intervals exclusively—pausing instantly whenever you inspect the rules sheet, examine the victory breakdown, or leave the tab, then continuing cleanly without adding idle seconds. Both the 100-level campaign and every UTC calendar deal launch free right inside your browser without registration, installs, cookies, or tracking tags.',
      },
    ],
    dailyCrossLinks: [
      { href: '/meadow-freecell', label: 'Meadow FreeCell', note: 'daily 52-card supermove FreeCell solitaire' },
      { href: '/spider-bloom', label: 'Spider Bloom', note: 'daily 104-card botanical Spider Solitaire' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
  'meadow-2048': {
    genre: 'Botanical 2048 Goal-Ladder, Daily UTC & Classic Endless Merge Puzzle',
    controlsTitle: 'Fluid touch swipes, pointer drags, and immediate keyboard play from document focus',
    controls:
      'Swipe across the botanical tile bed on touchscreens, click-drag in any cardinal direction with a mouse, or steer straight from document focus without clicking the canvas first: Arrow keys and WASD slide tiles Up, Right, Down, or Left while preventing page scroll; H triggers a two-ply Smart Move Hint that names the strongest slide inside the dedicated status strip and overlays a soft directional chevron on the board; U, Z, or Ctrl+Z steps backward through up to 60 deterministic Undo snapshots; R resets the active Daily, Campaign, or Endless board; M toggles synthesized Web Audio marimba chimes; ? opens the compact rules reference; and Escape dismisses open overlays or clears an active hint arrow while preserving native Space and Enter activation on focused toolbar buttons.',
    mechanicsTitle: 'Single-merge 2048 physics, 5×5 Mossy Stone geometry, and deterministic PRNG Undo',
    mechanics:
      'Meadow 2048 pairs strict single-merge-per-tile 2048 physics (90% Seed 2 and 10% Sprout 4 spawns) with three distinct botanical tracks: 100 unique Campaign gardens spanning Meadow (Levels 1–25, 4×4, target 128 then 256), Orchard (Levels 26–55, 4×4, target 512), Canopy (Levels 56–85, 5×5 with 2 Mossy Stones, target 1024), and Master (Levels 86–100, 5×5 with 1 Mossy Stone, target 2048); deterministic Daily UTC goals rotating coprime Orchard Daily (512), Canopy Daily (1024), and Lotus Daily (2048) grids across seven garden names and three par-slack rhythms with zero modulo aliasing; and Classic Endless 4×4 play tracking 2048, 4096, 8192, and 16384 blooms. Every Undo snapshot preserves the exact uint32 Mulberry32 state, whereas the once-per-board Sunbeam Prune clears every lowest-value tile (or one corner-nearest tile on an all-equal board), clears pre-prune history, and stays monotonically used across later Undo steps.',
    accessibilityTitle: 'WCAG AAA 7.79:1+ tile contrast, shape-coded silhouettes, and zero-shift reduced motion',
    accessibility:
      'Every tile across all thirteen botanical ranks—from Seed 2 (#2b2413 on #f8f1dc–#ecdfbd, 11.62:1–13.64:1) and Daisy 32 (#2c2206 on #fff6c4–#fde68f, 12.62:1–14.37:1) through Magnolia 1024 (#fff5fb on #7a3563–#57224a, 7.83:1–11.37:1), Golden Lotus 2048 (#2a1900 on #f7cd4f–#e5a91f, 8.10:1–11.15:1), Solar Crown 4096 (#fff8ec on #8a2d0f–#66200a, 8.08:1–11.20:1), and Eternal Canopy 8192 (#f4ffe8 on #155c30–#0d3f20, 7.80:1–11.62:1)—pairs a unique colorblind-safe vector silhouette with mathematically verified WCAG AAA numeral ink strictly above 7.79:1 on both gradient stops. Companion HUD and status tokens uphold the same AAA standard: primary ink on card (#17261d on #fffef8, 15.61:1), secondary ink (#314431 on #fffef8, 10.38:1), inverted status toast (#fffef8 on #17261d, 15.61:1), Sunbeam gold pill (#542e00 on #fcebc4, 10.08:1), score badge (#0e4729 on #dcf0e3, 9.02:1), over-par alert (#7d0d1d on #fde4e4, 8.93:1), and jammed rescue prompt (#fbf7ea on #14261a, 14.82:1). Hints wrap cleanly inside a dedicated fixed-height strip (36 px mobile, 32 px desktop) strictly below the canvas with instant color swap and zero layout shift (512 px / 580 px cabinet, CLS 0.000000), while prefers-reduced-motion disables tile slide flights, pop scaling, petal bursts, score popups, and blocked-move shake with zero idle animation frames.',
    extraFaq: [
      {
        q: 'Does the Meadow 2048 timer pause when reading Help or switching tabs, and does it require an account?',
        a: 'Yes. The active-play timer halts immediately the moment you open the rules overlay, inspect a victory scorecard, or switch browser tabs, then resumes cleanly without counting idle seconds. All 100 campaign gardens, daily UTC boards, and Classic Endless runs work immediately in memory inside your browser with zero sign-up, zero downloads, and zero custom storage keys or tracking cookies.',
      },
    ],
    dailyCrossLinks: [
      { href: '/meadow-sudoku', label: 'Meadow Sudoku', note: 'daily pure-logic 9×9 botanical sudoku' },
      { href: '/clover-klondike', label: 'Clover Klondike', note: 'daily 52-card Draw-1 & Draw-3 solitaire' },
      { href: '/daily', label: 'All Daily Puzzles →', note: 'chain today’s seeded browser puzzles' },
    ],
  },
}

/**
 * 게임 페이지의 가시 FAQ와 JSON-LD FAQPage가 100% 동일한 문항 목록을 쓰도록 단일 소스로 합친다.
 */
export function getGameFaq(page: Pick<GamePage, 'slug' | 'faq'>): readonly { q: string; a: string }[] {
  const extra = EDITORIAL_GUIDES[page.slug]?.extraFaq
  if (!extra || extra.length === 0) return page.faq
  return [...page.faq, ...extra]
}

/**
 * 고검색 클래식 게임 하단(below-the-fold)에서 관련 오리지널 데일리 게임 + /daily로 연결하는 교차 링크 목록.
 */
export function getDailyCrossLinks(slug: string): readonly DailyCrossLink[] {
  return EDITORIAL_GUIDES[slug]?.dailyCrossLinks ?? []
}
