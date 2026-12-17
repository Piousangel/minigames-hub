// Moss Isle 공략(/guides/moss-isle, #680) 수치 재현. 실행: npx tsx scripts/measure/moss-isle.mts — 출력이 가이드·소개문 수치와 같아야 한다
// (사람형 봇 중앙 318 · 고정 각도 연타 중앙 6은 src/lib/games/mossisle/engine.test.ts '공개 글 수치' 테스트가, 고정 각도 봇 5~9개째 고리 끝(fixedDrops)은 copy.test.ts가 같은 계산으로 대조, 단계 표는 엔진 상수).
// 새 관문·지표 아님 — 공략 글의 재현 파일(#651 규칙).
import { fixedBot, humanBot, median, playBot } from '../../src/lib/games/mossisle/bots'
import { RADII, R_RING, STAGE_POINTS, START_ANGLE } from '../../src/lib/games/mossisle/engine'

const DATES = Array.from({ length: 20 }, (_, i) => new Date(Date.UTC(2026, 11, 19 + i)).toISOString().slice(0, 10))
const score = (bot: Parameters<typeof playBot>[1]) => median(DATES.map((date) => playBot({ mode: 'daily', date }, bot).game.score))
const stages = ['Seed', 'Leaf', 'Clover', 'Pinecone', 'Mushroom', 'Wildflower', 'Stump']

console.log(
  JSON.stringify(
    {
      humanMedian: score(humanBot),
      fixedMedian: Object.fromEntries([START_ANGLE, 0, 90, 180].map((a) => [a, score(fixedBot(a))])),
      fixedDrops: (() => { const d = DATES.map((date) => playBot({ mode: 'daily', date }, fixedBot(START_ANGLE)).game.index); return [Math.min(...d), Math.max(...d)] })(),
      ring: R_RING,
      stages: stages.map((name, k) => [name, RADII[k], k === 0 ? '—' : STAGE_POINTS[k]]),
      twoStumps: STAGE_POINTS[stages.length],
    },
    null,
    1,
  ),
)
