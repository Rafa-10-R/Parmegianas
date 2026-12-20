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
  $("form-avaliacao").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function limparSelecao() {
  estado.selecionado = null;
  $("restaurante-selecionado").hidden = true;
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

// ---------- Banco compartilhado (Firestore REST) ----------
function urlColecao() {
  let url =
    "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(config.firebaseProjectId) +
    "/databases/(default)/documents/avaliacoes";
  if (config.firebaseApiKey) url += "?key=" + encodeURIComponent(config.firebaseApiKey);
  return url;
}

async function buscarAvaliacoes() {
  const avaliacoes = [];
  let pageToken = "";
  do {
    const separador = urlColecao().includes("?") ? "&" : "?";
    const url = urlColecao() + separador + "pageSize=300" +
      (pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : "");
    const resp = await fetch(url);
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
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(codificarDocumento(avaliacao)),
  });
  if (!resp.ok) {
    let detalhe = "";
    try { detalhe = (await resp.json())?.error?.message || ""; } catch (e) { /* sem detalhe */ }
    throw new Error("Não foi possível salvar (" + resp.status + (detalhe ? ": " + detalhe : "") + ").");
  }
  return resp.json();
}

// Completa o atendimento de uma avaliação antiga (sem esse quesito).
async function completarAtendimento(avaliacao, nota) {
  const base = urlColecao();
  const separador = base.includes("?") ? "&" : "?";
  const url = base + "/" + encodeURIComponent(avaliacao.id) + separador +
    "updateMask.fieldPaths=atendimento&updateMask.fieldPaths=media";
  const media = mediaNotas(avaliacao.sabor, avaliacao.tamanho, avaliacao.preco, nota);
  const resp = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: {
      atendimento: { integerValue: String(nota) },
      media: { doubleValue: media },
    } }),
  });
  if (!resp.ok) throw new Error("Não foi possível salvar o atendimento (" + resp.status + ").");
  return resp.json();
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
  cab.appendChild(elemento("p", "endereco",
    r.totalAvaliacoes + (r.totalAvaliacoes === 1 ? " avaliação" : " avaliações")));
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
  const btnAvaliar = elemento("button", "btn-secundario", "Avaliar este restaurante");
  btnAvaliar.type = "button";
  btnAvaliar.addEventListener("click", () => {
    selecionarRestaurante({
      placeId: r.placeId, nome: r.nome, endereco: r.endereco, lat: r.lat, lng: r.lng,
    });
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
      if (!Number.isFinite(a.atendimento) && a.id) {
        const completar = elemento("div", "completar-atendimento");
        completar.appendChild(elemento("span", null, "Falta o atendimento desta avaliação:"));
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
      if (a.comentario) item.appendChild(elemento("p", null, a.comentario));
      lista.appendChild(item);
    }
    cartao.appendChild(lista);
  }
  return cartao;
}

function renderizarLista() {
  const filtro = normalizarTexto($("filtro").value);
  let lista = estado.restaurantes;
  if (filtro) {
    lista = lista.filter((r) =>
      normalizarTexto(r.nome + " " + r.endereco).includes(filtro));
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

async function aoEnviar(evento) {
  evento.preventDefault();
  const avaliador = $("avaliador").value.trim();
  const { sabor, tamanho, preco, atendimento } = estado.notas;
  if (!estado.selecionado)
    return mensagemForm("Busque e selecione o restaurante no Google Maps primeiro.", "erro-msg");
  if (!avaliador)
    return mensagemForm("Escreva seu nome para a avaliação aparecer identificada.", "erro-msg");
  if (!sabor || !tamanho || !preco || !atendimento)
    return mensagemForm("Dê nota nos quatro quesitos: sabor, tamanho, preço e atendimento.", "erro-msg");
  if (!temBanco)
    return mensagemForm("O banco de avaliações ainda não foi configurado (veja o aviso no topo).", "erro-msg");

  const btn = $("btn-enviar");
  btn.disabled = true;
  btn.textContent = "Enviando…";
  try {
    await enviarAvaliacao({
      placeId: estado.selecionado.placeId,
      restauranteNome: estado.selecionado.nome,
      endereco: estado.selecionado.endereco,
      lat: estado.selecionado.lat,
      lng: estado.selecionado.lng,
      avaliador,
      sabor, tamanho, preco, atendimento,
      comentario: $("comentario").value.trim(),
    });
    localStorage.setItem("parmegiana-avaliador", avaliador);
    estado.notas = { sabor: 0, tamanho: 0, preco: 0, atendimento: 0 };
    atualizarEstrelas();
    $("comentario").value = "";
    estado.expandidos.add(estado.selecionado.placeId);
    mensagemForm("Avaliação enviada! Ela já está visível para todo mundo na lista abaixo. 🍝", "ok");
    await carregarLista();
    $("titulo-lista").scrollIntoView({ behavior: "smooth" });
  } catch (e) {
    mensagemForm(e.message || "Algo deu errado ao enviar. Tente de novo.", "erro-msg");
  } finally {
    btn.disabled = false;
    btn.textContent = "Enviar avaliação";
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
montarBuscaMaps();
carregarLista();

const nomeSalvo = localStorage.getItem("parmegiana-avaliador");
if (nomeSalvo) $("avaliador").value = nomeSalvo;

$("btn-trocar").addEventListener("click", limparSelecao);
$("form-avaliacao").addEventListener("submit", aoEnviar);
$("btn-atualizar").addEventListener("click", carregarLista);
$("btn-compartilhar").addEventListener("click", compartilhar);
$("filtro").addEventListener("input", renderizarLista);
$("ordenacao").addEventListener("change", renderizarLista);
