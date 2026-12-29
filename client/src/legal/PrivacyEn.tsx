import { Link } from 'react-router-dom';
import { CONTROLLER_NAME, PENDING, POLICY_VERSION_EN } from './config';
import { Code, ContactEmail, LegalPage, List, Pending, Section, linkClass } from './LegalPage';

// English translation of pages/Privacidade.tsx: change both together. LGPD is Brazil's data protection law.
export function PrivacyEn() {
  return (
    <LegalPage title="Privacy policy" subtitle={`Version of ${POLICY_VERSION_EN}`}>
      <p className="mt-6">
        This policy explains what data the Velha Infinita game processes on the website, in the Android app and on the
        game server, what for, with whom, for how long, and how you can ask for it to be deleted.
      </p>
      <p className="mt-3 text-sm text-fg/60">
        This is a translation of the Portuguese policy. If the two differ, the Portuguese version prevails.
      </p>

      <div className="card mt-8 text-sm leading-6 space-y-2">
        <p className="font-bold text-fg">In short</p>
        <List>
          <li>
            There is no sign-up: you choose a nickname and, when you accept the privacy notice, you get a random
            identifier.
          </li>
          <li>
            Online and ranked games only after you accept. Without accepting, on the website, you can still play local
            and against the CPU.
          </li>
          <li>
            Even before you accept, the server estimates your approximate location from your IP address, keeps only the
            anonymized IP and uses the IP for about 1 minute to protect itself against abuse.
          </li>
          <li>The website has no ads and no third-party cookies.</li>
          <li>The Android app shows Google ads, always non-personalized.</li>
          <li>
            You can delete your data whenever you want, in the app, on the website or by email:{' '}
            <Link to="/excluir-dados" className={linkClass}>see how to delete it</Link>.
          </li>
        </List>
      </div>

      <Section id="controlador" title="Who is responsible">
        <p>
          Data controller: {CONTROLLER_NAME === PENDING ? <Pending /> : <strong className="text-fg">{CONTROLLER_NAME}</strong>}.
          Contact for privacy matters: <ContactEmail />.
        </p>
      </Section>

      <Section id="site" title="On the website">
        <p>The website stores three first-party cookies, valid for 1 year:</p>
        <List>
          <li>
            <Code>ttt_player_id</Code>: a random identifier created when you accept the privacy notice, used for the
            leaderboard and for deleting your data.
          </li>
          <li><Code>ttt_player</Code>: the nickname you chose.</li>
          <li><Code>ttt_consent</Code>: the record that you accepted the privacy notice.</li>
        </List>
        <p>
          There are no third-party cookies, ads or third-party analytics tools. Fonts, images and scripts are served by
          the website itself. The admin dashboard, used only by the team, keeps the administrator session in the
          browser's <Code>sessionStorage</Code>, which is cleared when the tab is closed.
        </p>
        <p>
          The language and theme you choose are kept in this browser's <Code>localStorage</Code> (<Code>ttt_lang</Code>{' '}
          and <Code>ttt_theme</Code>). These preferences are stored even before you accept, never leave the browser and
          are not tied to you.
        </p>
        <p>
          When a local or CPU game ends, the website sends the server only the result (mode, winner, moves, duration,
          difficulty and, against the CPU, which symbol you played, to know whether you won), without a name and without
          an identifier, for statistics. This happens even without your acceptance, because the result is not tied to
          you.
        </p>
      </Section>

      <Section id="app" title="In the Android app">
        <List>
          <li>The nickname and the random identifier stay on the device and in the Android backup.</li>
          <li>
            The app shows Google AdMob ads and <strong className="text-fg">always requests non-personalized
            ads</strong>. This holds even if Google's consent form, shown in the European Union, the United Kingdom and
            Switzerland, mentions personalization: the app does not use personalized ads for anyone.
          </li>
          <li>
            To show and measure ads and to prevent fraud, Google's ads SDK collects the IP address, app and device
            information, interactions with the app and with the ads, diagnostic data and identifiers such as the App Set
            ID and, on older Android versions, the advertising ID.
          </li>
          <li>
            The ads SDK only starts after you accept the app's privacy notice. If you buy “Remove ads”, the ads SDK is
            not started and no more data is sent to AdMob.
          </li>
          <li>
            The purchase is processed by Google Play. The app does not receive your payment details and does not send
            the purchase to the game server.
          </li>
          <li>
            The Google Play billing library may send technical diagnostic data to Google, including for people who
            bought.
          </li>
        </List>
      </Section>

      <Section id="servidor" title="On the game server (website and app)">
        <List>
          <li>
            Operation: when they open, the website and the app call the server to wake it up, because it sleeps when no
            one is playing. This call happens before you accept and carries no nickname or identifier.
          </li>
          <li>
            Online games (room with a friend, quick match and ranked), only after you accept: the nickname is sent so
            your opponent can see it, and stays only in the server's memory while the room exists. The game is recorded
            without a name and without an identifier, with only mode, winner, moves, duration and whether someone left.
          </li>
          <li>
            Ranked games, only after you accept: the server stores the random identifier, the nickname, the ELO and the
            wins and losses. The nickname and the ELO appear on the public leaderboard.
          </li>
          <li>
            Approximate location, including before you accept: on each access, the server estimates country, region and
            city from the IP address, using a database kept on the server itself, without sending the IP to anyone. It
            keeps only this estimate, the anonymized IP (without its last part), the kind of page accessed and the time,
            only in memory and among the last 500 accesses: older ones are discarded and everything is lost when the
            server restarts. With little traffic, this can last a few days. The full IP is not stored, and this record
            is not tied to the nickname or the identifier.
          </li>
          <li>
            Security, including before you accept: the IP address is also used, only in memory and for about 1 minute,
            to limit excessive requests and protect the server against abuse.
          </li>
        </List>
      </Section>

      <Section id="finalidades" title="What we use it for and on which legal basis">
        <p>Each use of the data has a legal basis under the LGPD:</p>
        <List>
          <li>
            <strong className="text-fg">Consent (Art. 7, I)</strong>, given when you accept the privacy notice on the
            website or in the app: nickname and random identifier, online games, leaderboard with ELO, wins and losses
            and, in the app, showing ads. You can withdraw your consent at any time by deleting your data (
            <Link to="/excluir-dados" className={linkClass}>see how to delete it</Link>).
          </li>
          <li>
            <strong className="text-fg">Legitimate interest (Art. 7, IX)</strong>: aggregate usage statistics
            (approximate location from the anonymized IP and the nameless result of local and CPU games), security and
            abuse prevention (request limits by IP, only in memory) and technical operation of the server (the call that
            wakes it up). These uses happen even before you accept, use the minimum data, are not tied to your nickname
            or identifier and are not used for profiling. You can object to them by email at <ContactEmail />; since
            they are needed for the server to run securely, honoring the objection may require you to stop using the
            game.
          </li>
        </List>
        <p>
          In the Android app, acceptance is required to use the app. On the website, without accepting you can still
          play local and against the CPU.
        </p>
      </Section>

      <Section id="compartilhamento" title="Who the data is shared with">
        <List>
          <li>We do not sell your data.</li>
          <li>Google: ads (AdMob) and purchases (Google Play) in the Android app.</li>
          <li>
            Processors that handle data on our behalf: Vercel (website hosting), Render (game server hosting) and the
            MongoDB database provider (<Pending />).
          </li>
          <li>Other players see your nickname in the game and, if you play ranked, on the public leaderboard with your ELO.</li>
        </List>
        <p>
          International transfer: these providers may process data outside Brazil, for example in the United States.
          This transfer follows Art. 33 of the LGPD.
        </p>
      </Section>

      <Section id="criancas" title="Children and teenagers">
        <p>
          Velha Infinita is intended for people aged 13 or older and is not made for children. We do not run
          profile-based advertising: the app's ads are always non-personalized, for everyone. Teenagers' data is
          processed in their best interest (Art. 14 of the LGPD): only the minimum for the game to work, with no
          advertising profile.
        </p>
      </Section>

      <Section id="retencao" title="How long we keep it">
        <List>
          <li>Website cookies: 1 year from acceptance, or until you delete your data or clear the browser's cookies.</li>
          <li>App data on the device: until you delete your data in the app, clear the app's data or uninstall it.</li>
          <li>Identifier, nickname, ELO, wins and losses on the server: until you ask for deletion.</li>
          <li>Games recorded without names: kept for statistics and not tied to you.</li>
          <li>Nickname during an online game: only in the server's memory, while the room exists.</li>
          <li>
            Approximate location and anonymized IP: only in the server's memory, among the last 500 accesses, until they
            are discarded or the server restarts. With little traffic, this can last a few days.
          </li>
          <li>IP used against abuse: only in the server's memory, for about 1 minute.</li>
        </List>
      </Section>

      <Section id="direitos" title="Your rights">
        <p>
          Under the LGPD (Art. 18), you can ask for confirmation that we process your data, access to it, correction,
          anonymization, blocking or deletion of unnecessary data, portability, deletion of the data processed with
          your consent, information about who we share it with, information about the option of not consenting, and
          withdrawal of consent.
        </p>
        <p>To exercise these rights:</p>
        <List>
          <li>in the app: Profile, “Delete my data”;</li>
          <li>
            on the website: Profile, “Delete my data”, or the{' '}
            <Link to="/excluir-dados" className={linkClass}>Delete my data</Link> page;
          </li>
          <li>by email: <ContactEmail />.</li>
        </List>
        <p>
          You can also object to processing based on legitimate interest (Art. 18, § 2), by email at <ContactEmail />.
          If you do not give your consent, on the website you can still play local and against the CPU; in the app, the
          app cannot be used.
        </p>
        <p>
          You can also file a complaint with Brazil's National Data Protection Authority (ANPD):{' '}
          <a href="https://www.gov.br/anpd" className={linkClass} rel="noopener noreferrer">www.gov.br/anpd</a>.
        </p>
      </Section>

      <Section id="alteracoes" title="Changes to this policy">
        <p>
          When this policy changes, the new version will be published on this page with the updated date at the top.
        </p>
      </Section>
    </LegalPage>
  );
}
