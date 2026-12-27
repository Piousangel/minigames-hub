import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'

/**
 * GameIcon — 사이트 전 게임(87종, 2026-08-05 기준)을 위한 커스텀 네온 라인 아이콘 세트.
 * 새 게임을 추가하면 여기도 같이 채울 것 — 안 채우면 __default(조이스틱)로 폴백된다.
 *
 * 패밀리 규칙(응집성):
 *  - viewBox="0 0 24 24", fill="none", stroke="currentColor"
 *  - stroke-width 1.75, linecap/linejoin round
 *  - 색은 오직 currentColor → 부모(카드)의 게임별 네온 accent + glow 상속
 *  - 일부 도형에만 저투명 currentColor fill로 은은한 깊이(라인 아이콘 성격 유지)
 *  - 2px 그리드 정렬 / 동일 광학 두께 / 동일 코너 라운딩
 *
 * 장식용이므로 aria-hidden + focusable=false. 카드에 이미 텍스트 라벨이 있다.
 */

// 저투명 fill 프리셋 — 도형에 은은한 깊이를 주되 라인 아이콘 성격 유지
const soft = { fill: 'currentColor', fillOpacity: 0.12 } as const
const softer = { fill: 'currentColor', fillOpacity: 0.18 } as const
const solid = { fill: 'currentColor' } as const

