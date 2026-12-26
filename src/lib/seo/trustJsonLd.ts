import { siteConfig } from '@/lib/siteConfig'

export type TrustPageKey = 'about' | 'contact' | 'privacy' | 'terms'

export interface TrustPageMeta {
  path: `/${TrustPageKey}`
  breadcrumbName: string
  pageName: string
  description: string
}

/**
 * Single source of truth for E-E-A-T trust pages (/about, /contact, /privacy, /terms).
 * Every description stays within 120–158 chars for clean SERP & social unfurl snippets.
 */
export const TRUST_PAGE_META: Record<TrustPageKey, TrustPageMeta> = {
  about: {
    path: '/about',
    breadcrumbName: 'About',
    pageName: `About ${siteConfig.name}`,
    description:
      'Meet the solo indie developer behind Quick MiniGames: hand-coded original browser games, daily puzzles, and classics — no downloads, no third-party trackers.',
  },
  contact: {
    path: '/contact',
    breadcrumbName: 'Contact',
    pageName: `Contact ${siteConfig.name}`,
    description:
      'Contact Quick MiniGames at hello@quickminigames.site for bug reports, game ideas, HTML5 game licensing, whitelabel embeds, or direct sponsorships.',
  },
  privacy: {
    path: '/privacy',
    breadcrumbName: 'Privacy Policy',
    pageName: `Privacy Policy — ${siteConfig.name}`,
    description:
      'How Quick MiniGames handles data: scores and streaks stay in your browser, with anonymous usage stats, optional leaderboards, and clear cookie policies.',
  },
  terms: {
    path: '/terms',
    breadcrumbName: 'Terms of Use',
    pageName: `Terms of Use — ${siteConfig.name}`,
    description:
      'The terms for using Quick MiniGames: free browser games, saved local progress, leaderboard and comment rules, moderation, advertising, and external links.',
  },
}

/**
 * Escapes `<` so embedded JSON-LD cannot prematurely terminate a `<script>` tag.
 */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

/**
 * Builds valid schema.org `@graph` JSON-LD for the 4 trust pages without emitting WebSite
 * (WebSite markup is reserved strictly for `/` by scripts/check-seo.mjs).
 */
export function buildTrustPageJsonLd(page: TrustPageKey): Record<string, unknown> {
  const meta = TRUST_PAGE_META[page]
  const pageUrl = `${siteConfig.url}${meta.path}`
  const orgId = `${siteConfig.url}/#organization`
  const authorId = `${siteConfig.url}/about#author`
  const contactPointId = `${siteConfig.url}/contact#contact-point`

  const contactPointNode: Record<string, unknown> = {
    '@type': 'ContactPoint',
    '@id': contactPointId,
    contactType: 'customer support',
    email: siteConfig.contactEmail,
    url: `${siteConfig.url}/contact`,
    availableLanguage: 'English',
  }

  const organizationNode: Record<string, unknown> = {
    '@type': 'Organization',
    '@id': orgId,
    name: siteConfig.name,
    url: siteConfig.url,
    email: siteConfig.contactEmail,
    founder: {
      '@type': 'Person',
      '@id': authorId,
      name: siteConfig.author,
      url: `${siteConfig.url}/about`,
    },
    contactPoint:
      page === 'contact'
        ? { '@id': contactPointId }
        : {
            '@type': 'ContactPoint',
            contactType: 'customer support',
            email: siteConfig.contactEmail,
            url: `${siteConfig.url}/contact`,
            availableLanguage: 'English',
          },
  }

  const breadcrumbNode: Record<string, unknown> = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteConfig.url },
      { '@type': 'ListItem', position: 2, name: meta.breadcrumbName, item: pageUrl },
    ],
  }

  if (page === 'about') {
    const authorNode: Record<string, unknown> = {
      '@type': 'Person',
      '@id': authorId,
      name: siteConfig.author,
      url: pageUrl,
      worksFor: { '@id': orgId },
    }
    const aboutPageNode: Record<string, unknown> = {
      '@type': 'AboutPage',
      '@id': `${pageUrl}#webpage`,
      name: meta.pageName,
      url: pageUrl,
      description: meta.description,
      inLanguage: 'en',
      about: { '@id': orgId },
      mainEntity: { '@id': orgId },
    }
    return {
      '@context': 'https://schema.org',
      '@graph': [aboutPageNode, organizationNode, authorNode, breadcrumbNode],
    }
  }

  if (page === 'contact') {
    const contactPageNode: Record<string, unknown> = {
      '@type': 'ContactPage',
      '@id': `${pageUrl}#webpage`,
      name: meta.pageName,
      url: pageUrl,
      description: meta.description,
      inLanguage: 'en',
      about: { '@id': orgId },
      mainEntity: { '@id': contactPointId },
    }
    return {
      '@context': 'https://schema.org',
      '@graph': [contactPageNode, organizationNode, contactPointNode, breadcrumbNode],
    }
  }

  const webPageNode: Record<string, unknown> = {
    '@type': 'WebPage',
    '@id': `${pageUrl}#webpage`,
    name: meta.pageName,
    url: pageUrl,
    description: meta.description,
    inLanguage: 'en',
    publisher: { '@id': orgId },
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [webPageNode, organizationNode, breadcrumbNode],
  }
}
