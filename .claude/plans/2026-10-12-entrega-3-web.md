# Plano: Entrega 3 — Web: privacidade/exclusão, segurança, performance e monetização

**Status:** PRÉ-APROVADO pelo usuário (DoD: "projeto seguro, seguindo as regras da playstore e com performance") · 2026-10-12. Itens marcados **[CUSTO]/[CONTA]/[ESCOPO]** dependem de resposta do usuário (QW1–QW3); o resto segue já.
**Executor:** `frontend-developer` (React 18 + Vite + TS + Tailwind; deploy Vercel) — mexer **só em `client/`** (o `server/` é da Entrega S; o `mobile/` não muda).
**Branch:** `feat/android-app` · **sem commit/push** (a sessão principal commita e faz merge no fim).
**Relacionados:** Entrega 1 `.claude/plans/2026-10-11-android-app-port-ranking.md`; Entrega 2 `.claude/plans/2026-10-12-android-monetizacao-publicacao.md` (contrato do DELETE, QS1–QS8, rev. 3); Entrega S `.claude/plans/2026-10-12-entrega-s-servidor.md`; roteiro de publicação `mobile/PUBLICACAO.md` (fonte do que a política precisa dizer).

## Objetivo
Publicar na web o que o Play exige para o app (política de privacidade, página de exclusão, `app-ads.txt`), alinhar a web às regras de identidade/exclusão/cold start do app, endurecer segurança (headers/CSP, sem terceiros desnecessários) e atingir metas de performance medidas. Monetização web conforme a decisão do usuário (QW1–QW3).

## Fatos levantados no código
- `client/src/context/PlayerContext.tsx`: `playerId` gerado com `Math.random()`; cookies `ttt_player_id`, `ttt_player`, `ttt_consent` com `SameSite=Lax`, **sem `Secure`**.
- `client/src/pages/Perfil.tsx`: aviso LGPD diz "Não compartilhamos informações pessoais com terceiros" e cita IP — mas `index.html` carrega **Google Fonts do CDN do Google** (transfere o IP do visitante ao Google; também bloqueia renderização).
- `client/vercel.json`: só o rewrite `/(.*) → /index.html`; **nenhum header de segurança**. Hoje `/app-ads.txt` devolve o HTML do SPA (o arquivo não existe; arquivos estáticos têm precedência sobre o rewrite na Vercel).
- `index.html`, `public/robots.txt`, `public/sitemap.xml`: canonical/OG/sitemap apontam para `https://tictactoe-infinite.app/` (domínio que não é o do projeto) e `og-image.png` **não existe** em `public/`.
- Bundle de produção atual: **~120 KB gzip** num único chunk (admin de 578 linhas, socket.io e framer-motion entram na carga inicial).
- `useMatchSocket.ts`: `connect_error` → "Não foi possível conectar ao servidor. Tentando novamente…" (sem aviso de servidor acordando; sem warm-up).
- `AdminDashboard.tsx`: senha em `sessionStorage` (aceitável com CSP; admin deve ter `noindex`).
- Rota `/login` é alias de `/perfil` (sobra do login removido; inofensiva).
- `DELETE /api/player/:id` já existe nesta branch (Entrega S).

