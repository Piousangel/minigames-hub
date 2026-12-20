// 규칙표 등록 검사(#418, 코디네이터 지시): 코드가 쓰는 best:*·stats:*·*:daily·garden:*·quest·played·site 키가 전부 규칙표에 있어야 한다.
// 새 게임이 키를 추가하고 표에 안 넣으면 여기서 실패한다 — '표에 없음 = 로컬 유지'로 조용히 빠지는 것을 막는다.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import { BEST_SLUG_RULES, NOT_SYNCED_KEYS, registeredRule } from './mergeRules'
import { isSyncKey } from './syncSchema'
import { mergeItems } from './merge'

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p)
  }
  return out
}

/** 저장 키가 아닌 같은 모양의 문자열(이벤트 이름·접두사 조각). */
const NOT_STORAGE_KEYS = new Set(['garden:done', 'best:slug']) // 이벤트 이름, Leaderboard.tsx 주석의 표기

const LITERAL = /(['"`])((?:best|stats|garden|quest|played|site):[^'"`\s]*|[a-z0-9-]+:daily)\1/g
// 게임 side 키 대부분은 `${storageKey}:streak`처럼 storageKey(= best:<slug>)를 이어 붙인다(#430 리뷰 ①-M1)
const STORAGE_KEY_TEMPLATE = /`\$\{(?:storageKey|STORAGE_KEY|BEST_KEY|bestKey)\}(:[^`\s]*)`/g
const SAMPLES = ['1', '2026-12-03', 'snake', 'easy']

function expand(tpl: string): string[] {
  const holes = tpl.match(/\$\{[^}]*\}/g) ?? []
  if (!holes.length) return [tpl]
  let outs = [tpl]
  for (const h of holes) outs = outs.flatMap((o) => SAMPLES.map((s) => o.replace(h, s)))
  return outs
}

/**
 * 파일 → 그 파일을 (직접·간접) 쓰는 게임 slug(#447, #333 리뷰 참고 ④). GameRenderer의 `case '<game>': return <Comp storageKey=…>`와
 * `const Comp = dynamic(() => import('<경로>'))`로 게임 컴포넌트를 찾고, 그 컴포넌트의 상대·`@/` import를 따라가 닿는 파일마다 slug를 붙인다.
 */
function resolveImport(from: string, spec: string): string | undefined {
  const src = join(process.cwd(), 'src')
  const base = spec.startsWith('@/') ? join(src, spec.slice(2)) : spec.startsWith('.') ? join(dirname(from), spec) : undefined
  if (!base) return undefined
  for (const p of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    try {
      if (statSync(p).isFile()) return p
    } catch {
      // 없는 후보
    }
  }
  return undefined
}

function slugOwners(): Map<string, Set<string>> {
  const renderer = join(process.cwd(), 'src/components/GameRenderer.tsx')
  const text = readFileSync(renderer, 'utf8')
  const compPath = new Map([...text.matchAll(/const (\w+) = dynamic\(\(\) => import\('([^']+)'\)/g)].map((m) => [m[1], m[2]]))
  const owners = new Map<string, Set<string>>()
  for (const m of text.matchAll(/case '([^']+)':\s*return <(\w+)[^>]*storageKey=\{`best:\$\{page\.slug\}`\}/g)) {
    const slugs = gamePages.filter((g) => g.game === m[1]).map((g) => g.slug)
    const entry = compPath.get(m[2]) && resolveImport(renderer, compPath.get(m[2])!)
    if (!entry) continue
    const stack = [entry]
    const seen = new Set<string>()
    while (stack.length) {
      const f = stack.pop()!
      if (seen.has(f)) continue
      seen.add(f)
      const set = owners.get(f) ?? new Set<string>()
      for (const s of slugs) set.add(s)
      owners.set(f, set)
      for (const im of readFileSync(f, 'utf8').matchAll(/(?:from|import\()\s*'([^']+)'/g)) {
        const r = resolveImport(f, im[1])
        if (r && !/\.test\.tsx?$/.test(r)) stack.push(r)
      }
    }
  }
  return owners
}

describe('규칙표 등록', () => {
  it('레지스트리의 모든 slug가 best:<slug> 규칙을 가진다', () => {
    const missing = gamePages.map((g) => g.slug).filter((s) => !(s in BEST_SLUG_RULES))
    expect(missing).toEqual([])
  })

  it('소스의 모든 동기화 대상 키 리터럴·템플릿이 규칙표에 등록돼 있다', () => {
    const missing: string[] = []
    let seen = 0
    for (const file of walk(join(process.cwd(), 'src'))) {
      const text = readFileSync(file, 'utf8')
      const found = [...[...text.matchAll(LITERAL)].map((m) => m[2]), ...[...text.matchAll(STORAGE_KEY_TEMPLATE)].map((m) => `best:\${slug}${m[1]}`)]
      for (const key of found) {
        if (/[<>]/.test(key) || key.endsWith(':') || NOT_STORAGE_KEYS.has(key)) continue
        if (/^best:\$\{[^}]*\}$/.test(key)) continue // best:${slug} — 위 테스트가 slug 전부를 본다
        // storageKey 템플릿은 그 파일이 어느 slug인지 모르므로 레지스트리 slug 전부로 펼쳐 '하나라도' 등록돼 있으면 통과
        const candidates = (key.startsWith('best:${slug}') ? gamePages.flatMap((g) => expand(key.replace('${slug}', g.slug))) : expand(key)).filter((k) => isSyncKey(k))
        if (!candidates.length) continue // 화이트리스트 밖(동기화 안 함)
        seen++
        if (!candidates.some((k) => registeredRule(k) !== undefined)) missing.push(`${key}  (${file.replace(process.cwd() + '/', '')})`)
      }
    }
    expect(seen).toBeGreaterThan(30) // 스캔이 실제로 키를 찾는지(정규식이 망가지면 0)
    expect(missing).toEqual([])
  })

  // #447(#333 리뷰 참고 ④): 위 검사는 storageKey 템플릿을 slug 전부로 펼쳐 '하나라도' 등록되면 통과한다 — best:snake:daily가 있으니
  // best:fence-garden:daily를 표에서 빼도 초록이었다. 템플릿을 쓰는 파일의 게임 slug를 찾아 그 slug '전부'가 등록됐는지 본다.
  it('storageKey 템플릿 키는 그 파일을 쓰는 게임 slug 전부에 등록돼 있다', () => {
    const owners = slugOwners()
    const missing: string[] = []
    let checked = 0
    for (const file of walk(join(process.cwd(), 'src'))) {
      const slugs = owners.get(file)
      if (!slugs?.size) continue
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(STORAGE_KEY_TEMPLATE)) {
        for (const slug of slugs) {
          const candidates = expand(`best:${slug}${m[1]}`).filter((k) => isSyncKey(k))
          if (!candidates.length) continue
          checked++
          if (!candidates.some((k) => registeredRule(k) !== undefined)) missing.push(`best:${slug}${m[1]}  (${file.replace(process.cwd() + '/', '')})`)
        }
      }
    }
    expect(owners.get(join(process.cwd(), 'src/lib/games/fencegarden/daily.ts'))).toEqual(new Set(['fence-garden'])) // import 추적이 실제로 닿는지
    expect(checked).toBeGreaterThan(30)
    expect([...new Set(missing)]).toEqual([])
  })

  // #431-L1: 'kakuro:times'·'jigsaw:solved'처럼 best:·stats: 접두사 밖에 기록을 두는 게임 키. 위 검사는 화이트리스트 안만 보므로
  // '<slug>:…'·'${slug}:…' 모양 키는 화이트리스트+규칙표에 등록됐거나 NOT_SYNCED_KEYS에 이유와 함께 적혀 있어야 한다.
  // 한계(#436 리뷰 ①-I1): 접두사가 slug가 아닌 템플릿(`bestPiece:${slug}`)·문자열 이어 붙이기(slug + ':wins')는 스캔이 못 본다.
  // bestTile:은 아래 결정 테스트로만 고정. 그런 키를 새로 만들면 여기 결정 테스트에 직접 추가한다.
  it('접두사 밖 게임 키는 등록됐거나 never로 명시돼 있다', () => {
    const slugs = new Set(gamePages.map((g) => g.slug))
    const OUTSIDE = /(['"`])((?:[a-z0-9-]+|\$\{slug\}):[A-Za-z0-9${}._:-]+)\1/g
    // 저장 키가 아닌 같은 모양(시드 문자열·날짜 표기) — 게임 엔진의 PRNG 시드(moss-isle: 오늘의 판 큐 시드 hashDay, #680 — 저장 키는 best:moss-isle 1개)
    const SEEDS = /^(ricochet:\$\{isoDate\}|tetris:daily:\$\{date\}|snake:\$\{date\}:.*|slime-slide:\d{4}-\d{2}-\d{2}|sprout-sums:trial.*|moss-isle:\$\{(?:opts\.)?date\})$/
    const extraPrefixes = new Set(['plop', 'slime', 'save', 'minigames'])
    const missing: string[] = []
    let seen = 0
    for (const file of walk(join(process.cwd(), 'src'))) {
      if (file.includes('/lib/auth/')) continue
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(OUTSIDE)) {
        const key = m[2]
        const head = key.slice(0, key.indexOf(':'))
        if (!(slugs.has(head) || extraPrefixes.has(head) || head === '${slug}') || SEEDS.test(key) || key.endsWith(':')) continue
        const candidates = head === '${slug}' ? gamePages.flatMap((g) => expand(key.replace('${slug}', g.slug))) : expand(key)
        seen++
        const ok = candidates.some((k) => (isSyncKey(k) && registeredRule(k) !== undefined) || NOT_SYNCED_KEYS.some(([re]) => re.test(k)))
        if (!ok) missing.push(`${key}  (${file.replace(process.cwd() + '/', '')})`)
      }
    }
    expect(seen).toBeGreaterThan(10)
    expect(missing).toEqual([])
  })

  it('#431-L1 결정: kakuro:times·jigsaw:solved·bestTile은 동기화, flow:level은 never', () => {
    expect([isSyncKey('kakuro:times'), registeredRule('kakuro:times')]).toEqual([true, 'fieldsMin'])
    expect([isSyncKey('jigsaw:solved'), registeredRule('jigsaw:solved')]).toEqual([true, 'max'])
    expect([isSyncKey('bestTile:2048-animals'), registeredRule('bestTile:2048-animals')]).toEqual([true, 'max'])
    expect(isSyncKey('flow:level')).toBe(false)
    expect(NOT_SYNCED_KEYS.some(([re]) => re.test('flow:level'))).toBe(true)
    // 형식대로 병합: 퍼즐별 최단 시간, 푼 수는 합산 아닌 max
    const m = mergeItems({ 'kakuro:times': '{"e1":90,"h2":300}', 'jigsaw:solved': '7' }, { 'kakuro:times': '{"e1":75,"m3":200}', 'jigsaw:solved': '4' }, '2026-12-03')
    expect(JSON.parse(m['kakuro:times'])).toEqual({ e1: 75, h2: 300, m3: 200 })
    expect(m['jigsaw:solved']).toBe('7')
  })

  // 카드 751: equate도 Bearing·Strata처럼 '오늘 판 끝냄' 표시를 둔다. 다른 기기로 옮기면 그 기기의 오늘 판을 막으므로 동기화하지 않는다.
  it('카드 751 결정: <slug>:daily-done(bearing·strata·equate)은 동기화하지 않는다', () => {
    for (const k of ['bearing:daily-done', 'strata:daily-done', 'equate:daily-done']) {
      expect([k, isSyncKey(k), registeredRule(k)]).toEqual([k, false, undefined])
      expect([k, NOT_SYNCED_KEYS.some(([re]) => re.test(k))]).toEqual([k, true])
    }
  })

  // 카드 755: Equate 그날 Daily 진행(낸 식·recorded). Word Guess 진행 키(best:word-guess:daily → never)처럼 동기화하지 않는다.
  // 이름을 '<slug>:daily'(동기화 화이트리스트 모양) 밖에 둬 아예 보낼 후보가 되지 않는다.
  it('카드 755 결정: equate:daily-progress(그날 Daily 진행)는 동기화하지 않는다', () => {
    expect([isSyncKey('equate:daily-progress'), registeredRule('equate:daily-progress')]).toEqual([false, undefined])
    expect(NOT_SYNCED_KEYS.some(([re]) => re.test('equate:daily-progress'))).toBe(true)
    expect(registeredRule('best:word-guess:daily')).toBe('never') // 선례
  })

  it('감사에서 찾은 위험 키는 max가 아니다', () => {
    for (const k of ['best:memory-game', 'best:reaction-time', 'best:minesweeper:time', 'best:sokoban:lvl3', 'best:maze:easy:bestMs', 'best:duplex:daily:2026-12-01']) {
      expect([k, registeredRule(k)]).toEqual([k, 'minPositive'])
    }
    for (const k of ['best:reactor', 'best:grasp', 'best:word-guess:daily', 'best:splice:mode']) expect([k, registeredRule(k)]).toEqual([k, 'never'])
    expect(registeredRule('best:sudoku')).toBe('fieldsMin')
    expect(registeredRule('best:hangman')).toBe('local')
  })
})
