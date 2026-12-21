import {
  QUESITOS,
  mediaNotas,
  formatarNota,
  estrelasTexto,
  agregarRestaurantes,
  ordenarRestaurantes,
  normalizarTexto,
  codificarDocumento,
  decodificarDocumento,
  bairroCidade,
  formatarValor,
} from "./logic.js";

const config = window.PARMEGIANA_CONFIG || {};
const temMaps = Boolean(config.googleMapsApiKey);
const temBanco = Boolean(config.firebaseProjectId);

const $ = (id) => document.getElementById(id);
const estado = {
  selecionado: null, // { placeId, nome, endereco, lat, lng }
  notas: { sabor: 0, tamanho: 0, preco: 0, atendimento: 0 },
  restaurantes: [],
  expandidos: new Set(),
  usuario: null, // { uid, email, nome }
  idToken: null,
  idTokenExpiraEm: 0,
  editando: null, // avaliação própria em edição
  modoLogin: "entrar", // ou "criar"
  buscaMontada: false,
  foto: null, // data URL da foto escolhida (reduzida no aparelho)
};

const AJUDAS = {
  sabor: "molho, queijo e ponto da carne",
  tamanho: "porção e se serve mais de uma pessoa",
  preco: "custo-benefício do prato",
  atendimento: "atenção e rapidez da equipe",
};

// ---------- Aviso de configuração ----------
function mostrarAvisoConfig() {
  const faltas = [];
  if (!temMaps) faltas.push("a chave do Google Maps (busca de restaurantes)");
  if (!temBanco) faltas.push("o banco de avaliações compartilhadas (Firebase)");
  if (!faltas.length) return;
  const aviso = $("aviso-config");
  aviso.hidden = false;
  aviso.textContent =
    "Configuração pendente: falta " + faltas.join(" e ") +
    ". O passo a passo está no README do repositório.";
}

// ---------- Quesitos com estrelas ----------
function montarQuesitos() {
  const wrap = $("quesitos");
  for (const q of QUESITOS) {
    const linha = document.createElement("div");
    linha.className = "quesito";
    const nome = document.createElement("div");
    nome.className = "quesito-nome";
    nome.textContent = q.rotulo;
    const ajuda = document.createElement("span");
    ajuda.className = "quesito-ajuda";
    ajuda.textContent = AJUDAS[q.id];
    nome.appendChild(ajuda);
    const botoes = document.createElement("div");
    botoes.className = "estrelas-botoes";
    botoes.setAttribute("role", "radiogroup");
    botoes.setAttribute("aria-label", "Nota de " + q.rotulo);
    for (let valor = 1; valor <= 5; valor++) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "estrela-btn";
      b.textContent = "★";
      b.dataset.quesito = q.id;
      b.dataset.valor = String(valor);
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", "false");
      b.setAttribute("aria-label", valor + (valor === 1 ? " estrela" : " estrelas") + " em " + q.rotulo);
      b.addEventListener("click", () => {
        estado.notas[q.id] = estado.notas[q.id] === valor ? 0 : valor;
        atualizarEstrelas();
      });
      botoes.appendChild(b);
    }
    linha.append(nome, botoes);
    wrap.appendChild(linha);
  }
}

function atualizarEstrelas() {
  document.querySelectorAll(".estrela-btn").forEach((b) => {
    const acesa = Number(b.dataset.valor) <= estado.notas[b.dataset.quesito];
    b.classList.toggle("acesa", acesa);
    b.setAttribute("aria-checked", String(Number(b.dataset.valor) === estado.notas[b.dataset.quesito]));
  });
  const { sabor, tamanho, preco, atendimento } = estado.notas;
  if (sabor && tamanho && preco && atendimento) {
    const media = mediaNotas(sabor, tamanho, preco, atendimento);
    $("media-previa").textContent = formatarNota(media);
    $("media-previa-estrelas").textContent = estrelasTexto(media);
  } else {
    $("media-previa").textContent = "—";
    $("media-previa-estrelas").textContent = "";
  }
}

