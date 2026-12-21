import type { FailReason } from './guide'
import type { Outcome } from './types'

/** 화면 문구 테이블. 정식 출시는 영어(사이트가 영어 전용), 시험판은 한국어. 나중에 언어를 늘릴 때 여기만 추가한다. */
export interface SlimeText {
  outcome: Record<Outcome, string>
  /** 판 위 실패 말풍선(2.4초) — 실패 이유 + 다음 행동을 짧게(#380, guide.failReason). 폰에선 판 아래 상태줄이 첫 화면 밖이라 판 위에서 말한다 */
  failBubble: Record<FailReason, string>
  /** 젤리 잉크 단계(6단계)의 잉크 0% 말풍선 */
  failBubbleJellyInk: string
  /** 판 아래 상태줄의 실패 이유 한 줄(#380). 'Stuck' 한 단어 대신 무엇에 막혔고 어떻게 하면 되는지 */
  failLine: Record<FailReason, string>
  /** 젤리 잉크 단계(6단계)에서 잉크 0%로 끊긴 실패 한 줄 */
  failLineJellyInk: string
  win: string
  perfect: string
  scoreLine: (stars: number, starPts: number, ink: number, total: number) => string
  /** 힌트로 깬 판의 점수 줄 꼬리: 별 점수 상한 설명(HINT_STAR_CAP, 점수식은 daily.ts) */
  hintCap: (cap: number) => string
  hintBubble: string
  startBubble: string
  /** 젤리 선 스테이지(6단계)의 시작 말풍선: 이번엔 선이 튕긴다 */
  jellyBubble: string
  startStatus: string
  /** 단계별 시작 말풍선 한 줄(스테이지 id → 그 단계의 새 요소 하나, #319). 1단계는 startBubble과 같다 */
  stageBubble: Record<string, string>
  /** 단계별 판 아래 상태줄(스테이지 id). 없으면 startStatus */
  stageStatus: Record<string, string>
  /** 힌트 1차(1번 실패): 실패 지점 ✕ + 추천 시작점 고리 */
  hint1Bubble: string
  /** 실패 화면(Redraw 버튼 옆)에 쓰는 짧은 1차 힌트 말풍선(#380) */
  hint1BubbleShort: string
  /** 힌트 1차 시작점 고리 옆 글자 */
  hintStartLabel: string
  /** 판 안 성공 말풍선(착지 뒤): 별·점수 */
  landedBubble: (stars: number, total: number) => string
  running: string
  banNear: string
  scrollNote: string
  tooShort: string
  kakaoNote: string // <b>…</b> 강조 포함 문자열을 쓰지 않도록 앞·강조·뒤로 분리
  kakaoBold: string
  inAppNote: string // 카톡 외 인앱 브라우저(인스타·네이버 등)용 앞부분. 강조·뒤는 kakaoBold·kakaoTail을 같이 쓴다
  kakaoTail: string
  stageGroup: string
  stageLabel: (n: number) => string
  ink: (pct: number) => string
  soundOn: string
  soundOff: string
  retry: string
  /** 연습에서 별 3개 못 받고 착지했을 때 Redraw 자리 칩(카드 760 — 일일은 깬 단계를 다시 못 해 뜨지 않는다) */
  retryForStars: string
  next: string
  allClear: string
  copy: (n: number) => string
  copied: (n: number) => string
  copyFail: string
  canvasLabel: string
}

