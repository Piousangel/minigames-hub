import { ogImage } from '@/lib/og/ogImage'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ProsePage } from '@/components/ProsePage'
import { siteConfig } from '@/lib/siteConfig'
import { AUTH_ENABLED } from '@/lib/auth/flag'
import { ACCOUNT_POLICY, assertPolicyReadyForAuth } from '@/lib/auth/policy'
import { TRUST_PAGE_META, buildTrustPageJsonLd, serializeJsonLd } from '@/lib/seo/trustJsonLd'

// 로그인을 켠 빌드는 오너 칸이 비면 실패한다(#418, privacy와 같은 관문).
assertPolicyReadyForAuth(AUTH_ENABLED, ACCOUNT_POLICY)

export const metadata: Metadata = {
  title: 'Terms of Use',
  alternates: { canonical: '/terms' },
  description: TRUST_PAGE_META.terms.description,
  // 페이지 openGraph는 layout 것을 덮는다 → siteName을 다시 준다(og:site_name 누락 방지)
  openGraph: {
    url: '/terms',
    type: 'website',
    siteName: siteConfig.name,
    description: TRUST_PAGE_META.terms.description,
    images: ogImage(),
  },
}

const termsJsonLd = buildTrustPageJsonLd('terms')

export default function TermsPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(termsJsonLd) }} />
      <ProsePage page="terms" kicker="Site policy" title="Terms of Use">
      <p>Last updated: December 27, 2026</p>
      <p>
        These terms explain how {siteConfig.name} may be used. By using the site, you agree to them.
      </p>

      <h2>The games</h2>
      <p>
        All games are provided free of charge, &quot;as is&quot;, for personal entertainment. There is
        no guarantee that any game, daily puzzle or leaderboard will always be available, free of bugs,
        or suitable for any particular purpose, and games may be changed, rebalanced or removed at any
        time.
      </p>

      <h2>Your saved progress</h2>
      <p>
        Scores, streaks and other progress are saved in your own browser. Unless you have signed in
        (see below), clearing your browser data, switching browsers or devices, or using a private
        window will lose or hide that progress, and it cannot be restored from the site. See the{' '}
        <Link href="/privacy">privacy policy</Link> for what is stored.
      </p>

      <h2>Optional account</h2>
      {AUTH_ENABLED ? (
        <p>
          You can sign in with a Google account on the <Link href="/account">Account page</Link>.
        </p>
      ) : (
        <p>
          Sign-in is not available yet. Once it is turned on, the rules in this section apply to
          people who choose to sign in.
        </p>
      )}
      <p>
        An account is optional and is only a backup of your records: every game works the same
        without one. Sign-in is not intended for children under {ACCOUNT_POLICY.minAge}. Please use
        only your own Google account. We try to keep the backup safe and accurate, but it is provided
        &quot;as is&quot; like the rest of the site, and we cannot promise that every record will
        always be restored.
      </p>
      <p>
        You can sign out, download your data or delete your account at any time on the Account page.
        Deleting your account removes it and its synced records from our server immediately and
        cannot be undone; the records on your device are not touched. An account that has not been
        used for {ACCOUNT_POLICY.inactiveDeleteMonths} months is deleted automatically, as the privacy
        policy says. We may also delete an account used to abuse the site (for example to flood the
        server with automated requests). Leaderboard entries and comments are not linked to
        accounts, so deleting an account does not remove them. What an account stores is
        described in the <Link href="/privacy">privacy policy</Link>.
      </p>

      <h2>Leaderboards, comments and reactions</h2>
      <p>
        Leaderboard names, scores and comments you submit are shown publicly. Do not submit names or
        comments that are offensive, harassing, impersonate someone else, advertise anything, or
        contain personal information about yourself or anyone else. Do not submit scores you did not
        earn by playing, and do not use scripts or automated tools to post scores, comments or
        reactions. Any name, score, comment or reaction may be removed at our discretion and without
        notice.
      </p>

      <h2>How comments are moderated</h2>
      <p>
        Comments are not linked to accounts and there is no manual pre-approval queue, but every
        submission passes automated server-side checks before it is posted: text is capped at 240
        characters, both the name and comment body pass an automated profanity, hate-speech, and
        adult/gambling spam filter, direct and obfuscated web links are rejected, the same
        connection can post at most once every 30 seconds, and a hidden form field filters out
        automated spam. Every posted comment also includes a one-click <strong>Report</strong> link
        that opens a prefilled removal-request email to{' '}
        <a href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a> (or you can
        email us via the <Link href="/contact">contact page</Link>). Comments that break the rules
        above are removed when we find them or when someone reports them.
      </p>

      <h2>Content</h2>
      <p>
        The games, text and graphics on this site are original work created for it. Some games are
        versions of traditional or widely known game concepts (such as solitaire, sliding-tile puzzles
        or chess); no artwork or code belonging to other games or companies is used, and games are
        named with generic or original titles. Where a page mentions another product by name, it is
        only to describe the kind of game, and no affiliation or endorsement is implied. If you
        believe something on the site infringes your rights, please tell us through the{' '}
        <Link href="/contact">contact page</Link> and we will review it
        promptly.
      </p>

      <h2>Advertising and links</h2>
      <p>
        Display ads are currently disabled; if ads from third-party networks such as Google AdSense
        are enabled later, or when the site links to other websites, we are not responsible for the
        content of ads or external sites.
      </p>
      <p>
        Where ads appear, they are placed only in the page content around the game — for example
        below the rules and FAQ — and never inside a game board or play area, on top of game
        controls, or in pop-ups that interrupt play. Ads are not placed in a way that encourages
        accidental clicks, and we never ask anyone to click on them.
      </p>

      <h2>Changes</h2>
      <p>
        These terms may be updated from time to time; the date above shows the latest version.
        Continued use of the site after a change means you accept the updated terms. Questions can be
        sent through the <Link href="/contact">contact page</Link>.
      </p>
    </ProsePage>
    </>
  )
}