## Decisões (pela recomendação, dentro da pré-aprovação)
1. **`playerId` web com `crypto.randomUUID()`** (fallback `crypto.getRandomValues` montando UUID v4). IDs antigos **continuam válidos** (trocar apagaria o ELO). Cookies ganham `Secure` quando a página é HTTPS.
2. **"Excluir meus dados" no Perfil da web**: confirmação → `DELETE /api/player/:id` → **só com `204`** apaga os cookies `ttt_player_id`, `ttt_player`, `ttt_consent` e volta ao início (novo id na próxima visita); qualquer outra resposta/erro de rede → "Não foi possível excluir agora. Tente de novo." e nada é apagado.
3. **`/privacidade` e `/excluir-dados`** como rotas React **lazy** (fora do bundle inicial), acessíveis sem consentimento e sem login, linkadas num rodapé presente em todas as páginas e no aviso do Perfil. Conteúdo mínimo em "Conteúdo da política".
4. **Dados do controlador configuráveis**: `VITE_CONTROLLER_NAME`, `VITE_CONTACT_EMAIL`. Sem eles, o build imprime **aviso** e a página mostra "[definir antes de publicar]" — **pendência do usuário (QS6)**.
5. **`client/public/app-ads.txt`** só com linhas de comentário (`#`) explicando que será preenchido com a linha do AdMob; procedimento documentado em `client/README.md` (criar se não existir) e referenciado no `mobile/PUBLICACAO.md` **por quem mantém o mobile** (aqui só o README do client). Não inventar publisher ID.
6. **Cold start** igual ao app: `GET /api/health` fire-and-forget ao carregar o site; nas telas online "Conectando…" → após 5 s sem conexão "O servidor está acordando, isso pode levar até 1 minuto"; reconexão automática mantida; queda no meio da partida mantém "Conexão com o servidor perdida.".
7. **Fonte self-hosted**: "Press Start 2P" (licença OFL) servida de `client/` (ex.: `@fontsource/press-start-2p` ou woff2 local com `font-display: swap` e `preload`). **Nenhuma requisição a `fonts.googleapis.com`/`fonts.gstatic.com`.**
8. **Headers de segurança na Vercel** (`vercel.json`, todas as rotas): `Content-Security-Policy` (abaixo), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()`, `X-Frame-Options: DENY`; `/admin` com `X-Robots-Tag: noindex, nofollow`; `/app-ads.txt` com `Content-Type: text/plain; charset=utf-8`. Os **mesmos headers** no `preview` do Vite (para medir e testar localmente) — teste garante paridade com o `vercel.json`.
   CSP inicial (sem anúncios): `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://velhainfinita.onrender.com wss://velhainfinita.onrender.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests`. (`'unsafe-inline'` em estilo é exigido pelos estilos inline do framer-motion; scripts sem inline — o JSON-LD não é executável.) Se o QW2 for aprovado, a CSP é ampliada **só** com os domínios documentados pelo Google para AdSense.
9. **SEO corrigido**: canonical, OG, `robots.txt` e `sitemap.xml` apontando para a URL de produção (`https://velha-infinita.vercel.app`, num único lugar fácil de trocar se houver domínio próprio — QW1); gerar `public/og-image.png` 1200×630 simples ou remover as tags de imagem. Sitemap inclui `/privacidade` e `/excluir-dados`.
10. **Aviso LGPD da web atualizado** (Perfil): cookies de identificação/apelido/consentimento, envio ao servidor (quando e para quê), localização aproximada pelo IP sem guardar IP bruto, link para `/privacidade` e para "Excluir meus dados". "Não compartilhamos com terceiros" só fica se continuar verdade **para a web** (com fonte self-hosted e sem anúncios, continua; se o QW2 ativar anúncios, a frase sai).
11. **Code splitting**: rotas lazy para `/admin`, `/privacidade`, `/excluir-dados` e para as telas online (`/online`, `/partida-rapida`, `/ranqueado`), tirando `socket.io-client` da carga inicial; avaliar `LazyMotion` + `m` do framer-motion para cortar peso, se necessário para o orçamento.
12. **`npm audit --omit=dev` do client** sem high/critical (atualização compatível; major → reportar).
13. **Anúncios e plano pago na web**: ver QW1–QW3. **Nada de código de anúncio/pagamento** até a resposta (W8 condicional).

## Conteúdo da política (`/privacidade`) — deve bater com `mobile/PUBLICACAO.md`
- Controlador e contato (configuráveis; decisão 4). Data da versão.
- **Web:** cookies `ttt_player_id` (identificador aleatório), `ttt_player` (apelido), `ttt_consent` (aceite) — 1 ano; `sessionStorage` só no painel admin; nenhum cookie de terceiros; fonte servida pelo próprio site.
- **App Android:** apelido e identificador aleatório no aparelho (e no backup do Android); **anúncios do Google AdMob sempre não personalizados**, **mesmo que o formulário de consentimento do Google exibido na UE/Reino Unido/Suíça mencione personalização**; o SDK do Google coleta IP, informações do app/aparelho, diagnóstico, App Set ID e, **em versões antigas do Android, o ID de publicidade**, para entrega de anúncios, medição e prevenção de fraude; quem compra "Remover anúncios" não tem o SDK de anúncios inicializado; compra processada pelo **Google Play** (o app não recebe dados de pagamento); a **biblioteca de compras do Google Play pode enviar dados técnicos de diagnóstico ao Google**.
- **Servidor do jogo (web e app):** apelido, identificador aleatório, ELO e vitórias/derrotas (ranqueada); partidas online sem nomes; **localização aproximada derivada do IP, com IP anonimizado e sem guardar o IP bruto**, só em memória para estatística; endereço IP usado para limite de requisições.
- Finalidades e base legal (LGPD Art. 7º — consentimento para apelido/cookies; demais conforme validação jurídica — pendência 15 da Entrega 2).
- Compartilhamento/operadores: Google (anúncios e compras no app), provedores de hospedagem (Vercel — site; Render — servidor; provedor do banco MongoDB — **confirmar com o usuário**); transferência internacional (Art. 33).
- Crianças e adolescentes: público 13+; sem publicidade baseada em perfil.
- Retenção; direitos do titular (Art. 18) e como exercer: app, web e e-mail (link para `/excluir-dados`); reclamação à ANPD.
- Alterações da política.

