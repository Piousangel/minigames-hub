'use client'

import { useEffect, useState } from 'react'
import { loadStats, winRate, type GameStats as Stats } from '@/lib/gameStats'
import { currentStreak, loadStreak } from '@/lib/dailyStreak'
import { DEFAULT_META, gameMeta } from '@/lib/games/gameMeta'
import { LEADERBOARD_GAMES, WINS_JSON_GAMES, formatBoardScore, toBoardScore } from '@/lib/leaderboard'
import { LazyAccountTextLink } from '@/components/account/lazy'

/** best:<slug>가 plain number가 아니라 {wins,...} JSON 블롭인 게임의 승수만 읽는다. */
function readWinsFromJsonBlob(slug: string, raw: string | null): number {
  const key = WINS_JSON_GAMES[slug]
  if (!key || !raw) return 0
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const n = Number(parsed?.[key])
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
  } catch {
    return 0
  }
}

/**
 * 게임 페이지 개인 기록('트로피 케이스', DOMAIN §3). 완료 판수/승률/스트릭/최고점을 보여
 * 재방문 동기를 만든다(Wordle 스탯모달 = 84% 익일복귀 근거).
 *
 * 클라이언트 전용. 완료 기록(plays>0)이 없으면 아무것도 안 그림 → SSR/SEO 무해. 값은
 * 게임이 recordResult를 호출해야 채워지므로, 아직 미채택 게임에선 자연히 숨는다.
 * 스트릭 키 컨벤션은 `best:<slug>:streak`(현재 채택 게임 공통).
 */
/** 데일리지만 `best:<slug>:streak`를 쓰지 않는 게임 — 연속은 공용 `garden:streak:<slug>`(결과 시트)에만 있다.
 * 여기서 Streak 칸을 붙이면 늘 0으로 보이므로 패널은 데일리 편입 전 그대로 둔다(#704 Falling Blocks). */
const NO_PANEL_STREAK: ReadonlySet<string> = new Set(['tetris'])

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-border bg-surface/60 px-2 py-3">
      <span className="text-xl font-bold tabular-nums text-accent">{value}</span>
      <span className="mt-0.5 text-[10px] uppercase tracking-wide text-fg-muted">{label}</span>
    </div>
  )
}

export function GameStats({ slug }: { slug: string }) {
  const [ready, setReady] = useState(false)
  const [stats, setStats] = useState<Stats>({ plays: 0, wins: 0 })
  const [best, setBest] = useState(0)
  const [streak, setStreak] = useState(0)
  const [maxStreak, setMaxStreak] = useState(0)

  const meta = gameMeta[slug] ?? DEFAULT_META
  const panelStreak = meta.daily === true && !NO_PANEL_STREAK.has(slug)

  useEffect(() => {
    setStats(loadStats(slug))
    const rawBest = localStorage.getItem(`best:${slug}`)
    const storedBest = Number(rawBest)
    // 보드 점수(배율 게임은 ×배율 내림 — 에임 트레이너 t/s 0.1 단위, #720). 배율 없는 게임은 Math.floor 그대로.
    const best =
      Number.isFinite(storedBest) && storedBest > 0
        ? toBoardScore(slug, storedBest)
        : readWinsFromJsonBlob(slug, rawBest)
    setBest(best)
    if (panelStreak) {
      const rec = loadStreak(`best:${slug}:streak`)
      setStreak(currentStreak(rec))
      setMaxStreak(rec?.maxStreak ?? 0)
    }
    setReady(true)
  }, [slug, panelStreak])

  // Maze/Sliding/WordSearch never call recordResult() on purpose: their "best" is a
  // lower-is-better time, and this panel's "Best" display assumes higher-is-better —
  // wiring them in would show a misleading trophy case. Don't "fix" that here.
  if (!ready || stats.plays === 0) return null

  const scoreLabel = LEADERBOARD_GAMES[slug]?.label ?? 'Best'
  const cells: Array<{ label: string; value: string }> = [{ label: 'Played', value: String(stats.plays) }]
  // endless 게임은 승리 조건이 없어 Win %가 무의미(레거시 won:true 기록이면 100%로 보임) → 숨김.
  // 남는 건 Played + Best — 이 게임들의 실제 성과 지표는 최고점이다.
  if (!meta.endless) cells.push({ label: 'Win %', value: String(winRate(stats)) })
  if (panelStreak) {
    cells.push({ label: 'Streak', value: String(streak) })
    cells.push({ label: 'Max streak', value: String(maxStreak) })
  }
  if (best > 0) cells.push({ label: scoreLabel, value: formatBoardScore(slug, best) })

  return (
    <section aria-label="Your stats" className="mt-8" data-testid="game-stats">
      <h2 className="neon-text mb-3 text-sm font-bold uppercase tracking-[0.15em] text-accent">
        Your stats
      </h2>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {cells.map((c) => (
          <Stat key={c.label} label={c.label} value={c.value} />
        ))}
      </div>
      {/* 구글 로그인(#418) 텍스트 링크 — 한 판 이상 했을 때만, 꺼진 빌드에는 없다 */}
      {process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true' && stats.plays > 0 && (
        <p className="mt-2 text-xs text-fg-muted">
          <LazyAccountTextLink />
        </p>
      )}
    </section>
  )
}
