import { Link } from 'react-router-dom';
import { CONTROLLER_NAME, PENDING, POLICY_VERSION } from '../legal/config';
import { Code, ContactEmail, LegalPage, List, Section, linkClass } from '../legal/LegalPage';
import { PrivacyEn } from '../legal/PrivacyEn';
import { useI18n } from '../i18n/I18nContext';

export default function Privacidade() {
  return useI18n().lang === 'en' ? <PrivacyEn /> : <PrivacidadePt />;
}

// Content mirrors mobile/PUBLICACAO.md (sections 4, 6 and 7) and the English version in legal/PrivacyEn.tsx:
// change them together.
function PrivacidadePt() {
  return (
    <LegalPage title="Política de privacidade" subtitle={`Versão de ${POLICY_VERSION}`}>
      <p className="mt-6">
        Esta política explica quais dados o jogo Velha Infinita trata no site, no app Android e no servidor do jogo, para
        quê, com quem, por quanto tempo e como você pode pedir a exclusão.
      </p>

      <div className="card mt-8 text-sm leading-6 space-y-2">
        <p className="font-bold text-fg">Em resumo</p>
        <List>
          <li>
            Não há cadastro: você escolhe um apelido e, ao aceitar o aviso de privacidade, recebe um identificador
            aleatório.
          </li>
          <li>
            Partidas online e ranqueadas só depois do aceite. Sem aceitar, no site, você ainda pode jogar local e contra
            a CPU.
          </li>
          <li>
            Mesmo antes do aceite, o servidor estima a localização aproximada pelo IP, guarda só o IP anonimizado e usa o
            IP por cerca de 1 minuto para se proteger contra abuso.
          </li>
          <li>O site não tem anúncios nem cookies de terceiros.</li>
          <li>O app Android mostra anúncios do Google, sempre não personalizados.</li>
          <li>
            Você pode apagar seus dados quando quiser, no app, no site ou por e-mail:{' '}
            <Link to="/excluir-dados" className={linkClass}>veja como excluir</Link>.
          </li>
        </List>
      </div>

      <Section id="controlador" title="Quem é o responsável">
        <p>
          Controlador dos dados: <strong className={CONTROLLER_NAME === PENDING ? 'text-warn' : 'text-fg'}>{CONTROLLER_NAME}</strong>.
          Contato para assuntos de privacidade: <ContactEmail />.
        </p>
      </Section>

      <Section id="site" title="No site">
        <p>O site guarda três cookies próprios, válidos por 1 ano:</p>
        <List>
          <li>
            <Code>ttt_player_id</Code>: identificador aleatório criado quando você aceita o aviso de privacidade, usado
            no ranking e na exclusão dos dados.
          </li>
          <li><Code>ttt_player</Code>: o apelido que você escolheu.</li>
          <li><Code>ttt_consent</Code>: o registro de que você aceitou o aviso de privacidade.</li>
        </List>
        <p>
          Não há cookies de terceiros, anúncios nem ferramentas de análise de terceiros. Fontes, imagens e scripts são
          servidos pelo próprio site. O painel administrativo, de uso exclusivo da equipe, guarda a sessão do
          administrador no <Code>sessionStorage</Code> do navegador, que é apagado quando a aba é fechada.
        </p>
        <p>
          O idioma e o tema que você escolher ficam no <Code>localStorage</Code> deste navegador (<Code>ttt_lang</Code> e{' '}
          <Code>ttt_theme</Code>). Essas preferências são guardadas mesmo antes do aceite, não saem do navegador e não
          são ligadas a você.
        </p>
        <p>
          Quando termina uma partida local ou contra a CPU, o site envia ao servidor só o resultado (modo, vencedor,
          jogadas, duração, dificuldade e, contra a CPU, com qual símbolo você jogou, para saber se você venceu), sem nome e sem identificador, para estatística. Isso acontece mesmo sem o
          aceite, porque o resultado não é ligado a você.
        </p>
      </Section>

      <Section id="app" title="No app Android">
        <List>
          <li>O apelido e o identificador aleatório ficam no aparelho e no backup do Android.</li>
          <li>
            O app mostra anúncios do Google AdMob e <strong className="text-fg">sempre pede anúncios não
            personalizados</strong>. Isso vale mesmo que o formulário de consentimento do Google, exibido na União
            Europeia, no Reino Unido e na Suíça, mencione personalização: o app não usa anúncios personalizados para
            ninguém.
          </li>
          <li>
            Para exibir e medir os anúncios e prevenir fraude, o SDK de anúncios do Google coleta o endereço IP,
            informações do app e do aparelho, interações com o app e com os anúncios, dados de diagnóstico e
            identificadores como o App Set ID e, em versões antigas do Android, o ID de publicidade.
          </li>
          <li>
            O SDK de anúncios só é iniciado depois que você aceita o aviso de privacidade do app. Quem compra “Remover
            anúncios” não tem o SDK de anúncios iniciado e deixa de ter dados enviados ao AdMob.
          </li>
          <li>
            A compra é processada pelo Google Play. O app não recebe seus dados de pagamento e não envia a compra ao
            servidor do jogo.
          </li>
          <li>
            A biblioteca de compras do Google Play pode enviar dados técnicos de diagnóstico ao Google, inclusive para
            quem comprou.
          </li>
        </List>
      </Section>

      <Section id="servidor" title="No servidor do jogo (site e app)">
        <List>
          <li>
            Funcionamento: ao abrir, o site e o app fazem uma chamada ao servidor para acordá-lo, porque ele dorme quando
            ninguém joga. Essa chamada acontece antes do aceite e não leva apelido nem identificador.
          </li>
          <li>
            Partidas online (sala com amigo, partida rápida e ranqueada), só depois do aceite: o apelido é enviado para
            aparecer ao adversário e fica só na memória do servidor enquanto a sala existir. A partida é registrada sem
            nome e sem identificador, só com modo, vencedor, jogadas, duração e se houve abandono.
          </li>
          <li>
            Partida ranqueada, só depois do aceite: o servidor guarda o identificador aleatório, o apelido, o ELO e as
            vitórias e derrotas. O apelido e o ELO aparecem no ranking público.
          </li>
          <li>
            Localização aproximada, inclusive antes do aceite: a cada acesso, o servidor estima país, região e cidade
            pelo endereço IP, com uma base de dados que fica no próprio servidor, sem enviar o IP a ninguém. Ele guarda
            só essa estimativa, o IP anonimizado (sem a parte final), o tipo de página acessada e o horário, apenas na
            memória e entre os últimos 500 acessos: os mais antigos são descartados e tudo se perde quando o servidor
            reinicia. Com pouco movimento, isso pode durar alguns dias. O IP completo não é guardado, e esse registro
            não é ligado ao apelido nem ao identificador.
          </li>
          <li>
            Segurança, inclusive antes do aceite: o endereço IP também é usado, só na memória e por cerca de 1 minuto,
            para limitar o excesso de requisições e proteger o servidor contra abuso.
          </li>
        </List>
      </Section>

      <Section id="finalidades" title="Para que usamos e com que base legal">
        <p>Cada uso dos dados tem uma base legal da LGPD:</p>
        <List>
          <li>
            <strong className="text-fg">Consentimento (Art. 7º, I)</strong>, dado ao aceitar o aviso de privacidade
            no site ou no app: apelido e identificador aleatório, partidas online, ranking com ELO, vitórias e derrotas
            e, no app, a exibição de anúncios. Você pode retirar o consentimento a qualquer momento excluindo seus dados
            (<Link to="/excluir-dados" className={linkClass}>veja como excluir</Link>).
          </li>
          <li>
            <strong className="text-fg">Legítimo interesse (Art. 7º, IX)</strong>: estatística de uso agregada
            (localização aproximada pelo IP anonimizado e resultado sem nome das partidas locais e contra a CPU),
            segurança e prevenção de abuso (limite de requisições pelo IP, só na memória) e funcionamento técnico do
            servidor (a chamada que o acorda). Esses usos acontecem mesmo antes do aceite, usam o mínimo de dados, não
            são ligados ao seu apelido nem ao identificador e não servem para traçar perfil. Você pode se opor a eles
            pelo e-mail <ContactEmail />; como são necessários para o servidor funcionar com segurança, atender à
            oposição pode exigir que você deixe de usar o jogo.
          </li>
        </List>
        <p>
          No app Android, o aceite é necessário para usar o app. No site, sem o aceite você ainda pode jogar local e
          contra a CPU.
        </p>
      </Section>

      <Section id="compartilhamento" title="Com quem os dados são compartilhados">
        <List>
          <li>Não vendemos seus dados.</li>
          <li>Google: anúncios (AdMob) e compras (Google Play) no app Android.</li>
          <li>
            Operadores que tratam dados em nosso nome: Vercel (hospedagem do site), Render (hospedagem do servidor do
            jogo) e o provedor do banco de dados MongoDB (<strong className="text-warn">{PENDING}</strong>).
          </li>
          <li>Outros jogadores veem seu apelido na partida e, se você jogar a ranqueada, no ranking público com o ELO.</li>
        </List>
        <p>
          Transferência internacional: esses provedores podem tratar dados fora do Brasil, por exemplo nos Estados
          Unidos. Essa transferência segue o Art. 33 da LGPD.
        </p>
      </Section>

      <Section id="criancas" title="Crianças e adolescentes">
        <p>
          A Velha Infinita é destinada a pessoas com 13 anos ou mais e não é feita para crianças. Não fazemos publicidade
          baseada em perfil: os anúncios do app são sempre não personalizados, para todos. Os dados de adolescentes são
          tratados no seu melhor interesse (Art. 14 da LGPD): só o mínimo para o jogo funcionar, sem perfil de
          publicidade.
        </p>
      </Section>

      <Section id="retencao" title="Por quanto tempo guardamos">
        <List>
          <li>Cookies do site: 1 ano a partir do aceite, ou até você excluir seus dados ou limpar os cookies do navegador.</li>
          <li>Dados do app no aparelho: até você excluir seus dados no app, limpar os dados do app ou desinstalá-lo.</li>
          <li>Identificador, apelido, ELO, vitórias e derrotas no servidor: até você pedir a exclusão.</li>
          <li>Partidas registradas sem nome: ficam para estatística e não são ligadas a você.</li>
          <li>Apelido durante uma partida online: só na memória do servidor, enquanto a sala existir.</li>
          <li>
            Localização aproximada e IP anonimizado: só na memória do servidor, entre os últimos 500 acessos, até serem
            descartados ou o servidor reiniciar. Com pouco movimento, isso pode durar alguns dias.
          </li>
          <li>IP usado contra abuso: só na memória do servidor, por cerca de 1 minuto.</li>
        </List>
      </Section>

      <Section id="direitos" title="Seus direitos">
        <p>
          Pela LGPD (Art. 18), você pode pedir a confirmação de que tratamos seus dados, o acesso a eles, a correção, a
          anonimização, o bloqueio ou a eliminação de dados desnecessários, a portabilidade, a eliminação dos dados
          tratados com seu consentimento, a informação sobre com quem compartilhamos, a informação sobre a possibilidade
          de não consentir e a revogação do consentimento.
        </p>
        <p>Para exercer esses direitos:</p>
        <List>
          <li>no app: Perfil, “Excluir meus dados”;</li>
          <li>
            no site: Perfil, “Excluir meus dados”, ou a página{' '}
            <Link to="/excluir-dados" className={linkClass}>Excluir meus dados</Link>;
          </li>
          <li>por e-mail: <ContactEmail />.</li>
        </List>
        <p>
          Você também pode se opor ao tratamento feito com base no legítimo interesse (Art. 18, § 2º), pelo e-mail{' '}
          <ContactEmail />. Se você não der o consentimento, no site continua podendo jogar local e contra a CPU; no
          app, não é possível usar o app.
        </p>
        <p>
          Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD):{' '}
          <a href="https://www.gov.br/anpd" className={linkClass} rel="noopener noreferrer">www.gov.br/anpd</a>.
        </p>
      </Section>

      <Section id="alteracoes" title="Alterações desta política">
        <p>
          Quando esta política mudar, a nova versão será publicada nesta página com a data atualizada no topo.
        </p>
      </Section>
    </LegalPage>
  );
}
