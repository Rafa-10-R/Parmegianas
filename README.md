# The Best Parmegiana 🍝

Webapp compartilhável para avaliar parmegianas: notas de 1 a 5 estrelas em
**sabor**, **tamanho**, **preço** e **atendimento**, nota média total, comentário livre e busca
de restaurantes direto no **Google Maps**. A lista mostra somente os
restaurantes avaliados, com as avaliações de todas as pessoas visíveis para
quem abrir o link.

- **Site (GitHub Pages):** https://rafa-10-r.github.io/Parmegianas/
- **Repositório (código):** https://github.com/Rafa-10-R/Parmegianas

> O repositório é onde fica o código; o site é o endereço que você compartilha.

## Como funciona

| Parte | Serviço | Custo |
|---|---|---|
| Site | GitHub Pages (arquivos estáticos) | grátis |
| Avaliações de todo mundo | Firebase Firestore (plano Spark) | grátis dentro da cota |
| Busca de restaurantes | Google Maps Platform (Places API) | cota mensal gratuita; exige conta de faturamento |

O GitHub Pages sozinho não grava dados de visitantes, por isso as avaliações
ficam no Firestore: qualquer pessoa lê a lista e envia avaliação sem login,
e as regras em `firestore.rules` validam cada envio (notas de 1 a 5, média
correta, tamanhos máximos) e impedem editar/apagar pelo app.

## Configuração (uma única vez)

Preencha os três valores em `config.js`. São chaves públicas de navegador —
a proteção vem das regras do Firestore e das restrições da chave do Maps.
**Nunca** coloque aqui chave secreta, senha ou arquivo de conta de serviço.

### 1. Firebase (banco das avaliações)

1. Abra https://console.firebase.google.com e crie um projeto chamado
   **Parmegiana** (pode desativar o Google Analytics).
2. No menu, abra **Firestore Database** → **Criar banco de dados** →
   modo de **produção** → local **southamerica-east1 (São Paulo)**, se aparecer.
3. Na aba **Regras** do Firestore, apague o conteúdo, cole o conteúdo de
   `firestore.rules` deste repositório e toque em **Publicar**.
4. Volte à página inicial do projeto, toque no ícone **</>** (Web), registre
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

## Desenvolvimento

- `index.html`, `style.css`, `app.js` — interface (mesma família visual do Rodízio)
- `logic.js` — médias, agrupamento por restaurante e conversão Firestore (puro, testável)
- `config.js` — chaves públicas (Maps + Firebase)
- `firestore.rules` — regras de segurança do banco
- `sw.js` — PWA/offline; **aumente `CACHE_NAME` a cada push de código**
- Testes: `node --test tests/logic.test.mjs`
