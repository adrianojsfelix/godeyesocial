import { $, el, json, norm, compact } from "./util.js";
import { loadYoutube, relatedVideos, showYoutube, videoCard } from "./youtube.js";
import { abrirIdeia, carregarHorarios, irPara, mostrarStudio, parteAtual, quandoMudar } from "./studio.js";

const NET = { x: "X", google: "Buscas no Google", tiktok: "TikTok", news: "Notícias", instagram: "Instagram" };
const SHORT = 8;
const COUNTRY = new Intl.DisplayNames("pt-BR", { type: "region" });
const TZ = "America/Sao_Paulo";
const hour = (t) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const link = (u) => (/^https?:\/\//i.test(u || "") ? u : "#");

const state = { data: null, days: [], hist: {}, region: "br", tab: "geral", cat: null, q: "", all: false, allMissed: false, net: "x", open: {}, day: null };
const saved = new URLSearchParams(location.hash.slice(1));
if (saved.get("regiao") === "mundo") state.region = "world";
if (["youtube", "criar"].includes(saved.get("aba"))) state.tab = saved.get("aba");

const loadDay = async (d) => (state.hist[d] ??= await json(`data/history/${d}.json`));

function since(t) {
  const h = Math.round((new Date(state.data.generated_at) - new Date(t)) / 36e5);
  return h < 1 ? "" : `há ${h} h em alta`;
}
const netsText = (t) => Object.entries(t.nets).map(([k, r]) => (r ? `${NET[k]} ${r}º` : NET[k])).join(", ");
const topicOf = (term) => state.data.regions[state.region].hype.find((t) => norm(t.term) === norm(term));
const visible = (term, cat) => (!state.q || norm(term).includes(norm(state.q))) && (!state.cat || cat === state.cat);

function showTab() {
  document.querySelectorAll("[data-tab]").forEach((b) => b.dataset.tab === state.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  for (const t of ["geral", "youtube", "criar"]) $(`#${t}`).hidden = t !== state.tab;
  document.querySelectorAll("[data-region]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.region === state.region)));
  if (state.tab === "youtube") showYoutube(state.region);
  if (state.tab === "criar") mostrarStudio(state.region, state.data?.regions[state.region].hype);
}
function saveUrl() {
  const p = [state.tab !== "geral" && `aba=${state.tab}`, state.tab === "criar" && parteAtual() !== "validar" && `parte=${parteAtual()}`, state.region === "world" && "regiao=mundo"].filter(Boolean).join("&");
  history.replaceState(null, "", p ? `#${p}` : location.pathname);
}
function goTab(t) { state.tab = t; showTab(); saveUrl(); scrollTo(0, 0); }

function render() {
  showTab();
  const r = state.data.regions[state.region];
  const age = (Date.now() - new Date(state.data.generated_at)) / 36e5;
  $("#fresh").textContent = $("#updated").textContent = `Atualizado ${age < 1 ? `há ${Math.max(1, Math.round(age * 60))} min` : `há ${Math.round(age)} h`}`;
  $("#notice").hidden = age < 8;
  $("#notice").textContent = "A coleta automática está atrasada. Os dados abaixo são da última que funcionou.";

  const list = r.hype.filter((t) => visible(t.term, t.category));
  renderLead(list[0]);
  $("#hype").replaceChildren(...list.slice(1, state.all ? 60 : 13).map((t, i) => el("li", {}, el("button", { className: "row", onclick: () => detail(t.term) },
    el("span", { className: "pos" }, String(i + 2)),
    el("span", { className: "name" }, t.term, " ", t.is_new ? el("span", { className: "new" }, "novo") : ""),
    el("span", { className: "val" }, `${t.score} pts`),
    el("small", {}, [netsText(t), since(t.since)].filter(Boolean).join(", "))))));
  $("#more").hidden = list.length <= 13;
  $("#more").textContent = state.all ? "Ver menos" : "Ver mais";
  renderCats(r);
  renderNets(r);
  renderMissed();
}

function renderLead(t) {
  if (!t) return $("#lead").replaceChildren(el("p", {}, state.q || state.cat ? "Nenhum assunto em alta com esse filtro." : "Ainda não há assuntos coletados para esta região."));
  const meta = [t.category === "Outros" ? "" : t.category, netsText(t), since(t.since) || "acabou de entrar"].filter(Boolean).join(", ");
  $("#lead").replaceChildren(
    el("div", {}, el("button", { className: "term", onclick: () => detail(t.term) }, t.term), el("div", { className: "meta" }, meta),
      el("button", { className: "btn", onclick: () => create(t) }, "Criar vídeo sobre isso")),
    t.news.length ? el("ul", {}, ...t.news.slice(0, 3).map((n) => el("li", {}, el("a", { href: link(n.url), target: "_blank", rel: "noopener" }, n.title), el("small", {}, n.source)))) : "");
}
function create(t) {
  if ($("#detail").open) $("#detail").close();
  state.tab = "criar";
  abrirIdeia({ assunto: t.term.replace(/^#/, ""), tema: t.category, formato: "quente" });
  goTab("criar");
}

function renderCats(r) {
  const count = {};
  r.hype.forEach((t) => (count[t.category] = (count[t.category] || 0) + 1));
  const rows = Object.entries(count).sort((a, b) => (a[0] === "Outros") - (b[0] === "Outros") || b[1] - a[1]);
  const chip = (c, label, n) => el("button", { className: "chip", "aria-pressed": String(state.cat === c), onclick: () => { state.cat = state.cat === c ? null : c; render(); } }, label, " ", el("span", {}, String(n)));
  $("#cats").replaceChildren(chip(null, "Tudo", r.hype.length), ...rows.map(([c, n]) => chip(c, c === "Outros" ? "Sem tema" : c, n)));
}

function renderNets(r) {
  const about = { x: "Mais comentados agora", tiktok: state.region === "br" ? "As 3 hashtags mais fortes em 7 dias" : "Hashtags mais fortes em 10 países, 7 dias", instagram: "O que viralizou, segundo a imprensa", google: state.region === "br" ? "Buscas que dispararam" : "Buscas que dispararam em 10 países", news: "Manchetes do momento" };
  $("#net-tabs").replaceChildren(...Object.keys(NET).map((k) => el("button", { className: "chip", "aria-pressed": String(k === state.net), onclick: () => { state.net = k; renderNets(r); } }, k === "google" ? "Buscas" : NET[k])));
  const cut = (k, l) => (state.open[k] ? l : l.slice(0, SHORT));
  $("#nets").replaceChildren(...Object.keys(NET).map((k) => {
    const st = r.status[k], story = k === "instagram" || k === "news";
    const items = r[k].filter((i) => story ? !state.cat && (!state.q || norm(i.title).includes(norm(state.q))) : visible(i.term, topicOf(i.term)?.category ?? "Outros"));
    const note = st.ok ? about[k] : st.at ? `${about[k]}. Fonte fora do ar, dados de ${new Date(st.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: TZ })}` : "Fonte fora do ar";
    const body = !items.length
      ? el("p", { className: "empty" }, !r[k].length ? "Sem dados nesta coleta. Tentamos de novo na próxima." : "Nada com esse filtro.")
      : el("ol", { className: "rows" }, ...cut(k, items).map((i) => el("li", {}, story ? storyRow(i) : trendRow(i))));
    const extra = k === "tiktok" && !state.cat ? (r.tiktok_news || []).filter((i) => !state.q || norm(i.title).includes(norm(state.q))) : [];
    const long = Math.max(items.length, extra.length) > SHORT;
    return el("div", { className: `net${k === state.net ? " on" : ""}` }, el("h3", {}, NET[k]), el("small", {}, extra.length && !items.length ? "O que viralizou, segundo a imprensa" : note),
      extra.length && !items.length ? "" : body,
      extra.length && items.length ? el("h4", {}, "Na imprensa") : "",
      extra.length ? el("ol", { className: "rows" }, ...(state.open[k] ? extra : extra.slice(0, 5)).map((i) => el("li", {}, storyRow(i)))) : "",
      long ? el("button", { className: "link", onclick: () => { state.open[k] = !state.open[k]; renderNets(r); } }, state.open[k] ? "Ver menos" : `Ver todos os ${Math.max(items.length, extra.length)}`) : "");
  }));
}
const storyRow = (n) => el("a", { className: "story", href: link(n.url), target: "_blank", rel: "noopener" }, el("span", {}, n.title), el("small", {}, n.source));
function trendRow(i) {
  const move = i.is_new ? el("span", { className: "new" }, "novo") : i.move ? `${i.move > 0 ? "subiu" : "caiu"} ${Math.abs(i.move)}` : "";
  const extra = [i.volume ? `${compact(i.volume)}${i.unit === "posts" ? " posts" : ""}` : "", i.countries ? i.countries.map((c) => COUNTRY.of(c)).slice(0, 4).join(", ") + (i.countries.length > 4 ? ` e mais ${i.countries.length - 4}` : "") : ""].filter(Boolean).join(", ");
  return el("button", { className: "row", onclick: () => detail(i.term) }, el("span", { className: "pos" }, String(i.rank)), el("span", { className: "name" }, i.term), el("span", { className: "val" }, move), extra ? el("small", {}, extra) : "");
}

async function renderMissed() {
  if (!state.day) return;
  const { region, day } = state;
  const h = await loadDay(day).catch(() => ({ snapshots: [] }));
  if (region !== state.region || day !== state.day) return;
  const seen = new Map();
  for (const s of h.snapshots) for (const [net, terms] of Object.entries(s[region] || {})) terms.forEach((term, i) => {
    const key = `${net}|${norm(term)}`;
    const e = seen.get(key) || { term, net, best: 99, n: 0, from: s.t };
    e.best = Math.min(e.best, i + 1); e.n++; e.to = s.t;
    seen.set(key, e);
  });
  const rows = [...seen.values()].filter((e) => visible(e.term, topicOf(e.term)?.category ?? "Outros")).sort((a, b) => a.best - b.best || b.n - a.n).slice(0, 150);
  $("#missed-more").hidden = rows.length <= 12;
  $("#missed-more").textContent = state.allMissed ? "Ver menos" : `Ver todos os ${rows.length}`;
  $("#missed").replaceChildren(...(rows.length ? rows.slice(0, state.allMissed ? 150 : 12).map((e) => el("tr", {},
    el("td", {}, e.term), el("td", {}, NET[e.net]), el("td", { className: "n", "data-s": " lugar" }, `${e.best}º`),
    el("td", { className: "n", "data-s": e.n === 1 ? " coleta" : " coletas" }, String(e.n)),
    el("td", {}, e.n === 1 ? hour(e.from) : `${hour(e.from)} a ${hour(e.to)}`)))
    : [el("tr", {}, el("td", { colSpan: 5 }, "Nada registrado neste dia com esse filtro."))]));
}

async function detail(term) {
  const t = topicOf(term), d = $("#detail"), q = encodeURIComponent(term), tag = encodeURIComponent(norm(term));
  const go = [["X", `https://x.com/search?q=${q}&f=live`], ["TikTok", `https://www.tiktok.com/search?q=${q}`], ["Instagram", `https://www.instagram.com/explore/tags/${tag}/`], ["YouTube", `https://www.youtube.com/results?search_query=${q}`], ["Google Notícias", `https://news.google.com/search?q=${q}&hl=pt-BR&gl=BR&ceid=BR:pt-419`]];
  const chart = el("div", { className: "chart" }), videos = relatedVideos(term, state.region);
  d.replaceChildren(
    el("button", { className: "close", onclick: () => d.close() }, "Fechar"),
    el("h2", { id: "d-title" }, term),
    t ? el("p", { className: "meta" }, [netsText(t), since(t.since)].filter(Boolean).join(", ")) : "",
    el("button", { className: "btn", onclick: () => create(t || { term }) }, "Criar vídeo sobre isso"),
    el("h3", {}, "Por que está em alta"),
    t?.news.length ? el("div", {}, ...t.news.map(storyRow)) : el("p", { className: "meta" }, "Ainda não achamos notícia sobre isso. Veja direto nas redes."),
    el("h3", {}, "Ver nas redes"),
    el("div", { className: "go" }, ...go.map(([n, u]) => el("a", { href: u, target: "_blank", rel: "noopener" }, n))),
    videos.length ? el("h3", {}, "Vídeos em alta no YouTube") : "",
    videos.length ? el("div", { className: "videos" }, ...videos.map(videoCard)) : "",
    chart);
  d.showModal();
  const { region } = state;
  const days = await Promise.all(state.days.slice(0, 2).reverse().map((x) => loadDay(x).catch(() => ({ snapshots: [] }))));
  const cut = new Date(state.data.generated_at) - 24 * 36e5;
  const snaps = days.flatMap((x) => x.snapshots).filter((s) => new Date(s.t) >= cut);
  const series = ["x", "google", "tiktok"].map((net) => [net, snaps.filter((s) => s[region]?.[net]).map((s) => ({ t: s.t, r: s[region][net].findIndex((v) => norm(v) === norm(term)) + 1 }))]);
  const [net, pts] = series.sort((a, b) => b[1].filter((p) => p.r).length - a[1].filter((p) => p.r).length)[0];
  if (pts.filter((p) => p.r).length > 1) drawChart(chart, net, pts);
}

/* Posição nas últimas 24 h: 1º lugar no alto; buraco quando saiu da lista. */
function drawChart(box, net, pts) {
  const W = 560, H = 170, L = 34, T = 10, B = 24, t0 = +new Date(pts[0].t), t1 = +new Date(pts.at(-1).t);
  const x = (p) => L + ((W - L - 8) * (new Date(p.t) - t0)) / Math.max(1, t1 - t0), y = (r) => T + ((H - T - B) * (r - 1)) / 29;
  const svg = (tag, a, text) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in a) n.setAttribute(k, a[k]); if (text) n.textContent = text; return n; };
  const seen = pts.filter((p) => p.r), best = Math.min(...seen.map((p) => p.r));
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", tabindex: 0, "aria-label": `Posição em ${NET[net]} nas últimas 24 horas. Melhor: ${best}º. Última: ${pts.at(-1).r ? pts.at(-1).r + "º" : "fora da lista"}.` });
  for (const r of [1, 10, 20, 30]) s.append(svg("line", { x1: L, x2: W, y1: y(r), y2: y(r), stroke: "var(--line)" }), svg("text", { x: L - 7, y: y(r) + 4, "text-anchor": "end" }, `${r}º`));
  s.append(svg("text", { x: L, y: H - 3 }, hour(pts[0].t)), svg("text", { x: W, y: H - 3, "text-anchor": "end" }, hour(pts.at(-1).t)));
  let path = "", on = false;
  pts.forEach((p) => { path += p.r ? `${on ? "L" : "M"}${x(p)} ${y(p.r)}` : ""; on = !!p.r; });
  const cross = svg("line", { y1: T, y2: H - B, stroke: "var(--soft)", visibility: "hidden" }), dot = svg("circle", { r: 5, fill: "var(--blue)", stroke: "var(--card)", "stroke-width": 2 });
  s.append(svg("path", { d: path, fill: "none", stroke: "var(--blue)", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }), cross, dot);
  const read = el("p", { id: "read" });
  let cur = pts.length - 1;
  const show = (i, active) => {
    cur = Math.max(0, Math.min(pts.length - 1, i)); const p = pts[cur];
    cross.setAttribute("x1", x(p)); cross.setAttribute("x2", x(p)); cross.setAttribute("visibility", active ? "visible" : "hidden");
    dot.setAttribute("visibility", p.r ? "visible" : "hidden"); if (p.r) { dot.setAttribute("cx", x(p)); dot.setAttribute("cy", y(p.r)); }
    read.replaceChildren(el("b", {}, p.r ? `${p.r}º lugar` : "Fora da lista"), ` às ${hour(p.t)}`);
  };
  s.addEventListener("pointermove", (e) => { const b = s.getBoundingClientRect(), px = ((e.clientX - b.left) * W) / b.width; show(pts.reduce((m, p, i) => (Math.abs(x(p) - px) < Math.abs(x(pts[m]) - px) ? i : m), 0), true); });
  s.addEventListener("pointerleave", () => show(pts.length - 1));
  s.addEventListener("keydown", (e) => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); show(cur + k, true); } });
  show(pts.length - 1);
  box.replaceChildren(el("h3", {}, `Posição em ${NET[net]}, últimas 24 h`), s, read);
}

async function load() {
  try {
    const [data, days] = await Promise.all([json("data/latest.json"), json("data/days.json"), loadYoutube().catch(console.error), carregarHorarios()]);
    if (state.data?.generated_at !== data.generated_at) state.hist = {};
    const wasLatest = !state.day || state.day === state.days[0];
    Object.assign(state, { data, days });
    if (wasLatest) state.day = days[0];
    $("#day").replaceChildren(...days.map((d) => el("option", { value: d, selected: d === state.day }, d.split("-").reverse().join("/"))));
    render();
  } catch (e) {
    console.error(e);
    if (state.data) return;
    $("#notice").hidden = false;
    $("#notice").textContent = "Ainda não há dados. Eles aparecem depois da primeira coleta automática.";
  }
}

document.querySelectorAll("[data-region]").forEach((b) => b.addEventListener("click", () => {
  state.region = b.dataset.region; state.cat = null; state.all = false; state.open = {};
  saveUrl();
  if (state.data) render(); else showTab();
}));
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => goTab(b.dataset.tab)));
if (saved.get("parte")) irPara(saved.get("parte"));
quandoMudar(saveUrl);
showTab();
$("#q").addEventListener("input", (e) => { state.q = e.target.value.trim(); if (state.data) render(); });
$("#more").addEventListener("click", () => { state.all = !state.all; render(); });
$("#missed-more").addEventListener("click", () => { state.allMissed = !state.allMissed; renderMissed(); });
$("#day").addEventListener("change", (e) => { state.day = e.target.value; renderMissed(); });
$("#detail").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
load();
setInterval(load, 5 * 60 * 1000);
