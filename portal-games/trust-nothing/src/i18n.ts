import type { Lang } from './types'

export interface StageMeta {
  title: string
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
  clearedStamp: string
  restartBtn: string
  restartBtnMobile: string
  muteBtn: string
  unmuteBtn: string
  stagesBtn: string
  cardBtn: string
  copyCardBtn: string
  downloadCardBtn: string
  copiedToast: string
  closeBtn: string
  playAgainBtn: string
  victoryTitle: string
  victorySub: string
  worstTrapLabel: string
  noDeathsYet: string
  controlsHint: string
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
  calloutFakeDoor: string
  calloutCrown: string
  calloutUnlock: string
  stages: Record<number, StageMeta>
  deathReasons: Record<string, string>
  deathRoasts: Record<string, string>
}

export const COPY: Record<Lang, CopyBundle> = {
  en: {
    gameTitle: 'TRUST NOTHING',
    subtitle: '20 stages. 1 second to betray you.',
    titleBadge: '20 BETRAYAL STAGES',
    playBtn: 'PLAY',
    titlePressHint: 'TAP OR PRESS SPACE',
    stageLabel: 'STAGE',
    stageShort: 'ST',
    deathsLabel: 'Deaths',
    clearedLabel: 'Cleared',
    clearedStamp: 'CLEAR',
    restartBtn: 'Retry (R)',
    restartBtnMobile: 'Retry',
    muteBtn: 'SFX On',
    unmuteBtn: 'Muted',
    stagesBtn: 'Stages',
    cardBtn: 'Death Card',
    copyCardBtn: 'Copy Text',
    downloadCardBtn: 'Save 9:16 PNG',
    copiedToast: 'Copied to clipboard!',
    closeBtn: 'Close',
    playAgainBtn: 'Play Again',
    victoryTitle: 'CROWN CLAIMED!',
    victorySub: 'You survived all 20 betrayals.',
    worstTrapLabel: 'Worst Trap',
    noDeathsYet: 'None (Suspiciously Clean)',
    controlsHint: 'A/D or Arrows to Move · Space/W/Up to Jump · R to Retry',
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
    stageMapSub: 'Pick any unlocked chamber to dive right back in.',
    unlockAllBtn: 'Unlock All',
    cardHeadline: 'BETRAYAL RECEIPT',
    cardFooter: 'TRUST NOTHING · 20-STAGE TROLL PLATFORMER',
    cardStampWorst: 'WORST BETRAYAL',
    cardRankClean: 'SUSPICIOUSLY CLEAN',
    cardRankMild: 'TRUST ISSUES UNLOCKED',
    cardRankHigh: 'CERTIFIED TRAP MAGNET',
    cardRankChaos: 'EMOTIONAL DAMAGE MAX',
    calloutInverted: 'CONTROLS INVERTED!',
    calloutTooBig: 'TOO BIG FOR DOOR!',
    calloutSkip: 'NICE TRY!',
    calloutFakeClear: 'STAGE CLEAR!',
    calloutFakeDoor: 'NOPE!',
    calloutCrown: 'REAL CROWN!',
    calloutUnlock: 'DOOR UNLOCKED!',
    stages: {
      1: { title: 'The Floor Lies', hint: 'Walk to the door. Simple.' },
      2: { title: 'Runaway Door', hint: 'Almost there...' },
      3: { title: 'Ceiling Betrayal', hint: 'Keep your feet on the ground.' },
      4: { title: 'Fake Victory', hint: 'Celebrate carefully.' },
      5: { title: 'Greedy Coin', hint: 'Shiny things have strings attached.' },
      6: { title: 'Vanishing Steps', hint: 'Don’t linger on the stones.' },
      7: { title: 'The Skip Button', hint: 'Press to skip? Sure.' },
      8: { title: 'Delayed Spikes', hint: 'Going back is harder.' },
      9: { title: 'Backwards Exit', hint: 'Forward is overrated.' },
      10: { title: 'Stop-To-Live', hint: 'Freeze when it rushes.' },
      11: { title: 'Gravity Flip', hint: 'Jump flips the world.' },
      12: { title: 'Invisible Bridge', hint: 'Jump to see the path.' },
      13: { title: 'Moving Goalpost', hint: 'So close, yet so far.' },
      14: { title: 'Mirror Shadow', hint: 'Your shadow holds the key.' },
      15: { title: 'UI Platform', hint: 'Read the HUD closely.' },
      16: { title: 'Slick & Stick', hint: 'Ice meets glue.' },
      17: { title: 'Too Big For Door', hint: 'Not every power-up helps.' },
      18: { title: 'Bounce Trap', hint: 'Steer after the boing.' },
      19: { title: 'Closing Walls', hint: 'Wall-jump before the squish.' },
      20: { title: 'The Final Troll', hint: 'Claim the golden crown.' },
    },
    deathReasons: {
      pit: 'Trusted the floor',
      'spike-up': 'Stepped on sharp geometry',
      'spike-down': 'Headbutted ceiling spikes',
      'ceiling-drop': 'Jumped into ceiling betrayal',
      'fake-banner': 'Crushed by "STAGE CLEAR!"',
      anvil: 'Pressed "SKIP STAGE"',
      saw: 'Refused to stand still',
      'fake-door': 'Hugged a fake door',
      crush: 'Sandwiched by closing walls',
      chase: 'Outrun by collapsing floor',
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
    subtitle: '20개의 스테이지. 1초 만에 배신합니다.',
    titleBadge: '20개 배신 스테이지',
    playBtn: '플레이',
    titlePressHint: '탭 또는 스페이스바로 시작',
    stageLabel: '스테이지',
    stageShort: 'ST',
    deathsLabel: '사망',
    clearedLabel: '클리어',
    clearedStamp: '클리어',
    restartBtn: '재시도 (R)',
    restartBtnMobile: '재시도',
    muteBtn: '효과음 켬',
    unmuteBtn: '음소거',
    stagesBtn: '스테이지',
    cardBtn: '사망 인증',
    copyCardBtn: '텍스트 복사',
    downloadCardBtn: '9:16 PNG 저장',
    copiedToast: '클립보드에 복사됨!',
    closeBtn: '닫기',
    playAgainBtn: '처음부터 다시',
    victoryTitle: '황금 왕관 획득!',
    victorySub: '20번의 배신을 모두 돌파했습니다.',
    worstTrapLabel: '최악의 함정',
    noDeathsYet: '없음 (의심스러울 정도로 깔끔함)',
    controlsHint: 'A/D·방향키 이동 · Space/W/↑ 점프 · R 즉시 재시도',
    touchControlsAria: '터치 조작 버튼',
    touchLeftAria: '왼쪽으로 이동',
    touchRightAria: '오른쪽으로 이동',
    touchJumpAria: '점프',
    langAria: '언어 전환',
    muteAria: '효과음 켜기/끄기',
    stagesAria: '스테이지 맵',
    cardAria: '사망 인증 포스터',
    retryAria: '스테이지 재시도',
    stageSelectTitle: '스테이지 맵',
    stageMapSub: '해금된 스테이지를 선택해 즉시 도전하세요.',
    unlockAllBtn: '전체 해금',
    cardHeadline: '배신 생존 영수증',
    cardFooter: 'TRUST NOTHING · 15초 배신 트롤 플랫포머',
    cardStampWorst: '최악의 배신',
    cardRankClean: '의심스러울 만큼 깔끔함',
    cardRankMild: '불신 지옥 입문자',
    cardRankHigh: '함정 자석 공식 인증',
    cardRankChaos: '멘탈 박살 마스터',
    calloutInverted: '좌우 조작 반전!',
    calloutTooBig: '문이 너무 작아!',
    calloutSkip: '어림없지!',
    calloutFakeClear: '스테이지 클리어!',
    calloutFakeDoor: '속았지!',
    calloutCrown: '진짜 황금 왕관!',
    calloutUnlock: '문이 열렸다!',
    stages: {
      1: { title: '거짓말하는 바닥', hint: '문까지 걸어가세요. 쉽죠?' },
      2: { title: '도망치는 문', hint: '다 왔는데...' },
      3: { title: '천장의 배신', hint: '발을 땅에 붙이고 가세요.' },
      4: { title: '가짜 클리어', hint: '축하 배너를 조심하세요.' },
      5: { title: '탐욕의 코인', hint: '반짝이는 건 대가가 따릅니다.' },
      6: { title: '사라지는 발판', hint: '발판 위에서 꾸물대지 마세요.' },
      7: { title: '스킵 버튼', hint: '누르면 스킵될까요?' },
      8: { title: '지연 가시', hint: '돌아오는 길이 진짜입니다.' },
      9: { title: '뒤로 가는 출구', hint: '앞만 보고 가지 마세요.' },
      10: { title: '멈춰야 산다', hint: '움직이면 톱날이 가속합니다.' },
      11: { title: '중력 반전', hint: '점프할 때마다 세상이 뒤집힙니다.' },
      12: { title: '투명 다리', hint: '공중에 떠야 길이 보입니다.' },
      13: { title: '움직이는 골대', hint: '다 온 줄 알았죠?' },
      14: { title: '거울 그림자', hint: '그림자로 스위치를 밟으세요.' },
      15: { title: 'UI 발판', hint: '상단 HUD를 잘 보세요.' },
      16: { title: '얼음과 접착제', hint: '미끄러지다 딱 멈춥니다.' },
      17: { title: '너무 커진 몸', hint: '버섯이 꼭 좋은 건 아닙니다.' },
      18: { title: '스프링 함정', hint: '튕긴 뒤 공중에서 피하세요.' },
      19: { title: '좁혀오는 벽', hint: '벽 점프로 천장 문까지!' },
      20: { title: '최후의 배신', hint: '3단 콤보를 뚫고 왕관을 잡으세요.' },
    },
    deathReasons: {
      pit: '바닥을 믿어버림',
      'spike-up': '뾰족한 가시에 찔림',
      'spike-down': '천장 가시에 박음',
      'ceiling-drop': '점프했다가 천장에 배신당함',
      'fake-banner': '"STAGE CLEAR!"에 깔림',
      anvil: '"SKIP STAGE"를 눌러버림',
      saw: '가만히 있지를 못함',
      'fake-door': '가짜 문에 안겨버림',
      crush: '좁혀오는 벽에 납작해짐',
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
): string {
  const c = COPY[lang]
  const worst = getWorstTrap(deathsByStage)
  const stageWord = lang === 'ko' ? c.stageLabel : 'Stage'
  const worstText = worst
    ? `${stageWord} ${worst.stageId} (${c.stages[worst.stageId]?.title ?? ''})`
    : c.noDeathsYet
  if (lang === 'ko') {
    return `💀 Trust Nothing — ${clearedCount}/${totalStages} 클리어 · 사망 ${totalDeaths}회 · 최악의 함정: ${worstText}`
  }
  return `💀 Trust Nothing — ${clearedCount}/${totalStages} Cleared · ${totalDeaths} Deaths · Worst Trap: ${worstText}`
}
