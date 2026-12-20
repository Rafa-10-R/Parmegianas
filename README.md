# The Best Parmegiana 🍝

Webapp compartilhável para avaliar parmegianas: notas de 1 a 5 estrelas em
**sabor**, **tamanho**, **preço** e **atendimento**, nota média total, comentário livre e busca
de restaurantes direto no **Google Maps**. É uma lista **entre amigos**:
só quem entra com e-mail e senha vê as avaliações, e cada pessoa só edita
ou apaga as próprias.

- **Site (GitHub Pages):** https://rafa-10-r.github.io/Parmegianas/
- **Repositório (código):** https://github.com/Rafa-10-R/Parmegianas

> O repositório é onde fica o código; o site é o endereço que você compartilha.

## Como funciona

| Parte | Serviço | Custo |
|---|---|---|
| Site | GitHub Pages (arquivos estáticos) | grátis |
| Avaliações dos amigos + login | Firebase Firestore + Authentication (plano Spark) | grátis dentro da cota |
| Busca de restaurantes | Google Maps Platform (Places API) | cota mensal gratuita; exige conta de faturamento |

O GitHub Pages sozinho não grava dados de visitantes, por isso as avaliações
ficam no Firestore e o login é o Firebase Authentication (e-mail+senha, via
REST, sem SDK). As regras em `firestore.rules` exigem login para ler/criar,
gravam o `uid` do autor em cada avaliação e só deixam o autor editar ou
apagar a própria (notas de 1 a 5, média correta, tamanhos máximos).

Avaliações antigas, criadas antes do login (sem `uid`), podem ser
**reivindicadas uma única vez** por um amigo logado — só acrescentando o
`uid` (e, opcionalmente, completando o atendimento), sem mudar mais nada.
Risco aceito: qualquer amigo logado poderia reivindicar uma avaliação
antiga que não é dele; depois de reivindicada, ela é só dele. Reivindique
as suas assim que entrar pela primeira vez.

## Configuração (uma única vez)

Preencha os três valores em `config.js`. São chaves públicas de navegador —
a proteção vem das regras do Firestore e das restrições da chave do Maps.
**Nunca** coloque aqui chave secreta, senha ou arquivo de conta de serviço.

### 1. Firebase (banco das avaliações)

1. Abra https://console.firebase.google.com e crie um projeto chamado
   **Parmegiana** (pode desativar o Google Analytics).
2. No menu, abra **Firestore Database** → **Criar banco de dados** →
   modo de **produção** → local **southamerica-east1 (São Paulo)**, se aparecer.
3. Ative o login: no menu, **Authentication** → **Começar** → aba
   **Método de login** → **E-mail/senha** → ativar o primeiro interruptor
   (não precisa do link de e-mail) → **Salvar**.
4. Na aba **Regras** do Firestore, apague o conteúdo, cole o conteúdo de
   `firestore.rules` deste repositório e toque em **Publicar**.
5. Volte à página inicial do projeto, toque no ícone **</>** (Web), registre
   o app com o apelido **Parmegiana** e copie do `firebaseConfig` os valores
   `apiKey` e `projectId` para `config.js`
   (`firebaseApiKey` e `firebaseProjectId`).

### 2. Google Maps (busca de restaurantes)

O projeto do Firebase já é um projeto do Google Cloud; use o mesmo.

1. Abra https://console.cloud.google.com e selecione o projeto **Parmegiana**.
2. Em **Faturamento**, vincule uma conta de faturamento (o Google exige
   cartão mesmo para a cota gratuita; buscas e detalhes têm cota mensal
   gratuita e um uso pequeno tende a ficar em R$ 0 — confira os preços
   atuais em https://developers.google.com/maps/billing-and-pricing/pricing).
3. Em **APIs e serviços → Biblioteca**, ative **Maps JavaScript API** e
   **Places API (New)**.
4. Em **APIs e serviços → Credenciais**, crie uma **chave de API** e restrinja:
   - **Restrições de aplicativo:** Sites → `rafa-10-r.github.io/*`
   - **Restrições de API:** somente Maps JavaScript API e Places API (New)
5. Cole a chave em `config.js` (`googleMapsApiKey`).
6. Recomendado: crie um **alerta de orçamento** em Faturamento → Orçamentos.

### 3. Publicar

Faça commit do `config.js` preenchido (ou envie os três valores para a Muse
publicar). Em 1–3 minutos o site passa a buscar no Maps e gravar avaliações.

**Ordem segura ao ligar o login** (para não quebrar o app no ar):
1. Ative o provedor **E-mail/senha** no Authentication (passo 3 acima).
2. Publique o site novo (com a tela de login) — ele já entra, cria conta e
   lê/grava com o token; as regras antigas ainda aceitam isso.
3. Só então publique as **regras novas** do Firestore. A partir daí, sem
   login ninguém lê nem grava, e cada um só mexe nas próprias avaliações.
Publicar as regras novas antes do site novo derrubaria a lista para quem
está na versão antiga (sem login).

## Desenvolvimento

- `index.html`, `style.css`, `app.js` — interface (mesma família visual do Rodízio)
- `logic.js` — médias, agrupamento por restaurante e conversão Firestore (puro, testável)
- `config.js` — chaves públicas (Maps + Firebase)
- `firestore.rules` — regras de segurança do banco
- `sw.js` — PWA/offline; **aumente `CACHE_NAME` a cada push de código**
- Testes: `node --test tests/logic.test.mjs`
