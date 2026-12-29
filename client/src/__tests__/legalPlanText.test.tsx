import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../App';
import { POLICY_VERSION } from '../legal/config';

// Plan .claude/plans/2026-11-15-base-legal.md, section (1): these texts replace the old ones word for word.
// The expected strings are copied from the plan (the source of truth), not from the pages.
vi.mock('socket.io-client', () => ({
  io: () => ({ on: vi.fn(), emit: vi.fn(), removeAllListeners: vi.fn(), disconnect: vi.fn() }),
}));

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

function clearCookies() {
  for (const c of document.cookie.split('; ').filter(Boolean)) {
    document.cookie = `${c.split('=')[0]}=; max-age=0; path=/`;
  }
}

async function textAt(path: string, ready: string): Promise<string> {
  window.history.pushState({}, '', path);
  render(<App />);
  await screen.findByRole('heading', { name: ready });
  return norm(document.body.textContent ?? '');
}

beforeEach(() => {
  clearCookies();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearCookies();
});

const PRIVACIDADE = [
  // 1.2 Em resumo
  'Não há cadastro: você escolhe um apelido e, ao aceitar o aviso de privacidade, recebe um identificador aleatório.',
  'Partidas online e ranqueadas só depois do aceite. Sem aceitar, no site, você ainda pode jogar local e contra a CPU.',
  'Mesmo antes do aceite, o servidor estima a localização aproximada pelo IP, guarda só o IP anonimizado e usa o IP por cerca de 1 minuto para se proteger contra abuso.',
  'O site não tem anúncios nem cookies de terceiros.',
  'O app Android mostra anúncios do Google, sempre não personalizados.',
  'Você pode apagar seus dados quando quiser, no app, no site ou por e-mail: veja como excluir.',
  // No site
  'O site guarda três cookies próprios, válidos por 1 ano:',
  'ttt_player_id: identificador aleatório criado quando você aceita o aviso de privacidade, usado no ranking e na exclusão dos dados.',
  'Quando termina uma partida local ou contra a CPU, o site envia ao servidor só o resultado (modo, vencedor, jogadas, duração, dificuldade e, contra a CPU, com qual símbolo você jogou, para saber se você venceu), sem nome e sem identificador, para estatística. Isso acontece mesmo sem o aceite, porque o resultado não é ligado a você.',
  // No servidor do jogo
  'Funcionamento: ao abrir, o site e o app fazem uma chamada ao servidor para acordá-lo, porque ele dorme quando ninguém joga. Essa chamada acontece antes do aceite e não leva apelido nem identificador.',
  'Partidas online (sala com amigo, partida rápida e ranqueada), só depois do aceite: o apelido é enviado para aparecer ao adversário e fica só na memória do servidor enquanto a sala existir. A partida é registrada sem nome e sem identificador, só com modo, vencedor, jogadas, duração e se houve abandono.',
  'Partida ranqueada, só depois do aceite: o servidor guarda o identificador aleatório, o apelido, o ELO e as vitórias e derrotas. O apelido e o ELO aparecem no ranking público.',
  'Localização aproximada, inclusive antes do aceite: a cada acesso, o servidor estima país, região e cidade pelo endereço IP, com uma base de dados que fica no próprio servidor, sem enviar o IP a ninguém. Ele guarda só essa estimativa, o IP anonimizado (sem a parte final), o tipo de página acessada e o horário, apenas na memória e entre os últimos 500 acessos: os mais antigos são descartados e tudo se perde quando o servidor reinicia. Com pouco movimento, isso pode durar alguns dias. O IP completo não é guardado, e esse registro não é ligado ao apelido nem ao identificador.',
  'Segurança, inclusive antes do aceite: o endereço IP também é usado, só na memória e por cerca de 1 minuto, para limitar o excesso de requisições e proteger o servidor contra abuso.',
  // Base legal
  'Cada uso dos dados tem uma base legal da LGPD:',
  'Consentimento (Art. 7º, I), dado ao aceitar o aviso de privacidade no site ou no app: apelido e identificador aleatório, partidas online, ranking com ELO, vitórias e derrotas e, no app, a exibição de anúncios. Você pode retirar o consentimento a qualquer momento excluindo seus dados (veja como excluir).',
  'Legítimo interesse (Art. 7º, IX): estatística de uso agregada (localização aproximada pelo IP anonimizado e resultado sem nome das partidas locais e contra a CPU), segurança e prevenção de abuso (limite de requisições pelo IP, só na memória) e funcionamento técnico do servidor (a chamada que o acorda). Esses usos acontecem mesmo antes do aceite, usam o mínimo de dados, não são ligados ao seu apelido nem ao identificador e não servem para traçar perfil. Você pode se opor a eles pelo e-mail',
  'como são necessários para o servidor funcionar com segurança, atender à oposição pode exigir que você deixe de usar o jogo.',
  'No app Android, o aceite é necessário para usar o app. No site, sem o aceite você ainda pode jogar local e contra a CPU.',
  // Crianças
  'Os dados de adolescentes são tratados no seu melhor interesse (Art. 14 da LGPD): só o mínimo para o jogo funcionar, sem perfil de publicidade.',
  // Retenção
  'Apelido durante uma partida online: só na memória do servidor, enquanto a sala existir.',
  'Localização aproximada e IP anonimizado: só na memória do servidor, entre os últimos 500 acessos, até serem descartados ou o servidor reiniciar. Com pouco movimento, isso pode durar alguns dias.',
  'IP usado contra abuso: só na memória do servidor, por cerca de 1 minuto.',
  'Cookies do site: 1 ano a partir do aceite, ou até você excluir seus dados ou limpar os cookies do navegador.',
  // Direitos
  'Você também pode se opor ao tratamento feito com base no legítimo interesse (Art. 18, § 2º), pelo e-mail',
  'Se você não der o consentimento, no site continua podendo jogar local e contra a CPU; no app, não é possível usar o app.',
];

