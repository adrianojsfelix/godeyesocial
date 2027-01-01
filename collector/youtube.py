#!/usr/bin/env python3
"""Vídeos em alta no YouTube, lidos das páginas públicas por tema (sem chave)."""
import datetime as dt
import json
import re
import sys

try:
    from .collect import BRT, DATA, STALE_LIMIT, fetch, per_country, read, write
    from .topics import category
except ImportError:
    from collect import BRT, DATA, STALE_LIMIT, fetch, per_country, read, write
    from topics import category

COUNTRIES = {"br": ["BR"], "world": ["US", "GB", "MX", "IN"]}
MUSIC = "channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ"
WORLD_CLIPS = "PL4fGSI1pDJn5kI81J1fYWK5eZRl1zJ5kM"      # Top 100 vídeos de música no mundo
PAGES = {"Jogos": "gaming/trending", "Notícias": "feed/news_destination",
         "Esportes": "channel/UCEgdi0XIXXZ-qJOFPf4JSKw", "Ao vivo": "channel/UC4R8DWoMoI7CAwX8_LjQHig"}
LIMIT = 120                                             # vídeos por tema e região
HOURS = {"min": 1 / 60, "h": 1, "hora": 1, "dia": 24, "sem": 168, "mês": 730, "mes": 730, "ano": 8760}
VIDEO = {"videoRenderer", "gridVideoRenderer"}
SHELF = {"shelfRenderer", "richShelfRenderer"}


def walk(node, keys):
    if isinstance(node, dict):
        for k, v in node.items():
            if k in keys:
                yield v
            else:
                yield from walk(v, keys)
    elif isinstance(node, list):
        for v in node:
            yield from walk(v, keys)


def text(o):
    return (o.get("simpleText") or "".join(r.get("text", "") for r in o.get("runs", []))).strip() if o else ""


def count(s):
    """'2.560.680 visualizações', '3,2 mi', '403 mil' -> int, ou None."""
    m = re.search(r"([\d.,]+)\s*(mil|mi|bi)?\b", (s or "").replace("\xa0", " "))
    if not m:
        return None
    n, unit = m.groups()
    if unit:
        return round(float(n.replace(".", "").replace(",", ".")) * {"mil": 1e3, "mi": 1e6, "bi": 1e9}[unit])
    digits = re.sub(r"\D", "", n)
    return int(digits) if digits else None


def age_hours(s):
    m = re.search(r"há (\d+)\s*(min|hora|h|dia|sem|m[êe]s|ano)", (s or "").replace("\xa0", " "))
    return int(m.group(1)) * HOURS[m.group(2)] if m else None


def seconds(s):
    return sum(int(p) * 60 ** i for i, p in enumerate(reversed(s.split(":")))) if re.fullmatch(r"\d+(:\d\d)+", s or "") else None


def page(path, country):
    sep = "&" if "?" in path else "?"
    html = fetch(f"https://www.youtube.com/{path}{sep}gl={country}&hl=pt")
    m = re.search(r"var ytInitialData = (\{.*?\});</script>", html, re.S)
    if not m:
        raise RuntimeError("página sem dados")
    return json.loads(m.group(1))


def video(v, now):
    """videoRenderer -> dict, ou None se ainda não começou."""
    views, when = text(v.get("viewCountText")), age_hours(text(v.get("publishedTimeText")))
    overlay = next(walk(v.get("thumbnailOverlays"), {"thumbnailOverlayTimeStatusRenderer"}), {})
    live = overlay.get("style") == "LIVE" or "assistindo" in views
    if not v.get("videoId") or not text(v.get("title")) or v.get("upcomingEventData") or (not live and when is None):
        return None
    return {"id": v["videoId"], "title": text(v.get("title")),
            "channel": text(v.get("ownerText") or v.get("shortBylineText")), "live": live, "views": count(views),
            "seconds": None if live else seconds(text(v.get("lengthText")) or text(overlay.get("text"))),
            "published": None if live else (now - dt.timedelta(hours=when)).isoformat(timespec="minutes")}


def parse_page(data, category, now):
    """(vídeos, histórias). As prateleiras de Notícias são as histórias do dia."""
    out, stories = {}, []
    for shelf in walk(data, SHELF):
        name, cat, story = text(shelf.get("title")), category, None
        if category == "Ao vivo":
            if not name.startswith("Ao vivo agora"):
                continue
            cat = {"Notícias": "Notícias", "Jogos": "Jogos", "Esportes": "Esportes"}.get(name.split(": ")[-1], "Variados")
        elif category == "Notícias" and not re.match(r"Ao vivo agora|Postagens|News about|Not[ií]cias sobre", name):
            story = name
        found = [x for x in (video(v, now) for v in walk(shelf, VIDEO)) if x]
        if story:
            found = found[:6]                           # cabe mais história no limite
        for x in found:
            if x["id"] not in out:
                out[x["id"]] = {**x, "category": cat, **({"story": story} if story else {})}
        if story and found:
            stories.append(story)
    return sorted(out.values(), key=lambda v: category == "Notícias" and "story" not in v), stories


def lockups(node, kind):
    for v in walk(node, {"lockupViewModel"}):
        if v.get("contentType", "").endswith(kind):
            meta = v["metadata"]["lockupMetadataViewModel"]
            parts = [p["text"]["content"] for ps in walk(meta, {"metadataParts"}) for p in ps if p.get("text")]
            yield v, meta["title"]["content"], parts


