import { $, el, json, norm, compact } from "./util.js";
import { loadYoutube, relatedVideos, showYoutube, videoCard } from "./youtube.js";

const NET = { x: "X", tiktok: "TikTok", instagram: "Instagram", google: "Buscas no Google", news: "Notícias" };
const COUNTRY = new Intl.DisplayNames("pt-BR", { type: "region" });
const TZ = "America/Sao_Paulo";
const hour = (t) => new Date(t).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const link = (u) => (/^https?:\/\//i.test(u || "") ? u : "#");

const state = { data: null, days: [], hist: {}, region: "br", tab: "geral", cat: null, q: "", all: false, day: null };
const saved = new URLSearchParams(location.hash.slice(1));
if (saved.get("regiao") === "mundo") state.region = "world";
if (saved.get("aba") === "youtube") state.tab = "youtube";

const loadDay = async (d) => (state.hist[d] ??= await json(`data/history/${d}.json`));

function since(t) {
  const h = Math.round((new Date(state.data.generated_at) - new Date(t)) / 36e5);
  return h < 1 ? "" : `há ${h} h em alta`;
}
const netsText = (t) => Object.entries(t.nets).map(([k, r]) => (r ? `${NET[k]} ${r}º` : NET[k])).join(", ");
const topicOf = (term) => state.data.regions[state.region].hype.find((t) => norm(t.term) === norm(term));
const visible = (term, cat) => (!state.q || norm(term).includes(norm(state.q))) && (!state.cat || cat === state.cat);

function showTab() {
  const yt = state.tab === "youtube";
  document.querySelectorAll("[data-tab]").forEach((b) => b.dataset.tab === state.tab ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  $("#geral").hidden = yt;
  $("#youtube").hidden = !yt;
  $("#q").hidden = yt;
  document.querySelectorAll("[data-region]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.region === state.region)));
  if (yt) showYoutube(state.region);
}
function saveUrl() {
  const p = [state.tab === "youtube" && "aba=youtube", state.region === "world" && "regiao=mundo"].filter(Boolean).join("&");
  history.replaceState(null, "", p ? `#${p}` : location.pathname);
}

function render() {
  showTab();
  const r = state.data.regions[state.region];
  const age = (Date.now() - new Date(state.data.generated_at)) / 36e5;
  $("#updated").textContent = `Atualizado ${age < 1 ? `há ${Math.max(1, Math.round(age * 60))} min` : `há ${Math.round(age)} h`}`;
  $("#notice").hidden = age < 8;
  $("#notice").textContent = "A coleta automática está atrasada. Os dados abaixo são da última que funcionou.";

  const list = r.hype.filter((t) => visible(t.term, t.category));
  renderLead(list[0]);
  const max = Math.max(1, ...r.hype.map((t) => t.score));
  $("#hype").replaceChildren(...list.slice(1, state.all ? 60 : 9).map((t, i) => {
    const bar = el("i"); bar.style.width = `${(100 * t.score) / max}%`;
    return el("li", {}, el("button", { className: "row", onclick: () => detail(t.term) },
      el("span", { className: "pos" }, String(i + 2)),
      el("span", { className: "name" }, t.term, t.is_new ? el("span", { className: "new" }, "  novo") : ""),
      el("span", { className: "val" }, `${t.score} pts`),
      el("span", { className: "meter" }, bar),
      el("small", {}, [netsText(t), since(t.since)].filter(Boolean).join(", "))));
  }));
  $("#more").hidden = list.length <= 9;
  $("#more").textContent = state.all ? "Ver menos" : "Ver mais";
  renderCats(r);
  renderNets(r);
  renderMissed();
}

function renderLead(t) {
  if (!t) return $("#lead").replaceChildren(el("p", {}, state.q || state.cat ? "Nenhum assunto em alta com esse filtro." : "Ainda não há assuntos coletados para esta região."));
  $("#lead").replaceChildren(
    el("div", { className: "meta" }, [t.category === "Outros" ? "" : t.category, since(t.since) || "acabou de entrar"].filter(Boolean).join(", ").replace(/^a/, "A")),
    el("button", { className: "term", onclick: () => detail(t.term) }, t.term),
    el("div", { className: "nets" }, netsText(t)),
    t.news.length ? el("ul", {}, ...t.news.slice(0, 3).map((n) => el("li", {}, el("a", { href: link(n.url), target: "_blank", rel: "noopener" }, n.title), " ", el("small", {}, n.source)))) : "");
}

function renderCats(r) {
  const count = {};
  r.hype.forEach((t) => (count[t.category] = (count[t.category] || 0) + 1));
  const other = count.Outros || 0;
  const rows = Object.entries(count).filter(([c]) => c !== "Outros").sort((a, b) => b[1] - a[1]);
  $("#other").textContent = other ? `${other} assuntos sem tema identificado.` : "";
  const max = Math.max(1, ...rows.map((x) => x[1]));
  $("#cats").replaceChildren(...rows.map(([c, n]) => {
    const bar = el("i"); bar.style.width = `${(100 * n) / max}%`;
    return el("button", { className: "cat", "aria-pressed": String(state.cat === c), onclick: () => { state.cat = state.cat === c ? null : c; render(); } },
      el("span", {}, c), el("span", {}, bar), el("b", {}, String(n)));
  }));
}

function renderNets(r) {
  const about = { x: "Mais comentados agora", tiktok: state.region === "br" ? "As 3 hashtags mais fortes em 7 dias" : "Hashtags mais fortes em 10 países, 7 dias", instagram: "O que viralizou, segundo a imprensa", google: state.region === "br" ? "Buscas que dispararam" : "Buscas que dispararam em 10 países", news: "Manchetes do momento" };
  $("#nets").replaceChildren(...Object.keys(NET).map((k) => {
    const st = r.status[k], story = k === "instagram" || k === "news";
    const items = r[k].filter((i) => story ? !state.cat && (!state.q || norm(i.title).includes(norm(state.q))) : visible(i.term, topicOf(i.term)?.category ?? "Outros"));
    const note = st.ok ? about[k] : st.at ? `${about[k]}. Fonte fora do ar, dados de ${new Date(st.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: TZ })}` : "Fonte fora do ar";
    const body = !items.length
      ? el("p", { className: "empty" }, !r[k].length ? "Sem dados nesta coleta. Tentamos de novo na próxima." : "Nada com esse filtro.")
      : el("ol", { className: "rows" }, ...items.map((i) => el("li", {}, story ? storyRow(i) : trendRow(i))));
    const extra = k === "tiktok" && !state.cat ? (r.tiktok_news || []).filter((i) => !state.q || norm(i.title).includes(norm(state.q))) : [];
    return el("div", { className: "net" }, el("h3", {}, NET[k]), el("small", {}, extra.length && !items.length ? "O que viralizou, segundo a imprensa" : note),
      extra.length && !items.length ? "" : body,
      extra.length && items.length ? el("h4", {}, "Na imprensa") : "",
      extra.length ? el("ol", { className: "rows" }, ...extra.map((i) => el("li", {}, storyRow(i)))) : "");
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
  $("#missed").replaceChildren(...(rows.length ? rows.map((e) => el("tr", {},
    el("td", {}, e.term), el("td", {}, NET[e.net]), el("td", { className: "n" }, `${e.best}º`),
    el("td", { className: "n" }, String(e.n)),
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
    const [data, days] = await Promise.all([json("data/latest.json"), json("data/days.json"), loadYoutube().catch(console.error)]);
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
  state.region = b.dataset.region; state.cat = null; state.all = false;
  saveUrl();
  if (state.data) render(); else showTab();
}));
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { state.tab = b.dataset.tab; saveUrl(); showTab(); scrollTo(0, 0); }));
showTab();
$("#q").addEventListener("input", (e) => { state.q = e.target.value.trim(); if (state.data) render(); });
$("#more").addEventListener("click", () => { state.all = !state.all; render(); });
$("#day").addEventListener("change", (e) => { state.day = e.target.value; renderMissed(); });
$("#detail").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });
load();
setInterval(load, 5 * 60 * 1000);
