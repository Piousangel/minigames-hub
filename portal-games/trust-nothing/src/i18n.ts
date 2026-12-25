import type { ChallengeMode, GameProgress, Lang, MedalTier, RankGrade } from './types'

export interface StageMeta {
  /** Innocent, deadpan, 100% spoiler-free title */
  title: string
  /** Witty roast / subtle clue revealed ONLY after 1+ deaths on this stage */
  hint: string
}

export interface CopyBundle {
  gameTitle: string
  subtitle: string
  titleBadge: string
  playBtn: string
  titlePressHint: string
  stageLabel: string
  stageShort: string
  deathsLabel: string
  clearedLabel: string
  timeLabel: string
  rankLabel: string
  clearedStamp: string
  goldMedalLabel: string
  silverMedalLabel: string
  copyCardBtn: string
  downloadCardBtn: string
  copiedToast: string
  closeBtn: string
  playAgainBtn: string
  victoryTitle: string
  victorySub: string
  noDeathsYet: string
  touchControlsAria: string
  touchLeftAria: string
  touchRightAria: string
  touchJumpAria: string
  langAria: string
  muteAria: string
  stagesAria: string
  cardAria: string
  retryAria: string
  stageSelectTitle: string
  stageMapSub: string
  unlockAllBtn: string
  modeNormalBtn: string
  modeZeroTrustBtn: string
  modeZeroTrustLocked: string
  modeZeroTrustBadge: string
  bestRunLabel: string
  cardHeadline: string
  cardFooter: string
  cardStampWorst: string
  cardRankClean: string
  cardRankMild: string
  cardRankHigh: string
  cardRankChaos: string
  calloutInverted: string
  calloutTooBig: string
  calloutSkip: string
  calloutFakeClear: string
  calloutNotYet: string
  calloutFakeDoor: string
  calloutCrown: string
  calloutUnlock: string
  calloutAgain: string
  calloutShrink: string
  calloutSmash: string
  calloutFakeJump: string
  calloutRetryBanter: string
  exitSignText: string
  stages: Record<number, StageMeta>
  deathReasons: Record<string, string>
  deathRoasts: Record<string, string>
}