def parse_clips(data, now):
    out = []
    for v, title, parts in lockups(data, "_VIDEO"):
        when = age_hours(parts[-1]) if parts else None
        if when is None:
            continue
        badge = next((b.get("text") for b in walk(v.get("contentImage"), {"thumbnailBadgeViewModel"})), "")
        out.append({"id": v["contentId"], "title": title, "channel": parts[0], "live": False,
                    "views": count(parts[-2]) if len(parts) > 2 else None, "seconds": seconds(badge),
                    "published": (now - dt.timedelta(hours=when)).isoformat(timespec="minutes"), "category": "Música"})
    return out


def get_music(region, now):
    playlist = WORLD_CLIPS
    if region == "br":
        lists = {title: v["contentId"] for v, title, _ in lockups(page(MUSIC, "BR"), "_PLAYLIST")}
        playlist = next((i for want in ("vídeos em alta", "Top 100 vídeos de música — Brasil")
                         for t, i in lists.items() if want in t), None)
        if not playlist:
            raise RuntimeError("ranking de clipes não encontrado")
    return parse_clips(page(f"playlist?list={playlist}", "BR"), now)[:50]


def interleave(groups):
    """Um de cada país por vez, para nenhum dominar."""
    groups = [list(g) for g in groups if g]
    for i in range(max(map(len, groups), default=0)):
        yield from (g[i] for g in groups if i < len(g))


def get_region(region, now):
    """{tema: (vídeos, histórias) ou exceção}"""
    out = {}
    for cat, path in PAGES.items():
        try:
            got = per_country(lambda c: parse_page(page(path, c), cat, now), COUNTRIES[region])
            videos = list(interleave([v for v, _ in got.values()]))
            if not videos:
                raise RuntimeError("nenhum vídeo")
            out[cat] = videos, list(interleave([s for _, s in got.values()]))
        except Exception as e:
            out[cat] = e
    try:
        out["Música"] = get_music(region, now), []
        if not out["Música"][0]:
            raise RuntimeError("nenhum clipe")
    except Exception as e:
        out["Música"] = e
    return out


def publish_hours(videos, old, now):
    """Dia e hora (Brasília) em que saíram os vídeos que chegaram ao Em alta. Cada vídeo conta uma vez.

    Só entram os de menos de 24 h: depois disso o YouTube arredonda a data para dias.
    """
    limit = (now - dt.timedelta(days=3)).isoformat()
    seen = {i: t for i, t in old.get("seen", {}).items() if t > limit}
    grid = old.get("grid", {})
    for v in videos:
        if v["live"] or v["id"] in seen or not v["published"]:
            continue
        at = dt.datetime.fromisoformat(v["published"])
        if now - at < dt.timedelta(hours=24):
            seen[v["id"]] = now.isoformat()
            at = at.astimezone(BRT)
            grid.setdefault(v["category"], [0] * 168)[at.isoweekday() % 7 * 24 + at.hour] += 1   # domingo = 0
    return {"since": old.get("since", now.isoformat()), "grid": grid, "seen": seen}


def collect(data=DATA, now=None, get=get_region):
    now = now or dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    old, out, fresh = read(data / "youtube.json", {}), {"generated_at": now.isoformat(), "regions": {}}, 0
    for region in COUNTRIES:
        before = old.get("regions", {}).get(region, {"videos": [], "stories": [], "status": {}})
        videos, stories, status = {}, [], {}
        for page_name, got in get(region, now).items():
            if isinstance(got, Exception):
                print(f"[falhou] {region}/youtube/{page_name}: {got}", file=sys.stderr)
                at = before["status"].get(page_name, {}).get("at")
                keep = at and now - dt.datetime.fromisoformat(at) < STALE_LIMIT
                items = [v for v in before["videos"] if v["page"] == page_name] if keep else []
                names, status[page_name] = before["stories"] if keep and page_name == "Notícias" else [], {"ok": False, "at": at if keep else None}
            else:
                fresh += 1
                (items, names), status[page_name] = got, {"ok": True, "at": now.isoformat()}
            unique = list({v["id"]: v for v in reversed(items)}.values())[::-1]
            for i, v in enumerate([v for v in unique if v["id"] not in videos][:LIMIT]):
                videos[v["id"]] = {**v, "page": page_name, "rank": i + 1}
            stories += names
            print(f"{region}/youtube/{page_name}: {len(items)}")
        kept = {v.get("story") for v in videos.values()}
        stories = [s for s in dict.fromkeys(stories) if s in kept][:20]
        themes = {s: category(s, [v["title"] for v in videos.values() if v.get("story") == s]) for s in stories}
        out["regions"][region] = {"videos": sorted(videos.values(), key=lambda v: v["rank"]),
                                  "stories": stories, "themes": themes, "status": status}
    if fresh:
        write(data / "horarios.json", publish_hours(out["regions"]["br"]["videos"], read(data / "horarios.json", {}), now))
        write(data / "youtube.json", out)
    else:
        print("YouTube fora do ar; mantendo os dados anteriores.", file=sys.stderr)
    return out


if __name__ == "__main__":
    collect()
