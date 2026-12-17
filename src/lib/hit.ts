const VID_KEY = 'vid'

/**
 * 익명 방문자 id — 재방문·방문당 플레이 수 계산에 필요(같은 vid의 distinct day = 재방문,
 * 세션당 view 수 = 방문당 플레이). PII 아님(랜덤), 무계정 컨벤션과 일치. 없으면 생성.
 * crypto.randomUUID가 없으면 시간·난수 조합으로 폴백(결정론 불필요, 유일성만 충족).
 */
export function visitorId(): string {
  try {
    let v = localStorage.getItem(VID_KEY)
    if (!v) {
      v =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      localStorage.setItem(VID_KEY, v)
    }
    return v
  } catch {
    return 'anon'
  }
}

/**
 * 진입 URL의 `?ref=<tag>` — 도전 링크 등 우리가 뿌린 링크의 유입 태그. 카톡·디스코드 등
 * 메신저에서 연 링크는 document.referrer가 비어 있어서, 태그 없이는 유입이 통째로 안 보인다.
 * referrer(blob3)와 섞지 않고 별도 필드(blob5)로 보낸다 — 섞으면 기존 referrer 표가 같은
 * 출처를 두 줄로 쪼갠다.
 */
export function entryTag(search: string): string {
  try {
    const raw = new URLSearchParams(search).get('ref') ?? ''
    return /^[a-z0-9_-]{1,20}$/i.test(raw) ? raw.toLowerCase() : ''
  } catch {
    return ''
  }
}

const INTERNAL_KEY = 'internal'

/**
 * 내부 점검 표시(#391, D-1202-22) — 팀의 라이브 점검·캡처·오너 기기가 분석을 부풀리지 않게 /api/hit에 `internal: 1`을 싣는다.
 * - `?ref=qa`(D-1203-07 점검 규칙): 그 탭 세션(sessionStorage) 동안. 사이트 안 이동·태그 없는 win까지 같은 표시.
 * - `?internal=1`: 이 기기에 남긴다(localStorage, 오너 폰 등). `?internal=0`이 둘 다 끈다. 이 파라미터는 저장 뒤 URL에서
 *   지운다(밖으로 새는 링크 방지, Next 라우터 상태는 history.state 그대로).
 * - 저장소가 막혀도 그 URL의 표시는 지킨다. 누구나 켤 수 있지만 방문자를 줄이는 쪽으로만 틀린다(부풀림 0).
 * IP 허용 목록은 쓰지 않는다(visitors.ts 'IP 원문 미저장').
 */
export function isInternal(): boolean {
  let search = ''
  try {
    search = typeof location !== 'undefined' ? location.search : ''
  } catch {
    // 위치를 못 읽으면 저장된 표시만 본다
  }
  const q = new URLSearchParams(search)
  const flag = q.get('internal')
  const qa = entryTag(search) === 'qa'
  let on = flag === '1' || qa
  const tryStore = (f: () => void) => {
    try {
      f()
    } catch {
      // 사생활 모드·차단된 저장소: 이번 URL의 표시만 쓴다
    }
  }
  if (flag === '1') tryStore(() => localStorage.setItem(INTERNAL_KEY, '1'))
  if (flag === '0') {
    tryStore(() => localStorage.removeItem(INTERNAL_KEY))
    tryStore(() => sessionStorage.removeItem(INTERNAL_KEY))
  }
  if (qa) tryStore(() => sessionStorage.setItem(INTERNAL_KEY, '1'))
  if (flag != null) {
    tryStore(() => {
      q.delete('internal')
      const rest = q.toString()
      const u = new URL(location.href)
      history.replaceState(history.state, '', `${u.pathname}${rest ? `?${rest}` : ''}${u.hash}`)
    })
  }
  if (flag !== '0' && !on) {
    tryStore(() => {
      on = localStorage.getItem(INTERNAL_KEY) === '1'
    })
    if (!on) tryStore(() => {
      on = sessionStorage.getItem(INTERNAL_KEY) === '1'
    })
  }
  return on
}

/**
 * 1st-party 분석 비콘 — 같은 오리진 /api/hit로 게임별 조회·체류를 논블로킹 전송.
 * 외부 스크립트/CSP/토큰 불필요(DOMAIN §7 Workers Analytics Engine). 실패는 조용히 무시.
 * `tag`: 진입 이벤트가 아닌 비콘의 분류 꼬리표(blob5, worker가 20자로 자른다) — 예: game_error의 오류 종류(#731).
 * 진입 이벤트(view·pageview)는 아래에서 `?ref=` 유입 태그가 덮어쓴다(기존 유입 집계 그대로).
 */
export function sendHit(slug: string, event: string, dwell?: number, tag?: string): void {
  try {
    const payload: Record<string, unknown> = { slug, event, vid: visitorId() }
    if (dwell != null) payload.dwell = Math.round(dwell)
    if (tag) payload.tag = tag
    if (isInternal()) payload.internal = 1
    // referrer는 진입 이벤트에만 의미가 있다. 'pageview'(비게임 페이지)도 진입이므로
    // 포함해야 외부 유입 캠페인(커뮤니티 배포 등)의 referrer를 실제로 잡을 수 있다.
    if ((event === 'view' || event === 'pageview') && typeof document !== 'undefined') {
      if (document.referrer) payload.ref = document.referrer
      const tag = entryTag(typeof location !== 'undefined' ? location.search : '')
      if (tag) payload.tag = tag
    }
    const body = JSON.stringify(payload)
    // sendBeacon은 언로드 중에도 살아남아 dwell 집계에 적합. 없으면 keepalive fetch.
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon('/api/hit', new Blob([body], { type: 'application/json' }))
    } else {
      // catch 필수 — 이 fetch는 sendBeacon 미지원 환경(구형 브라우저·jsdom)의 폴백이라
      // 실패가 흔하다. .catch() 없으면 async 거부가 try/catch를 우회해 unhandled
      // rejection이 된다(jsdom은 상대 URL을 못 풀어 항상 여기서 던진다).
      fetch('/api/hit', {
        method: 'POST',
        body,
        keepalive: true,
        headers: { 'content-type': 'application/json' },
      }).catch(() => {
        // 분석 실패가 UX를 막지 않게 삼킨다
      })
    }
  } catch {
    // 분석 실패가 UX를 막지 않게 삼킨다
  }
}