export const COPY: Record<Lang, CopyBundle> = {
  en: {
    gameTitle: 'TRUST NOTHING',
    subtitle: '20 innocent rooms. Zero promises kept.',
    titleBadge: '20-STAGE TROLL PLATFORMER',
    playBtn: 'PLAY',
    titlePressHint: 'TAP OR PRESS SPACE',
    stageLabel: 'STAGE',
    stageShort: 'ST',
    deathsLabel: 'Deaths',
    clearedLabel: 'Cleared',
    timeLabel: 'Time',
    rankLabel: 'Rank',
    clearedStamp: 'CLEAR',
    goldMedalLabel: 'CROWN',
    silverMedalLabel: 'SILVER',
    copyCardBtn: 'Copy Text',
    downloadCardBtn: 'Save 9:16 PNG',
    copiedToast: 'Copied to clipboard!',
    closeBtn: 'Close',
    playAgainBtn: 'Play Again',
    victoryTitle: 'CROWN CLAIMED!',
    victorySub: 'You survived all 20 betrayals.',
    noDeathsYet: 'None (Suspiciously Clean)',
    touchControlsAria: 'Touch Controls',
    touchLeftAria: 'Move Left',
    touchRightAria: 'Move Right',
    touchJumpAria: 'Jump',
    langAria: 'Switch Language',
    muteAria: 'Toggle Sound',
    stagesAria: 'Stage Map',
    cardAria: 'Death Card Poster',
    retryAria: 'Retry Stage',
    stageSelectTitle: 'STAGE MAP',
    stageMapSub: 'Chase Gold Crowns or unlock Zero-Trust Mode.',
    unlockAllBtn: 'Unlock All',
    modeNormalBtn: 'Normal Mode',
    modeZeroTrustBtn: 'Zero-Trust 1.2x',
    modeZeroTrustLocked: 'Clear 20/20 to Unlock',
    modeZeroTrustBadge: 'ZERO-TRUST',
    bestRunLabel: 'Best Run',
    cardHeadline: 'BETRAYAL SPEEDRUN RECEIPT',
    cardFooter: 'TRUST NOTHING · 20-STAGE TROLL PLATFORMER',
    cardStampWorst: 'MOST BETRAYED',
    cardRankClean: 'SUSPICIOUSLY CLEAN',
    cardRankMild: 'TRUST ISSUES UNLOCKED',
    cardRankHigh: 'CERTIFIED TRAP MAGNET',
    cardRankChaos: 'EMOTIONAL DAMAGE MAX',
    calloutInverted: 'CONTROLS INVERTED!',
    calloutTooBig: 'TOO BIG! RAM IT OR SHRINK!',
    calloutSkip: 'NICE TRY!',
    calloutFakeClear: 'STAGE CLEAR!',
    calloutNotYet: 'NOT YET!',
    calloutFakeDoor: 'NOPE!',
    calloutCrown: 'REAL CROWN!',
    calloutUnlock: 'DOOR UNLOCKED!',
    calloutAgain: 'AGAIN?!',
    calloutShrink: 'SHRUNK!',
    calloutSmash: 'DOOR SMASHED!',
    calloutFakeJump: 'MADE YOU FLINCH!',
    calloutRetryBanter: 'RETRY ACTUALLY WORKS!',
    exitSignText: 'EXIT →',
    stages: {
      1: { title: 'Easy Walk', hint: 'Wait… the floor drops twice.' },
      2: { title: 'Open Door', hint: 'Chase it down—and hop the return trap.' },
      3: { title: 'Low Ceiling', hint: 'Who told you to jump? Walk right through.' },
      4: { title: 'You Win!', hint: 'Dodge both banners, then climb them.' },
      5: { title: 'Free Gold', hint: 'Skip the shiny coin—greed flips your controls.' },
      6: { title: 'Stepping Stones', hint: 'Keep hopping—the last stone slides left.' },
      7: { title: 'Helpful Button', hint: 'Press it, dodge the 10T gift, then climb it.' },
      8: { title: 'Round Trip', hint: 'The trip back sprouts three spike traps.' },
      9: { title: 'Dead End?', hint: 'Ignore the sign. Walk into the left wall.' },
      10: { title: 'Red Light', hint: 'Freeze! The blade only rushes when you move.' },
      11: { title: 'Light Feet', hint: 'Every jump flips gravity upside down.' },
      12: { title: 'Leap of Faith', hint: 'Stones only appear while you are airborne.' },
      13: { title: 'Just Hold Right', hint: 'Outrun the floor AND jump the pop-up spikes!' },
      14: { title: 'Twin Room', hint: 'Walk left so your shadow steps on the switch.' },
      15: { title: 'High Exit', hint: 'Even the STAGE banner is a solid platform.' },
      16: { title: 'Smooth Floor', hint: 'Ice slides fast, tar stops dead—time the leap.' },
      17: { title: 'Power-Up!', hint: 'Jump over the mushroom—or smash/shrink if huge!' },
      18: { title: 'Trampoline', hint: 'Steer hard right right after the bounce.' },
      19: { title: 'Cozy Hallway', hint: 'Wall-jump up before you become a pancake.' },
      20: { title: 'The Grand Finale', hint: 'Pit → Banner → Runaway Door → Spike → Crown!' },
    },
    deathReasons: {
      pit: 'Trusted the floor',
      'spike-up': 'Stepped on sharp geometry',
      'spike-down': 'Headbutted ceiling spikes',
      'ceiling-drop': 'Flinched and jumped',
      'fake-banner': 'Crushed by "STAGE CLEAR!"',
      anvil: 'Pressed "SKIP STAGE"',
      saw: 'Refused to stand still',
      'fake-door': 'Hugged a fake door',
      crush: 'Sandwiched by cozy walls',
      chase: 'Caught by the floor chase',
    },
    deathRoasts: {
      pit: 'THE FLOOR LIED!',
      'spike-up': 'SHARP LESSON!',
      'spike-down': 'WATCH YOUR HEAD!',
      'ceiling-drop': 'DON’T JUMP!',
      'fake-banner': 'FAKE VICTORY!',
      anvil: 'NO FREE SKIPS!',
      saw: 'FREEZE NEXT TIME!',
      'fake-door': 'FAKE DOOR!',
      crush: 'PANCAKED!',
      chase: 'TOO SLOW!',
    },
  },
  ko: {
    gameTitle: 'TRUST NOTHING',
    subtitle: '20개의 순진한 방. 믿는 순간 배신당합니다.',
    titleBadge: '20스테이지 트롤 플랫포머',
    playBtn: '플레이',
    titlePressHint: '탭 또는 스페이스바로 시작',
    stageLabel: '스테이지',
    stageShort: 'ST',
    deathsLabel: '사망',
    clearedLabel: '클리어',
    timeLabel: '기록',
    rankLabel: '랭크',
    clearedStamp: '클리어',
    goldMedalLabel: '왕관',
    silverMedalLabel: '실버',
    copyCardBtn: '텍스트 복사',
    downloadCardBtn: '9:16 PNG 저장',
    copiedToast: '클립보드에 복사됨!',
    closeBtn: '닫기',
    playAgainBtn: '처음부터 다시',
    victoryTitle: '황금 왕관 획득!',
    victorySub: '20번의 배신을 모두 돌파했습니다.',
    noDeathsYet: '없음 (의심스러울 정도로 깔끔함)',
    touchControlsAria: '터치 조작 버튼',
    touchLeftAria: '왼쪽으로 이동',
    touchRightAria: '오른쪽으로 이동',
    touchJumpAria: '점프',
    langAria: '언어 전환',
    muteAria: '사운드 켜기/끄기',
    stagesAria: '스테이지 맵',
    cardAria: '사망 인증 포스터',
    retryAria: '스테이지 재시도',
    stageSelectTitle: '스테이지 맵',
    stageMapSub: '황금 왕관 메달에 도전하고 제로트러스트 모드를 여세요.',
    unlockAllBtn: '전체 해금',
    modeNormalBtn: '노멀 모드',
    modeZeroTrustBtn: '제로트러스트 1.2x',
    modeZeroTrustLocked: '20/20 클리어 시 해금',
    modeZeroTrustBadge: '제로트러스트',
    bestRunLabel: '최고 기록',
    cardHeadline: '스피드런 배신 영수증',
    cardFooter: 'TRUST NOTHING · 20스테이지 트롤 플랫포머',
    cardStampWorst: '가장 많이 당한 방',
    cardRankClean: '의심스러울 만큼 깔끔함',
    cardRankMild: '불신 지옥 입문자',
    cardRankHigh: '함정 자석 공식 인증',
    cardRankChaos: '멘탈 박살 마스터',
    calloutInverted: '좌우 조작 반전!',
    calloutTooBig: '문이 너무 작아! 부수거나 작아지세요!',
    calloutSkip: '어림없지!',
    calloutFakeClear: '스테이지 클리어!',
    calloutNotYet: '아직 멀었지!',
    calloutFakeDoor: '속았지!',
    calloutCrown: '진짜 황금 왕관!',
    calloutUnlock: '문이 열렸다!',
    calloutAgain: '다시 처음부터?!',
    calloutShrink: '작아졌다!',
    calloutSmash: '문짝 박살!',
    calloutFakeJump: '움찔했죠?!',
    calloutRetryBanter: '리스타트는 진짜입니다!',
    exitSignText: '출구 →',
    stages: {
      1: { title: '가벼운 산책', hint: '어라… 바닥이 두 번 꺼집니다.' },
      2: { title: '열려 있는 문', hint: '쫓아가세요—돌아가는 길 함정도 조심!' },
      3: { title: '낮은 천장', hint: '누가 점프하래요? 가짜 가시는 그냥 밟으세요.' },
      4: { title: '클리어 축하!', hint: '축하 배너 두 개를 피한 뒤 밟고 넘어가세요.' },
      5: { title: '공짜 코인', hint: '반짝이는 코인은 건너뛰세요—좌우가 뒤집힙니다.' },
      6: { title: '징검다리', hint: '멈추지 마세요—마지막 돌은 왼쪽으로 튑니다.' },
      7: { title: '친절한 버튼', hint: '버튼을 누르고 10톤 선물을 밟고 벽을 넘으세요.' },
      8: { title: '왕복 산책', hint: '돌아오는 길에 가시 3개가 솟아오릅니다.' },
      9: { title: '막다른 길?', hint: '표지판에 속지 마세요. 왼쪽 벽으로 나가세요.' },
      10: { title: '무궁화 꽃', hint: '움직일 때만 톱날이 덤벼듭니다. 멈추세요!' },
      11: { title: '가벼운 발걸음', hint: '점프할 때마다 중력이 뒤집힙니다.' },
      12: { title: '믿음의 도약', hint: '공중에 떠 있을 때만 투명 발판이 보입니다.' },
      13: { title: '오른쪽만 누르세요', hint: '무너지는 바닥 위에서 솟아나는 가시를 점프!' },
      14: { title: '쌍둥이의 방', hint: '왼쪽으로 걸어가 그림자가 스위치를 밟게 하세요.' },
      15: { title: '높은 출구', hint: '상단 STAGE 배너도 밟을 수 있는 발판입니다.' },
      16: { title: '매끈한 바닥', hint: '얼음은 미끄럽고 타르는 끈적합니다. 타이밍!' },
      17: { title: '파워업 버섯!', hint: '버섯을 뛰어넘거나, 커졌다면 문을 3번 박으세요!' },
      18: { title: '트램펄린', hint: '튕기자마자 공중에서 오른쪽으로 꺾으세요.' },
      19: { title: '아늑한 복도', hint: '납작해지기 전에 벽 점프로 천장 문까지!' },
      20: { title: '대망의 피날레', hint: '함정 → 가짜 클리어 → 도망 문 → 가시 → 왕관!' },
    },
    deathReasons: {
      pit: '바닥을 믿어버림',
      'spike-up': '뾰족한 가시에 찔림',
      'spike-down': '천장 가시에 박음',
      'ceiling-drop': '움찔해서 점프해버림',
      'fake-banner': '"STAGE CLEAR!"에 깔림',
      anvil: '"SKIP STAGE"를 눌러버림',
      saw: '가만히 있지를 못함',
      'fake-door': '가짜 문에 안겨버림',
      crush: '아늑한 벽에 납작해짐',
      chase: '무너지는 바닥에 따라잡힘',
    },
    deathRoasts: {
      pit: '바닥을 믿었네!',
      'spike-up': '따끔하죠?',
      'spike-down': '머리 조심!',
      'ceiling-drop': '점프 금지!',
      'fake-banner': '가짜 클리어!',
      anvil: '공짜 스킵은 없다!',
      saw: '멈췄어야지!',
      'fake-door': '가짜 문이지롱!',
      crush: '납작해졌네!',
      chase: '너무 느려!',
    },
  },
}

