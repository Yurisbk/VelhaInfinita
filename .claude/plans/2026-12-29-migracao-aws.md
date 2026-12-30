# Migração da infraestrutura para a AWS com o menor custo (plano, 2026-12-29)

## Hoje

| Peça | Onde roda | Custo | Limitação |
|---|---|---|---|
| Site (SPA React) | Vercel, plano grátis | US$ 0 | nenhuma relevante |
| Servidor (Node + Socket.io) | Render, plano grátis | US$ 0 | dorme sem acesso; **27 s** para acordar; cada reinício zera os contadores em memória e derruba as partidas online |
| Banco | MongoDB Atlas M0 | US$ 0 | 512 MB; sem backup automático |

## Recomendação: ~US$ 7/mês, servidor sempre ligado em São Paulo

| Peça | Serviço AWS | Custo mensal estimado |
|---|---|---|
| Site | **S3** (bucket privado) + **CloudFront** com OAC | US$ 0 dentro do *always free* do CloudFront (1 TB e 10 milhões de requisições por mês). O S3 fica em centavos (o build tem cerca de 1 MB) |
| HTTPS do site | **ACM** (certificado em us-east-1, exigência do CloudFront) | US$ 0 |
| Servidor | **Lightsail Linux 1 GB com IPv4** em São Paulo (sa-east-1, disponível desde 12/06/2026) | **US$ 7** (inclui IP fixo, 40 GB de SSD e franquia de tráfego) |
| HTTPS da API | **Caddy** na própria instância (Let's Encrypt automático) | US$ 0 |
| Banco | **Continua no MongoDB Atlas M0** | US$ 0 |
| DNS | Continua onde está hoje (registro.br), ou Route 53 | US$ 0, ou US$ 0,50 no Route 53 |
| Alerta de gastos | **AWS Budgets** (alerta em US$ 10) | US$ 0 |
| **Total** | | **≈ US$ 7/mês**, pagos em dólar no cartão, com IOF |

Contas AWS novas ganham de US$ 100 a US$ 200 em créditos e um plano grátis de 6 meses. Antes de contar com eles, confira na
página do Free Tier se o Lightsail entra nos créditos.

### Por que essas escolhas
- **Lightsail, e não EC2:** um t4g.micro em São Paulo custa cerca de US$ 0,0134/h (≈ US$ 10/mês). Com IPv4 público
  (US$ 0,005/h, ≈ US$ 3,65/mês) e disco, passa de US$ 14. O Lightsail de US$ 7 já inclui IPv4, disco e tráfego.
- **1 GB, e não o plano de 512 MB:** o `server/README.md` registra memória perto de 512 MB sob carga. Além disso, a CPU
  da classificação roda numa thread separada (worker), que ocupa mais memória.
- **São Paulo:** os jogadores estão no Brasil, então a latência das jogadas online cai bastante em relação aos EUA. A
  franquia de tráfego em São Paulo é menor que na Virgínia, mas o jogo troca mensagens minúsculas.
- **Nada de Fargate, App Runner nem API Gateway WebSocket:**
  - Fargate só funciona com um load balancer, que custa a partir de cerca de US$ 16/mês.
  - API Gateway com Lambda obrigaria a reescrever as salas, as filas e o bot, que hoje vivem na memória do servidor.
- **Banco fora da AWS:** o DocumentDB custa centenas de dólares por mês, e o DynamoDB exigiria reescrever toda a camada
  de dados. O Atlas M0 continua grátis. Para reduzir a latência, dá para recriar o cluster em São Paulo: a
  documentação confirma o M0 grátis no Google Cloud São Paulo. Na AWS São Paulo, o M0 não está confirmado.

### Alternativa sem migrar (mesmo preço)
O **Render Starter** (≈ US$ 7/mês) também tira o sono e os 27 s de cold start, sem mexer em nada. A AWS só compensa se
você quiser tudo na sua conta AWS, controle do servidor (São Paulo, swap, SSH) ou usar os créditos de conta nova.

## Passo a passo

### Fase 0. Conta e segurança (1 hora)
1. Crie a conta AWS e ative o **MFA** no usuário root. Depois, use só um usuário do IAM Identity Center.
2. Crie dois alertas no **AWS Budgets**: um em US$ 10 e outro em US$ 20.
3. Escolha a região **sa-east-1** para o Lightsail. O certificado do CloudFront precisa ser emitido em **us-east-1**.

### Fase 1. Servidor no Lightsail (2 a 3 horas)
1. Crie a instância: Ubuntu LTS, plano Linux 1 GB com IPv4, em São Paulo. Anexe um **IP estático**, que é grátis
   enquanto estiver ligado a uma instância.
2. No firewall do Lightsail, deixe abertas só as portas **22** (restrita ao seu IP), **80** e **443**.
3. Na instância:
   - instale o Node 22 LTS e o Caddy;
   - crie um usuário `velha` sem sudo;
   - ative o `unattended-upgrades`;
   - crie um swap de 1 GB;
   - desligue o login por senha no SSH.
4. Clone o repositório e rode `npm ci --prefix server` e `npm run build --prefix server`. Crie um serviço systemd com
   `Restart=always` e as variáveis em `/etc/velha.env` (permissão 600):
   - `NODE_ENV=production`, `PORT=3001`;
   - `MONGO_URI`, `ADMIN_PASSWORD` e, se for usar, `METRICS_TOKEN`. Aproveite para **trocar os segredos**, pendência
     antiga do `server/.env` que ficou no histórico do git;
   - `FRONTEND_URL=https://www.velhainfinita.com.br`.
5. Configure o Caddy com `api.velhainfinita.com.br` → `reverse_proxy localhost:3001`. Ele emite o certificado sozinho e
   repassa WebSocket sem configuração extra.
6. No DNS, crie um registro `A` de `api.velhainfinita.com.br` para o IP estático.
7. No **MongoDB Atlas**, em *Network Access*, libere o IP estático. Se a regra `0.0.0.0/0` existir, remova.
8. Para testar, rode `curl https://api.velhainfinita.com.br/api/health` e jogue uma partida online contra o próprio
   servidor novo.

Atenção ao `trust proxy`: o `app.ts` usa `trust proxy 1`. Com o Caddy na frente, isso continua certo: há um proxy só, e
o IP real do jogador chega no `X-Forwarded-For`.

### Fase 2. Site no S3 + CloudFront (2 horas)
1. Crie um bucket S3 **privado**, com *Block Public Access* ligado.
2. Crie uma distribuição CloudFront com origem no bucket via **OAC** e anexe o certificado ACM de
   `www.velhainfinita.com.br` e `velhainfinita.com.br`.
3. Crie uma **CloudFront Function** (*viewer request*) que:
   - redireciona `velhainfinita.com.br` para `https://www.velhainfinita.com.br`;
   - reescreve as rotas do SPA para `/index.html`, exceto arquivos com extensão (`/assets/*`, `/app-ads.txt`,
     `/robots.txt`, `/sitemap.xml`, `/og-image.png`).
4. Crie uma **Response Headers Policy** com os mesmos cabeçalhos do `client/vercel.json`: CSP com o hash do script de
   tema, HSTS, `X-Content-Type-Options`, `Referrer-Policy` e `Permissions-Policy`.
   - Troque, no `connect-src`, `velhainfinita.onrender.com` por `api.velhainfinita.com.br`, tanto em `https://` quanto em
     `wss://`.
   - Hoje o `tests/headers.test.ts` confere o `vercel.json`. Para não haver duas fontes, passe os cabeçalhos para um
     arquivo único (`client/headers.json`), do qual saem o `vercel.json` (enquanto existir), a política do CloudFront e o
     `vite preview`.
5. Configure o cache:
   - `/assets/*`: `max-age` de 1 ano, porque os nomes têm hash;
   - `index.html`: `no-cache`;
   - `app-ads.txt`: `text/plain`.
6. Faça o build com `VITE_API_URL=https://api.velhainfinita.com.br`, além de `VITE_CONTROLLER_NAME` e
   `VITE_CONTACT_EMAIL`, que ainda faltam em produção. Depois:
   - envie os arquivos com `aws s3 sync dist s3://<bucket> --delete`;
   - invalide o cache com `aws cloudfront create-invalidation --paths "/index.html"`.
7. Para testar antes de mudar o DNS, use o domínio `*.cloudfront.net`. As chamadas à API vão falhar por CORS, o que é
   esperado: confira só os cabeçalhos e as rotas.

### Fase 3. App Android (antes da primeira publicação na loja)
- Troque `releaseServerUrl` em `mobile/app/build.gradle.kts` de `https://velhainfinita.onrender.com` para
  `https://api.velhainfinita.com.br`.
- **Faça isso antes de publicar.** Depois que o app estiver na loja, cada troca de servidor exige uma atualização, e
  quem não atualizar fica sem modo online.
- Com o domínio próprio na API, nunca mais será preciso atualizar o app por causa de servidor.

### Fase 4. Virada (30 minutos, num horário de pouco movimento)
1. No DNS, aponte `www` (CNAME) e o domínio raiz (ALIAS/ANAME, ou o redirecionamento do registro.br) para a CloudFront.
   Reduza o TTL para 300 s um dia antes.
2. A partir daí, o site novo fala com `api.velhainfinita.com.br`. O Render continua de pé, servindo quem ainda tem o
   site antigo em cache.
3. Acompanhe o `/admin` por alguns dias: erros 5xx, latência por rota e reinícios. No Lightsail, os reinícios devem cair
   para quase zero.
4. Depois de 1 ou 2 semanas sem problema, desligue o Render e o projeto da Vercel. Mantenha o domínio.

### Fase 5. Deploy automático (opcional, 1 a 2 horas)
O GitHub Actions é grátis até 2.000 minutos por mês em repositório privado.
- **Site:** a cada push na `main`, o Actions faz o build, roda os testes, sincroniza com o S3 e invalida o cache. Use
  **OIDC do GitHub com uma role IAM** limitada ao bucket e à distribuição, sem chaves de longo prazo.
- **Servidor:** a cada push, o Actions roda os testes e depois, por SSH (chave só de deploy, como secret), faz
  `git pull`, `npm ci`, `npm run build` e `systemctl restart`.
- Com o build feito na instância, o `server/dist` deixa de precisar ficar no git.

## Riscos e cuidados
- **Instância única:** se o Lightsail cair, o online cai até o systemd ou você reiniciar. Hoje, no Render, é igual.
  Snapshots semanais custam US$ 0,05/GB por mês (≈ US$ 0,50 para o disco de 40 GB).
- **Atualizações do sistema** ficam por sua conta. O `unattended-upgrades` cobre as de segurança, mas reinicie a
  instância uma vez por mês.
- **Tráfego acima da franquia** do Lightsail em São Paulo custa US$ 0,15/GB. Com o tamanho das mensagens do jogo, isso é
  improvável.
- **Privacidade e Play:**
  - Os dados continuam os mesmos e o banco continua no Atlas.
  - A política de privacidade não cita provedores de hospedagem pelo nome, mas confirme isso na revisão jurídica.
  - No Data Safety, nada muda: a AWS processa os dados em seu nome, e isso não conta como compartilhamento.
- **Backup do banco:** o Atlas M0 não faz backup automático. Agende um `mongodump` semanal, por cron na própria
  instância, para um bucket S3 com expiração de 30 dias. O custo fica em centavos.

## Fontes (consultadas em 29/12/2026)
- Preços do Lightsail: https://aws.amazon.com/lightsail/pricing
- Lightsail em novas regiões (São Paulo): https://aws.amazon.com/pt/about-aws/whats-new/2026/06/amazon-lightsail-aws-regions/
- Lightsail em São Paulo, franquia e tráfego: https://www.ssdnodes.com/learn/lang/pt/amazon-vps-in-sao-paulo-what-lightsail-costs
- Free Tier para contas novas (créditos e plano de 6 meses): https://aws.amazon.com/free/faqs/
- CloudFront *always free* e planos de preço fixo: https://aws.amazon.com/cloudfront/pricing
- Cobrança de IPv4 público: https://aws.amazon.com/blogs/aws/new-aws-public-ipv4-address-charge-public-ip-insights
- EC2 t4g.micro em sa-east-1: https://aws.amazon.com/ec2/pricing/on-demand/
- Atlas free tier e Flex: https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/ e https://mongodb.com/docs/atlas/billing/atlas-flex-costs
