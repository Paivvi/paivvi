# Paivvi — app pessoal de controle financeiro

App sob medida para substituir a planilha do Google Sheets: dashboards, lançamentos,
categorias, contas e captura rápida no celular. Roda em **Next.js** com **Lakebase
Postgres (Neon)** e foi estruturado para publicar na **Vercel** de graça.

## O que já está pronto

- **Login multiusuário** (cada conta vê apenas os próprios dados), com validação de
  e-mail/senha e **recuperação de senha por código enviado no e-mail**
- **Dashboard** com saldo em contas, receitas, despesas, resultado, previstos,
  fluxo mensal, gastos por categoria e por forma de pagamento
- **Receitas e Despesas em seções separadas**, com busca, filtros por
  mês/categoria/status, edição e exclusão
- **Captura rápida**: valor, categoria em chips, conta/forma, “colar notificação” que
  interpreta o texto do banco
- **Categorias** e **contas** editáveis, com cores e tipos
- **Família**: convite por e-mail para compartilhar os mesmos lançamentos, com acesso e edição
- **Cartões**: formas marcadas como cartão, fatura por mês/ano e botão “marcar fatura como paga”
- **Avisos**: banner no app e notificação push diária quando há conta prevista para o dia
- **PWA**: instala no iPhone (Safari → Adicionar à Tela de Início) e no Windows
- **Importação da planilha** (1.397 lançamentos de 2025–2027 + 17 recorrências)
- **Exportação CSV** para backup
- **Atalho do iPhone** via endpoint com token (POST de texto → fila de capturas)

## Rodar localmente