// ---------- Restaurante selecionado ----------
function selecionarRestaurante(restaurante) {
  estado.selecionado = restaurante;
  $("selecionado-nome").textContent = restaurante.nome;
  $("selecionado-endereco").textContent = restaurante.endereco || "";
  $("restaurante-selecionado").hidden = false;
  $("msg-busca").textContent = "";
  // Aviso de duplicidade: já está na lista?
  const aviso = $("aviso-duplicidade");
  const existente = estado.restaurantes.find((r) => r.placeId === restaurante.placeId);
  const minha = existente?.avaliacoes.find(
    (a) => a.uid && estado.usuario && a.uid === estado.usuario.uid);
  if (existente && minha && (!estado.editando || estado.editando.id !== minha.id)) {
    aviso.textContent = "Você já avaliou este restaurante — o formulário abaixo edita a sua avaliação, sem duplicar.";
    aviso.hidden = false;
    iniciarEdicao(existente, minha);
    return;
  }
  if (existente && !estado.editando) {
    aviso.textContent = "Este restaurante já está na lista, com " + existente.totalAvaliacoes +
      (existente.totalAvaliacoes === 1 ? " avaliação" : " avaliações") +
      " (média " + formatarNota(existente.mediaTotal) + "). Sua nota entra junto, sem duplicar o restaurante.";
    aviso.hidden = false;
  } else {
    aviso.hidden = true;
  }
  $("form-avaliacao").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function limparSelecao() {
  estado.selecionado = null;
  $("restaurante-selecionado").hidden = true;
  $("aviso-duplicidade").hidden = true;
}

// ---------- Foto (reduzida no aparelho, guardada na avaliação) ----------
function definirFoto(dataUrl) {
  estado.foto = dataUrl || null;
  $("foto-previa").hidden = !estado.foto;
  if (estado.foto) $("foto-img").src = estado.foto;
  if (!estado.foto) $("foto").value = "";
}

async function aoEscolherFoto(evento) {
  const arquivo = evento.target.files?.[0];
  if (!arquivo) return;
  try {
    const bitmap = await createImageBitmap(arquivo);
    const escala = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    definirFoto(canvas.toDataURL("image/jpeg", 0.72));
  } catch (e) {
    mensagemForm("Não consegui ler essa foto. Tente outra imagem.", "erro-msg");
  }
}

function lerValorPago() {
  const bruto = $("valor-pago").value.trim().replace(/[^\d.,]/g, "");
  if (!bruto) return null;
  const numero = Number(bruto.replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(numero) && numero > 0 && numero <= 100000 ? Math.round(numero * 100) / 100 : NaN;
}

// ---------- Busca no Google Maps (Places API) ----------
function carregarGoogleMaps() {
  return new Promise((resolve, reject) => {
    if (window.google && window.google.maps && google.maps.importLibrary) return resolve();
    const script = document.createElement("script");
    window.__parmegianaMapsPronto = () => resolve();
    window.gm_authFailure = () => reject(new Error("chave recusada pelo Google (gm_authFailure)"));
    script.src =
      "https://maps.googleapis.com/maps/api/js?key=" +
      encodeURIComponent(config.googleMapsApiKey) +
      "&libraries=places&language=pt-BR&region=BR&loading=async&callback=__parmegianaMapsPronto";
    script.async = true;
    script.onerror = () => reject(new Error("Não foi possível carregar o Google Maps."));
    setTimeout(() => reject(new Error("Tempo esgotado ao carregar o Google Maps.")), 20000);
    document.head.appendChild(script);
  });
}

async function montarBuscaMaps() {
  const wrap = $("busca-maps");
  if (!temMaps) {
    const input = document.createElement("input");
    input.className = "busca-desativada";
    input.disabled = true;
    input.placeholder = "Busca no Google Maps aguardando configuração";
    wrap.appendChild(input);
    return;
  }
  try {
    await carregarGoogleMaps();
    const { PlaceAutocompleteElement } = await google.maps.importLibrary("places");
    const autocomplete = new PlaceAutocompleteElement({
      includedRegionCodes: ["br"],
      includedPrimaryTypes: ["restaurant", "bar", "cafe", "bakery", "food_court"],
    });
    autocomplete.placeholder = "Digite o nome do restaurante…";
    autocomplete.addEventListener("gmp-select", async ({ placePrediction }) => {
      try {
        const place = placePrediction.toPlace();
        await place.fetchFields({ fields: ["id", "displayName", "formattedAddress", "location"] });
        selecionarRestaurante({
          placeId: place.id,
          nome: place.displayName || "Restaurante sem nome",
          endereco: place.formattedAddress || "",
          lat: place.location ? place.location.lat() : null,
          lng: place.location ? place.location.lng() : null,
        });
      } catch (e) {
        $("msg-busca").textContent = "Não consegui pegar os dados desse restaurante. Tente selecionar de novo.";
      }
    });
    wrap.appendChild(autocomplete);
  } catch (e) {
    $("msg-busca").textContent = "A busca do Google Maps não carregou (" + (e && e.message ? e.message : e) + "). Recarregue a página.";
  }
}


// ---------- Login (Firebase Authentication via REST) ----------
const CHAVE_SESSAO = "parmegiana-sessao";

function urlAuth(acao) {
  return "https://identitytoolkit.googleapis.com/v1/accounts:" + acao +
    "?key=" + encodeURIComponent(config.firebaseApiKey || "");
}

const ERROS_AUTH = {
  EMAIL_EXISTS: "Já existe conta com esse e-mail. Tente entrar.",
  EMAIL_NOT_FOUND: "Não achei conta com esse e-mail. Confira ou crie uma conta.",
  INVALID_PASSWORD: "Senha incorreta. Tente de novo ou recupere a senha.",
  INVALID_LOGIN_CREDENTIALS: "E-mail ou senha incorretos. Confira e tente de novo.",
  WEAK_PASSWORD: "A senha precisa ter pelo menos 6 caracteres.",
  INVALID_EMAIL: "Esse e-mail não parece válido.",
  TOO_MANY_ATTEMPTS_TRY_LATER: "Muitas tentativas seguidas. Espere um pouco e tente de novo.",
  OPERATION_NOT_ALLOWED: "O login por e-mail ainda não foi ativado no Firebase (passo do dono do app).",
};

async function chamarAuth(acao, corpo) {
  const resp = await fetch(urlAuth(acao), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const codigo = String(dados?.error?.message || "").split(" ")[0].split(":")[0];
    throw new Error(ERROS_AUTH[codigo] || "Não foi possível concluir (" + (codigo || resp.status) + ").");
  }
  return dados;
}

function guardarSessao(dados, nome) {
  estado.usuario = {
    uid: dados.localId || dados.user_id,
    email: dados.email || estado.usuario?.email || "",
    nome: nome || estado.usuario?.nome || localStorage.getItem("parmegiana-avaliador") || "",
  };
  estado.idToken = dados.idToken || dados.id_token;
  const validade = Number(dados.expiresIn || dados.expires_in || 3600);
  estado.idTokenExpiraEm = Date.now() + validade * 1000;
  localStorage.setItem(CHAVE_SESSAO, JSON.stringify({
    refreshToken: dados.refreshToken || dados.refresh_token,
    uid: estado.usuario.uid,
    email: estado.usuario.email,
    nome: estado.usuario.nome,
  }));
  if (estado.usuario.nome) localStorage.setItem("parmegiana-avaliador", estado.usuario.nome);
}

async function renovarToken() {
  const sessao = JSON.parse(localStorage.getItem(CHAVE_SESSAO) || "null");
  if (!sessao?.refreshToken) throw new Error("Sessão expirada. Entre de novo.");
  const resp = await fetch(
    "https://securetoken.googleapis.com/v1/token?key=" + encodeURIComponent(config.firebaseApiKey || ""),
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: sessao.refreshToken }),
    }
  );
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error("Sessão expirada. Entre de novo.");
  estado.usuario = { uid: sessao.uid, email: sessao.email || "", nome: sessao.nome || "" };
  guardarSessao({ ...dados, localId: sessao.uid, email: sessao.email }, sessao.nome);
}

