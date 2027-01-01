#!/usr/bin/env python3
"""Coleta o que está em alta e grava os JSONs que o site lê. Só biblioteca padrão."""
import concurrent.futures as cf
import datetime as dt
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

try:
    from .topics import category, generic, matches, norm, same_topic
except ImportError:
    from topics import category, generic, matches, norm, same_topic

DATA = Path(__file__).resolve().parent.parent / "site" / "data"
BRT = dt.timezone(dt.timedelta(hours=-3))
UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/140.0 Safari/537.36")
WORLD = ["US", "GB", "PT", "ES", "MX", "AR", "FR", "DE", "IN", "JP"]
HT = "{https://trends.google.com/trending/rss}"
STALE_LIMIT = dt.timedelta(hours=48)   # depois disso o dado antigo some
GAP = dt.timedelta(hours=8)            # falha tolerada sem zerar o "há Xh em alta"
RANKED = ("x", "tiktok", "google")     # fontes que têm posição


def fetch(url, tries=2, headers=None, body=None):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=body, headers={
                "User-Agent": UA, "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8", **(headers or {})})
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(2)


def number(text):
    """'200K+' / '1,2 mil' / '12,345' -> int, ou None."""
    m = re.search(r"([\d.,]+)\s*(k|m|mil|mi)?\b", (text or "").lower())
    if not m:
        return None
    raw, unit = m.groups()
    mult = {"k": 1e3, "mil": 1e3, "m": 1e6, "mi": 1e6}.get(unit)
    try:
        return int(float(raw.replace(",", ".")) * mult) if mult else int(re.sub(r"\D", "", raw))
    except ValueError:
        return None


def strip_tags(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s)).strip()


# ---------- X ----------
def parse_trends24(page):
    """O primeiro cartão da página é a hora mais recente."""
    m = re.search(r"<ol[^>]*trend-card__list[^>]*>(.*?)</ol>", page, re.S)
    out = []
    for li in re.split(r"<li\b", m.group(1))[1:] if m else []:
        a = re.search(r"<a\b[^>]*>(.*?)</a>", li, re.S)
        if a and strip_tags(a.group(1)):
            c = re.search(r"data-count=[\"']?(\d+)", li)
            out.append({"term": strip_tags(a.group(1)), "volume": int(c.group(1)) if c else None})
    return out


def parse_getdaytrends(page):
    out, seen = [], set()
    for href, label in re.findall(r"<a\b[^>]*href=[\"']?([^\"' >]*/trend/[^\"' >]*)[^>]*>(.*?)</a>", page, re.S):
        term = strip_tags(label)
        if term and norm(term) not in seen:
            seen.add(norm(term))
            out.append({"term": term, "volume": None})
    return out


def get_x(region):
    slug = "brazil/" if region == "br" else ""
    errors = []
    for url, parse in ((f"https://trends24.in/{slug}", parse_trends24),
                       (f"https://getdaytrends.com/{slug}", parse_getdaytrends)):
        try:
            items = parse(fetch(url))
            if len(items) >= 5:
                return items[:50]
            errors.append("página sem lista")
        except Exception as e:
            errors.append(str(e))
    raise RuntimeError("; ".join(errors))


# ---------- Google Trends ----------
def parse_google(xml):
    out = []
    for it in ET.fromstring(xml).iter("item"):
        news = [{"title": html.unescape(n.findtext(HT + "news_item_title") or ""),
                 "url": n.findtext(HT + "news_item_url") or "",
                 "source": html.unescape(n.findtext(HT + "news_item_source") or "")}
                for n in it.findall(HT + "news_item")]
        out.append({"term": (it.findtext("title") or "").strip(),
                    "volume": number(it.findtext(HT + "approx_traffic")),
                    "news": [n for n in news if n["title"]][:3]})
    return [i for i in out if i["term"]]


def per_country(fn, countries):
    """Roda fn em cada país; só falha se todos falharem."""
    got, err = {}, None
    with cf.ThreadPoolExecutor(4) as ex:
        jobs = {c: ex.submit(fn, c) for c in countries}
        for c, j in jobs.items():
            try:
                got[c] = j.result()
            except Exception as e:
                err = e
    if not any(got.values()):
        raise err or RuntimeError("nenhum item")
    return got


def merge_countries(got, key):
    """Mais países primeiro, depois maior volume."""
    merged = {}
    for c, items in got.items():
        for i in items:
            m = merged.setdefault(norm(i["term"]), {**i, key: 0, "countries": []})
            if c not in m["countries"]:
                m["countries"].append(c)
                m[key] += i.get(key) or 0
    return sorted(merged.values(), key=lambda i: (-len(i["countries"]), -i[key]))


