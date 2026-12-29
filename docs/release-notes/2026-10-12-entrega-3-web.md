# Web: política de privacidade, exclusão de dados, segurança e performance (Entrega 3)

**Data:** 2026-11-15 (plano de 2026-10-12) · **Workflow:** workflow-frontend (`frontend-developer` em `client/`) · **Plano:** `.claude/plans/2026-10-12-entrega-3-web.md` · **QA:** APROVADO (W1–W7; W8 não feito, condicional ao QW2)

> **Rodada 2 (2026-11-15):** a situação atual, os números novos e o que falta estão na seção "Rodada 2 (2026-11-15)", no fim deste arquivo. Ela tem precedência sobre o resto do texto.

> **A revisão do issue-planner encontrou contradições entre a política, o código e o aviso do app** (seção "Revisão da política e do Data Safety"). A principal: a base legal declarada é só o consentimento, mas o servidor geolocaliza o IP antes do aceite. Corrija antes de publicar. Além disso, as páginas mostram "[definir antes de publicar]" até o usuário configurar `VITE_CONTROLLER_NAME` e `VITE_CONTACT_EMAIL` na Vercel e informar o provedor do MongoDB.

## Resumo
O site ganhou as páginas que o Google Play exige do app: Política de privacidade (`/privacidade`) e Excluir meus dados (`/excluir-dados`). Também ganhou o botão "Excluir meus dados" no Perfil e um aviso quando o servidor está acordando. Ficou mais seguro (headers e CSP, sem nenhum terceiro) e mais leve: Lighthouse mobile 98–100 em todas as categorias.

## Novidades
- **Identidade:** `playerId` com `crypto.randomUUID()`, com fallback por `getRandomValues`. Os ids antigos continuam valendo. Cookies com `Secure` em HTTPS.
- **"Excluir meus dados"** no Perfil e em `/excluir-dados`:
  - confirmação, depois `DELETE /api/player/:id`;
  - só com `204` o site apaga `ttt_player_id`, `ttt_player` e `ttt_consent`;
  - qualquer outro resultado mostra "Não foi possível excluir agora. Tente de novo." e mantém os cookies.
  - Verificado E2E: 204, depois 404 no id antigo, e o jogador sai do ranking.
- **Páginas legais:**
  - `/privacidade` e `/excluir-dados` são lazy e abrem sem consentimento;
  - rodapé com os dois links em 11 rotas;
  - aviso do Perfil atualizado com links;
  - o build avisa quando o controlador ou o e-mail não estão definidos.
- **`app-ads.txt`** estático (só comentários), servido como `text/plain`. Passo a passo em `client/README.md`.
- **Cold start:** `GET /api/health` uma vez por carga. Mostra "Conectando…" e, aos 5 s, "O servidor está acordando…". A reconexão é automática.
- **Segurança:**
  - CSP e headers (`nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options: DENY`) no `vercel.json` e no preview, com teste de paridade;
  - `/admin` com `X-Robots-Tag: noindex`;
  - 0 violações de CSP e 0 requisições de terceiros em 11 rotas e nos fluxos de jogo.
- **SEO:** canonical, OG, `robots.txt` e `sitemap.xml` gerados com `https://velha-infinita.vercel.app`, com as páginas legais. Novo `og-image.png` 1200×630.
- **Privacidade antes do aceite:** `/` e `/ranqueado` só buscam `/api/player/<id>` depois do consentimento, como no app.
- **Contraste:** textos `white/30` e `white/40` passaram para `white/60`. O `.btn-primary` foi para 6,3:1 e o `.btn-secondary` para cerca de 4,6:1.
- **Code splitting:** admin, páginas legais e telas online são lazy. O `socket.io-client` saiu da carga inicial.

