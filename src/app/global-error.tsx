'use client'

/**
 * 루트 오류 최소판(#731) — 게임 칸 밖(레이아웃·헤더 등)에서 난 예외가 Next 기본 'Application error' 한 줄로 끝나지 않게
 * 홈과 같은 쪽 다시 열기만 둔다. 게임 예외는 [slug]의 GameErrorBoundary가 먼저 잡으므로 여기까지 오지 않는다.
 * 루트 레이아웃을 대신하므로 html·body를 직접 그리고, 전역 CSS가 없을 수 있어 인라인 스타일만 쓴다(정원 크림·잉크 색).
 */
export default function GlobalError() {
  const link = { color: '#b3431f', fontWeight: 600, textDecoration: 'underline', margin: '0 8px' }
  return (
    <html lang="en">
      <body style={{ margin: 0, background: '#fffaf0', color: '#5b3a1e', fontFamily: 'system-ui, sans-serif' }}>
        <main role="alert" style={{ maxWidth: 480, margin: '0 auto', padding: '64px 16px', textAlign: 'center' }}>
          <h1 style={{ fontSize: 24, margin: '0 0 8px' }}>Something went wrong</h1>
          <p style={{ margin: '0 0 24px', lineHeight: 1.5 }}>The site may have just been updated. Reopening the page usually fixes it.</p>
          <p>
            {/* 일반 <a> — 클라이언트 이동 대신 새 HTML·청크를 받는다 */}
            <a href="" style={link}>
              Reload this page
            </a>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 루트 오류 뒤라 라우터·청크를 믿지 않고 전체 새로 불러오기 */}
            <a href="/" style={link}>
              Home
            </a>
          </p>
        </main>
      </body>
    </html>
  )
}
