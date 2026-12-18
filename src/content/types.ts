/**
 * 편집 콘텐츠(심화 공략·설계 노트·데이터 기사) 스키마. AdSense low-value-content 대응의 핵심 —
 * 템플릿 텍스트가 아니라 이 레포의 엔진 코드·시뮬레이션에서만 나올 수 있는 고유 내용.
 * 파일은 src/content/{guides,articles}/<slug>.ts, 목록 등록은 src/content/index.ts.
 */
export interface ContentSection {
  heading: string
  paragraphs: string[]
  list?: string[]
}

export interface ContentTable {
  caption: string
  columns: string[]
  rows: string[][]
}

/** 게임 하나의 심화 공략. slug = 게임 slug(→ /guides/<slug>, 게임 페이지에서 링크). */
export interface GameGuide {
  slug: string
  title: string
  /** 검색 결과용 짧은 제목(≤47자 — ' — Quick MiniGames' 접미사 포함 65자). h1·OG는 title 그대로. */
  seoTitle?: string
  description: string
  /**
   * 처음 낸 날(YYYY-MM-DD, JSON-LD datePublished) — 이름만 예전 그대로다. 글을 고쳐도 올리지 않는다:
   * 화면 'Updated'·dateModified는 빌드 때 git 이력(sitemap lastmod)이 낸다(카드 809). 칸 이름을 바꾸면
   * 그 커밋이 공략 25쪽의 lastmod를 한꺼번에 올리므로 바꾸지 않는다.
   */
  updated: string
  sections: ContentSection[]
  tables?: ContentTable[]
  /** 공략 FAQ(선택) — 있으면 본문 끝 'Questions' 절 + FAQPage JSON-LD. 게임 페이지 FAQ와 질문이 겹치지 않게(#326). */
  faq?: { q: string; a: string }[]
  /** 푸는 순서(선택) — 있으면 HowTo JSON-LD(본문은 이미 섹션에 있음, 단계는 그 요약). */
  howTo?: { name: string; steps: string[] }
}

export interface Article {
  slug: string
  title: string
  seoTitle?: string
  description: string
  published: string
  kind: 'design-notes' | 'data'
  relatedGames: string[]
  sections: ContentSection[]
  tables?: ContentTable[]
}
