import type { Messages } from './pt';

export const en: Messages = {
  meta: {
    title: 'Infinite Tic-Tac-Toe | Never a Draw!',
  },
  common: {
    back: '← Back',
    cancel: 'Cancel',
    menu: 'Menu',
    play: 'Play',
    playAgain: 'Play again',
    restart: 'Restart',
    continue: 'Continue',
    you: 'You',
    opponent: 'Opponent',
    player: 'Player',
    player1: 'Player 1',
    player2: 'Player 2',
    or: 'or',
    vs: 'vs',
  },
  nav: {
    hello: 'Hi,',
    setNickname: 'Set nickname',
    toLight: 'Switch to light theme',
    toDark: 'Switch to dark theme',
  },
  footer: {
    label: 'Legal information',
    privacy: 'Privacy policy',
    deleteData: 'Delete my data',
  },
  home: {
    tagline: 'Each player has only <b>3 pieces</b>. On the 4th move, the oldest one disappears. Never a draw!',
    welcome: (name) => `Welcome, ${name}! 👋`,
    modes: {
      local: { title: 'Local 2 Players', desc: 'Two players on the same device' },
      quick: { title: 'Quick Match', desc: 'Get paired with a random player' },
      ranked: { title: 'Ranked', desc: 'Climb the leaderboard — ELO at stake' },
      online: { title: 'Online with a Friend', desc: 'Create or join a room with a code' },
      cpu: { title: 'vs CPU', desc: 'Challenge the artificial intelligence' },
    },
    elo: 'ELO',
    rank: 'Rank',
    wins: 'Wins',
    losses: 'Losses',
    rankedPrompt: 'Play a <link>ranked match</link> to see your ELO and rank here.',
    howTitle: '📖 How it works',
    howSteps: [
      'Players take turns placing one piece on the board',
      'When you place your <b>4th piece</b>, your oldest one disappears',
      'The piece about to disappear is <warn>highlighted</warn> beforehand',
      'The first to get <b>3 in a row</b> wins',
    ],
  },
  board: {
    cell: (n, value) => `Cell ${n}: ${value ?? 'empty'}`,
    fading: 'fading',
    playerX: 'Player X',
    playerO: 'Player O',
    won: (name) => `🏆 ${name} wins!`,
    turn: (name) => `${name} to play`,
    fadingWarning: '⚠️ The highlighted piece disappears this move',
  },
  setup: {
    player1Label: 'Player 1 name (X)',
    player2Label: 'Player 2 name (O)',
    yourName: 'Your name',
    playAs: 'Play as',
    xStarts: 'X always goes first',
    cpuYouFirst: 'X always goes first — you play first',
    cpuCpuFirst: 'X always goes first — the CPU plays first',
  },
  local: {
    title: '👥 Two Players',
    switchPlayers: 'Change players',
    hint: 'The piece with the dashed orange border disappears when its owner plays again.',
  },
  cpu: {
    chooseDifficulty: 'Choose the difficulty',
    difficulty: 'Difficulty',
    switchSymbol: 'Change symbol',
    levels: { easy: 'Easy', medium: 'Medium', hard: 'Hard', insane: 'Insane' },
  },
  online: {
    title: '🌐 Online with a Friend',
    symbolHint: 'Applies to whoever creates the room — whoever joins gets the other symbol',
    createRoom: 'Create room',
    codePlaceholder: 'ROOM CODE',
    roomCode: 'Room code',
    joinRoom: 'Join room',
    waiting: 'Waiting for an opponent…',
    copied: 'Copied!',
    copy: 'Copy code',
    share: 'Share the code with your friend',
  },
  quick: {
    title: '⚡ Quick Match',
    search: 'Find an opponent',
    symbolHint: 'Preference — if both pick the same, it is drawn at random',
    pairing: 'You will be paired with someone who is also searching.',
    searching: 'Looking for an opponent…',
  },
  ranked: {
    title: '🏆 Ranked Match',
    yourElo: 'Your ELO',
    position: 'Rank',
    winLoss: 'W / L',
    search: 'Find a ranked match',
    top10: 'Top 10',
    rules:
      'Your first 5 games are placement games and move your ELO twice as fast; with nobody online you play the CPU. ' +
      'After that, only people: a win earns and a loss costs ELO (K=32). Leaving counts as a loss.',
    placement: 'Placement',
    placementGame: (game: number, total: number) => `Placement game ${game} of ${total}`,
    vsBotNotice: 'Nobody is online right now: this placement game is against the CPU.',
    botHint: 'If nobody shows up within 15 seconds, you play the CPU.',
    placementProgress: (played: number, total: number) => `Placement: ${played} of ${total}`,
    placementDone: 'Placement complete! You are on the leaderboard.',
    botName: (level: string) => `CPU · ${level}`,
    searching: 'Looking for a ranked opponent…',
    loading: 'Loading leaderboard…',
    empty: 'No one on the leaderboard yet — be the first!',
    record: (wins, losses) => `${wins}W · ${losses}L`,
  },
  match: {
    queuePosition: (n) => `Queue position: #${n}`,
    expires: 'The search expires in 60 seconds',
    youAre: (symbol) => `You are ${symbol}`,
    yourTurn: ' — your turn!',
    abandoned: '🏆 Your opponent left — you win!',
    left: 'Your opponent left the room.',
    rematch: 'Rematch',
    waitingRematch: 'Waiting for your opponent to accept the rematch…',
    opponentWantsRematch: 'Your opponent wants a rematch!',
    acceptRematch: 'Accept rematch',
    rematchSwap: 'Symbols swap in the rematch.',
    giveUp: 'Give up',
    connecting: 'Connecting…',
    waking: 'The server is waking up, this can take up to 1 minute',
    connectionLost: 'Lost connection to the server.',
    queueTimeout: 'Time is up. No opponent found.',
    // Keys are the exact messages emitted by server/src/sockets/gameSocket.ts (checked by i18n.test.tsx).
    serverErrors: {
      'Você já está em uma partida.': 'You are already in a game.',
      'Muitas ações. Aguarde um instante.': 'Too many actions. Please wait a moment.',
      'Sala não encontrada.': 'Room not found.',
      'Você já está nesta sala.': 'You are already in this room.',
      'Sala cheia.': 'The room is full.',
      'Movimento inválido.': 'Invalid move.',
      'Não é sua vez.': 'It is not your turn.',
      'Identificador de jogador inválido. Recarregue a página.': 'Invalid player ID. Reload the page.',
    },
  },
  consentGate: {
    title: 'Accept the notice to play online',
    body:
      'In online games, your nickname goes to the server and to your opponent, and ranked play stores your ELO. ' +
      'That is why we need your agreement first. Local and CPU games work without it.',
    read: 'Read the notice and accept',
    back: 'Back',
  },
  profile: {
    welcome: 'Welcome to Velha Infinita!',
    chooseName: 'Before you play, choose what you want to be called.',
    nickname: 'Your nickname',
    nicknamePlaceholder: 'What should we call you?',
    noticeTitle: 'Privacy notice (Brazil’s LGPD)',
    notice: [
      {
        label: 'Cookies in this browser (1 year):',
        text: 'created when you accept: a random identifier, your nickname and the record of this acceptance.',
      },
      {
        label: 'Game server, after you accept:',
        text:
          'receives your nickname when you play online and stores identifier, nickname, ELO and wins/losses if you ' +
          'play ranked. Online games are recorded without names.',
      },
      {
        label: 'Even without accepting:',
        text:
          'the server estimates country, region and city from the IP address for access statistics and keeps only the ' +
          'anonymized IP, in memory; the full IP is not stored. The IP is also used for about 1 minute against abuse, ' +
          'and the results of local and CPU games are sent without names, for statistics only.',
      },
    ],
    noticeFootnote:
      'The website has no ads and no third-party cookies, and your data is not shared with third parties: ' +
      'only the providers that host the website and the server process it. ' +
      'Legal bases (LGPD): consent (Art. 7, I) for nickname, identifier, online games and leaderboard; ' +
      'legitimate interest (Art. 7, IX) for access statistics, security and server operation.',
    accept: 'Accept and Play',
    title: 'My Profile',
    saved: 'Saved!',
    save: 'Save',
    yourData: 'Your data',
    yourDataText:
      'Your random identifier, nickname and acceptance are kept in cookies in this browser (1 year). If you played ' +
      'ranked, the server stores your nickname, ELO and wins/losses.',
  },
  deleteData: {
    button: 'Delete my data',
    confirm:
      'Delete your nickname, ELO and wins/losses from the server, and the cookies in this browser? This cannot be undone.',
    deleting: 'Deleting…',
    yes: 'Yes, delete',
    failed: 'Could not delete right now. Please try again.',
  },
  legal: {
    pending: '[to be defined before publishing]',
  },
};