def get_google(region):
    def one(c):
        return parse_google(fetch(f"https://trends.google.com/trending/rss?geo={c}"))
    if region == "br":
        items = sorted(one("BR"), key=lambda i: -(i["volume"] or 0))
        if not items:
            raise RuntimeError("feed vazio")
        return items[:30]
    return merge_countries(per_country(one, WORLD), "volume")[:40]


# ---------- TikTok ----------
def parse_tiktok(text):
    return [{"term": "#" + i["hashtagName"], "volume": i.get("publishCnt"), "unit": "posts"}
            for i in json.loads(text).get("items") or [] if i.get("hashtagName")]


def get_tiktok(region):
    """Mesma consulta que a página pública do Creative Center faz, sem login."""
    def one(c):
        body = json.dumps({"timeRange": 7, "countryCode": c, "page": 1, "limit": 20}).encode()
        items = parse_tiktok(fetch("https://ads.tiktok.com/CreativeOne/KnowledgeAPI/GetHashtagList",
                                   headers={"Content-Type": "application/json"}, body=body))
        if not items:
            raise RuntimeError("lista vazia")
        return items
    if region == "br":
        return one("BR")
    return merge_countries(per_country(one, WORLD), "volume")[:30]


# ---------- Google Notícias ----------
def parse_news(xml):
    out = []
    for it in ET.fromstring(xml).iter("item"):
        title, source = (it.findtext("title") or "").strip(), (it.findtext("source") or "").strip()
        if source and title.endswith(" - " + source):
            title = title[:-len(source) - 3]
        if title:
            out.append({"title": title, "url": it.findtext("link") or "", "source": source,
                        "published": it.findtext("pubDate") or ""})
    return out


def news_url(region, query=None, section=None):
    loc = "hl=pt-BR&gl=BR&ceid=BR:pt-419" if region == "br" else "hl=en-US&gl=US&ceid=US:en"
    if query:
        return f"https://news.google.com/rss/search?q={urllib.parse.quote(query)}&{loc}"
    if section:
        return f"https://news.google.com/rss/headlines/section/topic/{section}?hl=pt-BR&gl=BR&ceid=BR:pt-419"
    return f"https://news.google.com/rss?{loc}"


def get_news(region):
    items = parse_news(fetch(news_url(region, section=None if region == "br" else "WORLD")))
    if not items:
        raise RuntimeError("feed vazio")
    return items[:30]


def press(network):
    """O que a imprensa noticia que viralizou na rede (Instagram não publica ranking de trends)."""
    def get(region):
        q = (f"{network} (viral OR viralizou OR viraliza OR trend) when:2d" if region == "br"
             else f'{network} (viral OR "goes viral" OR trend) when:2d')
        items = [n for n in parse_news(fetch(news_url(region, query=q)))
                 if re.search(rf"{network}|\breels?\b|\bvira(l|is|liz\w+)\b", n["title"], re.I)
                 and not re.search(r"\b(best|top \d+|tools?|how to|como (baixar|ganhar))\b|^tiktok ·", n["title"], re.I)]
        if not items:
            raise RuntimeError("nenhuma notícia")
        return items[:20]
    return get


SOURCES = {"x": get_x, "tiktok": get_tiktok, "tiktok_news": press("tiktok"),
           "instagram": press("instagram"), "google": get_google, "news": get_news}


# ---------- histórico ----------
def read(path, default):
    try:
        return json.loads(path.read_text("utf-8"))
    except (OSError, ValueError):
        return default


def write(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), "utf-8")
    tmp.replace(path)


def recent_snapshots(data, now):
    snaps = []
    for d in (1, 0):
        day = (now.astimezone(BRT) - dt.timedelta(days=d)).strftime("%Y-%m-%d")
        snaps += read(data / "history" / f"{day}.json", {}).get("snapshots", [])
    return snaps


def annotate(items, region, source, snaps, now):
    """Posição, variação desde a última coleta e desde quando está em alta."""
    series = [(dt.datetime.fromisoformat(s["t"]), {norm(t): i + 1 for i, t in enumerate(s[region][source])})
              for s in snaps if s.get(region, {}).get(source)]
    for i, item in enumerate(items):
        key, item["rank"] = norm(item["term"]), i + 1
        prev = series[-1][1].get(key) if series else None
        item["is_new"] = bool(series) and prev is None
        item["move"] = prev - item["rank"] if prev else 0
        since = now
        for t, ranks in reversed(series):
            if since - t > GAP:
                break
            if key in ranks:
                since = t
        item["since"] = since.isoformat()