async function garantirToken() {
  if (!estado.usuario) throw new Error("Entre para continuar.");
  if (!estado.idToken || Date.now() > estado.idTokenExpiraEm - 60000) await renovarToken();
  return estado.idToken;
}

function sair() {
  localStorage.removeItem(CHAVE_SESSAO);
  estado.usuario = null;
  estado.idToken = null;
  estado.editando = null;
  estado.restaurantes = [];
  mostrarTela();
}

function mostrarTela() {
  const logado = Boolean(estado.usuario);
  $("area-login").hidden = logado;
  $("area-app").hidden = !logado;
  const area = $("area-usuario");
  area.replaceChildren();
  if (logado) {
    const nome = elemento("span", "usuario-nome", estado.usuario.nome || estado.usuario.email);
    const btnSair = elemento("button", "btn-secundario btn-sair", "Sair");
    btnSair.type = "button";
    btnSair.addEventListener("click", sair);
    area.append(nome, btnSair);
    $("avaliador-nome").textContent = estado.usuario.nome || estado.usuario.email;
    if (!estado.buscaMontada) { estado.buscaMontada = true; montarBuscaMaps(); }
    carregarLista();
  } else {
    const btnEntrar = elemento("button", "btn-secundario btn-sair", "Entrar");
    btnEntrar.type = "button";
    btnEntrar.addEventListener("click", () => $("login-email").focus());
    area.appendChild(btnEntrar);
  }
}

function mensagemLogin(texto, tipo) {
  const msg = $("msg-login");
  msg.textContent = texto;
  msg.className = "msg-form" + (tipo ? " " + tipo : "");
}