## Contrato consumido
Sem mudança no servidor. Usa `GET /api/health`, `GET /api/player/leaderboard`, `GET /api/player/:id`, `DELETE /api/player/:id` (204/400/429/5xx; tratar `404` como erro, igual ao app) e o Socket.io atual.

## Perguntas ao usuário (o orquestrador leva)
- **QW1 [CUSTO]** domínio próprio (~R$ 40/ano `.com.br`): resolve AdSense (que em geral não aceita subdomínio de hospedagem como `*.vercel.app`), torna o `app-ads.txt` robusto para o AdMob e dá URL estável para política/ficha da loja. **Recomendação: sim, antes de publicar.**
- **QW2 [CONTA]** anúncios na web via Google AdSense (conta + aprovação do site; anúncios não personalizados; CMP do Google para UE; CSP ampliada). **Recomendação: sim, depois do QW1**; até a aprovação, nenhum anúncio/espaço reservado no site.
- **QW3 [CONTA + CUSTO + ESCOPO]** plano pago na web ("Remover anúncios" sem conta de usuário): exige gateway (Mercado Pago/Stripe, contas e taxas — em R$ 1,99 a taxa de cartão consome boa parte), webhook e verificação **no servidor** (nova entrega de servidor), armazenamento do direito e um código de restauração (cookie some se o navegador for limpo). **Recomendação: não ter agora**; reavaliar com tráfego real. A web pode só ter anúncios leves.

## Tarefas — frontend-developer (W1–W7 já; W8 só após QW2)
**W1. Identidade** — decisão 1. **Aceite:** Vitest: novo id é UUID v4 válido gerado por `crypto.randomUUID` (mock), fallback funciona sem `randomUUID`, id existente em cookie é preservado; cookie com `Secure` em HTTPS e sem em HTTP (localhost).
**W2. Excluir meus dados** — decisão 2. **Aceite:** Vitest com `fetch` mockado: 204 apaga os 3 cookies; 400/404/429/500/rede mantêm tudo e mostram o erro; botão desabilitado durante a requisição; confirmação obrigatória.
**W3. Páginas legais e rodapé** — decisões 3, 4 e 10 e "Conteúdo da política". **Aceite:** rotas lazy acessíveis sem consentimento; rodapé com links em todas as páginas; aviso do Perfil atualizado; aviso no build sem `VITE_CONTROLLER_NAME`/`VITE_CONTACT_EMAIL`; checklist do conteúdo coberto item a item no relatório (com o trecho correspondente do `mobile/PUBLICACAO.md`).
**W4. `app-ads.txt` + README** — decisão 5. **Aceite:** `dist/app-ads.txt` existe, só comentários, servido como `text/plain` no preview; README com o passo a passo (pegar a linha no AdMob → colar → deploy → verificar no AdMob).
**W5. Cold start** — decisão 6. **Aceite:** Vitest com timers falsos: "Conectando…" → aos 5 s a mensagem de servidor acordando; conectar limpa a mensagem; warm-up chamado uma vez por carga.
**W6. Segurança e SEO** — decisões 7, 8, 9, 12. **Aceite:** sem requisições a domínios de terceiros ao carregar `/`, `/cpu`, `/ranqueado`, `/privacidade` (Playwright/DevTools no preview); headers presentes no preview e idênticos ao `vercel.json` (teste de paridade); app funcionando com a CSP (sem violações no console: jogar CPU, online contra o servidor local, admin); `npm audit --omit=dev` sem high/critical; canonical/OG/robots/sitemap com a URL de produção; `og-image.png` existe ou as tags saíram.
**W7. Performance** — decisão 11 e metas abaixo. **Aceite:** metas WP1–WP5 atingidas e relatadas.
**W8. Anúncios web (condicional ao QW2 + QW1)** — será detalhado após a resposta: AdSense com anúncios não personalizados, carregado após o conteúdo principal (`requestIdleCallback`/após `load`), espaço reservado de altura fixa só quando o provedor estiver ativo, nunca sobre o tabuleiro, CSP ampliada com os domínios documentados pelo Google, CMP do Google para UE, aviso LGPD e política atualizados, meta de CLS ≤ 0,1 **com** anúncio.