## Correções
- Os 404 no console na primeira visita, sem consentimento, foram resolvidos.
- Dependências: vite 6.4.6, vitest e `@vitest/coverage-v8` 4.1.12. O `npm audit` completo caiu de 14 vulnerabilidades (6 high) para 2 moderate.
- **Desvio aceito (WP4):** a fonte Press Start 2P foi removida em vez de hospedada no site. A classe `font-game` não era usada, então não há mudança visual.

## Mudanças de contrato / breaking changes
Nenhuma no servidor. A web passa a consumir `DELETE /api/player/:id` (Entrega S). Para o CORS permitir o DELETE, configure `FRONTEND_URL=https://velha-infinita.vercel.app` no Render.

## Banco de dados
Nenhuma.

## Como testar
1. `cd client && npm ci && npm test && npm run build`: 68/68 testes em 13 arquivos (66 do dev + 2 do QA) e `tsc --noEmit` ok.
2. Rode `npm run preview` e confira:
   - `curl -I` em `/`, `/admin` e `/app-ads.txt`;
   - `/privacidade` e `/excluir-dados` sem aceitar o aviso.
3. Com o servidor local da Entrega S: Perfil → "Excluir meus dados" → 204 → cookies apagados. Repita com o servidor desligado: erro, e os cookies ficam.
4. Bloqueie o socket e confira "Conectando…" e, aos 5 s, o aviso de servidor acordando. Libere o socket: ele reconecta sozinho.

## Métricas medidas
Lighthouse 12.8.2 mobile com throttling padrão, mediana de 3 execuções, no `vite preview` com os headers de produção. Navegador: Chrome 157 do sistema, porque o Chromium do Playwright não está instalado.

| Página | Perf | A11y | BP | SEO | LCP | CLS | TBT | JS transferido |
|---|---|---|---|---|---|---|---|---|
| `/` | 100 | 100 | 100 | 100 | 1,67 s | 0,000 | 0 ms | 87,3 KB |
| `/cpu` | 100 | 100 | 100 | 100 | 1,67 s | 0,000 | 28 ms | 87,3 KB |
| `/ranqueado` | 98 | 100 | 100 | 100 | 2,15 s | 0,008 | 0 ms | 105,8 KB |
| `/privacidade` | 99 | 100 | 100 | 100 | 1,85 s | 0,060 | 0 ms | 92,6 KB |

- **WP3 (bundle gzip):**
  - JS inicial 88,48 KB (meta ≤ 100);
  - JS total 117,2 KB (meta ≤ 170);
  - CSS 5,24 KB (meta ≤ 10);
  - socket.io 15,52 KB, fora da carga inicial.
- **WP4 e WP5:** 0 requisições de fonte e 0 de terceiros nas 12 execuções.

## Revisão da política e do Data Safety (issue-planner, QS7/M14)
Comparei `client/src/pages/Privacidade.tsx`, `ExcluirDados.tsx`, `mobile/PUBLICACAO.md` (§4, §6 e §7), `mobile/app/src/main/res/values/strings.xml` e o servidor atual.

**Conclusão:** a política e o §6 do `PUBLICACAO.md` descrevem o servidor atual da mesma forma: IP só anonimizado, `GameRecord` sem nomes nem `playerId`, `Player` gravado só na ranqueada, NPA, Billing e UMP. O §6 do Data Safety está **aprovado com ressalvas**: os itens 1 a 4 abaixo precisam de correção ou de decisão antes do envio.

