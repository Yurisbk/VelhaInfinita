import { Link } from 'react-router-dom';
import DeleteMyData from '../components/DeleteMyData';
import { Code, ContactEmail, LegalPage, List, Section, linkClass } from '../legal/LegalPage';
import { DeleteDataEn } from '../legal/DeleteDataEn';
import { useI18n } from '../i18n/I18nContext';

export default function ExcluirDados() {
  return useI18n().lang === 'en' ? <DeleteDataEn /> : <ExcluirDadosPt />;
}

// English version in legal/DeleteDataEn.tsx: change both together.
function ExcluirDadosPt() {
  return (
    <LegalPage title="Excluir meus dados" subtitle="Velha Infinita: site e app Android">
      <p className="mt-6">
        Você pode apagar seus dados a qualquer momento, por qualquer um dos caminhos abaixo. Cada navegador e cada
        aparelho tem o próprio identificador: se jogou em mais de um, faça a exclusão em cada um deles.
      </p>

      <Section id="no-app" title="No app Android">
        <p>
          Abra <strong className="text-fg">Perfil</strong> e toque em <strong className="text-fg">“Excluir meus
          dados”</strong>. O app apaga do servidor seu apelido, ELO e vitórias e derrotas e, em seguida, o apelido, o
          identificador e o consentimento guardados no aparelho.
        </p>
      </Section>

      <Section id="no-site" title="No site">
        <p>
          Use o botão abaixo ou vá em <Link to="/perfil" className={linkClass}>Perfil</Link>, “Excluir meus dados”. O
          site apaga do servidor os dados ligados a este navegador e, depois, os cookies <Code>ttt_player_id</Code>,{' '}
          <Code>ttt_player</Code> e <Code>ttt_consent</Code>.
        </p>
        <div className="card">
          <DeleteMyData />
        </div>
      </Section>

      <Section id="por-email" title="Por e-mail">
        <p>
          Escreva para <ContactEmail /> com o assunto “Excluir meus dados” e o apelido que você usa no jogo. Podemos pedir
          alguma informação para confirmar que os dados são seus antes de apagar.
        </p>
      </Section>

      <Section id="o-que-e-apagado" title="O que é apagado">
        <List>
          <li>No servidor do jogo: identificador, apelido, ELO, vitórias e derrotas.</li>
          <li>No site e no app: o apelido, o identificador e o registro do consentimento.</li>
          <li>
            Partidas registradas sem nome continuam nas estatísticas, porque não são ligadas a você.
          </li>
          <li>
            O registro de acesso na memória do servidor (IP anonimizado e localização aproximada) não é ligado a você e
            some sozinho: fica entre os últimos 500 acessos e se perde quando o servidor reinicia.
          </li>
          <li>
            Os dados que o Google coleta pelos anúncios e pelas compras no app seguem a política de privacidade do
            Google.
          </li>
        </List>
        <p>
          Mais detalhes na <Link to="/privacidade" className={linkClass}>política de privacidade</Link>.
        </p>
      </Section>
    </LegalPage>
  );
}