# ---------- ranking geral ----------
def build_hype(region):
    """Pontos = melhor posição (0-100) + 40 por rede extra + 10 por manchete do dia (até 30).

    Buscas valem 80% e hashtags do TikTok (acumulado de 7 dias) 70%; no ranking mundial,
    busca que só disparou em um país vale metade. Cumprimento ou palavra solta vale um quinto.
    """
    size, weight = {"x": 50, "google": 30, "tiktok": 30}, {"x": 1, "google": .8, "tiktok": .7}
    topics = []
    for src in RANKED:
        for i in region[src]:
            pts = max(0, 100 * (1 - (i["rank"] - 1) / size[src])) * weight[src]
            if len(i.get("countries", "..")) == 1:
                pts /= 2
            t = next((t for t in topics if same_topic(t["term"], i["term"])), None)
            if not t:
                t = {"term": i["term"], "best": 0, "nets": {}, "news": [], "press": 0,
                     "since": i["since"], "is_new": True}
                topics.append(t)
            t["best"] = max(t["best"], pts)
            t["nets"].setdefault(src, i["rank"])
            t["news"] += i.get("news", [])
            t["since"] = min(t["since"], i["since"])
            t["is_new"] = t["is_new"] and i["is_new"]
    for t in topics:
        for net in ("news", "instagram", "tiktok_news"):
            for n in region.get(net, []):
                if not matches(t["term"], n["title"]):
                    continue
                t["press"] += 1
                t["news"].append({k: n[k] for k in ("title", "url", "source")})
                if net != "news":
                    t["nets"].setdefault(net.removesuffix("_news"), None)
        seen = set()
        t["news"] = [n for n in t["news"] if not (n["title"] in seen or seen.add(n["title"]))][:5]
        t["score"] = round(t.pop("best") + 40 * (len(t["nets"]) - 1) + 10 * min(3, t.pop("press")))
        if generic(t["term"]):
            t["score"], t["generic"] = round(t["score"] / 5), True
    return sorted(topics, key=lambda t: -t["score"])


def add_context(topics, region):
    """Procura manchetes para quem está no topo sem explicação."""
    def one(t):
        try:
            q = t["term"].lstrip("#")
            found = parse_news(fetch(news_url(region, query=f'"{q}" when:2d'), tries=1))
            t["news"] = [{k: n[k] for k in ("title", "url", "source")}
                         for n in found if matches(t["term"], n["title"])][:3]
        except Exception:
            pass
    with cf.ThreadPoolExecutor(4) as ex:
        list(ex.map(one, [t for t in topics[:25] if not t["news"]]))


def collect(data=DATA, now=None, sources=SOURCES, context=add_context):
    now = now or dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    old, snaps = read(data / "latest.json", {}), recent_snapshots(data, now)
    out = {"generated_at": now.isoformat(), "regions": {}}
    snap, fresh = {"t": now.isoformat()}, 0
    for region in ("br", "world"):
        r, snap[region] = {"status": {}}, {}
        for name, fn in sources.items():
            before = old.get("regions", {}).get(region, {})
            try:
                r[name] = fn(region)
                r["status"][name] = {"ok": True, "at": now.isoformat()}
                fresh += 1
                if name in RANKED:
                    annotate(r[name], region, name, snaps, now)
                    snap[region][name] = [i["term"] for i in r[name][:30]]
            except Exception as e:
                print(f"[falhou] {region}/{name}: {e}", file=sys.stderr)
                at = before.get("status", {}).get(name, {}).get("at")
                keep = at and now - dt.datetime.fromisoformat(at) < STALE_LIMIT
                r[name] = before.get(name, []) if keep else []
                r["status"][name] = {"ok": False, "at": at if keep else None}
            print(f"{region}/{name}: {len(r[name])}")
        r["hype"] = build_hype(r)
        context(r["hype"], region)
        for t in r["hype"]:
            t["category"] = category(t["term"], [n["title"] for n in t["news"]])
        r["hype"] = r["hype"][:80]
        out["regions"][region] = r
    if not fresh:
        raise SystemExit("Nenhuma fonte respondeu; mantendo os dados anteriores.")
    day = now.astimezone(BRT).strftime("%Y-%m-%d")
    path = data / "history" / f"{day}.json"
    hist = read(path, {"day": day, "snapshots": []})
    hist["snapshots"].append(snap)
    write(path, hist)
    write(data / "latest.json", out)
    write(data / "days.json", sorted((p.stem for p in (data / "history").glob("*.json")), reverse=True))
    return out


if __name__ == "__main__":
    collect()