export function formatDurationMs(ms: number): string {
  const safe = Math.max(0, Math.floor(ms))
  const mins = Math.floor(safe / 60000)
  const secs = Math.floor((safe % 60000) / 1000)
  const centis = Math.floor((safe % 1000) / 10)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`
}

export function formatSecondsShort(ms: number): string {
  return `${(Math.max(0, ms) / 1000).toFixed(2)}s`
}

export function medalScore(tier: MedalTier): number {
  if (tier === 'gold') return 3
  if (tier === 'silver') return 2
  if (tier === 'bronze') return 1
  return 0
}

export function computeRankGrade(progress: GameProgress, elapsedRunMs: number): RankGrade {
  const cleared = progress.clearedStages.length
  const deaths = progress.totalDeaths
  const goldCount = Object.values(progress.medalByStage).filter((m) => m === 'gold').length
  if (cleared >= 20 && (deaths <= 5 || goldCount >= 14 || (elapsedRunMs > 0 && elapsedRunMs <= 110000 && deaths <= 12))) {
    return 'S'
  }
  if (cleared >= 15 || (cleared >= 10 && deaths <= 12)) {
    return 'A'
  }
  if (cleared >= 6) {
    return 'B'
  }
  return 'C'
}

export function formatDeathLog(
  lang: Lang,
  stageId: number,
  reasonKey: string,
  totalDeaths: number,
): string {
  const c = COPY[lang]
  const reason = c.deathReasons[reasonKey] ?? reasonKey
  const stageWord = lang === 'ko' ? c.stageLabel : 'Stage'
  return `${stageWord} ${stageId} · ${reason} · ${c.deathsLabel}: ${totalDeaths}`
}

export function getWorstTrap(
  deathsByStage: Record<number, number>,
): { stageId: number; count: number } | null {
  let worst: { stageId: number; count: number } | null = null
  for (const [k, v] of Object.entries(deathsByStage)) {
    const id = Number(k)
    if (v > 0 && (!worst || v > worst.count)) {
      worst = { stageId: id, count: v }
    }
  }
  return worst
}

export function formatViralCardText(
  lang: Lang,
  clearedCount: number,
  totalStages: number,
  totalDeaths: number,
  deathsByStage: Record<number, number>,
  elapsedRunMs = 0,
  rank: RankGrade = 'C',
  mode: ChallengeMode = 'normal',
): string {
  const c = COPY[lang]
  const worst = getWorstTrap(deathsByStage)
  const stageWord = lang === 'ko' ? c.stageLabel : 'Stage'
  const worstText = worst
    ? `${stageWord} ${worst.stageId} (${c.stages[worst.stageId]?.title ?? ''})`
    : c.noDeathsYet
  const timeText = formatDurationMs(elapsedRunMs)
  const modeTag = mode === 'zero-trust' ? ` [${c.modeZeroTrustBadge}]` : ''
  if (lang === 'ko') {
    return `💀 Trust Nothing${modeTag} — 랭크 ${rank} · ${clearedCount}/${totalStages} 클리어 · 기록 ${timeText} · 사망 ${totalDeaths}회 · 최악의 방: ${worstText}`
  }
  return `💀 Trust Nothing${modeTag} — Rank ${rank} · ${clearedCount}/${totalStages} Cleared · Time ${timeText} · ${totalDeaths} Deaths · Worst Room: ${worstText}`
}
