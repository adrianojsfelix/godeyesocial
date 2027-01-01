import { $, el, json, norm, compact } from "./util.js";
import { relatedVideos, speedOf, storyVideos, stories, videoCard } from "./youtube.js";
import { DEGRAUS, DIAS, ESTRUTURAS, ESTUDO, FORMATOS, PADROES, PUBLICOS, TEMAS, avaliar, capitaliza, degrau, pautaDe, sugestoes, tema } from "./ideias.js";

const PARTES = { validar: "Validar ideia", pautas: "Pautas de hoje", estruturas: "Estruturas", funciona: "O que funciona", horarios: "Horários" };
const agora = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
const nova = () => ({ assunto: "", titulo: "", tema: "", publico: "geral", formato: "explicador", minutos: 14, dia: agora.getDay(), hora: 18, capa: "", iaPessoa: false });
const CHAVE = "godeye.ideias";
let parte = "validar", ideia = nova(), hype = [], regiao = "br", filtro = "", horarios = null, aviso = "";

const ler = () => { try { const x = JSON.parse(localStorage.getItem(CHAVE)); return Array.isArray(x) ? x : []; } catch { return []; } };
const gravar = (l) => { try { localStorage.setItem(CHAVE, JSON.stringify(l)); return true; } catch { return false; } };
const cor = (n) => (n >= 75 ? "good" : n >= 55 ? "warn" : "bad");
const video = (id) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
const vezes = (x) => `${String(x).replace(".", ",")}x`;

/* O que o radar de hoje sabe sobre o assunto. */
function radar({ assunto: a, historia }) {
  const daHistoria = historia ? storyVideos(historia, regiao).filter((v) => !v.live) : [];
  if (norm(a || "").length < 3 && !daHistoria.length) return null;
  const k = norm(a), i = hype.findIndex((t) => k && !t.generic && (norm(t.term) === k || (k.length > 3 && norm(t.term).includes(k))));
  const vs = [...new Map([...daHistoria, ...relatedVideos(a, regiao, 50).filter((v) => !v.live)].map((v) => [v.id, v])).values()];
  return { posicao: i + 1, redes: i < 0 ? 0 : Object.keys(hype[i].nets).length, videos: vs.length, porHora: vs.reduce((s, v) => s + Math.max(0, speedOf(v)), 0), lista: vs };
}

/* ---------- Validar ---------- */
function campo(nome, rotulo, no, classe = "") {
  no.id = `f-${nome}`; no.name = nome;
  if (no.type !== "checkbox") no.value = ideia[nome];
  no.addEventListener("input", () => {
    if (nome === "assunto") ideia.historia = "";
    ideia[nome] = no.type === "checkbox" ? no.checked : ["minutos", "dia", "hora"].includes(nome) ? Number(no.value) : no.value;
    resultado();
  });
  return el("label", { className: `f ${classe}` }, el("b", {}, rotulo), no);
}
const opcoes = (pares) => el("select", {}, ...pares.map(([v, t]) => el("option", { value: v }, t)));

function validar() {
  const ia = el("input", { type: "checkbox", id: "f-iaPessoa", checked: ideia.iaPessoa, onchange: (e) => { ideia.iaPessoa = e.target.checked; resultado(); } });
  return [
    el("div", { className: "lab" },
      el("div", {},
        el("form", { onsubmit: (e) => e.preventDefault() },
          campo("assunto", "Assunto, em poucas palavras", el("input", { maxLength: 60, placeholder: "Ex.: Cuba", autocomplete: "off" }), "all"),
          campo("titulo", "Título do vídeo", el("input", { maxLength: 100, placeholder: "Escreva ou escolha uma sugestão", autocomplete: "off" }), "all"),
          campo("publico", "Público", opcoes(Object.entries(PUBLICOS).map(([k, p]) => [k, p.nome]))),
          campo("tema", "Tema", opcoes([["", "Descobrir pelo título"], ...TEMAS.map((t) => [t, t])])),
          campo("formato", "Formato", opcoes(Object.entries(FORMATOS)), "third"),
          campo("minutos", "Minutos", el("input", { type: "number", min: 1, max: 240, inputMode: "numeric" }), "third"),
          campo("capa", "Texto da capa", el("input", { maxLength: 60, placeholder: "Até 4 palavras", autocomplete: "off" }), "third"),
          campo("dia", "Dia", opcoes(DIAS.map((d, i) => [i, d]))),
          campo("hora", "Hora em Brasília", opcoes(Array.from({ length: 24 }, (_, h) => [h, `${h}h`]))),
          el("label", { className: "check" }, ia, el("span", {}, "A capa ou o vídeo tem imagem realista de pessoa real feita por IA")),
          el("div", { className: "acts" },
            el("button", { type: "button", className: "btn", onclick: salvar }, "Salvar ideia"),
            el("button", { type: "button", className: "btn alt", onclick: () => { ideia = nova(); aviso = ""; desenhar(); $("#f-assunto").focus(); } }, "Limpar")),
          el("p", { id: "aviso", className: "f all", role: "status" }, aviso))),
      el("div", { className: "out", id: "out" }), el("div", { id: "swap" })),
    el("div", { className: "ideas", id: "ideas" }),
  ];
}