1. **[ALTA, decisão e jurídico] A base legal "só consentimento" não bate com o código.**
   - A política (seção "Para que usamos") e o aviso do app (`privacy_legal`) dizem que a base de tudo é o consentimento e que "retirar o consentimento = excluir os dados".
   - Mas o app chama `GET /api/health` no `VelhaApp.onCreate` (`VelhaApp.kt:78`), antes do onboarding. A web faz o mesmo com `api.warmUp()` no `main.tsx:7` e envia o resultado de Local/CPU (`useReportResult.ts`) sem checar o aceite.
   - O `ipMiddleware` roda em todas as rotas (`server/src/app.ts:78`). Então o servidor estima a localização e guarda o IP anonimizado **antes** de qualquer aceite. O mesmo vale para o IP do rate limit.
   - O `PUBLICACAO.md` §6.2 já marca a localização como "Obrigatória", o que é coerente com o código. A contradição está na política e no aviso.
   - **Recomendação:** separar as bases. Consentimento (Art. 7º, I) para apelido, identificador e ranking. Legítimo interesse (Art. 7º, IX) para estatística de acesso e segurança, que funcionam com o IP anonimizado e o rate limit em memória. Mudar o texto da política e do `privacy_legal` e validar com o jurídico (pendência 15). A alternativa técnica, não geolocalizar antes do aceite, exige mudar o servidor e perde estatística.
2. **[MÉDIA, web] A ranqueada da web grava no servidor sem consentimento** (bug 1 do QA da E3). Isso contradiz "consentimento dado ao aceitar o aviso de privacidade no site". O `RankedMatch.tsx` só condiciona a busca do ELO ao aceite, e não a entrada na fila. **Recomendação:** exigir o aceite para entrar na ranqueada, como no app.
3. **[MÉDIA, servidor] A promessa de exclusão pode falhar.** O `/excluir-dados` e o §6.1 dizem que nada ligado ao jogador sobra no servidor. Mas um jogador excluído com uma ranqueada em andamento é recriado no fim da partida (bug médio da Entrega S). **Recomendação:** corrigir antes de marcar "exclusão disponível" no Data Safety.
4. **[BAIXA, app] O aviso do app diverge da política.** `privacy_server` diz "registra o endereço IP". A política e o §6.2 dizem que só o IP anonimizado é guardado e que o IP completo não é. O §7 do `PUBLICACAO.md` ("a política publicada tem de dizer o mesmo") fica falso enquanto o texto não for trocado. **Recomendação:** usar no app a mesma frase da política.
5. **[BAIXA] Retenção vaga.** "Só na memória do servidor, por pouco tempo" é impreciso. Na verdade são os últimos 500 acessos, até o servidor reiniciar, e com pouco tráfego isso pode durar dias. **Recomendação:** dizer isso no texto, como faz o §6.2.
6. **[BAIXA, ordem de publicação]** "Partidas registradas sem nomes" só vale depois do deploy e da migração em produção. Publique a política depois dos dois.
7. **[INFO]** A política cita o uso do IP no rate limit (cerca de 1 min em memória), e o `PUBLICACAO.md` §6.3 não. O IP sozinho não é um tipo de dado do Data Safety, então não precisa de linha nova. Vale uma nota no §6.3 para a revisão futura ficar completa.
8. **Bate e não precisa mudar:**
   - NPA mesmo com o formulário do UMP mencionando personalização (exigência do §0);
   - App Set ID e ID de publicidade em Android antigo;
   - telemetria do Billing também para quem comprou;
   - SDK de anúncios só depois do aceite e nunca para quem comprou;
   - backup do Android;
   - público 13+;
   - operadores (falta o provedor do MongoDB);
   - caminhos de exclusão (app, web e e-mail).
9. **Não verificado nesta revisão:**
   - se a página de divulgação do Google Mobile Ads SDK 25.5.0 ainda diz o que o §6.2 cita (reabrir na hora do envio);
   - se o In-App Updates (Play Core) exige declaração. O entendimento é que não exige, porque a comunicação é com a Play Store do aparelho.

## Débitos técnicos e limitações conhecidas
- Atalho `shortcut:` em `client/vite.config.ts:37`: o preview lê os `source` do `vercel.json` como regex simples. Revisitar se usar `:params`.
- Bugs abertos:
  - **Média:** ranqueada sem consentimento (item 2 acima).
  - **Baixa:** quem aceitou o aviso e nunca jogou ranqueada gera um `404` no console em `/` e `/ranqueado`. Resolver exige mudar o servidor.
  - **Baixa:** `/admin/`, com barra no final, sai sem `X-Robots-Tag` e com `meta robots index,follow`.
