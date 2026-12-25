import type { GamePage } from '@/lib/games/registry'

export interface GameEditorialGuide {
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
}

/**
 * 게임 페이지의 가시 FAQ와 JSON-LD FAQPage가 100% 동일한 문항 목록을 쓰도록 단일 소스로 합친다.
 */
export function getGameFaq(page: Pick<GamePage, 'slug' | 'faq'>): readonly { q: string; a: string }[] {
  const extra = EDITORIAL_GUIDES[page.slug]?.extraFaq
  if (!extra || extra.length === 0) return page.faq
  return [...page.faq, ...extra]
}