function resultado() {
  const r = radar(ideia), n = avaliar(ideia, r), vazio = !ideia.titulo.trim() && !ideia.assunto.trim();
  $("#swap").replaceChildren(
    el("h2", {}, ideia.assunto.trim() ? "Títulos para testar" : "Exemplos de título"),
    el("p", { className: "sub" }, "Toque para usar. Troque o que está entre colchetes e ajuste a concordância."),
    el("ol", { className: "rows" }, ...sugestoes(ideia.assunto.trim() || "a Argentina").map((s) => el("li", {}, el("button", { type: "button", className: "row", onclick: () => { ideia.titulo = s.titulo; $("#f-titulo").value = s.titulo; resultado(); $("#f-titulo").focus(); } },
      el("span", { className: "name" }, s.titulo), el("span", { className: "val" }, `${DEGRAUS[degrau(s.titulo)]}% estouram`))))));
  const t = ideia.titulo.trim();
  $("#out").replaceChildren(
    el("div", { className: "tile", "aria-label": "Como aparece na página inicial do YouTube" },
      el("span", { className: "thumb" }, ideia.capa.trim() || "Sua capa", el("b", { className: "tag" }, `${ideia.minutos || 0}:00`)),
      el("span", {}, el("strong", {}, t || "Seu título aparece aqui, cortado em duas linhas como no celular"), el("small", {}, "Seu canal"))),
    vazio ? el("p", { className: "sub" }, "Preencha o assunto e o título. A nota aparece aqui e muda enquanto você escreve.") : "",
    ...(vazio ? [] : [
      el("div", { className: "verdict" }, el("output", { className: cor(n.total) }, String(n.total)), el("div", {}, el("b", {}, n.veredito), el("small", {}, "Nota de 0 a 100. Compara ideias, não prevê visualizações."))),
      ...n.alertas.map((a) => el("p", { className: "alert" }, el("b", {}, "Cuidado. "), a)),
      el("ul", { className: "parts" }, ...n.itens.map((i) => {
        const g = el("i"); g.style.width = `${(100 * i.pontos) / i.max}%`;
        return el("li", {}, el("div", { className: "t" }, i.nome, el("span", {}, `${i.pontos} de ${i.max}`)), el("span", { className: "gauge" }, g), el("p", {}, i.porque), i.ajuste ? el("p", {}, i.ajuste) : "");
      })),
      el("p", { className: "alert" }, el("b", { className: "good" }, `${PUBLICOS[ideia.publico].nome}. `), PUBLICOS[ideia.publico].dica),
      r?.lista.length ? el("h3", { className: "far" }, "Quem já publicou sobre isso") : "",
      r?.lista.length ? el("div", { className: "videos" }, ...r.lista.slice(0, 4).map(videoCard)) : ""]));
  $("#aviso").textContent = aviso; aviso = "";
  salvas();
}

function salvar() {
  if (!ideia.titulo.trim()) { aviso = "Escreva um título antes de salvar."; return resultado(); }
  const nota = avaliar(ideia, radar(ideia)).total;
  const lista = [{ ...ideia, nota, em: Date.now() }, ...ler().filter((i) => norm(i.titulo) !== norm(ideia.titulo))].slice(0, 50);
  aviso = gravar(lista) ? "Ideia salva neste navegador." : "Este navegador não deixou salvar.";
  resultado();
}
function salvas() {
  const l = ler().sort((a, b) => b.nota - a.nota);
  $("#ideas").replaceChildren(...(l.length ? [
    el("div", { className: "head" }, el("h2", {}, "Ideias salvas"), el("button", { className: "link", onclick: copiar }, "Copiar lista")),
    el("ul", { className: "rows" }, ...l.map((i) => el("li", {},
      el("span", { className: `num ${cor(i.nota)}` }, String(i.nota)),
      el("button", { className: "open", onclick: () => { ideia = { ...nova(), ...i }; desenhar(); scrollTo(0, 0); } }, i.titulo, el("small", {}, `${PUBLICOS[i.publico]?.nome ?? ""}, ${DIAS[i.dia]?.toLowerCase() ?? ""} às ${i.hora}h. Nota do dia em que salvou.`)),
      el("button", { className: "link", "aria-label": `Apagar ${i.titulo}`, onclick: () => { gravar(ler().filter((x) => x.em !== i.em)); salvas(); } }, "Apagar"))))] : []));
}
async function copiar(e) {
  const b = e.currentTarget, txt = ler().sort((a, b) => b.nota - a.nota).map((i) => `${i.nota}\t${i.titulo}\t${PUBLICOS[i.publico]?.nome ?? ""}\t${DIAS[i.dia] ?? ""} ${i.hora}h`).join("\n");
  try { await navigator.clipboard.writeText(txt); b.textContent = "Copiado"; } catch { b.textContent = "Não deu para copiar"; }
}

