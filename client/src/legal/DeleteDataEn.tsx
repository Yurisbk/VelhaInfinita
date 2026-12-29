import { Link } from 'react-router-dom';
import DeleteMyData from '../components/DeleteMyData';
import { Code, ContactEmail, LegalPage, List, Section, linkClass } from './LegalPage';

// English translation of pages/ExcluirDados.tsx: change both together.
export function DeleteDataEn() {
  return (
    <LegalPage title="Delete my data" subtitle="Velha Infinita: website and Android app">
      <p className="mt-6">
        You can delete your data at any time, through any of the ways below. Each browser and each device has its own
        identifier: if you played on more than one, delete the data on each of them.
      </p>

      <Section id="no-app" title="In the Android app">
        <p>
          Open <strong className="text-fg">Profile</strong> and tap <strong className="text-fg">“Delete my
          data”</strong>. The app deletes your nickname, ELO and wins and losses from the server and then the nickname,
          the identifier and the consent stored on the device.
        </p>
      </Section>

      <Section id="no-site" title="On the website">
        <p>
          Use the button below or go to <Link to="/perfil" className={linkClass}>Profile</Link>, “Delete my data”. The
          website deletes the data linked to this browser from the server and then the <Code>ttt_player_id</Code>,{' '}
          <Code>ttt_player</Code> and <Code>ttt_consent</Code> cookies.
        </p>
        <div className="card">
          <DeleteMyData />
        </div>
      </Section>

      <Section id="por-email" title="By email">
        <p>
          Write to <ContactEmail /> with the subject “Delete my data” and the nickname you use in the game. We may ask for
          some information to confirm that the data is yours before deleting it.
        </p>
      </Section>

      <Section id="o-que-e-apagado" title="What is deleted">
        <List>
          <li>On the game server: identifier, nickname, ELO, wins and losses.</li>
          <li>On the website and in the app: the nickname, the identifier and the consent record.</li>
          <li>Games recorded without names stay in the statistics, because they are not linked to you.</li>
          <li>
            The access log in the server's memory (anonymized IP and approximate location) is not linked to you and goes
            away on its own: it is kept among the last 500 accesses and is lost when the server restarts.
          </li>
          <li>Data Google collects through ads and in-app purchases follows Google's privacy policy.</li>
        </List>
        <p>
          More details in the <Link to="/privacidade" className={linkClass}>privacy policy</Link>.
        </p>
      </Section>
    </LegalPage>
  );
}
