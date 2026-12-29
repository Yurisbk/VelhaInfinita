# Velha Infinita: web (client)

React 18 + Vite + TypeScript + Tailwind. Deploy na Vercel (`vercel.json`).

## Rodar

```bash
npm ci
npm run dev       # http://localhost:5173, com proxy de /api e /socket.io para http://localhost:3001
npm test          # Vitest (inclui a paridade de headers entre vercel.json e o preview)
npm run build     # tsc + vite build em dist/
npm run preview   # serve dist/ em http://localhost:4173 com os mesmos headers da Vercel
```

## Variáveis de ambiente (Vercel: Settings > Environment Variables)

| Variável | Para quê |
|---|---|
| `VITE_API_URL` | Origem do servidor do jogo (ex.: `https://velhainfinita.onrender.com`). Vazia = mesma origem (proxy do dev/preview). Se mudar de domínio, atualize o `connect-src` da CSP em `vercel.json`. |
| `VITE_CONTROLLER_NAME` | Nome do controlador dos dados, mostrado em `/privacidade`. |
| `VITE_CONTACT_EMAIL` | E-mail público de privacidade, mostrado em `/privacidade` e `/excluir-dados`. |

Sem `VITE_CONTROLLER_NAME` ou `VITE_CONTACT_EMAIL`, o build imprime um aviso e as páginas mostram
"[definir antes de publicar]". Defina os dois antes de publicar o app na Play Store.

## URL do site

A URL de produção fica em `SITE_URL`, no `vite.config.ts`. Dela saem o canonical e as tags Open Graph do `index.html`,
o `robots.txt` e o `sitemap.xml` (gerados no build). Para um domínio próprio, troque só ali.

## Headers de segurança

Ficam em `vercel.json` (CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`; `noindex` no
`/admin`; `text/plain` no `/app-ads.txt`). O `vite preview` aplica as mesmas regras lendo esse arquivo, e
`tests/headers.test.ts` confere a paridade. Qualquer domínio novo (API, anúncios) precisa entrar na CSP.

O único script inline é o do tema, no `index.html`, liberado na CSP pelo hash `sha256`. Se ele mudar, atualize o
hash em `vercel.json` e em `tests/headers.test.ts`; o teste calcula o hash do arquivo e falha até isso ser feito.

## Idiomas (português e inglês)

- Na primeira visita, o site pede o idioma (`LanguageGate`). A escolha fica em `localStorage` (`ttt_lang`) e pode
  ser trocada no rodapé. Até a escolha, a página por trás fica em português, que é o que os buscadores indexam.
- Os textos ficam em `src/i18n/pt.ts`, que é a fonte, e `src/i18n/en.ts`. O tipo `Messages` sai do `pt.ts`, então
  o `tsc` falha se faltar uma chave no inglês.
- As páginas legais têm uma versão por idioma: `pages/Privacidade.tsx` com `legal/PrivacyEn.tsx`, e
  `pages/ExcluirDados.tsx` com `legal/DeleteDataEn.tsx`. Mude as duas juntas.
- O servidor manda os erros do socket em português; `en.match.serverErrors` traduz pelo texto exato.
  `tests/serverErrors.test.ts` falha se surgir no `gameSocket.ts` uma mensagem sem tradução.
- O painel `/admin` continua só em português.

## Temas claro e escuro

As cores ficam em variáveis CSS (`src/index.css`): o escuro é o padrão e `[data-theme='light']` redefine as cores.
O Tailwind expõe essas variáveis como `page`, `card`, `fg`, `accent`, `gold`, `win`, `loss`, `danger`, `warn`,
`piece-x` e `piece-o`. Use esses tokens em vez de `white` ou de cores fixas. O branco fica só no texto sobre fundo
colorido, como botões e cards com gradiente. Sem escolha salva (`ttt_theme`), o tema segue o do sistema.

## app-ads.txt

`public/app-ads.txt` vai para `https://www.velhainfinita.com.br/app-ads.txt`. Hoje ele só tem comentários. Para ativar:

1. No AdMob, abra **Apps > Ver todos os apps > app-ads.txt** (ou o aviso "Configurar app-ads.txt") e copie a linha
   mostrada. Ela tem o formato `google.com, pub-<seu ID de editor>, DIRECT, f08c47fec0942fa0`.
2. Cole a linha em `public/app-ads.txt`, abaixo dos comentários, sem alterar nada nela.
3. Faça o deploy e confira: `curl -iL https://velhainfinita.com.br/app-ads.txt` deve terminar em `200`,
   `Content-Type: text/plain; charset=utf-8` e a linha colada. O domínio sem `www` redireciona para o `www`.
4. No Play Console, o site do desenvolvedor na ficha da loja precisa ser `https://www.velhainfinita.com.br`.
5. No AdMob, volte à página do app-ads.txt e clique em **Verificar atualizações**. A verificação pode levar até 24 h.

Use sempre o domínio próprio, nunca o `velha-infinita.vercel.app`. O servidor só aceita chamadas de
`https://www.velhainfinita.com.br` (`FRONTEND_URL` no Render). Pelo `vercel.app`, o CORS bloqueia a API: ranking,
partidas online, `/admin` e `/excluir-dados` não funcionam.