/* ---------- Pautas de hoje ---------- */
function pautas() {
  const lista = stories(regiao).map(({ nome, tema: t }) => {
    const vs = storyVideos(nome, regiao).filter((v) => !v.live), T = TEMAS.includes(t) ? t : tema(nome);
    return { nome, tema: T, n: vs.length, canais: new Set(vs.map((v) => v.channel)).size, porHora: vs.reduce((s, v) => s + Math.max(0, speedOf(v)), 0) };
  });
  hype.filter((t) => !t.generic && t.news.length && TEMAS.includes(t.category)).slice(0, 15).forEach((t) => {
    if (!lista.some((p) => norm(p.nome).includes(norm(t.term)))) lista.push({ nome: t.term, tema: t.category, noticia: t.news[0].title, redes: t.nets, n: 0, porHora: 0 });
  });
  lista.sort((a, b) => b.porHora - a.porHora);
  const temas = [...new Set(lista.map((p) => p.tema).filter(Boolean))].sort();
  if (filtro && !temas.includes(filtro)) filtro = "";
  return [
    el("h2", {}, "Assuntos com gente procurando agora"),
    el("p", { className: "sub" }, `Histórias em destaque nas notícias do YouTube e assuntos das redes, ${regiao === "br" ? "no Brasil" : "no mundo"}. No topo, as que mais ganham visualizações por hora.`),
    el("div", { className: "chips slide", role: "group", "aria-label": "Tema" }, ...["", ...temas].map((t) => el("button", { className: "chip", "aria-pressed": String(filtro === t), onclick: () => { filtro = t; desenhar(); } }, t || "Todos os temas"))),
    el("div", { id: "pautas" }, ...lista.filter((p) => !filtro || p.tema === filtro).map((p) => {
      const d = pautaDe(p.nome);
      return el("article", { className: "pauta" },
        el("div", {}, el("h3", {}, capitaliza(p.nome)),
          el("p", {}, [p.tema, p.n ? `${p.n} ${p.n === 1 ? "vídeo" : "vídeos"} de ${p.canais} ${p.canais === 1 ? "canal" : "canais"}, ${compact(p.porHora)} visualizações por hora` : p.noticia].filter(Boolean).join(". ")),
          d.sensivel ? el("p", { className: "angle" }, "Assunto sensível: confirme os fatos e evite gancho dramático.") : ""),
        el("button", { className: "btn alt", onclick: () => abrirIdeia({ historia: p.n ? p.nome : "", assunto: d.assunto, titulo: d.titulo, tema: p.tema, formato: "quente" }) }, "Validar esta pauta"));
    }), lista.length ? "" : el("p", { className: "empty" }, "Sem pautas nesta coleta. Tentamos de novo na próxima."))];
}