## Metas de performance (WP)
Medidas em `vite build` + `vite preview` com os headers de produção, Lighthouse mobile (throttling padrão), mediana de 3 execuções, nas páginas `/`, `/cpu`, `/ranqueado`, `/privacidade`:
| # | Critério | Meta |
|---|---|---|
| WP1 | Lighthouse mobile | Performance ≥ 90, Acessibilidade ≥ 90, Boas práticas ≥ 95, SEO ≥ 90 |
| WP2 | Web Vitals de laboratório | LCP ≤ 2,5 s; CLS ≤ 0,1; TBT ≤ 200 ms (proxy de INP) |
| WP3 | Orçamento de bundle | JS carregado em `/` ≤ 100 KB gzip; JS total ≤ 170 KB gzip; CSS ≤ 10 KB gzip (hoje ~120 KB gzip num chunk só) |
| WP4 | Fonte | self-hosted, woff2 ≤ 30 KB, `preload` + `font-display: swap`; 0 requisições ao Google Fonts |
| WP5 | Terceiros | 0 requisições de terceiros na carga de qualquer página (até o W8) |
| WP6 | Anúncios (só com W8) | CLS ≤ 0,1 com anúncio; LCP sem piora > 10% vs. sem anúncio; script de anúncio só depois do conteúdo principal |
INP de campo (usuários reais) fica para acompanhamento pós-lançamento (Search Console / Vercel Analytics, se o usuário quiser).

## Riscos e mitigação
| Risco | Mitigação |
|---|---|
| CSP quebrar o site em produção | Mesmos headers no preview + teste de paridade + E2E com a CSP ativa; verificação pós-deploy com `curl -I` |
| Política divergir do app/Play (motivo de rejeição/remoção) | Conteúdo amarrado ao `mobile/PUBLICACAO.md`; checklist item a item; revisão do issue-planner antes do release note |
| Publicar com controlador/e-mail "[definir…]" | Aviso no build + pendência do usuário |
| IDs antigos gerados com `Math.random()` | Risco baixo (servidor nunca expõe ids); trocar apagaria o ELO — mantidos |
| Rotas lazy piorarem a navegação para o online | Chunks pequenos; prefetch ao passar o mouse/entrar no Home é opcional |
| Vercel servir `app-ads.txt` diferente do preview | Verificação pós-deploy (`curl -I https://velha-infinita.vercel.app/app-ads.txt` → 200 `text/plain`) |

## Plano de teste — qa
1. `cd client && npm ci && npm test && npm run build`; `npm audit --omit=dev`; tamanhos gzip do build (WP3).
2. Lighthouse mobile (CLI com o Chromium do Playwright) no `vite preview` com os headers — 3 execuções por página; WP1, WP2, WP4, WP5.
3. Headers no preview e paridade com `vercel.json`; `/admin` com `noindex`; `/app-ads.txt` `text/plain` só com comentários.
4. Navegador com a CSP ativa: Home, CPU, Local, Online (sala, rápida, ranqueada contra o servidor local desta branch), Ranking, Perfil, admin — 0 violações de CSP no console, 0 requisições de terceiros.
5. Excluir meus dados (web) contra o servidor local: 204 → cookies apagados, `GET /api/player/<id>` 404, ranking sem o jogador; servidor desligado → erro e cookies mantidos.
6. Cold start: servidor desligado → "Conectando…" → 5 s → mensagem de servidor acordando; ligar o servidor → conecta sozinho.
7. Conteúdo de `/privacidade` e `/excluir-dados` contra o checklist "Conteúdo da política" e o `mobile/PUBLICACAO.md` (sem contradições); links no rodapé e no Perfil; acessíveis sem consentimento.
8. Regressão: crossplay web × app (emulador **só se estiver livre — um por vez, regra global**; senão web × web) em sala, rápida e ranqueada com ELO; leaderboard e "Minha posição"; testes existentes do client.
9. Veredito APROVADO/REPROVADO com bugs reproduzíveis; máximo 2 ciclos.

## Pós-merge (sessão principal / usuário)
- `curl -I https://velha-infinita.vercel.app/` (headers), `/app-ads.txt` (200 `text/plain`), `/privacidade` e `/excluir-dados` (200).
- Configurar `VITE_CONTROLLER_NAME` e `VITE_CONTACT_EMAIL` na Vercel antes de publicar o app.

## Pendências do usuário geradas aqui
- QW1–QW3.
- Confirmar o provedor do banco MongoDB (para a lista de operadores da política).
- Dados do controlador e e-mail público (já pendente — QS6).
