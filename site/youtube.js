import { $, el, json, norm, compact } from "./util.js";

const CATS = ["Notícias", "Esportes", "Jogos", "Música", "Variados"];
const FILTERS = {
  type: ["Tipo", { "": "Vídeos e ao vivo", video: "Só vídeos", live: "Só ao vivo" }],
  when: ["Publicado", { "": "Qualquer data", 24: "Últimas 24 h", 168: "Últimos 7 dias", 730: "Último mês" }],
  size: ["Duração", { "": "Qualquer duração", s: "Até 4 min", m: "De 4 a 20 min", l: "Mais de 20 min" }],
  sort: ["Ordenar por", { "": "Em alta", views: "Mais vistos", speed: "Subindo mais rápido", recent: "Mais recentes" }],
};
const PAGE = 24;
const empty = () => ({ q: "", cat: "", story: "", type: "", when: "", size: "", sort: "" });
let f = empty(), data = null, region = "br", shown = PAGE, allStories = false;

export const loadYoutube = async () => (data = await json("data/youtube.json"));
export const relatedVideos = (term, reg, max = 4) => {
  const words = term.replace(/([\p{Ll}])(\p{Lu})/gu, "$1 $2").split(/[^\p{L}\p{N}]+/u).map(norm).filter((w) => w.length > 2);
  if (!words.length || !data) return [];
  return data.regions[reg].videos.filter((v) => { const t = v.title.split(/[^\p{L}\p{N}]+/u).map(norm); return words.every((w) => t.includes(w)); }).slice(0, max);
};

const hours = (v) => (new Date(data.generated_at) - new Date(v.published)) / 36e5;
export const stories = (reg) => (data?.regions[reg].stories || []).map((nome) => ({ nome, tema: data.regions[reg].themes?.[nome] }));
export const storyVideos = (nome, reg) => data.regions[reg].videos.filter((v) => v.story === nome);
const speed = (v) => (v.live || v.views == null ? -1 : v.views / Math.max(1, hours(v)));
export const speedOf = speed;
function ago(v) {
  const h = (Date.now() - new Date(v.published)) / 36e5;
  const [n, one, many] = h < 24 ? [h, "hora", "horas"] : h < 24 * 14 ? [h / 24, "dia", "dias"] : h < 24 * 60 ? [h / 168, "semana", "semanas"] : h < 8760 ? [h / 730, "mês", "meses"] : [h / 8760, "ano", "anos"];
  const r = Math.max(1, Math.round(n));
  return `há ${r} ${r === 1 ? one : many}`;
}
const clock = (s) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].filter((x, i) => i || x).map((x, i) => (i ? String(x).padStart(2, "0") : x)).join(":");

const SORT = { "": (a, b) => a.rank - b.rank, views: (a, b) => (b.views ?? 0) - (a.views ?? 0), speed: (a, b) => speed(b) - speed(a), recent: (a, b) => (b.live - a.live) || new Date(b.published) - new Date(a.published) };
const passes = (v, skip) =>
  (!f.q || norm(f.q.split(/\s+/)[0]) === "" || f.q.split(/\s+/).every((w) => norm(`${v.title} ${v.channel} ${v.story || ""}`).includes(norm(w)))) &&
  (skip === "cat" || !f.cat || v.category === f.cat) &&
  (!f.story || v.story === f.story) &&
  (!f.type || v.live === (f.type === "live")) &&
  (!f.when || v.live || hours(v) <= +f.when) &&
  (!f.size || (v.seconds != null && (f.size === "s" ? v.seconds <= 240 : f.size === "m" ? v.seconds > 240 && v.seconds <= 1200 : v.seconds > 1200)));