- `npm audit --omit=dev`: 2 moderate no react-router 6. A correção só existe na major 7 (regra 12 do plano: só reportar). O código não navega para caminhos vindos do usuário nem usa SSR.
- Quem não aceitou o aviso não vê o próprio ELO no início nem no topo da ranqueada. O placar do fim da partida e o Top 10 continuam aparecendo.
- O projeto não tem linter configurado.
- Fora do escopo: QW1 (domínio próprio) [CUSTO], QW2 e W8 (anúncios na web) [CONTA], QW3 (plano pago) [CONTA+CUSTO+ESCOPO].
- **Não verificado:**
  - painel admin com senha real (o QA usou dados mockados);
  - headers e `app-ads.txt` na Vercel de produção;
  - INP de campo.
  - O crossplay web × app foi verificado depois, no E2E do emulador: ranqueada 1016/984, partida rápida e sala.

## Riscos
- Publicar a política com a base legal atual (item 1). Uma política que não bate com o tratamento real é motivo de rejeição no Play e um risco perante a ANPD.
- Publicar com "[definir antes de publicar]" no controlador, no e-mail ou no operador do banco.
- CSP em produção diferente do preview. Mitigação: paridade testada e `curl -I` depois do deploy.
- O AdMob pode não verificar o `app-ads.txt` em `*.vercel.app`. O plano B é o QW1 (domínio próprio); o app não muda.

## Rodada 2 (2026-11-15)

**Plano:** `.claude/plans/2026-11-15-base-legal.md` (C1–C4, textos 1.1–1.5) · **QA web:** REPROVADO (tarefa 4) · **E2E:** REPROVADO (bug médio novo da aba antiga)

> **Ainda não dá para publicar.** Um bug médio novo quebra a promessa de exclusão: uma aba aberta antes da exclusão recria o jogador no ranking público. O `npm test` do client está vermelho por causa do teste que documenta esse bug (`qaStaleTabDeletion.test.tsx`). Conferido de novo pelo issue-planner em 2026-11-15.

### Itens da revisão QS7/M14 (rodada 1): situação
| Item | Situação |
|---|---|
| 1. Base legal "só consentimento" | **Texto resolvido.** Duas bases (consentimento, Art. 7º, I; legítimo interesse, Art. 7º, IX), iguais em `/privacidade`, no aviso do Perfil, no app e no `PUBLICACAO.md`. A validação jurídica continua pendente (P1–P3) |
| 2. Ranqueada da web gravava sem consentimento | **Resolvido.** `RequireConsent` protege `/online`, `/partida-rapida` e `/ranqueado`. Sem aceite, a página não monta e `io()` não é chamado (`onlineConsent.test`, Playwright) |
| 3. Exclusão desfeita pela ranqueada em andamento | **Resolvido no servidor** (C5). Mas apareceu um caminho novo pela web, o bug médio abaixo |
| 4. `privacy_server` do app falava em "registra o endereço IP" | **Resolvido** |
| 5. Retenção vaga | **Resolvido.** O texto diz "últimos 500 acessos", "até o servidor reiniciar" e "com pouco movimento, isso pode durar alguns dias" |
| 6. Ordem de publicação | **Continua valendo.** Publicar a política só junto com o deploy do servidor, a migração e o deploy da web |
| 7. Nota sobre o rate limit no §6.3 | **Resolvido** |

