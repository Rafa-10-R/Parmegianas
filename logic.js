// Lógica pura do Parmegiana (sem DOM), testável com Node.
export const QUESITOS = [
  { id: "sabor", rotulo: "Sabor" },
  { id: "tamanho", rotulo: "Tamanho" },
  { id: "preco", rotulo: "Preço" },
];

export function mediaNotas(sabor, tamanho, preco) {
  return (sabor + tamanho + preco) / 3;
}

export function formatarNota(valor) {
  if (!Number.isFinite(valor)) return "—";
  return valor.toFixed(1).replace(".", ",");
}

export function estrelasTexto(valor) {
  const cheias = Math.round(valor);
  return "★".repeat(cheias) + "☆".repeat(Math.max(0, 5 - cheias));
}

// Agrupa avaliações por restaurante (placeId) e calcula as médias.
export function agregarRestaurantes(avaliacoes) {
  const mapa = new Map();
  for (const a of avaliacoes) {
    if (!a || !a.placeId) continue;
    if (!mapa.has(a.placeId)) {
      mapa.set(a.placeId, {
        placeId: a.placeId,
        nome: a.restauranteNome || "Restaurante sem nome",
        endereco: a.endereco || "",
        lat: a.lat ?? null,
        lng: a.lng ?? null,
        avaliacoes: [],
      });
    }
    const r = mapa.get(a.placeId);
    r.avaliacoes.push(a);
    if (a.restauranteNome) r.nome = a.restauranteNome;
    if (a.endereco) r.endereco = a.endereco;
  }
  const lista = [...mapa.values()].map((r) => {
    const n = r.avaliacoes.length;
    const soma = (campo) => r.avaliacoes.reduce((s, a) => s + (Number(a[campo]) || 0), 0);
    const medias = {
      sabor: soma("sabor") / n,
      tamanho: soma("tamanho") / n,
      preco: soma("preco") / n,
    };
    const mediaTotal = mediaNotas(medias.sabor, medias.tamanho, medias.preco);
    const ultima = r.avaliacoes.reduce(
      (max, a) => Math.max(max, Date.parse(a.criadoEm || "") || 0),
      0
    );
    r.avaliacoes.sort((x, y) => (Date.parse(y.criadoEm || "") || 0) - (Date.parse(x.criadoEm || "") || 0));
    return { ...r, totalAvaliacoes: n, medias, mediaTotal, ultimaAvaliacao: ultima };
  });
  return lista;
}

export function ordenarRestaurantes(lista, criterio) {
  const copia = [...lista];
  if (criterio === "nome") copia.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  else if (criterio === "avaliacoes")
    copia.sort((a, b) => b.totalAvaliacoes - a.totalAvaliacoes || b.mediaTotal - a.mediaTotal);
  else if (criterio === "recentes") copia.sort((a, b) => b.ultimaAvaliacao - a.ultimaAvaliacao);
  else copia.sort((a, b) => b.mediaTotal - a.mediaTotal || b.totalAvaliacoes - a.totalAvaliacoes);
  return copia;
}

export function normalizarTexto(texto) {
  return (texto || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

// --- Firestore REST: codificação/decodificação de documentos ---
export function codificarDocumento(avaliacao) {
  const fields = {
    placeId: { stringValue: avaliacao.placeId },
    restauranteNome: { stringValue: avaliacao.restauranteNome },
    endereco: { stringValue: avaliacao.endereco || "" },
    avaliador: { stringValue: avaliacao.avaliador },
    sabor: { integerValue: String(avaliacao.sabor) },
    tamanho: { integerValue: String(avaliacao.tamanho) },
    preco: { integerValue: String(avaliacao.preco) },
    media: { doubleValue: mediaNotas(avaliacao.sabor, avaliacao.tamanho, avaliacao.preco) },
    comentario: { stringValue: avaliacao.comentario || "" },
  };
  if (Number.isFinite(avaliacao.lat)) fields.lat = { doubleValue: avaliacao.lat };
  if (Number.isFinite(avaliacao.lng)) fields.lng = { doubleValue: avaliacao.lng };
  return { fields };
}

function valorCampo(campo) {
  if (!campo) return null;
  if ("stringValue" in campo) return campo.stringValue;
  if ("integerValue" in campo) return Number(campo.integerValue);
  if ("doubleValue" in campo) return Number(campo.doubleValue);
  if ("booleanValue" in campo) return campo.booleanValue;
  if ("timestampValue" in campo) return campo.timestampValue;
  if ("nullValue" in campo) return null;
  return null;
}

export function decodificarDocumento(doc) {
  if (!doc || !doc.fields) return null;
  const f = doc.fields;
  return {
    id: (doc.name || "").split("/").pop() || "",
    placeId: valorCampo(f.placeId),
    restauranteNome: valorCampo(f.restauranteNome),
    endereco: valorCampo(f.endereco) || "",
    lat: valorCampo(f.lat),
    lng: valorCampo(f.lng),
    avaliador: valorCampo(f.avaliador) || "Anônimo",
    sabor: valorCampo(f.sabor),
    tamanho: valorCampo(f.tamanho),
    preco: valorCampo(f.preco),
    media: valorCampo(f.media),
    comentario: valorCampo(f.comentario) || "",
    criadoEm: doc.createTime || null,
  };
}