const glyphs: Record<string, ReactNode> = {
  // 2048 — 병합되어 쌓이는 숫자 타일 두 장
  '2048': (
    <>
      <rect x="3.5" y="3.5" width="11" height="11" rx="2" />
      <rect x="9.5" y="9.5" width="11" height="11" rx="2" {...soft} />
    </>
  ),

  // 2048-animals — 발바닥(패드 + 발가락 4개)
  '2048-animals': (
    <>
      <ellipse cx="12" cy="15.5" rx="4.6" ry="3.9" {...soft} />
      <circle cx="6.5" cy="10.5" r="1.6" {...soft} />
      <circle cx="10" cy="7.4" r="1.7" {...soft} />
      <circle cx="14" cy="7.4" r="1.7" {...soft} />
      <circle cx="17.5" cy="10.5" r="1.6" {...soft} />
    </>
  ),

  // snake — 안으로 감기는 뱀 코일 + 머리/혀
  snake: (
    <>
      <path d="M6.5 8.5h8.5v7.5h-6.5v-4.5h3.5" />
      <path d="M6.5 8.5l-2-1.3M6.5 8.5l-2 1.3" />
      <circle cx="9" cy="8.5" r="0.55" {...solid} />
    </>
  ),

  // minesweeper — 스파이크 달린 지뢰 + 스파크
  minesweeper: (
    <>
      <circle cx="11" cy="13" r="5.5" {...soft} />
      <path d="M11 7.5V5M11 18.5V21M5.5 13H3M16.5 13H19M7.1 9.1L5.5 7.5M14.9 9.1l1.6-1.6M7.1 16.9L5.5 18.5M14.9 16.9l1.6 1.6" />
      <path d="M18.6 3.5v3M17.1 5h3" />
    </>
  ),

  // memory-game — 뒤집히는 카드 두 장(한 장에 심볼)
  'memory-game': (
    <>
      <rect x="3.5" y="4.5" width="9" height="13" rx="1.5" {...soft} />
      <path d="M8 8.5v6M5 11.5h6" />
      <rect x="11.5" y="6.5" width="9" height="13" rx="1.5" />
    </>
  ),

  // typing-test — 키보드 바디 + 키 + 스페이스바
  'typing-test': (
    <>
      <rect x="2.5" y="7.5" width="19" height="10" rx="2" {...soft} />
      <path d="M5.5 11h1.5M9.5 11h1.5M13 11h1.5M16.5 11h1.5" />
      <path d="M8 14.5h8" />
    </>
  ),

  // tetris — T 테트로미노 블록 클러스터(셀 심)
  tetris: (
    <>
      <path d="M4 6.5h15v5h-5v5h-5v-5H4z" {...soft} />
      <path d="M9 6.5v5M14 6.5v5" />
    </>
  ),

  // sliding-puzzle — 한 칸 빈 3x3 그리드 + 화살표
  'sliding-puzzle': (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18M15 3v12M3 9h18M3 15h12" />
      <path d="M11 18h4.5M14 16.5l1.7 1.5-1.7 1.5" />
    </>
  ),

  // breakout — 벽돌 + 공 + 패들
  breakout: (
    <>
      <rect x="3.5" y="3.5" width="17" height="5.5" rx="1" {...soft} />
      <path d="M3.5 6.25h17M9 3.5v2.75M15 3.5v2.75M6 6.25V9M12 6.25V9M18 6.25V9" />
      <circle cx="16" cy="14.5" r="1.3" {...solid} />
      <rect x="7" y="18.7" width="10" height="1.8" rx="0.9" {...soft} />
    </>
  ),

  // word-guess — 글자 타일 3칸(가운데 "A")
  'word-guess': (
    <>
      <rect x="2.5" y="8.5" width="6" height="7" rx="1" />
      <rect x="9" y="8.5" width="6" height="7" rx="1" {...soft} />
      <rect x="15.5" y="8.5" width="6" height="7" rx="1" />
      <path d="M10.4 14L12 9.8 13.6 14M10.9 12.6h2.2" />
    </>
  ),

  // tic-tac-toe — # 격자 + X + O
  'tic-tac-toe': (
    <>
      <path d="M9 4v16M15 4v16M4 9h16M4 15h16" />
      <path d="M5 5l3 3M8 5l-3 3" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),

  // reaction-time — 번개
  'reaction-time': (
    <>
      <path d="M13 2L6 12.5h5L10 22l8-11h-5z" {...soft} />
    </>
  ),

  // connect-four — 보드 + 가운데 열이 채워진 원반
  'connect-four': (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <circle cx="8" cy="7.5" r="1.7" />
      <circle cx="12" cy="7.5" r="1.7" {...softer} />
      <circle cx="16" cy="7.5" r="1.7" />
      <circle cx="8" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" {...softer} />
      <circle cx="16" cy="12" r="1.7" />
      <circle cx="8" cy="16.5" r="1.7" />
      <circle cx="12" cy="16.5" r="1.7" {...softer} />
      <circle cx="16" cy="16.5" r="1.7" />
    </>
  ),

  // hangman — 교수대 + 매달린 형상
  hangman: (
    <>
      <path d="M3 21h8M6 21V4M6 4h9.5M15.5 4v3" />
      <circle cx="15.5" cy="9.2" r="2.2" />
      <path d="M15.5 11.4v4.1" />
    </>
  ),

  // simon — 4분할 원 + 중앙 허브
  simon: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v17M3.5 12h17" />
      <circle cx="12" cy="12" r="2.3" {...soft} />
    </>
  ),

  // whack-a-mole — 망치(약간 기울인 다이내믹)
  'whack-a-mole': (
    <g transform="rotate(20 12 12)">
      <rect x="5" y="4" width="14" height="5" rx="1.8" {...soft} />
      <rect x="10.6" y="9" width="2.8" height="11" rx="1.4" {...soft} />
    </g>
  ),

  // aim-trainer — 크로스헤어/타깃
  'aim-trainer': (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
      <circle cx="12" cy="12" r="0.9" {...solid} />
    </>
  ),

  // sudoku — 3x3 박스 + 숫자 + 주어진 값(dot)
  sudoku: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
      <path d="M11.3 11l1-0.8V14" />
      <circle cx="6" cy="6" r="0.95" {...solid} />
      <circle cx="18" cy="18" r="0.95" {...solid} />
    </>
  ),

  // rock-paper-scissors — 주먹(너클 + 손가락 심 + 엄지)
  'rock-paper-scissors': (
    <>
      <path
        d="M6 13a1.5 1.5 0 0 1 3 0a1.5 1.5 0 0 1 3 0a1.5 1.5 0 0 1 3 0a1.5 1.5 0 0 1 3 0v3a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2z"
        {...soft}
      />
      <path d="M9 13.5v1.8M12 13.5v1.8M15 13.5v1.8" />
      <path d="M6 15.5c-1.8-0.2-2.1-1.6-1.2-2.6" />
    </>
  ),

  // pong — 양쪽 패들 + 공 + 센터 네트
  pong: (
    <>
      <rect x="3.7" y="8" width="1.8" height="8" rx="0.9" {...soft} />
      <rect x="18.5" y="8" width="1.8" height="8" rx="0.9" {...soft} />
      <circle cx="12" cy="12" r="1.4" {...solid} />
      <path d="M12 5v3M12 11v2M12 16v3" />
    </>
  ),

  // lights-out — 켜진 전구
  'lights-out': (
    <>
      <path d="M8.5 15a6 6 0 1 1 7 0v1h-7z" {...soft} />
      <path d="M9.5 16h5M10 18.5h4M11 20.5h2" />
      <path d="M10.6 11L12 12.5 13.4 11" />
      <path d="M4 7l1.7 0.9M20 7l-1.7 0.9" />
    </>
  ),

  // mastermind — 4개 코드 페그 행 + 피드백 페그
  mastermind: (
    <>
      <circle cx="5.5" cy="9" r="2.4" {...softer} />
      <circle cx="10.5" cy="9" r="2.4" />
      <circle cx="15.5" cy="9" r="2.4" {...softer} />
      <circle cx="20.5" cy="9" r="2.4" />
      <circle cx="8" cy="17" r="0.9" {...solid} />
      <circle cx="11" cy="17" r="0.9" />
      <circle cx="8" cy="20" r="0.9" />
      <circle cx="11" cy="20" r="0.9" {...solid} />
    </>
  ),

  // bubble-shooter — 상단 버블 클러스터 + 조준선 위 발사 버블
  'bubble-shooter': (
    <>
      <circle cx="8" cy="6.5" r="2.4" {...soft} />
      <circle cx="13" cy="6.5" r="2.4" {...soft} />
      <circle cx="10.5" cy="10.8" r="2.4" {...soft} />
      <path d="M12 20v-4.2" />
      <circle cx="12" cy="20" r="1.4" {...solid} />
    </>
  ),

  // nonogram — 3x3 픽셀 그리드 + 대각선으로 채워진 칸(피크로스)
  nonogram: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M9.33 4v16M14.67 4v16M4 9.33h16M4 14.67h16" />
      <rect x="4" y="4" width="5.33" height="5.33" {...softer} />
      <rect x="9.33" y="9.33" width="5.33" height="5.33" {...softer} />
      <rect x="14.67" y="14.67" width="5.33" height="5.33" {...softer} />
    </>
  ),

  // sokoban — X 표시된 상자 + 목표 마커
  sokoban: (
    <>
      <circle cx="6" cy="6" r="2.2" />
      <circle cx="6" cy="6" r="0.7" {...solid} />
      <rect x="8.5" y="8.5" width="10" height="10" rx="1" {...soft} />
      <path d="M8.5 8.5l10 10M18.5 8.5l-10 10" />
    </>
  ),

  // dots-and-boxes — 점 격자 + 완성된 박스 한 칸 + 연결선
  'dots-and-boxes': (
    <>
      <rect x="5" y="5" width="7" height="7" {...soft} />
      <path d="M5 5h7M5 12h7M5 5v7M12 5v7M12 19h7" />
      <circle cx="5" cy="5" r="1" {...solid} />
      <circle cx="12" cy="5" r="1" {...solid} />
      <circle cx="19" cy="5" r="1" {...solid} />
      <circle cx="5" cy="12" r="1" {...solid} />
      <circle cx="12" cy="12" r="1" {...solid} />
      <circle cx="19" cy="12" r="1" {...solid} />
      <circle cx="5" cy="19" r="1" {...solid} />
      <circle cx="12" cy="19" r="1" {...solid} />
      <circle cx="19" cy="19" r="1" {...solid} />
    </>
  ),

  // flappy — 새(몸통 + 눈 + 부리 + 날개) + 오른쪽 파이프 간극
  flappy: (
    <>
      <rect x="18.5" y="3" width="3.2" height="6" rx="0.6" {...soft} />
      <rect x="18.5" y="15" width="3.2" height="6" rx="0.6" {...soft} />
      <circle cx="10" cy="12" r="4" {...soft} />
      <circle cx="11.3" cy="10.8" r="0.6" {...solid} />
      <path d="M13.8 11.2L16.4 12l-2.6 0.8z" {...soft} />
      <path d="M7 12.5c1.3 1.6 3 1.6 4.3 0.2" />
    </>
  ),

  // checkers — 킹(2단으로 쌓인 원반 스택)
  checkers: (
    <>
      <ellipse cx="12" cy="10" rx="6.5" ry="2.7" {...softer} />
      <path d="M5.5 10v3a6.5 2.7 0 0 0 13 0v-3" />
      <path d="M5.5 13v3a6.5 2.7 0 0 0 13 0v-3" />
    </>
  ),

  // maze — 사각 나선 미로 경로(하단 출구)
  maze: (
    <>
      <path d="M4 20V4h16v16H8V8h8v8" {...soft} />
    </>
  ),

  // number-memory — 카드 위 숫자 + 왼쪽 모션 라인(깜빡이는 숫자)
  'number-memory': (
    <>
      <path d="M2.5 8.5h2.4M2 12h3M2.5 15.5h2.4" />
      <rect x="7" y="5" width="11" height="14" rx="1.5" {...soft} />
      <path d="M10 9.6l1-0.8V15" />
      <path d="M12.6 9.9c1.2-0.9 2.7 0.1 1.8 1.4L12.4 15h2.6" />
    </>
  ),

  // word-search — 글자 격자 + 대각선 하이라이트(찾은 단어)
  'word-search': (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2" />
      <rect
        x="3"
        y="10"
        width="18"
        height="4"
        rx="2"
        transform="rotate(-45 12 12)"
        {...softer}
      />
      <circle cx="7" cy="7" r="0.85" {...solid} />
      <circle cx="12" cy="7" r="0.85" {...solid} />
      <circle cx="17" cy="7" r="0.85" {...solid} />
      <circle cx="7" cy="12" r="0.85" {...solid} />
      <circle cx="12" cy="12" r="0.85" {...solid} />
      <circle cx="17" cy="12" r="0.85" {...solid} />
      <circle cx="7" cy="17" r="0.85" {...solid} />
      <circle cx="12" cy="17" r="0.85" {...solid} />
      <circle cx="17" cy="17" r="0.85" {...solid} />
    </>
  ),

  // reversi — 오델로 원반(위/아래로 갈린 뒤집히는 디스크)
  reversi: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M4 12a8 8 0 0 1 16 0z" {...softer} />
    </>
  ),

  // gem-match — 커팅된 보석/다이아몬드(크라운 + 파빌리온 패싯)
  'gem-match': (
    <>
      <path d="M6 3h12l3 6-9 12L3 9z" {...soft} />
      <path d="M3 9h18M9 3l3 6 3-6M9 9l3 12 3-12" />
    </>
  ),

  // space-shooter — 삼각 우주선 + 위로 발사되는 볼트
  'space-shooter': (
    <>
      <path d="M13 1.5l-3 5.5h2.4L10.8 9.5l3.2-5.5h-2.4z" {...soft} />
      <path d="M12 10.5l5.5 11-5.5-3-5.5 3z" {...soft} />
    </>
  ),

  // tower-stack — 어긋나게 쌓인 블록 3단 타워
  'tower-stack': (
    <>
      <rect x="5.5" y="5" width="11" height="4.2" rx="1" {...soft} />
      <rect x="4" y="10" width="14" height="4.2" rx="1" />
      <rect x="6" y="15" width="13" height="4.2" rx="1" {...soft} />
    </>
  ),

  // prospector — 곡괭이(곡선 양날 머리 + 자루)가 금괴 너깃을 내리찍음(푸시-유어-럭 채굴)
  prospector: (
    <>
      <path d="M4.5 7.5Q12 3 19.5 7.5" />
      <path d="M12 4v10" />
      <path d="M12 14.3l3.6 2.1-1.3 3.6H9.7L8.4 16.4z" {...soft} />
    </>
  ),

  // zero-hour — 모래시계(카운트다운): 상하 프레임판 + 양쪽 유리 + 떨어지는 모래알
  'zero-hour': (
    <>
      <path d="M5.5 3.5h13M5.5 20.5h13" />
      <path d="M7.5 4h9l-4.5 8z" {...soft} />
      <path d="M12 12l4.5 8h-9z" {...soft} />
      <circle cx="12" cy="15.4" r="0.7" {...solid} />
    </>
  ),

  // overload — 과부하된 중앙 셀이 상하좌우 이웃으로 연쇄 폭발(체인 리액션)
  overload: (
    <>
      <rect x="9" y="9" width="6" height="6" rx="1.5" {...soft} />
      <circle cx="12" cy="12" r="0.9" {...solid} />
      <path d="M12 8.5V3.5M10.4 5.1L12 3.5l1.6 1.6" />
      <path d="M12 15.5v5M10.4 18.9L12 20.5l1.6-1.6" />
      <path d="M8.5 12H3.5M5.1 10.4L3.5 12l1.6 1.6" />
      <path d="M15.5 12h5M18.9 10.4L20.5 12l-1.6 1.6" />
    </>
  ),

  // ricochet — 그리드를 가로지르는 지그재그 궤적 + 튕기는 볼트(끝단 도트 헤드)
  ricochet: (
    <>
      <path d="M3.5 19l4.5-9 4 6 4.5-9" />
      <circle cx="16.5" cy="7" r="1.4" {...solid} />
    </>
  ),

  // stackpot — 목표선까지 쌓아올린 막대 + 위에서 떨어지는 칩(팟에 칩 넣기)
  stackpot: (
    <>
      <circle cx="12" cy="3.7" r="1.5" {...solid} />
      <path d="M3.5 7h17" />
      <rect x="5" y="11" width="3.4" height="8.5" rx="0.9" {...soft} />
      <rect x="10.3" y="7.5" width="3.4" height="12" rx="0.9" />
      <rect x="15.6" y="11" width="3.4" height="8.5" rx="0.9" {...soft} />
    </>
  ),

  // flywheel — 스포크 달린 회전 바퀴 + 림 마커 도트 + 상단 스트라이크존 틱(박자 탭)
  flywheel: (
    <>
      <circle cx="12" cy="13" r="7" />
      <circle cx="12" cy="13" r="1.9" {...soft} />
      <path d="M13.35 11.65l2.8-2.8M10.65 11.65l-2.8-2.8M10.65 14.35l-2.8 2.8M13.35 14.35l2.8 2.8" />
      <path d="M12 3.9v1.8" />
      <circle cx="17" cy="8" r="1.15" {...solid} />
    </>
  ),

  // ripple — 중심에서 바깥으로 퍼지는 동심원 물결 + 중앙 부표 도트
  ripple: (
    <>
      <circle cx="12" cy="12" r="2.4" {...soft} />
      <circle cx="12" cy="12" r="5.4" />
      <circle cx="12" cy="12" r="8.4" />
      <circle cx="12" cy="12" r="0.9" {...solid} />
    </>
  ),

  // ticker — 우상향 지그재그 시세 라인(스파크라인) + 코너 상승 화살표
  ticker: (
    <>
      <path d="M3.5 16.5l4.5-5 3 2.5L17 7" />
      <path d="M13 7h4v4" />
    </>
  ),

  // overfold — 우상단 모서리가 접힌 종이(도그이어 플랩) + 접힘 크리스 라인
  overfold: (
    <>
      <path d="M5 4h10l4 4v12H5z" {...soft} />
      <path d="M15 4v4h4" />
      <path d="M15 8L7 16" />
    </>
  ),

  // splice — 3노드 그래프 + 상단 엣지가 잘린 자국(간극 + 가위 스니프 X)(엣지 커팅)
  splice: (
    <>
      <path d="M5 8L12 18M19 8L12 18" />
      <path d="M6.6 8H9.6M14.4 8H17.4" />
      <path d="M10.6 6.6l2.8 2.8M13.4 6.6l-2.8 2.8" />
      <circle cx="5" cy="8" r="1.4" {...solid} />
      <circle cx="19" cy="8" r="1.4" {...solid} />
      <circle cx="12" cy="18" r="1.4" {...solid} />
    </>
  ),

  // quarry — 조준경 리클(틱 마크 달린 원) + 중심을 벗어나 달아나는 도트(숨은 표적 추적)
  quarry: (
    <>
      <circle cx="11" cy="11" r="7.5" {...soft} />
      <path d="M11 2v3.5M11 16.5v3.5M2 11h3.5M16.5 11h3.5" />
      <circle cx="14.2" cy="13.8" r="1.1" {...solid} />
    </>
  ),

  // latch — 페그(고정 도트)에 매달려 스윙하는 갈고리(줄 끝 훅)
  latch: (
    <g transform="rotate(-16 12 4.5)">
      <circle cx="12" cy="4.5" r="1.3" {...solid} />
      <path d="M12 5.8v7.5" />
      <path d="M12 13.3a3 3 0 1 1-3-3" />
    </g>
  ),

  // decant — 시험관 + 바닥에 가라앉은 무거운 층(밀도 분리)
  decant: (
    <>
      <path d="M9.5 3v8.2L5.9 17a3.6 3.6 0 0 0 3 5.5h6.2a3.6 3.6 0 0 0 3-5.5l-3.6-5.8V3" />
      <path d="M8.2 3h7.6" />
      <path d="M7.2 15.5h9.6a3.6 3.6 0 0 1-1.7 7H8.9a3.6 3.6 0 0 1-1.7-7Z" {...softer} />
      <path d="M8.5 19h7" {...soft} />
    </>
  ),

  // backspace — 되감기 화살표 두 개(시간 역주행)
  backspace: (
    <>
      <path d="M12.5 7.5 6 12l6.5 4.5V7.5Z" {...softer} />
      <path d="M20 7.5 13.5 12l6.5 4.5V7.5Z" {...soft} />
      <path d="M3.5 6.5v11" />
    </>
  ),

  // duplex — 거울축을 사이에 둔 쌍둥이 토큰(하나는 채움, 하나는 반전)
  duplex: (
    <>
      <path d="M12 2.5v19" strokeDasharray="2.5 2.5" />
      <circle cx="6.75" cy="12" r="3.25" {...solid} />
      <circle cx="17.25" cy="12" r="3.25" {...soft} />
      <path d="M4 6.5h5.5M4 17.5h5.5" {...soft} />
    </>
  ),

  // overdub — 루프(원형 스텝)와 그 위를 도는 재생 헤드
  overdub: (
    <>
      <circle cx="12" cy="12" r="8" strokeDasharray="1.5 3" />
      <circle cx="12" cy="12" r="2.4" {...soft} />
      <circle cx="12" cy="4" r="1.5" {...solid} />
      <path d="M12 9.6V6" opacity="0.6" />
    </>
  ),

  // pinwheel — 핀 하나와 그 둘레를 도는 90° 회전 화살
  pinwheel: (
    <>
      <circle cx="12" cy="12" r="1.6" {...solid} />
      <path d="M12 12 5 5" opacity="0.35" />
      <path d="M18.5 12a6.5 6.5 0 0 1-6.5 6.5" />
      <path d="M12 5.5A6.5 6.5 0 0 1 18.5 12" {...soft} />
      <path d="M16.6 9.9 18.5 12l2.1-1.9" />
    </>
  ),

  // cleave — 양팔 저울(내가 나누고 상대가 고른다)
  cleave: (
    <>
      <path d="M12 4.5v15" />
      <path d="M8 19.5h8" />
      <path d="M4.5 8h15" />
      <path d="M4.5 8 2.5 13h4z" {...soft} />
      <path d="M19.5 8 17.5 13h4z" {...softer} />
    </>
  ),

  // umbra — 밝은 입구를 지나 어둠으로 사라지는 구슬의 궤적
  umbra: (
    <>
      <path d="M3 12h7" opacity="0.9" />
      <path d="M14 12h7" strokeDasharray="1.5 3" opacity="0.4" />
      <circle cx="8" cy="12" r="2.2" {...solid} />
      <path d="M11.5 6.5v11" opacity="0.55" />
    </>
  ),

  // fuse — 격자 한 칸에서 타들어가는 심지와 불꽃
  fuse: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" strokeDasharray="1.5 2.5" opacity="0.45" />
      <path d="M8 16c2-1 3-3 3-5s1-3 2.5-3" />
      <circle cx="14.5" cy="7.5" r="1.8" {...softer} />
      <path d="M14.5 5.4v-1.4M16.6 7.5h1.4M13 6 12 5" opacity="0.7" />
    </>
  ),

  // polytap — 어긋난 두 주기가 한 박에서 겹친다
  polytap: (
    <>
      <path d="M4 9h16" opacity="0.85" />
      <path d="M4 15h16" opacity="0.5" strokeDasharray="1.5 3" />
      <circle cx="8" cy="9" r="1.5" {...solid} />
      <circle cx="15" cy="15" r="1.5" {...solid} />
      <path d="M12 6.5v11" opacity="0.6" />
      <circle cx="12" cy="12" r="2.4" {...soft} />
    </>
  ),

  // deepdive — 수직 갱도로 내려가는 하강 화살 + 바닥의 보물
  deepdive: (
    <>
      <path d="M12 3v13" />
      <path d="M7 11l5 5 5-5" />
      <rect x="8.5" y="18.5" width="7" height="3" rx="1" {...soft} />
    </>
  ),

  // sonar — 핑 발신점 + 확장 링 두 겹
  sonar: (
    <>
      <circle cx="12" cy="12" r="1.6" {...solid} />
      <path d="M12 5.5a6.5 6.5 0 0 1 6.5 6.5" opacity="0.85" />
      <path d="M12 8.5a3.5 3.5 0 0 1 3.5 3.5" {...soft} />
      <path d="M5.5 12A6.5 6.5 0 0 1 12 5.5" opacity="0.4" />
    </>
  ),

  // handful — 바구니 + 그 안의 알 세 개
  handful: (
    <>
      <path d="M4.5 9h15l-1.5 10.5a1.5 1.5 0 0 1-1.5 1.3H7.5a1.5 1.5 0 0 1-1.5-1.3z" {...soft} />
      <path d="M4.5 9h15" />
      <circle cx="9" cy="13.5" r="1.4" {...solid} />
      <circle cx="12.5" cy="14.5" r="1.4" {...soft} />
      <circle cx="15.5" cy="13" r="1.4" {...solid} />
    </>
  ),

  // flapjack — 크기 다른 팬케이크 스택 + 스패출러
  flapjack: (
    <>
      <ellipse cx="12" cy="17.5" rx="7.5" ry="1.8" {...soft} />
      <ellipse cx="12" cy="13.5" rx="5.5" ry="1.6" {...soft} />
      <ellipse cx="12" cy="9.8" rx="3.5" ry="1.4" {...softer} />
      <path d="M3 6.5h6" opacity="0.7" />
    </>
  ),

  // interlock — 맞물린 두 고리 + 교차점
  interlock: (
    <>
      <circle cx="9" cy="12" r="5.5" />
      <circle cx="15" cy="12" r="5.5" {...soft} />
      <circle cx="12" cy="8.6" r="1" {...solid} />
      <circle cx="12" cy="15.4" r="1" {...solid} />
    </>
  ),

  // golf-solitaire — 카드 열 + 위/아래 화살표(랭크 ±1)
  'golf-solitaire': (
    <>
      <rect x="4" y="5" width="6" height="8.5" rx="1" {...soft} />
      <rect x="13.5" y="7" width="6.5" height="9" rx="1" {...solid} />
      <path d="M7 16.5v4M5.5 19l1.5 1.6 1.5-1.6" {...soft} />
      <path d="M7 15.5v-.5" />
    </>
  ),

  // jigsaw — 직소 조각(탭이 튀어나온 퍼즐 피스)
  jigsaw: (
    <>
      <path d="M5 6h4a1.6 1.6 0 0 1 3 0h4v4a1.6 1.6 0 0 1 0 3v4h-4a1.6 1.6 0 0 0-3 0H5v-4a1.6 1.6 0 0 0 0-3z" {...soft} />
      <circle cx="10.5" cy="13" r="1" {...solid} />
    </>
  ),

  // dominoes — 도미노 타일(가운데 선 + 양쪽 핍)
  dominoes: (
    <>
      <rect x="4" y="7" width="16" height="10" rx="1.6" {...soft} />
      <path d="M12 7.6v8.8" />
      <circle cx="8" cy="12" r="1" {...solid} />
      <circle cx="16" cy="9.8" r="1" {...solid} />
      <circle cx="16" cy="14.2" r="1" {...solid} />
    </>
  ),

  // chess — 폰 실루엣
  chess: (
    <>
      <circle cx="12" cy="6" r="2.3" {...solid} />
      <path d="M10 8.2c-.6.8-.4 1.8.5 2.4-.5 1.6-1.2 2.6-1.9 4.4h6.8c-.7-1.8-1.4-2.8-1.9-4.4.9-.6 1.1-1.6.5-2.4z" {...soft} />
      <path d="M7.5 20a4.5 4.5 0 0 1 9 0z" {...soft} />
      <path d="M8 17.2h8" />
    </>
  ),

  // mahjong — 겹친 타일 3장(레이어)
  mahjong: (
    <>
      <rect x="5" y="7" width="8" height="10" rx="1.2" {...soft} />
      <rect x="8" y="5.5" width="8" height="10" rx="1.2" {...soft} />
      <rect x="11" y="4" width="8" height="10" rx="1.2" {...solid} />
      <path d="M14 6.5v5M12.5 9h5" {...soft} />
    </>
  ),

  // spider — 카드 열 + 거미(스파이더 솔리테어)
  spider: (
    <>
      <rect x="4" y="4" width="5" height="7" rx="0.8" {...soft} />
      <rect x="10" y="4" width="5" height="9" rx="0.8" {...solid} />
      <circle cx="17" cy="16" r="2.2" {...solid} />
      <path d="M14.8 14.2l-1.6-1M14.4 16h-2M14.8 17.8l-1.6 1M19.2 14.2l1.6-1M19.6 16h2M19.2 17.8l1.6 1" {...soft} />
    </>
  ),

  // freecell — 4개 프리셀 슬롯(위) + 캐스케이드 열(아래)
  freecell: (
    <>
      <rect x="3.5" y="4" width="4" height="3" rx="0.7" {...soft} />
      <rect x="8.5" y="4" width="4" height="3" rx="0.7" {...soft} />
      <rect x="13.5" y="4" width="4" height="3" rx="0.7" {...soft} />
      <rect x="18.5" y="4" width="2" height="3" rx="0.7" {...soft} />
      <rect x="5" y="10" width="4.5" height="6" rx="0.8" {...solid} />
      <rect x="11" y="10" width="4.5" height="8" rx="0.8" {...solid} />
    </>
  ),

  // gomoku — 격자 + 5목 라인(돌 하나 강조)
  gomoku: (
    <>
      <path d="M5 5v14M12 5v14M19 5v14M5 5h14M5 12h14M5 19h14" {...soft} />
      <circle cx="5" cy="12" r="1.6" {...solid} />
      <circle cx="12" cy="12" r="1.6" {...solid} />
      <circle cx="19" cy="12" r="1.6" {...solid} />
    </>
  ),

  // yukon-solitaire — 카드 열(겹친 3장, 전부 오픈)
  'yukon-solitaire': (
    <>
      <rect x="6" y="4" width="12" height="6" rx="1.2" {...soft} />
      <rect x="6" y="9" width="12" height="6" rx="1.2" {...soft} />
      <rect x="6" y="14" width="12" height="6" rx="1.2" {...solid} />
      <path d="M12 16c-1 .9-1.7 1.4-1.7 2.2a.85.85 0 0 0 1.7.2.85.85 0 0 0 1.7-.2c0-.8-.7-1.3-1.7-2.2z" {...soft} />
    </>
  ),

  // solitaire — 겹친 카드 두 장 + 스페이드 핍
  solitaire: (
    <>
      <rect x="7" y="5" width="9" height="13" rx="1.4" transform="rotate(-10 11.5 11.5)" {...soft} />
      <rect x="9" y="6" width="9" height="13" rx="1.4" {...solid} />
      <path d="M13.5 9.5c-1.4 1.2-2.4 2-2.4 3.1a1.2 1.2 0 0 0 2.4.3 1.2 1.2 0 0 0 2.4-.3c0-1.1-1-1.9-2.4-3.1z" {...soft} />
    </>
  ),

  // reactor — 네온 원자로 코어(원 + 궤도 + 번개)
  reactor: (
    <>
      <circle cx="12" cy="12" r="3" {...solid} />
      <ellipse cx="12" cy="12" rx="8.5" ry="3.5" {...soft} />
      <ellipse cx="12" cy="12" rx="8.5" ry="3.5" transform="rotate(60 12 12)" {...soft} />
      <ellipse cx="12" cy="12" rx="8.5" ry="3.5" transform="rotate(120 12 12)" {...soft} />
    </>
  ),

  // equate — 수식 타일 행(= 기호 + 연산 점들)
  equate: (
    <>
      <rect x="3" y="8.5" width="18" height="7" rx="1.4" {...soft} />
      <path d="M8 11.2h2M8 12.8h2" {...solid} />
      <path d="M14 11.2h2M14 12.8h2" {...solid} />
      <circle cx="12" cy="12" r="0.9" {...solid} />
    </>
  ),

  // quadle — 4개 단어 보드(2×2 격자, 각 칸에 글자 슬롯 점)
  quadle: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1" {...soft} />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1" {...solid} />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1" {...solid} />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1" {...soft} />
      <circle cx="7" cy="7" r="0.9" {...solid} />
      <circle cx="17" cy="17" r="0.9" {...soft} />
    </>
  ),

  // clusters — 4개 그룹으로 묶이는 타일 격자(2×2 셀, 한 셀 강조)
  clusters: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.4" {...solid} />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.4" {...soft} />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.4" {...soft} />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.4" />
    </>
  ),

  // flow — 두 점을 잇는 파이프(직각 코너)
  flow: (
    <>
      <path d="M5 7h6v10h8" {...soft} />
      <circle cx="5" cy="7" r="2.2" {...solid} />
      <circle cx="19" cy="17" r="2.2" />
    </>
  ),

  // unblock — 빨간 블록이 출구로 슬라이드(러쉬아워)
  unblock: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1.5" {...soft} />
      <rect x="5.5" y="10.5" width="7" height="3.5" rx="1" {...solid} />
      <rect x="9" y="5.5" width="3.5" height="4" rx="1" {...soft} />
      <path d="M15 12.2h6M18.4 9.6l2.6 2.6-2.6 2.6" />
    </>
  ),

  // yahtzee — 주사위 두 개(핍 패턴)
  yahtzee: (
    <>
      <rect x="3.5" y="9" width="9" height="9" rx="1.8" {...soft} />
      <circle cx="6.2" cy="11.7" r="0.85" {...solid} />
      <circle cx="9.8" cy="11.7" r="0.85" {...solid} />
      <circle cx="6.2" cy="15.3" r="0.85" {...solid} />
      <circle cx="9.8" cy="15.3" r="0.85" {...solid} />
      <rect x="12.5" y="4.5" width="8" height="8" rx="1.8" {...solid} />
      <circle cx="16.5" cy="8.5" r="0.9" />
    </>
  ),

  // mancala — 6개 구덩이 + 양쪽 스토어(씨뿌리기)
  mancala: (
    <>
      <path d="M6 6a6 8 0 0 0 0 12M18 6a6 8 0 0 1 0 12" {...soft} />
      <circle cx="9.5" cy="8.5" r="1.4" />
      <circle cx="14.5" cy="8.5" r="1.4" {...solid} />
      <circle cx="9.5" cy="15.5" r="1.4" {...solid} />
      <circle cx="14.5" cy="15.5" r="1.4" />
    </>
  ),

  // battleship — 함체 + 조준 레티클(hunt/target)
  battleship: (
    <>
      <path d="M5 14h14l-2.2 5H7.2z" {...soft} />
      <path d="M7 14V8h4V5h2v3h4v6" />
      <path d="M4 14h16" />
      <circle cx="18" cy="5.5" r="2" />
      <path d="M18 3.5v.6M18 6.4v.6M16 5.5h.6M19.4 5.5h.6" />
    </>
  ),

  // kakuro — 크로스섬: 대각선 클루 셀 + 흰 칸 격자
  kakuro: (
    <>
      <rect x="3.5" y="3.5" width="6" height="6" {...soft} />
      <path d="M3.5 3.5l6 6" />
      <rect x="9.5" y="3.5" width="6" height="6" />
      <rect x="3.5" y="9.5" width="6" height="6" />
      <rect x="9.5" y="9.5" width="6" height="6" {...soft} />
    </>
  ),

  // pyramid — 3단 카드 피라미드(합13 페어 제거)
  pyramid: (
    <>
      <rect x="10.5" y="3.5" width="3" height="4.4" rx="0.6" {...solid} />
      <rect x="7.2" y="9" width="3" height="4.4" rx="0.6" {...soft} />
      <rect x="13.8" y="9" width="3" height="4.4" rx="0.6" {...soft} />
      <rect x="3.9" y="14.5" width="3" height="4.4" rx="0.6" />
      <rect x="10.5" y="14.5" width="3" height="4.4" rx="0.6" {...solid} />
      <rect x="17.1" y="14.5" width="3" height="4.4" rx="0.6" />
    </>
  ),

  // tripeaks — 세 봉우리(삼봉)
  tripeaks: (
    <>
      <path d="M5 15l2.2-6.5L9.4 15z" {...soft} />
      <path d="M9.8 15l2.2-8L14.2 15z" {...solid} />
      <path d="M14.6 15l2.2-6.5L19 15z" {...soft} />
      <path d="M3.5 15.5h17" />
    </>
  ),

  // beatline — 낙하하는 노트 3개 + 판정선(리듬게임)
  beatline: (
    <>
      <path d="M3 18.5h18" />
      <rect x="4" y="12.5" width="3.4" height="4" rx="1" {...solid} />
      <rect x="10.3" y="6" width="3.4" height="4" rx="1" {...soft} />
      <rect x="16.6" y="9.5" width="3.4" height="4" rx="1" {...solid} />
      <path d="M3 4v3M21 4v3" {...soft} />
    </>
  ),

  // skew — 기울어진(전단) 그리드 + 좌우 틸트 화살표
  skew: (
    <>
      <g transform="skewX(-12)">
        <rect x="6" y="4" width="12" height="12" rx="1" {...soft} />
        <path d="M6 8h12M6 12h12M10 4v12M14 4v12" />
      </g>
      <path d="M3 20l2-1.6-2-1.6M21 20l-2-1.6 2-1.6" {...soft} />
    </>
  ),

  // turntile — 2×2 블록 플립(회전 화살표)
  turntile: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1" {...solid} />
      <rect x="13" y="4" width="7" height="7" rx="1" {...soft} />
      <rect x="4" y="13" width="7" height="7" rx="1" {...soft} />
      <rect x="13" y="13" width="7" height="7" rx="1" {...solid} />
      <path d="M15.5 9.5a4 4 0 1 1 -.9-4.6" {...soft} />
      <path d="M13.6 4l1 1 1.5-1.2" {...soft} />
    </>
  ),

  // stakehouse — 4개 항아리(보석/꽝 배율 베팅)
  stakehouse: (
    <>
      <path d="M6 9h5v9.5a2 2 0 0 1 -2 2H8a2 2 0 0 1 -2-2z" {...soft} />
      <path d="M13 9h5v6.5a2 2 0 0 1 -2 2h-1a2 2 0 0 1 -2-2z" {...soft} />
      <path d="M6 9a2.5 2.5 0 0 1 5 0" />
      <path d="M13 9a2.5 2.5 0 0 1 5 0" />
      <circle cx="8.5" cy="14" r="1.1" {...solid} />
      <circle cx="15.5" cy="12.5" r="1.1" {...solid} />
    </>
  ),

  // grasp — 카드 한 장을 쥔 손(즉시 결정)
  grasp: (
    <>
      <rect x="9" y="3.5" width="8" height="11" rx="1.4" {...soft} />
      <path d="M5.5 12v2.5a1.6 1.6 0 0 0 3.2 0V11" />
      <path d="M8.5 12.5v2a1.6 1.6 0 0 0 3.2 0v-1.5" />
      <path d="M6.5 20a3 3 0 0 1 2-4.8h4a3 3 0 0 1 2 4.8z" {...soft} />
    </>
  ),

  // countcircle — 원형 좌석 배치 + 다가오는 표적 링
  countcircle: (
    <>
      <circle cx="12" cy="12" r="7.5" {...soft} />
      <circle cx="12" cy="4.8" r="1.7" {...solid} />
      <circle cx="18.2" cy="9" r="1.5" />
      <circle cx="15.8" cy="17.2" r="1.5" />
      <circle cx="8.2" cy="17.2" r="1.5" />
      <circle cx="5.8" cy="9" r="1.5" />
      <circle cx="12" cy="4.8" r="3" {...softer} />
    </>
  ),

  // gravwell — 행성을 스치며 휘어지는 궤적 + 발사점 + 목표 링
  gravwell: (
    <>
      <circle cx="15.5" cy="8" r="3" {...soft} />
      <path d="M4 19c3-1 5-2.5 6-5s1-5.5 3.5-6.8" />
      <circle cx="19.5" cy="15.5" r="2.3" />
      <circle cx="4" cy="19" r="1" {...solid} />
    </>
  ),

  // loopgrid — 빈칸 없는 그리드, 양끝이 서로 순환하는 화살표(wraparound)
  loopgrid: (
    <>
      <rect x="4" y="8" width="16" height="8" rx="1.2" {...soft} />
      <path d="M4 8v8M9.3 8v8M14.7 8v8M20 8v8" />
      <path d="M21 10.3 22.5 12 21 13.7" />
      <path d="M3 10.3 1.5 12 3 13.7" />
    </>
  ),

  // bisect — 두 신호점 사이, 빈 중앙에 정확히 얹힌 표적(카운트다운 없음)
  bisect: (
    <>
      <path d="M3.5 12h6.3M14.2 12h6.3" />
      <circle cx="3.5" cy="12" r="1.7" {...solid} />
      <circle cx="20.5" cy="12" r="1.7" {...solid} />
      <circle cx="12" cy="12" r="2.4" {...soft} />
      <circle cx="12" cy="12" r="0.8" {...solid} />
    </>
  ),

  // slotter — 오름차순으로 쌓인 막대 사이 틈에 꽂히는 카드(마감 삽입)
  slotter: (
    <>
      <rect x="3.5" y="14" width="3.4" height="6" rx="0.8" {...soft} />
      <rect x="8.5" y="10.5" width="3.4" height="9.5" rx="0.8" {...soft} />
      <rect x="16.6" y="6" width="3.4" height="14" rx="0.8" {...soft} />
      <path d="M13.5 4v9M12 10.5l1.5 1.7 1.5-1.7" />
    </>
  ),

  // carousel — 로더가 채워 넣고 스스로 도는 마블 링
  carousel: (
    <>
      <circle cx="12" cy="10.5" r="6.5" {...soft} />
      <circle cx="12" cy="4" r="1.4" {...solid} />
      <circle cx="17.6" cy="7.75" r="1.4" />
      <circle cx="17.6" cy="13.25" r="1.4" {...solid} />
      <circle cx="6.4" cy="13.25" r="1.4" />
      <circle cx="6.4" cy="7.75" r="1.4" {...solid} />
      <path d="M12 19.5v2.5" />
      <circle cx="12" cy="17" r="1.6" {...softer} />
    </>
  ),

  // gridlock — 사거리 교차점 + 진입하는 두 대(4방향 통행권)
  gridlock: (
    <>
      <path d="M9 2v20M15 2v20M2 9h20M2 15h20" {...soft} />
      <rect x="9" y="9" width="6" height="6" rx="1" />
      <rect x="10.3" y="3" width="3.4" height="4.5" rx="1" {...solid} />
      <rect x="16.5" y="10.3" width="4.5" height="3.4" rx="1" {...solid} />
    </>
  ),

  // bearing — 탐색 영역 안, 거리 없이 방향만 가리키는 나침반 바늘
  bearing: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" {...soft} />
      <circle cx="12" cy="12" r="1" {...solid} />
      <path d="M12 12 17 7l-2 7z" {...solid} />
      <path d="M12 12 7 17l2-7z" {...soft} />
    </>
  ),

  // strata — 아이소메트릭 큐브를 가로지르는 단면 슬라이스
  strata: (
    <>
      <path d="M12 3.5 20 8v8l-8 4.5-8-4.5V8z" {...soft} />
      <path d="M12 3.5 20 8l-8 4.5L4 8z" />
      <path d="M4 8v8l8 4.5M20 8v8l-8 4.5" opacity="0.5" />
      <path d="M5.5 12.2 12 16l6.5-3.8" {...softer} />
    </>
  ),

  // bankshot — 쿠션 벽을 튕겨 목표 링으로 꺾이는 궤적
  bankshot: (
    <>
      <rect x="18" y="3.5" width="2.5" height="17" rx="1" {...soft} />
      <path d="M4 19 15 9.5 8 4" />
      <circle cx="4" cy="19" r="1.5" {...solid} />
      <circle cx="8" cy="4" r="2.2" {...soft} />
      <circle cx="8" cy="4" r="0.8" {...solid} />
    </>
  ),

  // morse-relay — 점·선(모스부호) 그 자체
  'morse-relay': (
    <>
      <circle cx="4.5" cy="12" r="1.6" {...solid} />
      <path d="M9 10.5h4a1.5 1.5 0 0 1 0 3H9z" {...soft} />
      <circle cx="16.5" cy="12" r="1.6" {...solid} />
      <path d="M19.5 10.5h1a1.5 1.5 0 0 1 0 3h-1z" {...soft} />
    </>
  ),

  // lagline — 위쪽 큐 슬롯 3칸에서 명령이 한참 돌아 아래 레인의 플레이어에게 늦게 도착
  lagline: (
    <>
      <rect x="3" y="3.5" width="5" height="5" rx="1.2" {...soft} />
      <rect x="9.5" y="3.5" width="5" height="5" rx="1.2" {...soft} />
      <rect x="16" y="3.5" width="5" height="5" rx="1.2" {...softer} />
      <path d="M18.5 11v3.5a2 2 0 0 1-2 2H9" />
      <circle cx="5.5" cy="16.5" r="2" {...solid} />
      <path d="M3 21h18" />
    </>
  ),

  // plop-landing — 섬 위의 젤리와 위로 휘는 점선 궤적
  'plop-landing': (
    <>
      <path d="M3 19h9l-1 2.5H4z" {...soft} />
      <path d="M14 19h7" />
      <path d="M5.5 14.5c0-2 1.2-3 2.5-3s2.5 1 2.5 3z" {...solid} />
      <path d="M9 9c2.5-4 7-4 10-1" strokeDasharray="1.6 2" />
      <path d="M17.8 5.8 19 8.2 16.4 8.4" />
    </>
  ),

  // fence-garden — 울타리 기둥 셋과 그 안의 꽃 한 송이
  'fence-garden': (
    <>
      <path d="M4 21V9l1.5-2L7 9v12M17 21V9l1.5-2L20 9v12" />
      <path d="M7 12h10M7 18h10" />
      <circle cx="12" cy="8" r="2.2" {...soft} />
      <path d="M12 10.2V15M12 13.5c-1.2-.2-2-1-2.2-2" />
    </>
  ),

  // garden-turf — 울타리로 갈린 정원: 왼쪽 땅(빗금)엔 둥근 말, 오른쪽 땅엔 마름모 말
  'garden-turf': (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="2.5" />
      <rect x="3.5" y="3.5" width="8.5" height="17" rx="2.5" {...softer} stroke="none" />
      <path d="M12 3.5v6.5M12 14v6.5" strokeWidth={2.6} />
      <circle cx="7.6" cy="9" r="2.3" {...soft} />
      <path d="M16.4 13.2l2.3 2.3-2.3 2.3-2.3-2.3z" {...soft} />
    </>
  ),

  // sprout-sums — 새싹이 난 화분 하나와 물방울
  'sprout-sums': (
    <>
      <path d="M6 13h12l-1.6 8H7.6z" />
      <path d="M5 13h14" />
      <path d="M12 13V8M12 10c-1.6-.2-3-1.4-3.2-3.2 1.8.1 3 1.3 3.2 3.2zM12 9c1.4-.2 2.6-1.3 2.8-2.8-1.6.1-2.6 1.1-2.8 2.8z" {...soft} />
      <path d="M19 4.5c-.8 1-1.2 1.7-1.2 2.3a1.2 1.2 0 0 0 2.4 0c0-.6-.4-1.3-1.2-2.3z" />
    </>
  ),

  // sunflower-drop — 구름 턱 위 두 칸 탑 꼭대기의 해바라기가 점선을 따라 오른쪽 아래 화분으로
  'sunflower-drop': (
    <>
      <path d="M2.5 19.5h8" />
      <rect x="4" y="14.5" width="5" height="4.5" rx="1" {...soft} />
      <rect x="4" y="10" width="5" height="4.5" rx="1" />
      <circle cx="6.5" cy="7" r="2.6" {...soft} />
      <circle cx="6.5" cy="7" r="1.1" {...solid} />
      <path d="M10.5 6.5c3.2.2 5.6 2.8 6.4 7" strokeDasharray="1.4 2" />
      <path d="M14 15.5h6.5l-1.1 5h-4.3z" />
    </>
  ),

  // moss-isle — 가운데 이끼 섬, 둘레의 점선 고리, 섬에 붙은 조각 셋, 위 궤도에서 섬 쪽으로 떨어지는 씨앗
  'moss-isle': (
    <>
      <circle cx="12" cy="13" r="8.5" strokeDasharray="1.6 2" />
      <circle cx="12" cy="13" r="3.4" {...soft} />
      <circle cx="16.6" cy="14.4" r="1.6" />
      <circle cx="8" cy="15.6" r="1.9" {...soft} />
      <circle cx="11.2" cy="17.8" r="1.3" />
      <circle cx="12" cy="2.6" r="1.4" {...solid} />
      <path d="M12 4.8v3.4" />
    </>
  ),

  // halve-it — 2D polygon split cleanly along a diagonal dashed cut into balanced halves
  'halve-it': (
    <>
      <path d="M4.5 14.5 6 6.5 14.5 4.5 10.2 10.2z" {...soft} />
      <path d="M19.5 9.5 18 17.5 9.5 19.5 13.8 13.8z" {...softer} />
      <path d="M3.5 20.5 20.5 3.5" strokeDasharray="2 2.2" />
      <circle cx="8.2" cy="8.2" r="1.3" {...solid} />
      <circle cx="15.8" cy="15.8" r="1.3" {...solid} />
    </>
  ),

  // true-hue — chromatic hue ring framing an inner perceptual color specimen square
  'true-hue': (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="5.3" strokeDasharray="3 2" />
      <rect x="9.4" y="9.4" width="5.2" height="5.2" rx="1.2" {...soft} />
      <circle cx="17.6" cy="7.2" r="1.8" {...solid} />
    </>
  ),

  // dead-level — precision balance beam poised over a brass knife-edge fulcrum prism
  'dead-level': (
    <>
      <line x1="3.5" y1="13" x2="20.5" y2="13" />
      <polygon points="12,13.6 15.8,20.2 8.2,20.2" {...soft} />
      <rect x="5" y="7.5" width="4.2" height="5.5" rx="0.8" {...soft} />
      <rect x="14.2" y="5.5" width="3.8" height="7.5" rx="0.8" {...solid} />
    </>
  ),

  // tile-bloom — botanical ceramic 2x2 block cluster crowned by a 4-petal bloom rosette
  'tile-bloom': (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.4" {...soft} />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4" {...soft} />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4" {...soft} />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4" {...solid} />
      <circle cx="7.25" cy="7.25" r="1.3" {...solid} />
      <circle cx="16.75" cy="7.25" r="1.3" {...solid} />
      <circle cx="7.25" cy="16.75" r="1.3" {...solid} />
    </>
  ),

  // nectar-pour — apothecary glass vial filled with layered botanical nectar bands and cork lip
  'nectar-pour': (
    <>
      <rect x="7" y="3.5" width="10" height="2.4" rx="1.2" {...soft} />
      <path d="M8.4 6v9.6a3.6 3.6 0 0 0 7.2 0V6" {...soft} />
      <line x1="8.6" y1="10.2" x2="15.4" y2="10.2" />
      <line x1="8.6" y1="14.1" x2="15.4" y2="14.1" />
      <circle cx="12" cy="12.1" r="1.1" {...solid} />
      <circle cx="12" cy="16.6" r="1.1" {...solid} />
    </>
  ),

  // petal-stack — layered beveled mahogany mahjong tiles with botanical leaf crest
  'petal-stack': (
    <>
      <rect x="6.5" y="7" width="12.5" height="13" rx="2.5" {...soft} />
      <rect x="4.5" y="4.5" width="12.5" height="13" rx="2.5" {...soft} />
      <path d="M10.75 7.4C8.9 9.2 8.7 11.7 10.75 13.9C12.8 11.7 12.6 9.2 10.75 7.4Z" {...solid} />
      <line x1="10.75" y1="8.8" x2="10.75" y2="14.4" />
    </>
  ),

  // meadow-peaks — three botanical mountain peaks over playing card foundation
  'meadow-peaks': (
    <>
      <path d="M3 17.5L7.2 9.5L10.4 14.8L13.6 7.5L17.2 14L19.4 10.6L21.5 17.5Z" {...soft} />
      <circle cx="13.6" cy="5.2" r="1.4" {...solid} />
      <line x1="3" y1="19.5" x2="21.5" y2="19.5" />
    </>
  ),

  // nonogram-bloom — botanical 2x2 picross logic grid with cross mark and petal blossom tile
  'nonogram-bloom': (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.4" {...solid} />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4" {...soft} />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4" {...soft} />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4" {...solid} />
      <line x1="15.2" y1="5.7" x2="18.3" y2="8.8" />
      <line x1="18.3" y1="5.7" x2="15.2" y2="8.8" />
    </>
  ),

  // vine-link — curved botanical vine linking two blossom nodes with leaf buds
  'vine-link': (
    <>
      <path d="M5.5 17.5 C5.5 11.5 10.5 13 12 10.5 C13.5 8 18.5 9.5 18.5 6.5" />
      <circle cx="5.5" cy="17.5" r="2.8" {...solid} />
      <circle cx="18.5" cy="6.5" r="2.8" {...solid} />
      <circle cx="18" cy="17.5" r="2.2" {...soft} />
      <circle cx="6" cy="6.5" r="2.2" {...soft} />
    </>
  ),

  // honeycomb-hexa — stacked 2.5D botanical honeycomb hexagon with nested amber core
  'honeycomb-hexa': (
    <>
      <polygon points="12,3 19.5,7.2 19.5,15.8 12,20 4.5,15.8 4.5,7.2" />
      <polygon points="12,6.4 16.5,9 16.5,14 12,16.6 7.5,14 7.5,9" {...soft} />
      <circle cx="12" cy="11.5" r="2.2" {...solid} />
    </>
  ),

  // dewdrop-pop — trio of luminous botanical glass dewdrops with aim reticle arc
  'dewdrop-pop': (
    <>
      <circle cx="8.5" cy="9.2" r="4.1" {...soft} />
      <circle cx="15.8" cy="8.8" r="3.6" />
      <circle cx="12.2" cy="15.5" r="4.3" {...solid} />
      <circle cx="7.3" cy="7.9" r="0.9" {...solid} />
      <circle cx="14.7" cy="7.6" r="0.8" {...solid} />
    </>
  ),

  // bloom-cascade — four-petal botanical blossom crest with radiant sunlit center
  'bloom-cascade': (
    <>
      <circle cx="12" cy="7.4" r="3.4" {...soft} />
      <circle cx="16.6" cy="12" r="3.4" />
      <circle cx="12" cy="16.6" r="3.4" {...soft} />
      <circle cx="7.4" cy="12" r="3.4" />
      <circle cx="12" cy="12" r="2.4" {...solid} />
    </>
  ),

  // botanical-mahjong — layered 3D mahjong tile with bamboo leaf & sunlit seed crest
  'botanical-mahjong': (
    <>
      <rect x="6.5" y="4.5" width="12.5" height="16.5" rx="2.2" {...soft} />
      <rect x="4.5" y="2.8" width="12.5" height="16.5" rx="2.2" />
      <path d="M10.75 6.4C8.9 8.7 8.2 11 8.2 13.1C8.2 14.9 9.3 16 10.75 16.3C12.2 16 13.3 14.9 13.3 13.1C13.3 11 12.6 8.7 10.75 6.4Z" {...soft} />
      <circle cx="10.75" cy="11.4" r="1.4" {...solid} />
    </>
  ),

  // meadow-freecell — botanical playing card with spade-leaf emblem & golden seed center
  'meadow-freecell': (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2.4" {...soft} />
      <rect x="5" y="3" width="14" height="18" rx="2.4" />
      <path d="M12 6.8L15.6 11.4C15.6 13.2 14.3 14.2 13.1 14.2C12.5 14.2 12.2 13.9 12 13.5C11.8 13.9 11.5 14.2 10.9 14.2C9.7 14.2 8.4 13.2 8.4 11.4L12 6.8Z" {...solid} />
      <path d="M12 13.6L10.4 17.4H13.6L12 13.6Z" {...solid} />
      <circle cx="12" cy="11.2" r="1.2" fill="var(--garden-paper, #fffef7)" stroke="none" />
    </>
  ),

  // spider-bloom — cascading botanical spider solitaire cards with spade-leaf bloom & concrete hex seed dot (Satori OG safe)
  'spider-bloom': (
    <>
      <rect x="3.5" y="2.6" width="11.5" height="15.4" rx="2" {...soft} />
      <rect x="3.5" y="2.6" width="11.5" height="15.4" rx="2" />
      <rect x="8.8" y="6" width="11.7" height="15.4" rx="2" fill="#fffef7" />
      <rect x="8.8" y="6" width="11.7" height="15.4" rx="2" {...soft} />
      <rect x="8.8" y="6" width="11.7" height="15.4" rx="2" />
      <path d="M14.65 9.2L17.9 13.2C17.9 14.7 16.8 15.6 15.7 15.6C15.2 15.6 14.9 15.3 14.65 14.9C14.4 15.3 14.1 15.6 13.6 15.6C12.5 15.6 11.4 14.7 11.4 13.2L14.65 9.2Z" {...solid} />
      <path d="M14.65 15.1L13.25 18.4H16.05L14.65 15.1Z" {...solid} />
      <circle cx="14.65" cy="13.1" r="1.15" fill="#fffef7" stroke="none" />
    </>
  ),

  // meadow-sudoku — botanical 3x3 garden sudoku grid with concrete hex sunbeam blossom center (Satori OG safe)
  'meadow-sudoku': (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" fill="#fffef7" />
      <rect x="3" y="3" width="18" height="18" rx="3" {...soft} />
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M9 3V21M15 3V21M3 9H21M3 15H21" />
      <circle cx="6" cy="6" r="1.2" {...solid} />
      <circle cx="18" cy="18" r="1.2" {...solid} />
      <circle cx="12" cy="12" r="2.1" fill="#d9921c" stroke="none" />
      <circle cx="12" cy="12" r="0.85" fill="#fffef7" stroke="none" />
    </>
  ),

  // clover-klondike — stacked botanical Klondike card with concrete hex emerald clover emblem (Satori OG safe)
  'clover-klondike': (
    <>
      <rect x="3" y="4" width="12" height="16" rx="2.4" fill="#e6f2ea" />
      <rect x="3" y="4" width="12" height="16" rx="2.4" />
      <rect x="9" y="3" width="12" height="18" rx="2.6" fill="#fffef8" />
      <rect x="9" y="3" width="12" height="18" rx="2.6" />
      <circle cx="15" cy="9.4" r="2.0" fill="#0e4729" stroke="none" />
      <circle cx="13" cy="12.2" r="2.0" fill="#0e4729" stroke="none" />
      <circle cx="17" cy="12.2" r="2.0" fill="#0e4729" stroke="none" />
      <circle cx="15" cy="11.6" r="1.1" fill="#d9921c" stroke="none" />
      <path d="M15 13.2L13.7 17.6H16.3Z" fill="#0e4729" stroke="none" />
    </>
  ),

  // meadow-2048 — botanical 2x2 merge tile bed with golden lotus bloom (concrete hex, Satori OG safe)
  'meadow-2048': (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3.2" fill="#2e5b3e" />
      <rect x="3" y="3" width="18" height="18" rx="3.2" />
      <rect x="5" y="5" width="6.2" height="6.2" rx="1.4" fill="#f8f1dc" stroke="none" />
      <rect x="12.8" y="5" width="6.2" height="6.2" rx="1.4" fill="#dcf0c8" stroke="none" />
      <rect x="5" y="12.8" width="6.2" height="6.2" rx="1.4" fill="#ffe0cc" stroke="none" />
      <rect x="12.8" y="12.8" width="6.2" height="6.2" rx="1.4" fill="#f7cd4f" stroke="none" />
      <circle cx="8.1" cy="8.1" r="1.4" fill="#8b5e1a" stroke="none" />
      <circle cx="15.9" cy="8.1" r="1.5" fill="#2c7330" stroke="none" />
      <circle cx="8.1" cy="15.9" r="1.5" fill="#c2410c" stroke="none" />
      <path d="M15.9 13.9L17.6 16.9H14.2Z" fill="#2a1900" stroke="none" />
    </>
  ),

  // slime-slide — 비스듬한 선 위의 젤리와 꽃
  'slime-slide': (
    <>
      <path d="M3 6 14 17" />
      <path d="M6.5 5.5c0-2 1.2-3 2.5-3s2.5 1 2.5 3z" {...solid} transform="translate(5 4)" />
      <path d="M17 20v-4" />
      <circle cx="17" cy="14.5" r="1.8" {...soft} />
      <path d="M14 21h7" />
    </>
  ),

  // acorn-hop — 도토리 한 알과 반동으로 솟는 위쪽 화살표
  'acorn-hop': (
    <>
      <path d="M8 11.5c0-3 1.8-4.5 4-4.5s4 1.5 4 4.5c0 4-2 7-4 8-2-1-4-4-4-8z" {...soft} />
      <path d="M7 9.5h10" />
      <path d="M12 7V4.5" />
      <path d="M19 8v-4M19 4l-1.8 2M19 4l1.8 2" />
    </>
  ),

  // recoil — 총구는 위로 쏘고, 반동 화살표로 배는 반대쪽(아래-왼쪽)으로 밀려난다
  recoil: (
    <>
      <circle cx="9" cy="14" r="3.5" {...soft} />
      <path d="M11.5 11.5 14.5 8.5" />
      <circle cx="17.5" cy="5.5" r="1.3" {...solid} />
      <path d="M6.5 16.5 3 20M3 20h3M3 20v-3" />
    </>
  ),

  // hunch — 숨은 규칙을 추리하는 카드 한 장과 물음표
  hunch: (
    <>
      <rect x="5.5" y="3" width="13" height="18" rx="2" {...soft} />
      <path d="M9.6 9.4a2.4 2.4 0 1 1 3.6 2.1c-.8.5-1.2 1-1.2 1.9v.6" />
      <circle cx="12" cy="17" r="1" {...solid} />
    </>
  ),

  // fizzbeat — 메트로놈 진자 아래 좌/우 두 패드(배수면 치고, 아니면 쉰다)
  fizzbeat: (
    <>
      <path d="M9 3h6l3 10H6z" {...soft} />
      <path d="M12 12 15 4.5" />
      <circle cx="15" cy="4.5" r="1" {...solid} />
      <rect x="3" y="16" width="8" height="5" rx="1.5" {...solid} />
      <rect x="13" y="16" width="8" height="5" rx="1.5" {...softer} />
    </>
  ),

  // siteswap — 손 위로 높이가 다른 포물선 두 개, 낮은 공은 손에, 높은 공은 꼭대기에
  siteswap: (
    <>
      <path d="M4 18c2.5-9 7.5-9 10 0" {...soft} />
      <path d="M4 18c3-15 13-15 16 0" />
      <circle cx="12" cy="7" r="2" {...solid} />
      <circle cx="9" cy="12" r="1.6" {...softer} />
      <path d="M2.5 19.5q1.5 2 3.5 2t3.5-2" />
    </>
  ),

  // shadowfit — 3×3 벽에 뚫린 L자 구멍과, 그 앞에서 굴려 맞추는 큐브 블록
  shadowfit: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" {...softer} />
      <path d="M8 8h4v4h4v4H8z" {...soft} />
      <rect x="9.5" y="9.5" width="3" height="3" rx="0.6" {...solid} />
      <path d="M17.5 4.5a3 3 0 0 1 2 2.8M19.5 7.3l.3-1.6M19.5 7.3l-1.5-.6" />
    </>
  ),

  // slosh — 레일 위 쟁반 카트에 실린 물잔, 수면이 한쪽으로 기울어 출렁임
  slosh: (
    <>
      <path d="M8 4h8l-1.2 11H9.2z" />
      <path d="M8.5 9.5l7-1.6-.8 7.1H9.2z" {...soft} />
      <path d="M4 16.5h16" />
      <circle cx="7.5" cy="19" r="1.6" {...solid} />
      <circle cx="16.5" cy="19" r="1.6" {...solid} />
      <path d="M2 21.5h20" {...softer} />
    </>
  ),

  // polarity — 플러스 자석 코어 주위를 휘어 도는 구슬 궤적이 아래 게이트 사이로 빠져나간다
  polarity: (
    <>
      <circle cx="9" cy="8" r="4" {...soft} />
      <path d="M9 6.5v3M7.5 8h3" />
      <path d="M17 3c-1.5 3-6 1.5-6 7.5" {...softer} />
      <path d="M16.5 4.5c2.5 3 1 6.5-2 9" />
      <circle cx="13.5" cy="15" r="2" {...solid} />
      <path d="M4 20h5M15 20h5" />
      <circle cx="9" cy="20" r="1" {...solid} />
      <circle cx="15" cy="20" r="1" {...solid} />
    </>
  ),

  // default — 아케이드 조이스틱(알 수 없는 slug 폴백)
  __default: (
    <>
      <circle cx="12" cy="6.5" r="2.6" {...soft} />
      <path d="M12 9v6" />
      <path d="M6 20a3 3 0 0 1 2.5-5h7a3 3 0 0 1 2.5 5z" {...soft} />
    </>
  ),
}