### Correções desta rodada
- **Online só depois do aceite** (C1): sem aceite, as três rotas online mostram "Aceite o aviso para jogar online", sem abrir socket.
- **Volta para a rota de origem** (C2): "Ler o aviso e aceitar" leva a `/perfil` e, depois do aceite, volta para a rota de onde a pessoa veio. Origens externas (`//host`, `/\host`, `https://…`, `javascript:`, valor que não é texto) voltam para `/`.
- **Cookies só no aceite** (C3): nenhum cookie é gravado antes, mesmo depois de jogar Local ou CPU até o fim. No aceite, os 3 cookies são criados (com `Secure` em HTTPS). O id legado é reaproveitado. A exclusão apaga os três.
- **Antes do aceite** (C4): só saem `GET /api/health` e `POST /api/stats/game`, sem apelido e sem id. A captura foi feita no `vite dev` com o servidor local.
- **Textos 1.1–1.5** palavra por palavra com o plano. `POLICY_VERSION` = `'15 de novembro de 2026'`.
- **`/admin` noindex** (bug baixo da rodada 1): a regra única `/([aA][dD][mM][iI][nN]/*)` cobre `/admin`, `/admin/`, `/ADMIN`, `/Admin/` e `/admin//`, e não pega `/administrador` nem `/xadmin`.

### Bugs abertos
- **[Média, web, bloqueia] Uma aba aberta antes da exclusão recria o jogador excluído.**
  - Repro: a aba A aceita o aviso em `/ranqueado`; a aba B, no mesmo navegador, exclui os dados (`204`, cookies apagados, id dá `404`); a aba A, sem recarregar, entra na ranqueada e vence.
  - Resultado: `GET /api/player/<id>` volta a dar `200 {name:'Stale', elo:1016}`, e "Stale" volta ao leaderboard. O navegador fica sem cookie, então a pessoa não consegue excluir de novo pelo site.
  - Causa: `PlayerContext` guarda `hasConsented` e `playerId` só na memória da aba, e `RankedMatch` manda `join_ranked_queue` com o id antigo.
  - Correção recomendada (client):
    - (a) logo antes de cada `join_ranked_queue`, ler de novo os cookies `ttt_consent`/`ttt_player_id`; se o aceite sumiu ou o id mudou, não entrar na fila e mostrar a tela de aceite;
    - (b) avisar as outras abas na exclusão (`BroadcastChannel`) para elas zerarem o estado.
  - **Não** recomendo guardar no servidor uma lista de ids excluídos, porque isso guardaria dado de quem pediu exclusão.
  - Critério: `client/src/__tests__/qaStaleTabDeletion.test.tsx` verde.
  - O mesmo estado velho também manda o apelido nas partidas rápida e com amigo depois da exclusão. Nesse caso nada fica gravado, mas a correção (a) deve cobrir as três rotas.
- **[Baixa, frontend, não bloqueia]** Quem sai de uma ranqueada antes do fim só vê o próprio ELO no início depois de recarregar.
- **(Substituído na Rodada 3: o servidor responde `204` e a web trata.)** **Tarefa 4 (404 de `GET /api/player/:id` depois de recarregar): decisão do issue-planner é não corrigir.** O app trata `404` como "sem posição" e trataria `200 null` ou `204` como erro, então mudar o servidor quebraria o app. Fica como limitação conhecida: só um aviso no console, sem impacto de privacidade. Ver a rodada 2 da Entrega S.

### Métricas (rodada 2)
- `npx vitest run`: 17 arquivos e 114/114 no QA web, rodado duas vezes. Com o teste do E2E (`qaStaleTabDeletion`), o arquivo 18 fica **vermelho de propósito**. `tsc --noEmit` e `npm run build` ok.
- **Bundle (gzip):**
  - JS inicial `index-*.js`: 89,00 KB (meta ≤ 100);
  - JS total: ~118,6 KB (meta ≤ 170);
  - CSS: 5,24 KB (meta ≤ 10);
  - `useMatchSocket` (15,52 KB) e `Privacidade` (3,78 KB) continuam carregados sob demanda.
- `npm audit --omit=dev`: as mesmas 2 moderate do react-router 6 (GHSA-wrjc-x8rr-h8h6 e GHSA-337j-9hxr-rhxg). A correção só existe na major 7.
- **Lighthouse** 12.8.2, mobile, `vite preview`, mediana de 3 execuções:

| Página | Perf | A11y | BP | SEO | LCP | CLS | TBT | JS transferido |
|---|---|---|---|---|---|---|---|---|
| `/` | 99 | 100 | 100 | 100 | 1,64 s | 0 | 14 ms | 87,8 KB |
| `/cpu` | 98 | 100 | 100 | 100 | 1,67 s | 0 | 148 ms | 87,8 KB |
| `/ranqueado` (tela de aceite) | 99 | 100 | 100 | 100 | 1,62 s | 0 | 0 ms | 87,8 KB |
| `/privacidade` | 99 | 100 | 100 | 100 | 1,85 s | 0,060 | 0 ms | 93,8 KB |

- No `/cpu`, o TBT variou de 76 a 264 ms com a máquina carregada. A mediana fica dentro da meta (≤ 200 ms), mas uma execução isolada passou do limite.
- 0 terceiros, 0 erros no console no Lighthouse e 0 violações de CSP em 15 rotas.

### Conferência final: `/privacidade` × `PUBLICACAO.md` §6/§7 × strings do app × código (K1, issue-planner, 2026-11-15)
Comparei `client/src/pages/Privacidade.tsx`, `ExcluirDados.tsx`, `mobile/PUBLICACAO.md` §0, §6 e §7 e os textos `privacy_*` de `strings.xml` com o código: `server/src/app.ts` (`globalLimiter` e `adminLimiter` de 60 s, `ipMiddleware` em todas as rotas HTTP), `middleware/ipMiddleware.ts`, `models/GameRecord.ts`, `routes/stats.ts`, `routes/player.ts`, `mobile/.../data/RankingApi.kt` e `security/InputValidation.kt`.

**Conclusão:** os quatro textos dizem a mesma coisa sobre cada dado, a mesma base legal e o mesmo momento (antes ou depois do aceite), e isso bate com o código. A exceção é o bug médio acima.

| Dado | Base legal e momento (nos 4 textos) | Código |
|---|---|---|
| Apelido, identificador, ELO e V/D, partidas online | Consentimento, depois do aceite | Web: `RequireConsent` e cookies só no aceite. App: `playerId` só em `acceptConsent`. Servidor: `Player` só no fim da ranqueada |
| Resultado de Local/CPU (web) | Legítimo interesse, antes do aceite, sem nome e sem id | `routes/stats.ts` grava só as chaves permitidas. O app não chama `/api/stats/game` (grep: 0) |
| Localização pelo IP e IP anonimizado | Legítimo interesse, antes do aceite; últimos 500 acessos; o IP completo não é guardado | `ipMiddleware` (`MAX_ENTRIES=500`, só `anonymizedIp`) |
| IP do rate limit | Legítimo interesse, ~1 min em memória | Os dois limitadores usam MemoryStore de 60 s. O Socket.io não usa IP |
| Warm-up | Legítimo interesse, antes do aceite | `GET /api/health` sem corpo |
| Anúncios (app) | Consentimento | O SDK só inicia com `consented`; com OWNED, não inicia (E2E) |
| Exclusão | "Nada ligado ao jogador sobra" (§6.1 e `/excluir-dados`) | Vale no app e no servidor (C5). **Na web, falha no caso da aba antiga** (bug médio) |

Achados menores (não bloqueiam):
- `GameRecord` da CPU também guarda `humanWon` (se a pessoa venceu a CPU), e `/privacidade` lista "modo, vencedor, jogadas, duração e dificuldade". O dado não é pessoal e se deduz do vencedor, mas vale acrescentar "e se você venceu a CPU" na próxima revisão do texto.
- `/privacidade` diz "a cada acesso". As conexões Socket.io não passam pelo `ipMiddleware`, então o texto declara um pouco mais do que acontece, o que é o lado seguro.
- `PUBLICACAO.md` §6.1 só pode ser marcado como "exclusão disponível" depois que o bug médio for corrigido e o servidor estiver no ar.