export const videoCard = (v) => el("a", { className: "video", href: `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`, target: "_blank", rel: "noopener" },
  el("span", { className: "thumb" }, el("img", { src: `https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/mqdefault.jpg`, alt: "", loading: "lazy", onerror: (e) => e.target.remove(), width: 320, height: 180 }),
    v.live ? el("b", { className: "tag live" }, "Ao vivo") : v.seconds ? el("b", { className: "tag" }, clock(v.seconds)) : ""),
  el("strong", {}, v.title), el("small", {}, v.channel),
  el("small", {}, [v.views == null ? "" : `${compact(v.views)} ${v.live ? "assistindo" : "visualizações"}`, v.live ? "" : ago(v)].filter(Boolean).join(", ")));

function set(change) { Object.assign(f, change); shown = PAGE; draw(); }

function draw() {
  const r = data.regions[region];
  const inCat = r.videos.filter((v) => passes(v, "cat"));
  const list = inCat.filter((v) => !f.cat || v.category === f.cat).sort(SORT[f.sort]);
  document.querySelectorAll("#yt-cats button").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.cat === f.cat));
    b.lastChild.textContent = String(b.dataset.cat ? inCat.filter((v) => v.category === b.dataset.cat).length : inCat.length);
  });
  document.querySelectorAll("#yt-filters select").forEach((s) => (s.value = f[s.name]));
  if (norm($("#yt-q").value) !== norm(f.q)) $("#yt-q").value = f.q;
  const active = Object.values(f).some(Boolean);
  $("#yt-clear").hidden = !active;
  $("#yt-count").textContent = `${list.length} ${list.length === 1 ? "vídeo" : "vídeos"}`;
  $("#yt-out").hidden = !f.q;
  $("#yt-out").href = `https://www.youtube.com/results?search_query=${encodeURIComponent(f.q)}`;
  $("#yt-out").textContent = `Buscar “${f.q}” no YouTube inteiro`;
  $("#yt-stories-box").hidden = !r.stories.length || (f.cat && f.cat !== "Notícias");
  $("#yt-stories").replaceChildren(...r.stories.slice(0, allStories ? 20 : 6).map((s) => el("button", { className: "chip", "aria-pressed": String(f.story === s), onclick: () => set({ story: f.story === s ? "" : s }) }, s)));
  if (r.stories.length > 6) $("#yt-stories").append(el("button", { className: "link", onclick: () => { allStories = !allStories; draw(); } }, allStories ? "Ver menos" : `Mais ${r.stories.length - 6} histórias`));
  $("#yt-list").replaceChildren(...list.slice(0, shown).map(videoCard));
  $("#yt-empty").hidden = !!list.length;
  $("#yt-empty").textContent = r.videos.length ? "Nenhum vídeo com esses filtros." : "Sem vídeos nesta coleta. Tentamos de novo na próxima.";
  $("#yt-more").hidden = list.length <= shown;
  const down = Object.entries(r.status).filter(([, s]) => !s.ok).map(([k]) => k);
  $("#yt-down").hidden = !down.length;
  $("#yt-down").textContent = `Sem atualização nesta coleta: ${down.join(", ")}.`;
}

export function showYoutube(reg) {
  if (reg !== region) { region = reg; f.story = ""; shown = PAGE; }
  if (data) return draw();
  $("#yt-empty").hidden = false;
  $("#yt-empty").textContent = "Ainda não há dados do YouTube. Eles aparecem depois da próxima coleta.";
}

$("#yt-cats").append(...["", ...CATS].map((c) => { const b = el("button", { className: "chip", onclick: () => set({ cat: c, story: "" }) }, c || "Tudo", " ", el("span", {})); b.dataset.cat = c; return b; }));
$("#yt-filters").append(...Object.entries(FILTERS).map(([k, [label, opts]]) => el("label", {}, label, el("select", { name: k, onchange: (e) => data && set({ [k]: e.target.value }) },
  ...Object.entries(opts).sort((a, b) => (a[0] !== "") - (b[0] !== "")).map(([v, t]) => el("option", { value: v }, t))))));
$("#yt-q").addEventListener("input", (e) => data && set({ q: e.target.value.trim() }));
$("#yt-clear").addEventListener("click", () => { f = empty(); set({}); });
$("#yt-more").addEventListener("click", () => { shown += PAGE; draw(); });
