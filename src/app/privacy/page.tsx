import { ogImage } from '@/lib/og/ogImage'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ProsePage } from '@/components/ProsePage'
import { siteConfig } from '@/lib/siteConfig'
import { AUTH_ENABLED } from '@/lib/auth/flag'
import { ACCOUNT_POLICY, assertPolicyReadyForAuth } from '@/lib/auth/policy'
import { TRUST_PAGE_META, buildTrustPageJsonLd, serializeJsonLd } from '@/lib/seo/trustJsonLd'

// 로그인을 켠 빌드는 오너 칸(책임자·문의처·보유기간 확인·법 원문 대조)이 비면 여기서 실패한다(#418).
assertPolicyReadyForAuth(AUTH_ENABLED, ACCOUNT_POLICY)

export const metadata: Metadata = {
  title: 'Privacy Policy',
  alternates: { canonical: '/privacy' },
  description: TRUST_PAGE_META.privacy.description,
  // 페이지 openGraph는 layout 것을 덮는다 → siteName을 다시 준다(og:site_name 누락 방지)
  openGraph: {
    url: '/privacy',
    type: 'website',
    siteName: siteConfig.name,
    description: TRUST_PAGE_META.privacy.description,
    images: ogImage(),
  },
}

const P = ACCOUNT_POLICY
const privacyJsonLd = buildTrustPageJsonLd('privacy')