export const KO: SlimeText = {
  outcome: { nest: '도착!', spiked: '독꽃에 닿았어요', fell: '떨어졌어요', stalled: '멈췄어요', timeout: '시간이 다 됐어요' },
  failBubble: { poison: '독꽃! 보라 꽃을 비켜 가요', time: '시간 초과: 계속 굴러가게', ink: '잉크 0%: 더 짧게 그어요', missed: '선을 놓침: 말랑이 바로 아래부터', bounce: '튕겨 나감: 각도를 조절해요', fell: '미끄러짐: 꽃까지 이어요', wall: '벽에 막힘: 벽 위로 넘겨요', flat: '경사 없음: 계속 내리막으로' },
  failBubbleJellyInk: '잉크 0%: 짧은 받침만 놓아요',
  failLine: {
    poison: '독꽃에 닿았어요. 보라 독꽃을 비켜 가게 그어요',
    time: '시간이 다 됐어요. 말랑이가 꽃 쪽으로 계속 움직이게 그어요',
    ink: '잉크가 떨어져(0%) 선이 거기서 끝났어요. 더 짧은 길로 그어요',
    missed: '말랑이가 선에 닿지 않았어요. 말랑이는 곧장 아래로 떨어져요 — 바로 아래나 조금 뒤에서 시작해요',
    bounce: '청록 발판에서 튕겨 나갔어요. 떨어지는 속도나 각도를 바꿔 봐요',
    fell: '선 끝에서 미끄러져 떨어졌어요. 선을 꽃까지 이어요',
    wall: '벽에 막혀 멈췄어요. 말랑이는 벽을 못 올라가요 — 선을 벽 위로 넘겨요',
    flat: '평평하거나 오르막인 곳에서 멈췄어요. 꽃까지 계속 내리막이 되게 그어요',
  },
  failLineJellyInk: '잉크가 떨어져(0%) 선이 끊겼어요. 젤리 잉크는 짧아요 — 긴 미끄럼틀 말고 떨어지는 말랑이 아래에 짧은 받침만 놓아요',
  win: '도착!',
  perfect: '완벽해요!',
  scoreLine: (stars, starPts, ink, total) => `도착! ${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)} 별 ${starPts} + 잉크 ${ink} = ${total}점`,
  hintCap: (cap) => ` · 힌트 사용: 별 점수는 최대 ${cap}개`,
  hintBubble: '힌트 길 · 별 점수는 최대 2개',
  startBubble: '말랑이가 떨어질 미끄럼틀을 꽃까지 그어요',
  jellyBubble: '이번 잉크는 젤리! 짧게 그어 튕겨 보내요',
  startStatus: '말랑이는 아래로 떨어져요. 바로 아래나 조금 뒤에서 시작해 꽃까지 그어요',
  stageBubble: {
    'g-slide': '말랑이가 떨어질 미끄럼틀을 꽃까지 그어요',
    'c-meadow': '독꽃에 닿으면 그 판은 끝나요',
    'g-wall': '말랑이를 기둥 너머로 넘겨요',
    's-wall-b': '말랑이를 기둥 너머로 넘겨요',
    's-bounce': '청록 발판은 말랑이를 튕겨요',
    'j-hollow': '이번 잉크는 젤리! 짧게 그어 튕겨 보내요',
    's-steps': '말랑이는 돌계단을 저절로 내려가요', // #473: 12-14 교체 4단계
    'b-isle': '청록 발판으로 튕겨 굴 안에 넣어요', // #473: 12-14 교체 5단계(튕김판을 처음 만나는 판)
  },
  stageStatus: {
    'g-slide': '말랑이는 아래로 떨어져요. 바로 아래나 조금 뒤에서 시작해 꽃까지 그어요',
    'c-meadow': '보라 독꽃을 피해 꽃까지 이어요',
    'g-wall': '말랑이는 기둥을 못 올라가요. 기둥 위로 넘어가게 그어요',
    's-wall-b': '낮은 기둥도 막혀요. 기둥 위로 넘겨요',
    's-bounce': '청록 발판에 닿으면 튕겨 나가요. 튕긴 뒤 갈 곳을 생각해요',
    'j-hollow': '잉크가 짧아요. 떨어지는 말랑이 아래 골 위에 짧은 받침을 놓아 턱 위로 튕겨요',
    's-steps': '잉크가 짧아요. 말랑이가 돌계단을 내려가면 넓은 틈 위로 꽃까지 다리를 놓아요',
    'b-isle': '짧은 선으로 바위섬 위에 올려요. 끝에서 떨어지면 청록 발판이 굴 입구로 튕겨요',
  },
  hint1Bubble: '힌트: 고리에서 선을 시작해 봐요 (✕ = 실패한 곳)',
  hint1BubbleShort: '힌트: 고리에서 시작해요',
  hintStartLabel: '여기서',
  landedBubble: (stars, total) => `별 ${stars}/3 · ${total}점`,
  running: '미끄러지는 중…',
  banNear: '말랑이 바로 근처(점선 안)에는 못 그어요',
  scrollNote: '스크롤은 보드 바깥(위·아래·옆 띠)에서 해요',
  tooShort: '선이 너무 짧아요(40px 이상)',
  kakaoNote: '카카오톡 안에서는 화면이 움직일 수 있어요. 오른쪽 아래 ⋮(또는 공유) → ',
  kakaoBold: '다른 브라우저로 열기',
  inAppNote: '앱 안 브라우저에서는 화면이 움직일 수 있어요. 메뉴(⋮ 또는 공유) → ',
  kakaoTail: '를 쓰면 더 잘 그려져요.',
  stageGroup: '스테이지 선택',
  stageLabel: (n) => `스테이지 ${n}`,
  ink: (p) => `잉크 ${p}%`,
  soundOn: '소리 켜기',
  soundOff: '소리 끄기',
  retry: '다시 그리기',
  retryForStars: '별 3개 다시 도전',
  next: '다음 스테이지',
  allClear: '모두 클리어! 🎉',
  copy: (n) => `플레이 기록 복사 (${n}판)`,
  copied: (n) => `${n}판 기록을 복사했어요`,
  copyFail: '복사 실패 — 아래 상자를 길게 눌러 복사해 주세요',
  canvasLabel: '말랑 미끄럼길 게임판. 손가락으로 선을 그어 말랑이를 꽃까지 보내요',
}