Pré-requisitos: Node 20+ e um projeto no [Neon](https://neon.tech) (plano grátis).

```powershell
npm install
neon env pull                 # grava DATABASE_URL e DATABASE_URL_UNPOOLED no .env.local
npm run db:init               # cria o schema no Postgres
npm run dev
```

Abra http://localhost:3000

> Se você já tem o banco populado (como este projeto), não rode `npm run db:init`
> em um banco com dados: o schema usa `CREATE TABLE IF NOT EXISTS` e não apaga nada,
> mas é sempre bom confirmar o `DATABASE_URL` antes.

> **PWA só em produção:** o service worker é registrado apenas no build de produção.
> Para instalar no iPhone ou no Windows, rode `npm run build` e depois `npm start`
> (ou `npm run start:lan` para acessar pela rede local). No `npm run dev` o app
> desregistra o service worker e limpa caches antigos para não servir JS desatualizado.

A conta principal já está criada e com os dados importados. As credenciais são
pessoais e **não ficam no repositório**. Para criar outra conta, use “Criar conta”:
ela começa com categorias, contas e formas de pagamento padrão e dados isolados por
`user_id`.

### E-mail: recuperação de senha e convite de família (grátis)

Os dois fluxos usam o **Gmail da sua conta Google**, através de um **Google Apps
Script**. Não precisa de domínio próprio nem de provedor pago. O código do script está
em `scripts/google-apps-script-mail.gs`.

1. Abra https://script.google.com → **Novo projeto**.
2. Apague o `Code.gs` e cole o conteúdo de `scripts/google-apps-script-mail.gs`.
3. Troque `SECRET` por um segredo longo e aleatório.
4. Rode a função `testarEnvio` para autorizar o Gmail.
5. **Implantar → Nova implantação → App da Web**:
   - Executar como: **Eu**
   - Quem tem acesso: **Qualquer pessoa**
6. Copie a URL terminada em `/exec` e configure no `.env.local`:

```env
MAIL_WEBHOOK_URL=https://script.google.com/macros/s/SEU_ID/exec
MAIL_WEBHOOK_SECRET=o_mesmo_SECRET_do_script
MAIL_FROM_NAME=Paivvi
APP_URL=http://localhost:3000
```

Sem essas variáveis, o código de recuperação/convite apenas aparece no **terminal do
servidor** (modo de desenvolvimento). Em produção, configure as mesmas variáveis na
Vercel e faça um novo deploy.

> **Erro “Não foi possível abrir o arquivo” ao clicar em Revisar permissões?**
> Quase sempre é conflito de várias contas Google no mesmo navegador. Faça:
>
> 1. Abra uma janela **anônima** (`Ctrl+Shift+N`).
> 2. Entre em https://script.google.com **somente** com a conta que vai enviar os e-mails.
> 3. Abra o projeto, salve/nomeie e rode `testarEnvio` novamente.
> 4. Se persistir, em https://accounts.google.com saia de **todas** as contas e entre
>    apenas com essa; depois abra o projeto de novo.
>
> Se ainda assim falhar, crie um projeto novo nessa janela anônima e cole o script outra vez.
>
> **Opcional (recomendado):** em **Configurações do projeto**, marque
> **Mostrar o arquivo de manifesto “appsscript.json” no editor**, abra o
> `appsscript.json` e cole o conteúdo de `scripts/appsscript.json`. Isso limita as
> permissões a enviar e-mail e ler o próprio endereço, sem pedir acesso ao Drive.

> **Limite:** conta Gmail comum envia até **100 destinatários por dia**. É Gmail pessoal
> usado por um app — em volume baixo funciona bem, mas não é garantido para escala.

O código de recuperação vale por 15 minutos, é de uso único e fica salvo apenas como
hash. O convite de família não expira sozinho: vale até ser usado ou cancelado.

### Família (compartilhar os mesmos dados)

Em **Ajustes → Família**, o dono informa o e-mail da pessoa. O app gera um **código
secreto de convite** e **envia um e-mail** com o link do site e o código. A pessoa:

1. abre o link do e-mail (ou o app) e cria/entra na conta **com o mesmo e-mail** do convite;
2. confere o código em **Ajustes → Família → Recebeu um convite?** e toca em **Aceitar**.

A partir daí os dois veem e editam os mesmos lançamentos, contas, categorias e cartões.
Se o e-mail não chegar (spam, cota diária etc.), o dono pode copiar o código na tela e
enviar por WhatsApp/SMS. O código é necessário porque o cadastro ainda não confirma posse
do e-mail; sem ele, alguém poderia criar uma conta com o e-mail convidado e entrar na
família.

Para entrar, a conta da pessoa **não pode ter lançamentos próprios** (os dados dela
seriam escondidos). Use uma conta nova; se ela já usava o app, exporte/limpe antes ou
fale com o dono. O dono pode remover a pessoa ou ela pode sair da família em Ajustes.

### Avisos de contas (push)

O app mostra um banner no topo quando existe despesa **prevista** para o dia. Se a
pessoa ativar os avisos em **Ajustes → Avisos de contas**, o servidor também envia
**no máximo uma notificação por dia**, com a quantidade e o total — nunca uma por
lançamento.

- O Cron da Vercel roda uma vez por dia (`vercel.json`, 12:00 UTC / 09:00 BRT).
- A rota `/api/cron/due-today` exige `Authorization: Bearer $CRON_SECRET`.
- No iPhone, a notificação só funciona com o app **instalado na Tela de Início**
  (iOS 16.4+). No Windows, instale pelo Edge/Chrome.
- As chaves VAPID ficam no `.env.local` e nas variáveis da Vercel. Nunca comite
  `VAPID_PRIVATE_KEY` nem `CRON_SECRET`.

Para gerar novas chaves (troque as da Vercel depois):

```powershell
node -e "const w=require('web-push');const k=w.generateVAPIDKeys();console.log(k.publicKey);console.log(k.privateKey)"
```

### Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run dev:lan` | Servidor aceitando conexões da rede local (`0.0.0.0`) |
| `npm run build` / `npm start` | Build e execução de produção |
| `npm run db:init` | Aplica `schema.sql` no Postgres (usa a conexão direta) |
| `npm run db:migrate` | Migra o SQLite local (`data/finance.db`) para o Neon (uma vez) |
| `npm run import` | **Legado:** reimporta a planilha no SQLite local |
| `npm run import -- --local` | **Legado:** reimporta usando os CSVs em `data/sheets-backup/` |

## Acessar do iPhone de graça, agora

O app roda no seu PC. Para abrir no celular sem publicar nada:

### Opção A — Tailscale (privado e recomendado)

1. Instale o Tailscale no PC e no iPhone (plano gratuito).
2. No PC, rode `npm run build` e depois `npm run start:lan`.
3. No iPhone, abra `http://<ip-do-pc-no-tailscale>:3000`.
4. Para HTTPS e instalar como PWA: rode `tailscale serve --bg 3000`
   e use a URL `https://...ts.net` que ele mostrar.

Só os seus dispositivos entram. Funciona apenas com o PC ligado.

### Opção B — Cloudflare Tunnel (público e temporário)

```powershell
winget install Cloudflare.cloudflared
npm run build
npm start
cloudflared tunnel --url http://localhost:3000
```

Ele gera uma URL `https://...trycloudflare.com` que funciona de qualquer lugar
enquanto o comando estiver rodando. A URL muda a cada execução e o login protege o app.

## Publicar de graça (sempre no ar)

O app já está estruturado para **Neon (Postgres) + Vercel**:

1. O projeto Neon está vinculado (`.neon` + `neon.ts`). O schema é o `schema.sql`.
2. O app usa `pg` com a URL **pooled** (`DATABASE_URL`); scripts usam a **direta**
   (`DATABASE_URL_UNPOOLED`).
3. Na Vercel, importe o repositório do GitHub e configure as variáveis:
   - `DATABASE_URL` (pooled, com `-pooler`)
   - `DATABASE_URL_UNPOOLED` (direta)
   - `MAIL_WEBHOOK_URL` (Apps Script)
   - `MAIL_WEBHOOK_SECRET` (Apps Script)
   - `MAIL_FROM_NAME` (opcional)
   - `APP_URL` (links dos e-mails)
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (push)
   - `VAPID_PRIVATE_KEY` (push)
   - `VAPID_SUBJECT` (ex.: `mailto:seu-email@exemplo.com`)
   - `CRON_SECRET` (segredo do Cron da Vercel)
4. Deploy. O Next.js é detectado automaticamente; não precisa de build command extra.
5. Para e-mail, siga a seção **“E-mail: recuperação de senha e convite de família”**
   (Apps Script) e configure `MAIL_WEBHOOK_URL`, `MAIL_WEBHOOK_SECRET` e `APP_URL`.
6. O arquivo `vercel.json` agenda o aviso diário às **12:00 UTC** (09:00 em Brasília).
   A Vercel envia `Authorization: Bearer $CRON_SECRET` automaticamente para o Cron.

> **Vercel Hobby + GitHub:** a Vercel **não aceita repositório privado de uma
> organização** no plano grátis (Hobby). Se o repositório estiver em uma organização
> (ex.: `Paivvi/paivvi`) e for privado, escolha uma opção:
>
> 1. **Tornar o repositório público** em GitHub → Settings → General → Danger Zone →
>    Change repository visibility → Public. O código não contém segredos (as variáveis
>    ficam na Vercel e os dados no Neon), então isso é seguro.
> 2. **Transferir o repositório para a sua conta pessoal** do GitHub mantendo-o privado
>    (Settings → Danger Zone → Transfer ownership). O Hobby aceita repositório privado
>    de conta pessoal.
> 3. **Publicar pela CLI** sem integração com o GitHub: `npx vercel login` e depois
>    `npx vercel --prod`. Também é grátis, mas cada atualização precisa de um novo
>    comando de deploy.

> O Neon gratuito suspende o compute por inatividade; a primeira consulta após
> alguns minutos pode levar ~1 s. Os dados continuam salvos.

Alternativas para acesso rápido sem publicar: Tailscale (privado) ou Cloudflare
Tunnel (temporário), descritos acima.

## Atalho do iPhone (captura)

O iOS **não permite** que apps leiam notificações de outros apps. O caminho gratuito é
um Atalho que envia o texto para o app:

1. Atalhos → novo atalho → ação **Obter conteúdo de URL**.
2. Cole a URL mostrada em **Ajustes → Atalho do iPhone** (contém seu token).
3. Método **POST**, corpo **Texto**, usando a variável **Entrada do atalho**.
4. Adicione **Receber entrada de texto** e ative “Mostrar na Folha de Compartilhamento”.
5. Compartilhe um texto com o atalho ou use “Tocar atrás”.

A captura cai em **Captura → pendentes** para você confirmar. Dá para testar em
Ajustes → “Criar captura de teste”.

### Limitações honestas

- **Ler notificações de outros apps:** o iOS não permite; o Android exigiria app nativo.
  O Paivvi não faz isso. Ele envia o próprio aviso diário via Web Push (app instalado).
- **Aviso com o app fechado no iPhone:** exige iOS 16.4+ e o app instalado na Tela de Início.
  Sem isso, o banner dentro do app continua funcionando.
- **Sincronização bancária real** não é gratuita no Brasil.

## Estrutura

```
src/app/(app)/          páginas autenticadas (dashboard, lançamentos, captura...)
src/app/api/            rotas de auth, lançamentos, categorias, contas, inbox, export
src/components/         UI, gráficos (Recharts), shell, formulários
src/lib/                Postgres (pg), auth, queries, dinheiro, datas, validação
schema.sql              schema do Lakebase Postgres (Neon)
scripts/db-init.mjs     aplica o schema no Postgres
scripts/migrate-sqlite-neon.mjs  migra o SQLite local para o Neon (uma vez)
scripts/import-sheets.mjs        importação legada da planilha para o SQLite
public/                 manifest, service worker, ícones e logotipos do PWA
data/finance.db         banco SQLite antigo (ignorado pelo git, só para migração)
```

## Segurança

- A planilha original estava **pública na internet** (qualquer pessoa com o link lia os
  dados). Depois de importar, vá em **Compartilhar → Acesso geral → Restrito**.
- O endpoint de captura usa um token secreto. Não compartilhe a URL.
- Senhas são guardadas com `scrypt`; sessões usam token aleatório em cookie
  `httpOnly` (não um JWT), o que permite revogar o acesso na hora ao trocar a senha.
- A sessão é deslizante: vale 30 dias a partir do **último acesso** e é renovada no
  cookie e no banco a cada visita.
- O repositório é público apenas com o código: credenciais ficam em `.env.local`
  (ignorado) e nas variáveis de ambiente da Vercel.
- Nunca guarde senha de banco, cartão ou código de acesso dentro do app.

## Próximos passos sugeridos

1. Publicar na Vercel (Neon + repositório do GitHub) para acesso sempre disponível.
2. Adicionar limite de tentativas de login antes de expor o app publicamente.
3. Orçamentos por categoria e metas.
4. Relatórios anuais e comparativo previsto × realizado.
5. Importação de OFX/CSV do banco.
6. Conciliação automática das capturas por regras (descrição → categoria).