export default function PrivacyPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(privacyJsonLd) }} />
      <ProsePage page="privacy" kicker="Site policy" title="Privacy Policy">
      <p>Last updated: December 26, 2026</p>
      <p>
        This page describes, in plain language, what {siteConfig.name} stores and sends when you use
        it.{' '}
        {AUTH_ENABLED
          ? 'Signing in is optional; everything works without it.'
          : 'There is no sign-in yet; an optional one is being prepared, and everything will keep working without it.'}{' '}
        The site has no contact forms, so the list is short.
      </p>

      <h2>Data stored in your browser</h2>
      <p>
        Your game data is kept in your own browser&apos;s local storage (localStorage, plus
        sessionStorage for a few per-tab counters). {AUTH_ENABLED
          ? 'It is not sent to us unless you choose to sign in (see "Optional sign-in with Google" below).'
          : 'It is not sent to us.'} Depending on which games you play, this
        includes:
      </p>
      <ul>
        <li>best scores, times and per-game statistics (games played, wins, results);</li>
        <li>daily-puzzle progress and streaks, and which levels or puzzles you have solved;</li>
        <li>saved in-progress boards for games that can be resumed;</li>
        <li>your favourites, recently played games, achievements and the sound on/off setting;</li>
        <li>which emoji reactions you have already given on a game page;</li>
        <li>the nickname you last typed for a leaderboard or comment, so you do not retype it;</li>
        <li>a random anonymous visitor ID used for the page-view counts described below.</li>
      </ul>
      <p>
        You can remove all of this at any time by clearing this site&apos;s data in your browser
        settings. Doing so resets your scores and streaks, because there is no server copy
        {AUTH_ENABLED ? ' unless you have signed in' : ''}.
      </p>

      <h2>Anonymous usage statistics</h2>
      <p>
        When you open or leave a page, finish a game, or add a reaction, the site sends a small
        first-party event to its own server. It contains the page or game name, the event type (for
        example a view, a win or a loss), how long you stayed when you leave, the referring page if your browser provides one, and the random
        visitor ID mentioned above. Cloudflare adds the country your request came from. These events
        are written to Cloudflare Workers Analytics Engine and are used only to see which games are
        played and whether people come back. No name, email address or account ID is attached. Once
        sign-in is available, the only account-related detail an event carries is whether the visitor
        is signed in (yes or no). No third-party analytics script is loaded.
      </p>

      <h2>Leaderboards</h2>
      <p>
        Some games have weekly online leaderboards. If you choose to submit a score, the score and the
        display name you type (up to 16 characters, or &quot;Anon&quot; if left blank) are stored on
        the server and shown publicly on the leaderboard. Submitting is optional. Please do not use
        your real name or any personal information as your display name.
      </p>

      <h2>Comments and reactions</h2>
      <p>
        Game pages allow short anonymous comments. The name and text you post are stored and shown
        publicly on that game&apos;s page; links are not accepted. To limit spam, the server records
        your IP address together with the time of your most recent comment so it can enforce a short
        wait between posts. Emoji reactions are stored only as a running count per game — nothing
        identifying you is saved with them.
      </p>
      <p>
        If you want a leaderboard name or comment you posted removed, get in touch through the{' '}
        <Link href="/contact">contact page</Link> and say which page and
        what it said. Submitted names, scores or comments may also be removed at our discretion. How
        comments are moderated is described in the{' '}
        <Link href="/terms">terms of use</Link>.
      </p>

      <h2>Optional sign-in with Google</h2>
      {AUTH_ENABLED ? (
        <p>
          Sign-in is available on the <Link href="/account">Account page</Link>. Nothing in this
          section applies unless you choose to sign in there.
        </p>
      ) : (
        <p>
          Sign-in is not available yet. We are preparing it, and this section describes what will
          apply once it is turned on. Until then, none of the data in this section is collected.
        </p>
      )}
      <p>
        Every game, daily puzzle and leaderboard works without an account. Signing in only backs up
        your records so you can pick them up on another device, or restore them after clearing your
        browser. Everything below applies only to people who choose to sign in.
      </p>
      <p>
        <strong>What we keep.</strong>
      </p>
      <ul>
        <li>
          <strong>Your Google account&apos;s unique account ID.</strong> When you sign in, Google
          sends the site a short-lived sign-in token. Besides the unique account ID that Google
          assigns (a string of digits), that token also contains your name, email address and a link
          to your profile picture. The server reads the token only while checking that it really
          comes from Google and was issued for this site, keeps the account ID, and throws the rest
          away: we do not store or log your name, email address or profile picture, and we never ask
          Google for access to your contacts, files or any other data.
        </li>
        <li>
          <strong>A session cookie.</strong> One cookie named <code>__Host-sid</code> keeps you
          signed in. It holds a random value; our database keeps only a scrambled (hashed) version of
          it. It ends {P.sessionDays} days after you sign in, or as soon as you sign out.
        </li>
        <li>
          <strong>Your synced records.</strong> A copy of the records worth keeping from the list
          above: best scores and per-game statistics, daily-puzzle results and streaks, the dates you
          played, garden progress and the list of games you have played. Favourites, recently played
          games, sound settings, your leaderboard nickname and the visitor ID are not part of the
          account backup (the nickname and visitor ID are still used only as described in the other
          sections of this page). The copy is limited to 64 KB.
        </li>
        <li>When your account was created and when it was last used.</li>
        <li>
          <strong>On your device only.</strong> After you sign in, your browser keeps a short
          scrambled code made from your account ID (not the ID itself). If a different Google account
          later signs in on the same browser, we use it to ask before mixing the two accounts&apos;
          records. It is never sent to us, and it is removed when you clear the site&apos;s data.
        </li>
      </ul>
      <p>
        <strong>Why.</strong> Only to back up your records and keep them in step across your
        devices. This data is not used for advertising or ad targeting, not used to build analytics
        profiles, not used to send you email, and not linked to leaderboard entries or comments. We
        do not sell or share it.
      </p>
      <p>
        <strong>How long we keep it.</strong> The session cookie lasts {P.sessionDays} days. Your
        account and synced records are kept until you delete your account, and are deleted
        immediately when you do. Accounts that have not been used for {P.inactiveDeleteMonths} months
        are deleted automatically. Our database provider keeps a short internal recovery log (at most
        30 days), after which deleted data is gone from it as well.
      </p>
      <p>
        <strong>Your choices.</strong> On the Account page you can sign out (the records on your
        device stay where they are), download a copy of everything we hold about your account as a
        JSON file, or delete your account. Deleting removes the account, the session and the synced
        records from our server at once; the records on your device are not touched. You can also
        remove the site&apos;s access from your Google Account settings. If you cannot use the
        Account page, ask us through the contact details below.
      </p>
      <p>
        <strong>Your rights.</strong> You can ask to see (access), correct, delete, or stop the
        processing of your account data. Access is the download above. The synced records are copied
        from your own device, so they are corrected by playing on, or by deleting the account and
        signing in again; signing out stops all syncing from that device, and deleting the account
        stops processing entirely. A parent or legal guardian, or someone you have authorised, can
        make these requests on your behalf through the contact details below; we may ask for
        reasonable proof of that authority. We answer requests without undue delay.
      </p>
      <p>
        <strong>Leaderboards and comments are separate.</strong> Leaderboard entries and comments are
        not linked to your account, so deleting your account does not remove them. To have one
        removed, contact us as described in the comments section above.
      </p>
      <p>
        <strong>Service providers and international transfer.</strong> If you sign in, your data is
        processed by these companies, which may store it outside your country:
      </p>
      <ul>
        <li>
          <strong>Cloudflare, Inc.</strong> (United States; contact details in{' '}
          <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare&apos;s privacy policy</a>)
          hosts the site and its database. It receives the Google account ID, the session hash, the
          synced records and the account dates, to store and serve them for the backup service. It
          keeps them until you delete your account (plus the recovery log of at most 30 days
          described above). The data is sent over an encrypted connection when you sign in and
          each time your records sync, and may be processed on Cloudflare&apos;s network in the
          United States and other countries.
        </li>
        <li>
          <strong>Google LLC</strong> (United States; contact details in{' '}
          <a href="https://policies.google.com/privacy">Google&apos;s privacy policy</a>) runs the
          sign-in itself, in your browser on the Account page, under its own privacy policy. We do
          not send your records to Google. The Google sign-in script is loaded only on the Account
          page, and it may set its own cookies there.
        </li>
      </ul>
      <p>
        These transfers happen only because you chose to sign in, and are needed to provide the
        backup you asked for. You can refuse them simply by not signing in, or stop them by deleting
        your account; every game, daily puzzle and leaderboard keeps working without an account.
      </p>
      <p>
        <strong>How we protect it.</strong> We keep as little as possible (no name, email address,
        picture or password). Session cookies are random and our database stores only a hashed copy,
        so a database leak would not let anyone sign in as you. All traffic uses HTTPS, the server
        checks every sign-in token&apos;s signature and every change request&apos;s origin, and
        access to the database is limited to the site operator.
      </p>
      <p>
        <strong>Children.</strong> Sign-in is not intended for children under {P.minAge}. If you are
        under {P.minAge}, please do not sign in — every game works without it. If we learn that an
        account belongs to a child under {P.minAge}, we will delete it.
      </p>
      <p>
        <strong>Contact for personal data.</strong>{' '}
        {P.privacyOfficer && P.privacyContactEmail ? (
          <>
            The person responsible for personal data on this site is {P.privacyOfficer}. Requests
            about your data can be sent to{' '}
            <a href={`mailto:${P.privacyContactEmail}`}>{P.privacyContactEmail}</a>.
          </>
        ) : (
          <>
            Requests about your data can be emailed directly to{' '}
            <a href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a> or sent
            through the <Link href="/contact">contact page</Link>.
          </>
        )}
      </p>
      <p>
        <strong>If you are not satisfied.</strong> You can also contact your local data protection
        authority. In Korea, you can seek help from the Personal Information Infringement Report
        Center (privacy.kisa.or.kr, call 118) or the Personal Information Dispute Mediation Committee
        (kopico.go.kr, 1833-6972).
      </p>

      <h2>Cookies and advertising</h2>
      <p>
        The site itself sets no cookies unless you sign in. If you sign in, it sets the one session
        cookie described above, only to keep you signed in; it is not used for analytics or
        advertising. Display ads are currently disabled; if Google AdSense is enabled later, Google
        and its partners may use cookies or similar identifiers to serve ads,
        including ads based on your prior visits to this or other websites. You can opt out of
        personalised advertising at{' '}
        <a href="https://adssettings.google.com">Google Ads Settings</a>, or
        learn more about{' '}
        <a href="https://policies.google.com/technologies/partner-sites">
          how Google uses information from sites that use its services
        </a>
        . Where consent for personalised ads is required, such as in the EU, EEA and UK, it will be
        requested before such ads are shown.
      </p>

      <h2>Hosting and third parties</h2>
      <p>
        The site is hosted on Cloudflare, which also stores leaderboard entries, comments, reaction
        counts, the usage events described above and, if you sign in, your account and synced
        records. Like any web host, Cloudflare processes your IP address to deliver pages. Google
        AdSense may serve ads, and Google handles sign-in, as described above. We do not sell your
        data.
      </p>

      <h2>Children</h2>
      <p>
        This is a general-audience site and is not directed to children under 13. We do not knowingly
        collect personal information from children. Sign-in has its own age limit, described above.
      </p>

      <h2>California privacy rights (CCPA / CPRA)</h2>
      <p>
        We do not sell personal information and do not share personal information for
        cross-context behavioural advertising while display ads remain disabled. If Google AdSense
        is enabled in the future, California visitors will be provided with opt-out controls for
        personalised advertising via Google Ads Settings and applicable browser signals. California
        residents may request access to or deletion of any optional account data by emailing{' '}
        <a href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a>.
      </p>

      <h2>Changes and contact</h2>
      <p>
        This page will be updated when what the site stores changes, and the date above will change
        with it. Questions or privacy requests? Email us directly at{' '}
        <a href={`mailto:${siteConfig.contactEmail}`}>{siteConfig.contactEmail}</a> or reach us via
        the <Link href="/contact">contact page</Link>.
      </p>
    </ProsePage>
    </>
  )
}