### Não verificado nesta rodada
- Headers na Vercel de produção: `curl -I` em `/admin`, `/admin/` e `/ADMIN` depois do deploy.
- K2 no build de produção contra o servidor real. O preview não repassa `/api`, então o K2 foi feito no `vite dev` com proxy.
- Validação jurídica P1–P3.

## Rodada 3 (2026-11-15)

**Plano:** `.claude/plans/2026-11-15-base-legal.md` ("Decisões da Rodada 3") · **QA web:** APROVADO · **E2E web × app no emulador:** APROVADO

> Nenhum bloqueio de código da web. Sobram 3 bugs baixos que não bloqueiam. Antes de publicar: refazer o Lighthouse (o bundle mudou) e publicar a web junto com o servidor novo. Nada foi commitado.

### Bugs da Rodada 2: situação
| Bug | Situação | Evidência |
|---|---|---|
| **[Média, bloqueava] Aba antiga recria o jogador excluído** | **Resolvido** | `confirmConsent()` relê os cookies dentro do `useMatchSocket` antes de `search` (ranqueada e rápida), `createRoom` e `joinRoom`. A exclusão avisa as outras abas por `BroadcastChannel`, com fallback na chave `localStorage['ttt_player_deleted']`. `qaStaleTabDeletion.test.tsx` (versão original do QA) verde. E2E real: a aba A volta para "Aceite o aviso para jogar online" sem recarregar; com o oponente na fila, o id antigo continua `204` e não volta ao leaderboard; sem `BroadcastChannel`, nenhum frame `join_*`/`create_room` sai nas três rotas. Nenhuma lista de ids excluídos no servidor |
| **[Baixa] ELO no Início depois de sair da ranqueada** | **Resolvido nos caminhos principais** | "Desistir da partida", sair da página no meio, primeira ranqueada (id sem perfil), timeout de 5 s e partida rápida. E2E: o Início mostrou "983 ELO #2" 30 ms depois do abandono. Resta a corrida do bug 1 abaixo |
| **Tarefa 4: aviso no console com `404`** | **Resolvido** | O servidor responde `204` (ver "Mudanças de contrato"). `api.getPlayer` resolve `null` com `204`, `404` e `400`; `/` e `/ranqueado` mostram ELO 1000 e posição "—", com 0 erros no console |

### Mudanças de contrato / breaking changes
- `GET /api/player/:id` sem perfil: `404` → **`204` sem corpo** (detalhe na Rodada 3 da Entrega S). A web nova trata `204`, `404` e `400` como "sem perfil".
- Mensagem entre abas do mesmo navegador: `BroadcastChannel` e a chave `ttt_player_deleted` no `localStorage`, só como sinal de exclusão (sem apelido).

### Textos legais
- `/privacidade`, frase do resultado de Local/CPU: passa a dizer que, contra a CPU, o site envia o símbolo com que a pessoa jogou, e que o servidor guarda se ela venceu (`GameRecord.humanWon`). Antes, a lista era só "modo, vencedor, jogadas, duração e dificuldade", e o payload real também leva `humanSymbol`. O plano (texto da seção 1 e Anexo A) e `legalPlanText.test.tsx` foram atualizados com a mesma frase. `POLICY_VERSION` continua `'15 de novembro de 2026'`.
- `PUBLICACAO.md` e `strings.xml` não mudam: o app não envia resultados de Local/CPU (`POST /stats/game`: 0 chamadas no app).