/* ---------- Estruturas ---------- */
function estruturas() {
  return [
    el("h2", {}, "Sete estruturas que já deram certo"),
    el("p", { className: "sub" }, `A porcentagem mostra quantos vídeos com aquele tipo de título passaram do dobro da mediana do próprio canal. A média geral é ${ESTUDO.base}%. Roteiro e capa são sugestão nossa: o YouTube não mostra a retenção dos outros canais.`),
    el("div", {}, ...ESTRUTURAS.map((e, i) => {
      const p = PADROES.find((x) => x.id === e.padrao);
      return el("details", { className: "mold", open: i === 0 },
        el("summary", {}, el("b", {}, e.nome), el("span", {}, p ? `${p.taxa}% estouram` : "Resultado estável"), el("small", {}, e.molde)),
        el("div", { className: "inside" },
          el("div", {},
            el("h4", {}, "Quando usar"), el("p", {}, e.quando),
            el("h4", {}, "Roteiro"), el("ol", { className: "steps" }, ...e.roteiro.map(([t, x]) => el("li", {}, el("time", {}, t), el("span", {}, x))))),
          el("div", {},
            el("h4", {}, "Capa"), el("p", {}, e.capa),
            el("h4", {}, "Erro comum"), el("p", {}, e.erro),
            e.nota ? el("p", {}, e.nota) : p ? el("p", { className: "meta" }, `Medido em ${p.n} vídeos de ${p.canais} canais.`) : "",
            el("h4", {}, "Exemplos medidos"),
            el("div", { className: "proof" }, ...e.exemplos.map((x) => el("a", { href: video(x.id), target: "_blank", rel: "noopener" },
              el("span", { className: "thumb" }, el("img", { src: `https://i.ytimg.com/vi/${x.id}/mqdefault.jpg`, alt: "", loading: "lazy", width: 128, height: 72, onerror: (ev) => ev.target.remove() })),
              el("span", {}, el("strong", {}, x.titulo), el("small", {}, `${x.canal}, ${compact(x.views)} visualizações, ${vezes(x.x)} a mediana do canal`))))),
            el("p", {}), el("button", { className: "btn", onclick: () => abrirIdeia({ ...ideia, titulo: capitaliza(e.gera(ideia.assunto.trim() || "[assunto]")) }) }, "Usar esta estrutura"))));
    }))];
}

/* ---------- O que funciona ---------- */
function funciona() {
  const max = 32, grupo = (titulo, texto, l) => [el("h3", { className: "far" }, titulo), el("p", { className: "sub" }, texto),
    el("ul", { className: "bars" }, ...l.sort((a, b) => b.taxa - a.taxa).map((p) => {
      const base = p.so ? ESTUDO.baseBr : ESTUDO.base, bar = el("i"), val = el("em", {}, `${p.taxa}%`), ref = el("u", { title: `Média: ${base}%` });
      bar.style.width = `${(100 * p.taxa) / max}%`; val.style.left = `${(100 * Math.max(p.taxa, p.taxa < base && base - p.taxa < 7 ? base : 0)) / max}%`; ref.style.left = `${(100 * base) / max}%`;
      return el("li", {}, el("span", {}, p.nome, el("small", {}, ` ${p.n} vídeos`)), el("span", { className: `track ${p.efeito > 0 ? "" : "zero"}`, role: "img", "aria-label": `${p.taxa}% estouraram; média ${base}%` }, bar, ref, val));
    }))];
  const de = (f) => PADROES.filter(f);
  return [
    el("h2", {}, "O que aumenta a chance de um vídeo estourar"),
    el("p", { className: "sub" }, `Medimos ${ESTUDO.videos.toLocaleString("pt-BR")} vídeos de ${ESTUDO.canais} canais em ${ESTUDO.data}. Estourar é passar do dobro da mediana do próprio canal. O risco preto marca a média. É associação, não garantia: o assunto pesa mais que a fórmula.`),
    ...grupo("Aparecem mais nos que estouram", "A maioria mostra um conflito que o público quer ver resolvido.", de((p) => p.efeito > 0)),
    ...grupo("Não fazem diferença", "Gastar tempo aqui não muda o resultado.", de((p) => !p.efeito)),
    ...grupo("Aparecem menos", "Medido só nos canais brasileiros, em que a média é 19%.", de((p) => p.efeito < 0)),
    el("div", { className: "lists" },
      el("div", {}, el("h3", {}, "Faça"), el("ul", {}, ...[
        "Escolha o assunto antes da fórmula. O mesmo molde deu 14,4x com a Irlanda e 0,1x com o Havaí.",
        "Escreva o título e a capa antes do roteiro. Se não houver conflito no título, troque a pauta.",
        "Entregue nos primeiros 30 segundos o que o título prometeu.",
        "Fique entre 12 e 30 minutos quando o tema pede explicação: 17% estouram e a mediana se mantém.",
        "Teste até três títulos e capas no YouTube Studio. Vence o que gera mais tempo assistido, não mais cliques.",
      ].map((x) => el("li", {}, x)))),
      el("div", {}, el("h3", {}, "Evite"), el("ul", {}, ...[
        "Vídeo longo com menos de 4 minutos: a mediana cai para 0,6x. Nesse tamanho, faça um Short.",
        "Continuação com “parte 2” no título.",
        "Imposto pelo nome técnico. Fale do que fica mais caro na vida de quem assiste.",
        "Conteúdo em série feito no mesmo molde por IA: o YouTube não paga vídeo genérico ou repetitivo.",
        "Imagem realista de pessoa real gerada por IA sem marcar “conteúdo alterado”.",
      ].map((x) => el("li", {}, x)))))];
}