/**
 * 아이콘 SVG를 고정 크기·색으로 그린다 — next/og(Satori) OG 이미지용. currentColor는
 * svg의 color 스타일에서 상속되므로 accent 색만 넘기면 된다. 이모지와 달리 빌드 중
 * 외부 CDN(twemoji)을 받지 않아, OG 프리렌더가 네트워크에 의존하지 않는다.
 */
/** Satori는 React Fragment를 못 그린다(Symbol 변환 에러) — 글리프의 <>…</>를 풀어 자식만 넘긴다. */
function flattenFragments(node: ReactNode): ReactNode[] {
  return Children.toArray(node).flatMap((child) =>
    isValidElement(child) && child.type === Fragment
      ? flattenFragments((child as ReactElement<{ children?: ReactNode }>).props.children)
      : [child],
  )
}

export function GameIconSvg({ slug, size, color }: { slug: string; size: number; color: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ color }}
    >
      {flattenFragments(glyphs[slug] ?? glyphs.__default)}
    </svg>
  )
}

export function GameIcon({
  slug,
  className,
}: {
  slug: string
  className?: string
}) {
  const glyph = glyphs[slug] ?? glyphs.__default
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ?? 'h-8 w-8'}
      aria-hidden="true"
      focusable="false"
    >
      {glyph}
    </svg>
  )
}