export const EN: SlimeText = {
  outcome: { nest: 'Landed!', spiked: 'Touched a poison flower', fell: 'Fell off', stalled: 'Got stuck', timeout: 'Out of time' },
  failBubble: { poison: 'Poison! Steer around purple', time: 'Too slow: keep it moving', ink: 'Out of ink: draw shorter', missed: 'Missed: start under Mallang', bounce: 'Bounced out: aim the angle', fell: 'Slid off: reach the flower', wall: 'Wall! Draw over the top', flat: 'No slope: keep it downhill' },
  failBubbleJellyInk: 'Out of ink: just a short pad',
  failLine: {
    poison: 'Touched a poison flower. Steer your line around the purple ones',
    time: 'Out of time. Keep Mallang moving toward the flower',
    ink: 'Out of ink (0%), so the line ended there. Try a shorter path',
    missed: 'Missed the line. Mallang drops straight down, so start just under or behind it',
    bounce: 'Bounced off the teal pad out of bounds. Adjust the drop speed or angle',
    fell: 'Slid off the end of the line. Carry it all the way to the flower',
    wall: 'Blocked by a wall. Mallang can’t climb, so lead the line over the top',
    flat: 'Stopped on a flat or uphill bit. Keep the slide sloping down to the flower',
  },
  failLineJellyInk: 'Out of ink (0%), so the line ended there. Jelly ink is short: skip the long slide and put a small pad under Mallang’s fall',
  win: 'Landed!',
  perfect: 'Perfect!',
  scoreLine: (stars, starPts, ink, total) => `Landed! ${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)} stars ${starPts} + ink ${ink} = ${total} pts`,
  hintCap: (cap) => ` · hint: stars capped at ${cap}`,
  hintBubble: 'Hint path · stars capped at 2',
  startBubble: 'Draw a slide for Mallang to drop onto',
  jellyBubble: 'Jelly ink! Draw a short pad to bounce',
  startStatus: 'Mallang drops straight down. Start just under or behind it and lead the line to the flower',
  stageBubble: {
    'g-slide': 'Draw a slide for Mallang to drop onto',
    'c-meadow': 'Poison flowers end the try',
    'g-wall': 'Hop Mallang over the post',
    's-wall-b': 'Hop Mallang over the post',
    's-bounce': 'Teal pads bounce Mallang',
    'j-hollow': 'Jelly ink! Draw a short pad to bounce',
    's-steps': 'Stone steps carry Mallang down',
    'b-isle': 'Bounce off the teal pad into the cave',
  },
  stageStatus: {
    'g-slide': 'Mallang drops straight down. Start just under or behind it and lead the line to the flower',
    'c-meadow': 'Steer around the purple poison flowers on the way to the flower',
    'g-wall': 'Mallang cannot climb the post. Lead your slide over the top of it',
    's-wall-b': 'Even a low post stops Mallang. Carry it over the top',
    's-bounce': 'Touching a teal pad bounces Mallang away. Think about where it lands',
    'j-hollow': 'Short on ink. Put a small pad over the hollow, under Mallang’s fall, to bounce it up onto the ledge',
    's-steps': 'Short on ink. Let the stone steps carry Mallang down, then bridge the wide gap to the flower',
    'b-isle': 'A short line puts Mallang on the rock. It slides off onto the teal pad and bounces into the cave',
  },
  hint1Bubble: 'Hint: start your line at the ring (✕ = where the try ended)',
  hint1BubbleShort: 'Hint: start at the ring',
  hintStartLabel: 'Start',
  landedBubble: (stars, total) => `${stars}/3 stars · ${total} pts`,
  running: 'Sliding…',
  banNear: 'You cannot draw inside the dotted circle',
  scrollNote: 'To scroll the page, swipe on the thin strips along the edges of the board',
  tooShort: 'That line is too short (40px or more)',
  kakaoNote: 'The page may move while you draw inside KakaoTalk. Tap ⋮ (or Share) at the bottom right, then ',
  kakaoBold: 'Open in another browser',
  inAppNote: 'The page may move while you draw inside an in-app browser. Open the menu (⋮ or Share), then ',
  kakaoTail: ' for smoother drawing.',
  stageGroup: 'Choose stage',
  stageLabel: (n) => `Stage ${n}`,
  ink: (p) => `Ink ${p}%`,
  soundOn: 'Turn sound on',
  soundOff: 'Turn sound off',
  retry: 'Redraw',
  retryForStars: 'Redraw for 3★',
  next: 'Next stage',
  allClear: 'All clear! 🎉',
  copy: (n) => `Copy play log (${n})`,
  copied: (n) => `Copied ${n} runs`,
  copyFail: 'Copy failed. Long-press the box below to copy',
  canvasLabel: 'Slime Slide game board. Draw a line with your finger to send Mallang to the flower',
}
