import { ogImage } from '@/lib/og/ogImage'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ProsePage } from '@/components/ProsePage'
import { CATEGORY_TINT } from '@/components/home/SeedCard'
import { siteConfig } from '@/lib/siteConfig'
import { TRUST_PAGE_META, buildTrustPageJsonLd, serializeJsonLd } from '@/lib/seo/trustJsonLd'

export const metadata: Metadata = {
  title: 'Contact',
  alternates: { canonical: '/contact' },
  description: TRUST_PAGE_META.contact.description,
  // 페이지 openGraph는 layout 것을 덮는다 → siteName을 다시 준다(og:site_name 누락 방지)
  openGraph: {
    url: '/contact',
    type: 'website',
    siteName: siteConfig.name,
    description: TRUST_PAGE_META.contact.description,
    images: ogImage(),
  },
}

const contactJsonLd = buildTrustPageJsonLd('contact')

const mailto = (subject: string) =>
  `mailto:${siteConfig.contactEmail}?subject=${encodeURIComponent(subject)}`

export default function ContactPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(contactJsonLd) }} />
      <ProsePage
      page="contact"
      kicker="Say hello"
      title="Contact"
      art={{ mascot: 'bomi-deliver', wash: CATEGORY_TINT.Skill.wash }}
    >
      <p>
        {siteConfig.name} is designed, programmed, and maintained by one independent developer (
        <strong>{siteConfig.author}</strong>). Every email goes straight to my personal inbox—there
        is no third-party ticket system, no outsourced support desk, and no contact form wrapped in
        marketing trackers.
      </p>
      <p>
        The fastest way to reach me is by email at{' '}
        <a href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a>. I read every
        message personally and aim to reply within one to two business days.
      </p>

      <h2>Choose the right inquiry track</h2>
      <p>
        Using a clear subject line helps me respond with the right details on the first reply. Pick
        whichever track below matches your note:
      </p>

      <ul>
        <li>
          <strong>Bug reports &amp; gameplay fixes:</strong> Spotted a broken layout, stuck board,
          or unexpected score? Send a{' '}
          <a href={mailto('[Bug Report] Quick MiniGames')}>prefilled bug report email</a> with the
          game title, whether you played standard or daily mode, what you expected versus what
          happened, and your device plus browser (for example, iPhone Safari or desktop Chrome).
          Those four details let me reproduce the edge case and patch the rules engine quickly.
        </li>
        <li>
          <strong>Game ideas &amp; rule corrections:</strong> Have a compact puzzle mechanic you
          would love to play in two minutes, or noticed a rule description, strategy tip, or FAQ
          answer that does not match how a game actually plays? Send a{' '}
          <a href={mailto('[Game Idea / Correction] Quick MiniGames')}>
            game suggestion or correction email
          </a>
          . Player notes directly shape which original games get built next and how guides are
          updated.
        </li>
        <li>
          <strong>B2B HTML5 game licensing &amp; whitelabel embeds:</strong> Looking to embed a
          fast, zero-tracker HTML5 game on your portal, newsletter, classroom platform, or branded
          campaign? Review our transparent tiers, verified sub-100KB bundle specs, and one-click
          brief builder on the <Link href="/licensing">HTML5 Licensing page</Link>, or send a{' '}
          <a href={mailto('[HTML5 Licensing] Inquiry')}>direct licensing inquiry</a> with your target
          title, domain, and launch window.
        </li>
        <li>
          <strong>Direct sponsorships &amp; studio collaborations:</strong> Want to run a clean,
          weekly static sponsorship slot (zero external scripts, zero tracking pixels,{' '}
          <code>rel=&quot;sponsored noopener&quot;</code>) or propose an independent creative
          collaboration? Check the <Link href="/licensing#sponsor">direct sponsor specs</Link> or
          send a <a href={mailto('[Direct Sponsor] Sponsorship Inquiry')}>sponsorship email</a> to
          request current availability and an honest recent traffic snapshot.
        </li>
      </ul>

      <h2>How this studio operates</h2>
      <p>
        {siteConfig.name} is built around a quiet, player-first standard: games open immediately
        without sign-ups or downloads, there are no third-party form widgets collecting your email
        into a newsletter funnel, and display ads remain turned off so pages stay fast and
        uncluttered. Commercial licensing and static direct sponsorships help fund new original
        games without compromising that experience.
      </p>
      <p>
        If you simply enjoy playing the free games and want to leave an optional personal tip, a
        plain external Ko-fi link sits at the bottom of the site—whereas any commercial embed,
        branded reskin, or sponsorship always goes through email with a clear written scope.
      </p>

      <h2>Helpful links before you write</h2>
      <p>
        For details on what data stays on your device and how anonymous page views are counted, read
        the <Link href="/privacy">privacy policy</Link>. For site usage guidelines and content
        ownership, see the <Link href="/terms">terms of use</Link>, or learn more about how the
        games are engineered and tested on the <Link href="/about">about page</Link>.
      </p>
    </ProsePage>
    </>
  )
}
