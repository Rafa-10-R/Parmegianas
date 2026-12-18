import test from "node:test";
import assert from "node:assert/strict";
import {
  mediaNotas,
  formatarNota,
  agregarRestaurantes,
  ordenarRestaurantes,
  codificarDocumento,
  decodificarDocumento,
} from "../logic.js";

test("média dos três quesitos", () => {
  assert.equal(mediaNotas(5, 4, 3), 4);
  assert.equal(formatarNota(mediaNotas(5, 5, 4)), "4,7");
});

test("agrupa por restaurante e calcula médias", () => {
  const lista = agregarRestaurantes([
    { placeId: "a", restauranteNome: "Cantina A", endereco: "Rua 1", sabor: 5, tamanho: 4, preco: 3, criadoEm: "2026-12-18T10:00:00Z" },
    { placeId: "a", restauranteNome: "Cantina A", endereco: "Rua 1", sabor: 3, tamanho: 4, preco: 5, criadoEm: "2026-12-18T12:00:00Z" },
    { placeId: "b", restauranteNome: "Bar B", endereco: "Rua 2", sabor: 2, tamanho: 2, preco: 2, criadoEm: "2026-12-17T12:00:00Z" },
  ]);
  assert.equal(lista.length, 2);
  const a = lista.find((r) => r.placeId === "a");
  assert.equal(a.totalAvaliacoes, 2);
  assert.equal(a.medias.sabor, 4);
  assert.equal(a.mediaTotal, 4);
  assert.equal(ordenarRestaurantes(lista, "media")[0].placeId, "a");
  assert.equal(ordenarRestaurantes(lista, "nome")[0].nome, "Bar B");
});

test("codifica e decodifica documento do Firestore", () => {
  const original = {
    placeId: "ChIJ123", restauranteNome: "Cantina A", endereco: "Rua 1, São Paulo",
    lat: -23.55, lng: -46.63, avaliador: "Rafa", sabor: 5, tamanho: 4, preco: 3,
    comentario: "Molho ótimo",
  };
  const doc = codificarDocumento(original);
  doc.name = "projects/p/databases/(default)/documents/avaliacoes/abc";
  doc.createTime = "2026-12-18T15:00:00Z";
  const lido = decodificarDocumento(doc);
  assert.equal(lido.placeId, "ChIJ123");
  assert.equal(lido.sabor, 5);
  assert.equal(lido.media, 4);
  assert.equal(lido.comentario, "Molho ótimo");
  assert.equal(lido.criadoEm, "2026-12-18T15:00:00Z");
});
