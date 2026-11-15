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

## app-ads.txt

`public/app-ads.txt` vai para `https://velha-infinita.vercel.app/app-ads.txt`. Hoje ele só tem comentários. Para ativar:

1. No AdMob, abra **Apps > Ver todos os apps > app-ads.txt** (ou o aviso "Configurar app-ads.txt") e copie a linha
   mostrada. Ela tem o formato `google.com, pub-<seu ID de editor>, DIRECT, f08c47fec0942fa0`.
2. Cole a linha em `public/app-ads.txt`, abaixo dos comentários, sem alterar nada nela.
3. Faça o deploy e confira: `curl -i https://velha-infinita.vercel.app/app-ads.txt` deve responder `200`,
   `Content-Type: text/plain; charset=utf-8` e a linha colada.
4. No Play Console, o site do desenvolvedor na ficha da loja precisa ser `https://velha-infinita.vercel.app`.
5. No AdMob, volte à página do app-ads.txt e clique em **Verificar atualizações**. A verificação pode levar até 24 h.
   Se o AdMob não aceitar o domínio `vercel.app`, o plano B é um domínio próprio (troque `SITE_URL`).