function alternarModoLogin() {
  estado.modoLogin = estado.modoLogin === "entrar" ? "criar" : "entrar";
  const criando = estado.modoLogin === "criar";
  $("campo-nome").hidden = !criando;
  $("titulo-login").textContent = criando ? "Criar conta" : "Entrar";
  $("btn-login").textContent = criando ? "Criar conta e entrar" : "Entrar";
  $("btn-alternar-login").textContent = criando
    ? "Já tenho conta — entrar"
    : "Ainda não tenho conta — criar conta";
  $("login-senha").autocomplete = criando ? "new-password" : "current-password";
  mensagemLogin("");
}

async function aoEnviarLogin(evento) {
  evento.preventDefault();
  const email = $("login-email").value.trim();
  const senha = $("login-senha").value;
  const nome = $("login-nome").value.trim();
  if (estado.modoLogin === "criar" && !nome)
    return mensagemLogin("Escreva seu nome para aparecer nas avaliações.", "erro-msg");
  if (!email || !senha)
    return mensagemLogin("Preencha e-mail e senha.", "erro-msg");
  const btn = $("btn-login");
  btn.disabled = true;
  try {
    const acao = estado.modoLogin === "criar" ? "signUp" : "signInWithPassword";
    const dados = await chamarAuth(acao, { email, password: senha, returnSecureToken: true });
    guardarSessao(dados, nome || localStorage.getItem("parmegiana-avaliador") || email.split("@")[0]);
    $("login-senha").value = "";
    mensagemLogin("");
    mostrarTela();
  } catch (e) {
    mensagemLogin(e.message, "erro-msg");
  } finally {
    btn.disabled = false;
  }
}

async function recuperarSenha() {
  const email = $("login-email").value.trim();
  if (!email) return mensagemLogin("Escreva seu e-mail acima e toque em Esqueci minha senha.", "erro-msg");
  try {
    await chamarAuth("sendOobCode", { requestType: "PASSWORD_RESET", email });
    mensagemLogin("Se esse e-mail tiver conta, o Google enviou um link para redefinir a senha. Confira sua caixa de entrada.", "ok");
  } catch (e) {
    mensagemLogin(e.message, "erro-msg");
  }
}

async function restaurarSessao() {
  try {
    await renovarToken();
  } catch (e) {
    localStorage.removeItem(CHAVE_SESSAO);
    estado.usuario = null;
  }
  mostrarTela();
}

// ---------- Banco compartilhado (Firestore REST) ----------
function urlColecao() {
  let url =
    "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(config.firebaseProjectId) +
    "/databases/(default)/documents/avaliacoes";
  if (config.firebaseApiKey) url += "?key=" + encodeURIComponent(config.firebaseApiKey);
  return url;
}

async function cabecalhosAuth() {
  return { "Content-Type": "application/json", Authorization: "Bearer " + (await garantirToken()) };
}

async function buscarAvaliacoes() {
  const avaliacoes = [];
  let pageToken = "";
  do {
    const separador = urlColecao().includes("?") ? "&" : "?";
    const url = urlColecao() + separador + "pageSize=300" +
      (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : "");
    const resp = await fetch(url, { headers: await cabecalhosAuth() });
    if (!resp.ok) throw new Error("Firestore respondeu " + resp.status);
    const dados = await resp.json();
    for (const doc of dados.documents || []) {
      const a = decodificarDocumento(doc);
      if (a && a.placeId) avaliacoes.push(a);
    }
    pageToken = dados.nextPageToken || "";
  } while (pageToken);
  return avaliacoes;
}

async function enviarAvaliacao(avaliacao) {
  const resp = await fetch(urlColecao(), {
    method: "POST",
    headers: await cabecalhosAuth(),
    body: JSON.stringify(codificarDocumento(avaliacao)),
  });
  if (!resp.ok) {
    let detalhe = "";
    try { detalhe = (await resp.json())?.error?.message || ""; } catch (e) { /* sem detalhe */ }
    throw new Error("Não foi possível salvar (" + resp.status + (detalhe ? ": " + detalhe : "") + ").");
  }
  return resp.json();
}

// Completa o atendimento da própria avaliação antiga. Se ela ainda não tem
// dono (uid), o mesmo envio a reivindica para quem está logado.
async function completarAtendimento(avaliacao, nota) {
  const campos = ["atendimento", "media"];
  const fields = {
    atendimento: { integerValue: String(nota) },
    media: { doubleValue: mediaNotas(avaliacao.sabor, avaliacao.tamanho, avaliacao.preco, nota) },
  };
  if (!avaliacao.uid) {
    campos.push("uid");
    fields.uid = { stringValue: estado.usuario.uid };
  }
  return patchAvaliacao(avaliacao.id, campos, fields);
}