/* ---------- Horários ---------- */
function horas() {
  const g = horarios?.grid || {}, cats = Object.keys(g).filter((c) => g[c].some(Boolean));
  const cat = cats.includes(horas.cat) ? horas.cat : cats.includes("Notícias") ? "Notícias" : cats[0];
  const soma = Array(24).fill(0); (g[cat] || []).forEach((n, i) => (soma[i % 24] += n));
  const total = soma.reduce((a, b) => a + b, 0), max = Math.max(1, ...soma), ler = el("p", { id: "clock-read", role: "status" }, "Toque em uma barra para ver o número.");
  return [
    el("h2", {}, "Quando publicar"),
    el("p", { className: "sub" }, "O YouTube diz que o horário ajuda nas primeiras horas, mas não muda o resultado do vídeo a longo prazo. Use como desempate. Ao vivo e estreia são exceção: neles o horário importa."),
    el("h3", {}, "Ponto de partida por público"),
    el("p", { className: "sub" }, "Critério nosso, pensado para o vídeo já estar no ar quando a pessoa chega. Troque pelo gráfico “Quando seus espectadores estão no YouTube”, do Studio, assim que ele aparecer no seu canal."),
    el("table", { className: "win" }, el("thead", {}, el("tr", {}, ...["Público", "Segunda a sexta", "Fim de semana"].map((x) => el("th", {}, x)))),
      el("tbody", {}, ...Object.values(PUBLICOS).map((p) => el("tr", {}, el("td", {}, p.nome), el("td", {}, `${p.util[0]}h às ${p.util[1]}h`), el("td", {}, `${p.fds[0]}h às ${p.fds[1]}h`))))),
    el("h3", { className: "far" }, "Quando saíram os vídeos que chegaram ao Em alta"),
    total ? el("p", { className: "sub" }, `${total} vídeos de ${cat.toLowerCase()} desde ${new Date(horarios.since).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}, no Brasil. Mostra o hábito dos canais, não o melhor horário.${total < 500 ? " Ainda é pouco: a contagem cresce a cada coleta." : ""}`) : el("p", { className: "empty" }, "A contagem começa na próxima coleta."),
    ...(total ? [el("div", { className: "chips" }, ...cats.map((c) => el("button", { className: "chip", "aria-pressed": String(c === cat), onclick: () => { horas.cat = c; desenhar(); } }, c))),
      el("div", { className: "clock" }, ...soma.map((n, h) => { const i = el("i"); i.style.height = `${(100 * n) / max}%`; const f = () => (ler.textContent = `${h}h: ${n} ${n === 1 ? "vídeo" : "vídeos"}, ${Math.round((100 * n) / total)}% do total`); return el("button", { "aria-label": `${h} horas, ${n} vídeos`, onpointerenter: f, onfocus: f, onclick: f }, i); })),
      el("div", { className: "axis" }, ...["0h", "6h", "12h", "18h", "23h"].map((x) => el("span", {}, x))), ler] : [])];
}

/* ---------- Casca ---------- */
function desenhar() {
  $("#parts").replaceChildren(...Object.entries(PARTES).map(([k, n]) => el("button", { className: "chip", "aria-pressed": String(k === parte), onclick: () => irPara(k) }, n)));
  $("#part").replaceChildren(...{ validar, pautas, estruturas, funciona, horarios: horas }[parte]());
  if (parte === "validar") resultado();
  const c = $("#parts"), on = c.querySelector("[aria-pressed=true]");
  c.scrollLeft = on.offsetLeft - c.offsetLeft - 20;
}
let aoMudar = () => {};
export const quandoMudar = (f) => (aoMudar = f);
export const parteAtual = () => parte;
export function irPara(k) { if (PARTES[k]) parte = k; desenhar(); aoMudar(); }
export function abrirIdeia(x) { ideia = { ...nova(), ...x, tema: TEMAS.includes(x.tema) ? x.tema : "" }; if (x.formato === "quente") ideia.hora = agora.getHours(); irPara("validar"); scrollTo(0, 0); }
/* Dados novos não redesenham o formulário enquanto a pessoa escreve. */
export function mostrarStudio(reg, lista) {
  const digitando = $("#part").contains(document.activeElement) && $("#part").childElementCount;
  hype = lista || []; regiao = reg;
  if (digitando) return parte === "validar" ? resultado() : undefined;
  desenhar();
}
export const carregarHorarios = async () => { horarios = await json("data/horarios.json").catch(() => null); };