describe('textos legais iguais ao plano 2026-11-15-base-legal', () => {
  // 2026-12-27: new version for the paragraph on the language and theme kept in localStorage (checked below).
  it('1.1 versão da política', () => {
    expect(POLICY_VERSION).toBe('27 de dezembro de 2026');
  });

  it('1.2 /privacidade tem cada trecho novo palavra por palavra', async () => {
    const text = await textAt('/privacidade', 'Política de privacidade');
    for (const sentence of PRIVACIDADE) expect(text, sentence).toContain(sentence);
    expect(text).toContain('Versão de 27 de dezembro de 2026');
    expect(text).toContain(
      'O idioma e o tema que você escolher ficam no localStorage deste navegador (ttt_lang e ttt_theme). Essas preferências são guardadas mesmo antes do aceite, não saem do navegador e não são ligadas a você.',
    );
  });

  it('1.2 /privacidade não mantém os textos antigos substituídos', async () => {
    const text = await textAt('/privacidade', 'Política de privacidade');
    expect(text).not.toContain('Localização aproximada e IP anonimizado: só na memória do servidor, por pouco tempo.');
    expect(text).not.toContain('Base legal: consentimento (Art. 7º, I, LGPD)');
  });

  it('1.3 /excluir-dados tem o item do registro de acesso', async () => {
    const text = await textAt('/excluir-dados', 'Excluir meus dados');
    expect(text).toContain(
      'O registro de acesso na memória do servidor (IP anonimizado e localização aproximada) não é ligado a você e some sozinho: fica entre os últimos 500 acessos e se perde quando o servidor reinicia.',
    );
  });

  it('1.4 aviso LGPD do Perfil', async () => {
    const text = await textAt('/perfil', 'Bem-vindo à Velha Infinita!');
    for (const sentence of [
      'Cookies deste navegador (1 ano): criados quando você aceita: um identificador aleatório, seu apelido e o registro deste aceite.',
      'Servidor do jogo, depois do aceite: recebe o apelido quando você joga online e guarda identificador, apelido, ELO e vitórias/derrotas se você jogar a ranqueada. As partidas online são registradas sem nome.',
      'Mesmo sem o aceite: o servidor estima país, região e cidade pelo IP para estatística de acesso e guarda só o IP anonimizado, em memória; o IP completo não é guardado. O IP também é usado por cerca de 1 minuto contra abuso, e os resultados de partidas locais e contra a CPU vão sem nome, só para estatística.',
      'O site não tem anúncios nem cookies de terceiros, e seus dados não são compartilhados com terceiros: só os provedores que hospedam o site e o servidor os processam. Bases legais (LGPD): consentimento (Art. 7º, I) para apelido, identificador, partidas online e ranking; legítimo interesse (Art. 7º, IX) para estatística de acesso, segurança e funcionamento do servidor.',
    ]) {
      expect(text, sentence).toContain(sentence);
    }
  });

  it('1.5 tela de aceite das páginas online', async () => {
    const text = await textAt('/ranqueado', 'Aceite o aviso para jogar online');
    expect(text).toContain(
      'Nas partidas online, seu apelido vai para o servidor e para o adversário, e a ranqueada guarda seu ELO. Por isso, antes, precisamos do seu aceite. Local e contra a CPU funcionam sem ele.',
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Aceite o aviso para jogar online' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ler o aviso e aceitar' })).toHaveAttribute('href', '/perfil');
    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/');
  });
});
