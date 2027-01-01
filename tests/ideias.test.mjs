import assert from "node:assert/strict";
import test from "node:test";
import { ESTRUTURAS, PADROES, achar, assunto, avaliar, degrau, pautaDe, sugestoes, tema } from "../site/ideias.js";

const ids = (t) => achar(t).map((p) => p.id);
const nota = (x, r) => avaliar({ publico: "geral", formato: "explicador", minutos: 14, dia: 2, hora: 18, capa: "É o fim?", ...x }, r);

test("reconhece os padrões de título", () => {
  assert.deepEqual(ids("Por que ninguém consegue consertar a Grã-Bretanha?"), ["paradoxo", "pergunta"]);
  assert.ok(ids("A Argentina poderia ter sido uma superpotência. Agora, está se desintegrando.").includes("duasfrases"));
  assert.ok(ids("Como declarar imposto").includes("como") && ids("Como declarar imposto").includes("bolso"));
  assert.ok(!ids("Como o PCC virou um banco").includes("como"));
  assert.equal(degrau("Cuba e Estados Unidos"), 0);
});

test("a nota vai de 0 a 100 e premia conflito, procura e título pronto", () => {
  const fraco = nota({ titulo: "Como declarar imposto de renda" }), forte = nota({ titulo: "Por que ninguém consegue derrubar o regime de Cuba?" });
  assert.ok(forte.total > fraco.total + 15);
  assert.ok(nota({ titulo: "Cuba" }, { posicao: 1, redes: 3, videos: 5, porHora: 9000 }).total > nota({ titulo: "Cuba" }, null).total);
  assert.notEqual(nota({ titulo: "Por que ninguém consegue [resolver] Cuba?" }, { posicao: 1, redes: 4, videos: 8, porHora: 9e4 }).veredito, "Pode gravar");
  for (const x of [{}, { titulo: "x", minutos: 0 }, { titulo: "x", minutos: 999, hora: 3, capa: "a b c d e f g h i" }]) for (const i of nota(x).itens) assert.ok(i.pontos >= 0 && i.pontos <= i.max);
  assert.equal(nota({ titulo: "x" }).itens.reduce((s, i) => s + i.max, 0), 100);
});

test("avisa sobre imagem de IA e afirmação grave", () => {
  assert.equal(nota({ titulo: "Trump atacou Cuba", formato: "quente", iaPessoa: true }).alertas.length, 2);
  assert.equal(nota({ titulo: "O fim do euro" }).alertas.length, 0);
});

test("tema e assunto de uma manchete", () => {
  assert.equal(tema("Trump atacou Cuba"), "Mundo");
  assert.equal(assunto("Ataque dos Estados Unidos a Cuba"), "Cuba");
  assert.equal(assunto("Réveillon de Copacabana reúne mais de 2,5 milhões de pessoas"), "Copacabana");
  assert.equal(pautaDe("Ataque dos Estados Unidos a Cuba").titulo, "Ataque dos Estados Unidos a Cuba. E agora?");
  assert.deepEqual([pautaDe("Acidente de lancha mata goleiro").titulo, pautaDe("Acidente de lancha mata goleiro").sensivel], ["", true]);
  assert.equal(assunto("Calor intenso afeta população do Rio de Janeiro no fim de ano"), "Rio de Janeiro");
});

test("estruturas completas", () => {
  for (const e of ESTRUTURAS) {
    assert.ok(e.padrao === null || PADROES.find((p) => p.id === e.padrao && p.re.test(e.gera("Cuba").replace(/[[\]]/g, ""))), e.id);
    assert.ok(e.exemplos.length && e.exemplos.every((x) => /^[\w-]{11}$/.test(x.id)), e.id);
  }
  assert.equal(sugestoes("Cuba").length, ESTRUTURAS.length);
});
