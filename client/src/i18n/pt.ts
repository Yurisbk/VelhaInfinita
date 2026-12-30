/**
 * Source dictionary. `Messages` is derived from it, so en.ts must have exactly the same keys.
 * Strings with `<tag>…</tag>` are rendered with <Rich>; never put user input in them.
 */
export const pt = {
  meta: {
    title: 'Jogo da Velha Infinito | Nunca Empata!',
  },
  common: {
    back: '← Voltar',
    cancel: 'Cancelar',
    menu: 'Menu',
    play: 'Jogar',
    playAgain: 'Jogar novamente',
    restart: 'Reiniciar',
    continue: 'Continuar',
    you: 'Você',
    opponent: 'Oponente',
    player: 'Jogador',
    player1: 'Jogador 1',
    player2: 'Jogador 2',
    or: 'ou',
    vs: 'vs',
  },
  nav: {
    hello: 'Olá,',
    setNickname: 'Definir apelido',
    toLight: 'Usar tema claro',
    toDark: 'Usar tema escuro',
  },
  footer: {
    label: 'Informações legais',
    privacy: 'Política de privacidade',
    deleteData: 'Excluir meus dados',
  },
  home: {
    tagline: 'Cada jogador tem apenas <b>3 peças</b>. Na 4ª jogada, a mais antiga desaparece. Nunca empata!',
    welcome: (name: string) => `Bem-vindo, ${name}! 👋`,
    modes: {
      local: { title: 'Local 2 Jogadores', desc: 'Dois jogadores no mesmo dispositivo' },
      quick: { title: 'Partida Rápida', desc: 'Seja pareado com um jogador aleatório' },
      ranked: { title: 'Ranqueado', desc: 'Suba no ranking — ELO em jogo' },
      online: { title: 'Online com Amigo', desc: 'Crie ou entre em uma sala com código' },
      cpu: { title: 'vs CPU', desc: 'Desafie a inteligência artificial' },
    },
    elo: 'ELO',
    rank: 'Ranking',
    wins: 'Vitórias',
    losses: 'Derrotas',
    rankedPrompt: 'Jogue uma <link>partida ranqueada</link> para ver seu ELO e posição aqui.',
    howTitle: '📖 Como funciona',
    howSteps: [
      'Cada jogador coloca uma peça por vez no tabuleiro',
      'Ao chegar na <b>4ª peça</b>, a mais antiga some',
      'A peça que vai sumir fica <warn>destacada</warn> antes',
      'Vence quem formar <b>3 em linha</b> primeiro',
    ],
  },
  board: {
    cell: (n: number, value: string | null) => `Célula ${n}: ${value ?? 'vazia'}`,
    fading: 'vai sumir',
    playerX: 'Jogador X',
    playerO: 'Jogador O',
    won: (name: string) => `🏆 ${name} venceu!`,
    turn: (name: string) => `Vez de ${name}`,
    fadingWarning: '⚠️ A peça destacada some nesta jogada',
  },
  setup: {
    player1Label: 'Nome do Jogador 1 (X)',
    player2Label: 'Nome do Jogador 2 (O)',
    yourName: 'Seu nome',
    playAs: 'Jogar como',
    xStarts: 'X sempre começa',
    cpuYouFirst: 'X sempre começa — você joga primeiro',
    cpuCpuFirst: 'X sempre começa — a CPU joga primeiro',
  },
  local: {
    title: '👥 Dois Jogadores',
    switchPlayers: 'Trocar jogadores',
    hint: 'A peça com borda pontilhada laranja desaparece quando o dono dela jogar de novo.',
  },
  cpu: {
    chooseDifficulty: 'Escolha a dificuldade',
    difficulty: 'Dificuldade',
    switchSymbol: 'Trocar símbolo',
    levels: { easy: 'Fácil', medium: 'Médio', hard: 'Difícil', insane: 'Insano' },
  },
  online: {
    title: '🌐 Online com Amigo',
    symbolHint: 'Vale para quem cria a sala — quem entra fica com o outro símbolo',
    createRoom: 'Criar sala',
    codePlaceholder: 'CÓDIGO DA SALA',
    roomCode: 'Código da sala',
    joinRoom: 'Entrar na sala',
    waiting: 'Aguardando oponente…',
    copied: 'Copiado!',
    copy: 'Copiar código',
    share: 'Compartilhe o código com seu amigo',
  },
  quick: {
    title: '⚡ Partida Rápida',
    search: 'Procurar oponente',
    symbolHint: 'Preferência — se os dois escolherem o mesmo, é sorteado',
    pairing: 'Você será pareado com alguém que também está procurando.',
    searching: 'Procurando oponente…',
  },
  ranked: {
    title: '🏆 Partida Ranqueada',
    yourElo: 'Seu ELO',
    position: 'Posição',
    winLoss: 'V / D',
    search: 'Procurar partida ranqueada',
    top10: 'Top 10',
    rules:
      'As 5 primeiras partidas são de classificação e valem o dobro de ELO; sem ninguém online, você joga contra a CPU. ' +
      'Depois, só contra pessoas: vitória ganha e derrota perde ELO (K=32). Abandonar conta como derrota.',
    placement: 'Classificação',
    placementGame: (game: number, total: number) => `Partida de classificação ${game} de ${total}`,
    vsBotNotice: 'Ninguém online agora: esta partida de classificação é contra a CPU.',
    botHint: 'Se ninguém aparecer em 15 segundos, você joga contra a CPU.',
    placementProgress: (played: number, total: number) => `Classificação: ${played} de ${total}`,
    placementDone: 'Classificação concluída! Você entrou no ranking.',
    botName: (level: string) => `CPU · ${level}`,
    searching: 'Procurando oponente ranqueado…',
    loading: 'Carregando ranking…',
    empty: 'Ninguém no ranking ainda — seja o primeiro!',
    record: (wins: number, losses: number) => `${wins}V · ${losses}D`,
  },
  match: {
    queuePosition: (n: number) => `Posição na fila: #${n}`,
    expires: 'A busca expira em 60 segundos',
    youAre: (symbol: string) => `Você é ${symbol}`,
    yourTurn: ' — sua vez!',
    abandoned: '🏆 O oponente abandonou — vitória sua!',
    left: 'O oponente saiu da sala.',
    rematch: 'Revanche',
    waitingRematch: 'Aguardando oponente aceitar a revanche…',
    opponentWantsRematch: 'Oponente quer revanche!',
    acceptRematch: 'Aceitar revanche',
    rematchSwap: 'Na revanche os símbolos se invertem.',
    giveUp: 'Desistir da partida',
    connecting: 'Conectando…',
    waking: 'O servidor está acordando, isso pode levar até 1 minuto',
    connectionLost: 'Conexão com o servidor perdida.',
    queueTimeout: 'Tempo esgotado. Nenhum oponente encontrado.',
    /** Socket `error` messages come from the server in Portuguese; other languages map them here. */
    serverErrors: {} as Record<string, string>,
  },
  consentGate: {
    title: 'Aceite o aviso para jogar online',
    body:
      'Nas partidas online, seu apelido vai para o servidor e para o adversário, e a ranqueada guarda seu ELO. Por ' +
      'isso, antes, precisamos do seu aceite. Local e contra a CPU funcionam sem ele.',
    read: 'Ler o aviso e aceitar',
    back: 'Voltar',
  },
  profile: {
    welcome: 'Bem-vindo à Velha Infinita!',
    chooseName: 'Antes de jogar, escolha como quer ser chamado.',
    nickname: 'Seu apelido',
    nicknamePlaceholder: 'Como quer ser chamado?',
    noticeTitle: 'Aviso de privacidade (LGPD)',
    notice: [
      {
        label: 'Cookies deste navegador (1 ano):',
        text: 'criados quando você aceita: um identificador aleatório, seu apelido e o registro deste aceite.',
      },
      {
        label: 'Servidor do jogo, depois do aceite:',
        text:
          'recebe o apelido quando você joga online e guarda identificador, apelido, ELO e vitórias/derrotas se você ' +
          'jogar a ranqueada. As partidas online são registradas sem nome.',
      },
      {
        label: 'Mesmo sem o aceite:',
        text:
          'o servidor estima país, região e cidade pelo IP para estatística de acesso e guarda só o IP anonimizado, ' +
          'em memória; o IP completo não é guardado. O IP também é usado por cerca de 1 minuto contra abuso, e os ' +
          'resultados de partidas locais e contra a CPU vão sem nome, só para estatística.',
      },
    ],
    noticeFootnote:
      'O site não tem anúncios nem cookies de terceiros, e seus dados não são compartilhados com terceiros: ' +
      'só os provedores que hospedam o site e o servidor os processam. ' +
      'Bases legais (LGPD): consentimento (Art. 7º, I) para apelido, identificador, partidas online e ranking; ' +
      'legítimo interesse (Art. 7º, IX) para estatística de acesso, segurança e funcionamento do servidor.',
    accept: 'Aceitar e Jogar',
    title: 'Meu Perfil',
    saved: 'Salvo com sucesso!',
    save: 'Salvar',
    yourData: 'Seus dados',
    yourDataText:
      'Seu identificador aleatório, o apelido e o aceite ficam em cookies deste navegador (1 ano). Se você jogou a ' +
      'ranqueada, o servidor guarda apelido, ELO e vitórias/derrotas.',
  },
  deleteData: {
    button: 'Excluir meus dados',
    confirm:
      'Apagar do servidor seu apelido, ELO e vitórias/derrotas, e os cookies deste navegador? Não dá para desfazer.',
    deleting: 'Excluindo…',
    yes: 'Sim, excluir',
    failed: 'Não foi possível excluir agora. Tente de novo.',
  },
  legal: {
    pending: '[definir antes de publicar]',
  },
};

export type Messages = typeof pt;
