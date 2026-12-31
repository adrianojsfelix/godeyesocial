export const $ = (s) => document.querySelector(s);
// Todo texto externo entra por textContent, nunca por innerHTML.
export const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k in n ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...kids.filter((x) => x != null && x !== ""));
  return n;
};
export async function json(path) {
  const r = await fetch(path, { cache: "no-cache" });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return r.json();
}
export const norm = (s) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
export const compact = (n) => new Intl.NumberFormat("pt-BR", { notation: "compact" }).format(n);