// Reivindica uma avaliação antiga (sem uid) para quem está logado.
async function reivindicarAvaliacao(avaliacao) {
  return patchAvaliacao(avaliacao.id, ["uid"], {
    uid: { stringValue: estado.usuario.uid },
  });
}

function urlDocumento(id) {
  let url =
    "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(config.firebaseProjectId) +
    "/databases/(default)/documents/avaliacoes/" +
    encodeURIComponent(id);
  if (config.firebaseApiKey) url += "?key=" + encodeURIComponent(config.firebaseApiKey);
  return url;
}

async function patchAvaliacao(id, campos, fields) {
  const base = urlDocumento(id);
  const separador = base.includes("?") ? "&" : "?";
  const url = base + separador +
    campos.map((c) => "updateMask.fieldPaths=" + c).join("&");
  const resp = await fetch(url, {
    method: "PATCH",
    headers: await cabecalhosAuth(),
    body: JSON.stringify({ fields }),
  });
  if (!resp.ok) {
    let detalhe = "";
    try { detalhe = (await resp.json())?.error?.message || ""; } catch (e) { /* sem detalhe */ }
    throw new Error("Não foi possível salvar (" + resp.status + (detalhe ? ": " + detalhe : "") + ").");
  }
  return resp.json();
}

// Edita a própria avaliação (quesitos + comentário; placeId e uid não mudam).
async function editarAvaliacao(avaliacao, notas, comentario, valorPago, foto) {
  const campos = ["sabor", "tamanho", "preco", "atendimento", "media", "comentario", "valorPago", "foto"];
  const fields = {
    sabor: { integerValue: String(notas.sabor) },
    tamanho: { integerValue: String(notas.tamanho) },
    preco: { integerValue: String(notas.preco) },
    atendimento: { integerValue: String(notas.atendimento) },
    media: { doubleValue: mediaNotas(notas.sabor, notas.tamanho, notas.preco, notas.atendimento) },
    comentario: { stringValue: comentario || "" },
  };
  // Campo na máscara sem valor no corpo = apaga o campo (valor/foto removidos).
  if (Number.isFinite(valorPago)) fields.valorPago = { doubleValue: valorPago };
  if (foto) fields.foto = { stringValue: foto };
  return patchAvaliacao(avaliacao.id, campos, fields);
}

async function apagarAvaliacao(avaliacao) {
  const resp = await fetch(urlDocumento(avaliacao.id), {
    method: "DELETE",
    headers: await cabecalhosAuth(),
  });
  if (!resp.ok) throw new Error("Não foi possível apagar (" + resp.status + ").");
}

// ---------- Lista de restaurantes avaliados ----------
function linkMaps(r) {
  return "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(r.nome) + "&query_place_id=" + encodeURIComponent(r.placeId);
}

function formatarData(iso) {
  const d = new Date(iso || "");
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function elemento(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto != null) el.textContent = texto;
  return el;
}