### Métricas (rodada 3)
- `npx vitest run`: 20 arquivos e 135/135 em 5 de 6 execuções (na sexta, timeout intermitente do `warmUp.test.ts`, bug 3). Com o teste do E2E (`qaRound3Names.test.tsx`), 21 arquivos: 135 + 1 falha esperada (documenta o bug 2). `tsc --noEmit` e `npm run build` ok. `tests/headers.test.ts` 19/19.
- **Bundle (gzip):** JS inicial `index-*.js` 89,27 KB (era 89,00; meta ≤ 100); `useMatchSocket` 15,64 KB, sob demanda; `RankedMatch` 1,61 KB; CSS 5,24 KB.
- `npm audit --omit=dev`: as mesmas 2 moderate do react-router 6; 0 high e 0 critical.
- Mutação: 8 mutações (sem `confirmConsent` no `joinRoom` e no `search`, exclusão sem aviso, abandono sempre esperando, cleanup sem `markProfile`, sem timeout de 5 s, `markProfile` sem `profileVersion`, `giveConsent` ignorando o cookie). Todas são pegas; a última só pelo teste novo do QA (`qaRound3.test.tsx`).
- **Lighthouse não foi refeito.**

### Débitos técnicos e limitações conhecidas
- **[Baixa, web] O cabeçalho mostra o próprio apelido cru.** Com `'A' + U+115F + 'na   Bia' + U+3164`, a web mostra "Olá, A    na Bia" e o cookie `ttt_player` guarda o valor cru; o servidor, o app, o adversário e o Top 10 veem "Ana Bia". Nada diferente é gravado no servidor. Correção: aplicar a regra do `sanitizeName.ts` em `PlayerContext`/`Perfil` (cabeçalho, Perfil e cookie) e trocar o `it.fails` por `it` em `qaRound3Names.test.tsx`.
- **[Baixa, web] "Desistir da partida" e sair logo da página perde o `elo_update`:** o Início fica com o ELO antigo até recarregar. Correção sugerida: um ref `awaitingElo` no `leave()` de uma ranqueada em `playing`, e o cleanup esperar o `elo_update` nesse caso. Reproduzido só no teste unitário.
- **[Baixa, teste] `warmUp.test.ts` intermitente** (timeout de 5 s no `import('../main')` a frio; 1 em 6). Correção: timeout maior no teste.
- Comentário de `client/src/pages/Home.tsx:64` ainda fala em "404"; só comentário.
- Sem `BroadcastChannel` e com `localStorage` bloqueado ao mesmo tempo, uma aba antiga em `/perfil` que editar o apelido regrava o cookie `ttt_player` depois da exclusão. Raro; o `join` continua bloqueado pelo `confirmConsent`.
- Sem login no lançamento (decisão do usuário): o `playerId` aleatório do cookie é o segredo.

### Não verificado nesta rodada
- Lighthouse com o bundle novo.
- Web de produção na Vercel contra o servidor novo (conferir `204` sem aviso no console depois do deploy).
- Corrida do bug 2 contra um servidor lento.

## Ajustes finais (2026-11-15, sessão principal)
- **Apelido no cabeçalho:** a web limpa o próprio apelido com a mesma regra do servidor (`client/src/utils/sanitizeName.ts`, cópia de `server/src/utils/sanitizeName.ts`). O cabeçalho, o cookie e o servidor mostram o mesmo nome. O `qaRound3Names.test.tsx` deixou de ser `it.fails`.
- **"Desistir" e sair logo da página:** o socket fica aberto até o `elo_update` (no máximo 5 s), e o Início mostra o ELO novo. Teste novo `giveUpElo.test.tsx`; ele falha sem a correção e passa com ela.
- **`warmUp.test.ts`:** limite de 20 s para o import a frio. O teste parou de falhar de vez em quando.
- **Números:** Vitest 137/137 em 22 arquivos; `tsc` ok; JS inicial 89,45 KB comprimido.
- **Lighthouse mobile (1 execução por página, vite preview):**

| Página | Perf | A11y | BP | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 99 | 100 | 100 | 100 | 1,7 s | 0 | 0 ms |
| `/ranqueado` | 100 | 100 | 100 | 100 | 1,7 s | 0 | 0 ms |
