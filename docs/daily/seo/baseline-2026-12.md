# 색인·미리보기 기준선 — 2026-12 (#575, 회의 29)

첫 실행: 2026-12-09 20:51 KST · `node scripts/checks/index-audit.mjs` · sitemap 3종 153 URL · `?ref=qa` GET · 요청 313회(쪽 153 + og:image 153 + sitemap 4 + 호스트 변형 3) · 약 22초.
기계용 기준선: `scripts/checks/index-audit.baseline.json`(매일 이 값과 비교, 나빠지면 경고 — exit 0 고정).

| 지표 | 회의 29 측정 | 첫 실행 | 차이 원인 |
|---|---:|---:|---|
| 200 | 153/153 | 153/153 | — |
| noindex(meta·X-Robots-Tag) | 0 | 0 | — |
| canonical == sitemap loc | 153 | 153(불일치 0) | — |
| JSON-LD 파싱 실패 | 0 | 0 | — |
| JSON-LD 없는 쪽 | 5 | 5 | — (/guides·/about·/privacy·/terms·/contact) |
| JSON-LD `image` 없음 | 153/153 | 153/153 | — |
| og 필드 누락(title·description·url·image·image:alt) | — | 0 | 회의에서 안 잼 |
| og:image 200 아님·0바이트 | — | 0 | 회의에서 안 잼(표지 9 · 범용 144 · 평균 37KB) |
| og:image:alt 같은 문구 | 116 | 116 | — ("Play this free mini game online at Quick MiniGames — no download, no sign-up", 고유 문구 32개) |
| description >160자 | 104 | 104 | — |
| title >60자 | 28 | **27** | 스크립트는 HTML 엔티티를 풀고 센다 — `/guides/quarry`의 `Don&#x27;t`(원문 64자 → 59자)가 회의 측정에선 넘침으로 셌다 |
| http://…/snake | 200(리다이렉트·HSTS 없음) | 200 | — |
| /snake/ · /index.html | 307 | 307 · 307 | — |

JSON-LD @type 분포: VideoGame 116 · BreadcrumbList 116 · FAQPage 125 · Article 30 · HowTo 8 · WebSite·CollectionPage·ItemList 각 1.

수정 여부(JSON-LD image·alt·desc 길이·http 리다이렉트)는 이 카드 범위 밖 — 12-17 뒤 회의가 이 숫자로 정한다. http 200 중복 호스트는 오너 지원 요청(Cloudflare 'Always Use HTTPS').