function cartaoRestaurante(r) {
  const cartao = elemento("article", "restaurante");

  const topo = elemento("div", "restaurante-topo");
  const nota = elemento("div", "nota-total");
  nota.append(elemento("strong", null, formatarNota(r.mediaTotal)), elemento("span", null, "média"));
  const cab = elemento("div");
  cab.appendChild(elemento("h3", null, r.nome));
  const end = elemento("p", "endereco");
  if (r.endereco) end.append(document.createTextNode(r.endereco + " · "));
  const link = elemento("a", null, "Ver no Google Maps");
  link.href = linkMaps(r);
  link.target = "_blank";
  link.rel = "noopener";
  end.appendChild(link);
  cab.appendChild(end);
  const valores = r.avaliacoes.map((a) => a.valorPago).filter((v) => Number.isFinite(v));
  cab.appendChild(elemento("p", "endereco",
    r.totalAvaliacoes + (r.totalAvaliacoes === 1 ? " avaliação" : " avaliações") +
    (valores.length
      ? " · preço médio " + formatarValor(valores.reduce((s, v) => s + v, 0) / valores.length)
      : "")));
  topo.append(nota, cab);
  cartao.appendChild(topo);

  const medias = elemento("div", "medias-quesitos");
  for (const q of QUESITOS) {
    const caixa = elemento("div", "media-quesito");
    caixa.append(
      elemento("span", null, q.rotulo),
      elemento("strong", null, formatarNota(r.medias[q.id])),
      elemento("span", "estrelas", estrelasTexto(r.medias[q.id]))
    );
    medias.appendChild(caixa);
  }
  cartao.appendChild(medias);

  const acoes = elemento("div", "restaurante-acoes");
  const minha = r.avaliacoes.find((a) => a.uid && estado.usuario && a.uid === estado.usuario.uid);
  const btnAvaliar = elemento("button", "btn-secundario",
    minha ? "Editar minha avaliação" : "Avaliar este restaurante");
  btnAvaliar.type = "button";
  btnAvaliar.addEventListener("click", () => {
    if (minha) iniciarEdicao(r, minha);
    else {
      cancelarEdicao();
      selecionarRestaurante({
        placeId: r.placeId, nome: r.nome, endereco: r.endereco, lat: r.lat, lng: r.lng,
      });
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  const expandido = estado.expandidos.has(r.placeId);
  const btnVer = elemento("button", "btn-secundario",
    expandido ? "Esconder avaliações" : "Ver avaliações e comentários");
  btnVer.type = "button";
  btnVer.setAttribute("aria-expanded", String(expandido));
  btnVer.addEventListener("click", () => {
    if (estado.expandidos.has(r.placeId)) estado.expandidos.delete(r.placeId);
    else estado.expandidos.add(r.placeId);
    renderizarLista();
  });
  acoes.append(btnAvaliar, btnVer);
  cartao.appendChild(acoes);

  if (expandido) {
    const lista = elemento("div", "avaliacoes");
    for (const a of r.avaliacoes) {
      const item = elemento("div", "avaliacao");
      const topoA = elemento("div", "avaliacao-topo");
      topoA.append(
        elemento("strong", null, a.avaliador || "Anônimo"),
        elemento("span", "avaliacao-data", formatarData(a.criadoEm))
      );
      item.appendChild(topoA);
      const notas = elemento("p", "avaliacao-notas");
      const media = a.media ?? mediaNotas(a.sabor, a.tamanho, a.preco, a.atendimento);
      notas.append(
        elemento("span", "estrelas", estrelasTexto(media) + " "),
        document.createTextNode(
          "média " + formatarNota(media) +
          " · Sabor " + a.sabor + " · Tamanho " + a.tamanho + " · Preço " + a.preco +
          (Number.isFinite(a.atendimento) ? " · Atendimento " + a.atendimento : "")
        )
      );
      item.appendChild(notas);
      const ehMinha = a.uid && estado.usuario && a.uid === estado.usuario.uid;
      const semDono = !a.uid;
      if (!Number.isFinite(a.atendimento) && a.id && (ehMinha || semDono)) {
        const completar = elemento("div", "completar-atendimento");
        completar.appendChild(elemento("span", null,
          semDono
            ? "Falta o atendimento desta avaliação (ao completar, ela passa a ser sua):"
            : "Falta o atendimento desta avaliação:"));
        const botoes = elemento("span", "estrelas-botoes");
        for (let valor = 1; valor <= 5; valor++) {
          const b = elemento("button", "estrela-btn", "★");
          b.type = "button";
          b.setAttribute("aria-label", valor + (valor === 1 ? " estrela" : " estrelas") + " em Atendimento");
          b.addEventListener("click", async () => {
            botoes.querySelectorAll("button").forEach((x) => { x.disabled = true; });
            try {
              await completarAtendimento(a, valor);
              await carregarLista();
            } catch (e) {
              completar.appendChild(elemento("span", "erro-msg", e.message));
              botoes.querySelectorAll("button").forEach((x) => { x.disabled = false; });
            }
          });
          botoes.appendChild(b);
        }
        completar.appendChild(botoes);
        item.appendChild(completar);
      }
      if (semDono && a.id && Number.isFinite(a.atendimento)) {
        const reivindicar = elemento("div", "completar-atendimento");
        reivindicar.appendChild(elemento("span", null, "Avaliação antiga, sem dono registrado."));
        const btnReivindicar = elemento("button", "btn-secundario", "É minha avaliação");
        btnReivindicar.type = "button";
        btnReivindicar.addEventListener("click", async () => {
          btnReivindicar.disabled = true;
          try {
            await reivindicarAvaliacao(a);
            await carregarLista();
          } catch (e) {
            reivindicar.appendChild(elemento("span", "erro-msg", e.message));
            btnReivindicar.disabled = false;
          }
        });
        reivindicar.appendChild(btnReivindicar);
        item.appendChild(reivindicar);
      }
      if (Number.isFinite(a.valorPago))
        item.appendChild(elemento("p", "avaliacao-valor", "Custou " + formatarValor(a.valorPago)));
      if (a.foto) {
        const img = elemento("img", "avaliacao-foto");
        img.src = a.foto;
        img.alt = "Foto da parmegiana avaliada por " + (a.avaliador || "alguém");
        img.loading = "lazy";
        item.appendChild(img);
      }
      if (a.comentario) item.appendChild(elemento("p", null, a.comentario));
      lista.appendChild(item);
    }
    cartao.appendChild(lista);
  }
  return cartao;
}

function atualizarFiltroLocal() {
  const select = $("filtro-local");
  const atual = select.value;
  const locais = new Set();
  for (const r of estado.restaurantes) {
    const { bairro, cidade } = bairroCidade(r.endereco);
    if (bairro) locais.add(bairro);
    if (cidade) locais.add(cidade);
  }
  const opcoes = [...locais].sort((a, b) => a.localeCompare(b, "pt-BR"));
  select.replaceChildren(new Option("Todos", ""), ...opcoes.map((l) => new Option(l, l)));
  if (opcoes.includes(atual)) select.value = atual;
}

function renderizarLista() {
  const filtro = normalizarTexto($("filtro").value);
  const local = $("filtro-local").value;
  let lista = estado.restaurantes;
  if (filtro) {
    lista = lista.filter((r) =>
      normalizarTexto(r.nome + " " + r.endereco).includes(filtro));
  }
  if (local) {
    lista = lista.filter((r) => {
      const { bairro, cidade } = bairroCidade(r.endereco);
      return bairro === local || cidade === local;
    });
  }
  lista = ordenarRestaurantes(lista, $("ordenacao").value);
  const wrap = $("lista");
  wrap.replaceChildren(...lista.map(cartaoRestaurante));
  $("vazio").hidden = estado.restaurantes.length > 0;
  const totalAvaliacoes = estado.restaurantes.reduce((s, r) => s + r.totalAvaliacoes, 0);
  $("contagem").textContent = estado.restaurantes.length
    ? estado.restaurantes.length + (estado.restaurantes.length === 1 ? " restaurante avaliado" : " restaurantes avaliados") +
      " · " + totalAvaliacoes + (totalAvaliacoes === 1 ? " avaliação" : " avaliações") + " no total"
    : "Nenhum restaurante avaliado ainda.";
}

async function carregarLista() {
  const erro = $("erro-lista");
  erro.hidden = true;
  if (!temBanco) {
    estado.restaurantes = [];
    renderizarLista();
    $("contagem").textContent = "A lista aparece aqui depois da configuração do banco de avaliações.";
    return;
  }
  $("contagem").textContent = "Carregando avaliações…";
  try {
    const avaliacoes = await buscarAvaliacoes();
    estado.restaurantes = agregarRestaurantes(avaliacoes);
    atualizarFiltroLocal();
    renderizarLista();
  } catch (e) {
    erro.hidden = false;
    erro.textContent = "Não consegui carregar as avaliações agora. Confira sua internet e toque em Atualizar.";
    $("contagem").textContent = "";
  }
}

// ---------- Envio do formulário ----------
function mensagemForm(texto, tipo) {
  const msg = $("msg-form");
  msg.textContent = texto;
  msg.className = "msg-form" + (tipo ? " " + tipo : "");
}

function iniciarEdicao(restaurante, avaliacao) {
  estado.editando = avaliacao;
  selecionarRestaurante({
    placeId: restaurante.placeId, nome: restaurante.nome,
    endereco: restaurante.endereco, lat: restaurante.lat, lng: restaurante.lng,
  });
  estado.notas = {
    sabor: avaliacao.sabor || 0,
    tamanho: avaliacao.tamanho || 0,
    preco: avaliacao.preco || 0,
    atendimento: avaliacao.atendimento || 0,
  };
  atualizarEstrelas();
  $("comentario").value = avaliacao.comentario || "";
  $("valor-pago").value = Number.isFinite(avaliacao.valorPago)
    ? avaliacao.valorPago.toFixed(2).replace(".", ",") : "";
  definirFoto(avaliacao.foto || null);
  $("titulo-avaliar").textContent = "Editar minha avaliação";
  $("btn-enviar").textContent = "Salvar alterações";
  $("acoes-edicao").hidden = false;
  mensagemForm("");
}

function cancelarEdicao() {
  estado.editando = null;
  estado.notas = { sabor: 0, tamanho: 0, preco: 0, atendimento: 0 };
  atualizarEstrelas();
  $("comentario").value = "";
  $("valor-pago").value = "";
  definirFoto(null);
  $("titulo-avaliar").textContent = "Avaliar uma parmegiana";
  $("btn-enviar").textContent = "Enviar avaliação";
  $("acoes-edicao").hidden = true;
}

async function aoEnviar(evento) {
  evento.preventDefault();
  const avaliador = estado.usuario?.nome || estado.usuario?.email || "";
  const { sabor, tamanho, preco, atendimento } = estado.notas;
  if (!estado.usuario)
    return mensagemForm("Entre para avaliar.", "erro-msg");
  if (!estado.selecionado)
    return mensagemForm("Busque e selecione o restaurante no Google Maps primeiro.", "erro-msg");
  if (!sabor || !tamanho || !preco || !atendimento)
    return mensagemForm("Dê nota nos quatro quesitos: sabor, tamanho, preço e atendimento.", "erro-msg");
  if (!temBanco)
    return mensagemForm("O banco de avaliações ainda não foi configurado (veja o aviso no topo).", "erro-msg");
  const valorPago = lerValorPago();
  if (Number.isNaN(valorPago))
    return mensagemForm("Confira o valor em reais, por exemplo 89,90 — ou deixe em branco.", "erro-msg");

  const btn = $("btn-enviar");
  const editando = estado.editando;
  btn.disabled = true;
  btn.textContent = editando ? "Salvando…" : "Enviando…";
  try {
    if (editando) {
      await editarAvaliacao(editando, estado.notas, $("comentario").value.trim(), valorPago, estado.foto);
      estado.expandidos.add(estado.selecionado.placeId);
      cancelarEdicao();
      mensagemForm("Avaliação atualizada! 🍝", "ok");
      await carregarLista();
      $("titulo-lista").scrollIntoView({ behavior: "smooth" });
      return;
    }
    await enviarAvaliacao({
      placeId: estado.selecionado.placeId,
      restauranteNome: estado.selecionado.nome,
      endereco: estado.selecionado.endereco,
      lat: estado.selecionado.lat,
      lng: estado.selecionado.lng,
      avaliador,
      uid: estado.usuario.uid,
      sabor, tamanho, preco, atendimento,
      comentario: $("comentario").value.trim(),
      valorPago,
      foto: estado.foto,
    });
    localStorage.setItem("parmegiana-avaliador", avaliador);
    estado.notas = { sabor: 0, tamanho: 0, preco: 0, atendimento: 0 };
    atualizarEstrelas();
    $("comentario").value = "";
    $("valor-pago").value = "";
    definirFoto(null);
    estado.expandidos.add(estado.selecionado.placeId);
    mensagemForm("Avaliação enviada! Ela já está visível para os amigos na lista abaixo. 🍝", "ok");
    await carregarLista();
    $("titulo-lista").scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    mensagemForm(e.message || "Algo deu errado ao enviar. Tente de novo.", "erro-msg");
  } finally {
    btn.disabled = false;
    btn.textContent = estado.editando ? "Salvar alterações" : "Enviar avaliação";
  }
}

// ---------- Compartilhar ----------
async function compartilhar() {
  const dados = {
    title: "The Best Parmegiana — Avaliação de parmegianas",
    text: "Avalie parmegianas por sabor, tamanho, preço e atendimento e veja as notas de todo mundo:",
    url: location.href,
  };
  try {
    if (navigator.share) await navigator.share(dados);
    else {
      await navigator.clipboard.writeText(dados.url);
      $("btn-compartilhar").textContent = "Link copiado!";
      setTimeout(() => { $("btn-compartilhar").textContent = "Compartilhar"; }, 2500);
    }
  } catch (e) { /* usuário cancelou o compartilhamento */ }
}

// ---------- Início ----------
mostrarAvisoConfig();
montarQuesitos();
atualizarEstrelas();
restaurarSessao();

$("form-avaliacao").addEventListener("submit", aoEnviar);
$("btn-atualizar").addEventListener("click", carregarLista);
$("btn-compartilhar").addEventListener("click", compartilhar);
$("form-login").addEventListener("submit", aoEnviarLogin);
$("btn-alternar-login").addEventListener("click", alternarModoLogin);
$("btn-recuperar-senha").addEventListener("click", recuperarSenha);
$("btn-cancelar-edicao").addEventListener("click", () => { cancelarEdicao(); limparSelecao(); });
$("btn-apagar-avaliacao").addEventListener("click", async () => {
  if (!estado.editando) return;
  if (!confirm("Apagar sua avaliação deste restaurante? Não dá para desfazer.")) return;
  try {
    await apagarAvaliacao(estado.editando);
    cancelarEdicao();
    limparSelecao();
    mensagemForm("Avaliação apagada.", "ok");
    await carregarLista();
  } catch (e) {
    mensagemForm(e.message, "erro-msg");
  }
});
$("filtro").addEventListener("input", renderizarLista);
$("filtro-local").addEventListener("change", renderizarLista);
$("foto").addEventListener("change", aoEscolherFoto);
$("btn-remover-foto").addEventListener("click", () => definirFoto(null));
$("ordenacao").addEventListener("change", renderizarLista);
