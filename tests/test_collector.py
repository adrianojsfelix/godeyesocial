import datetime as dt
import json
import tempfile
import unittest
from pathlib import Path

from collector import collect as c
from collector.topics import category, generic, matches, same_topic

NOW = dt.datetime(2026, 1, 10, 15, tzinfo=dt.timezone.utc)


def sources(x, tiktok=lambda r: [{"term": "#Verao", "volume": 5}]):
    return {"x": lambda r: [{"term": t, "volume": None} for t in x], "tiktok": tiktok,
            "instagram": lambda r: [], "google": lambda r: [{"term": "verão", "volume": 10, "news": []}],
            "news": lambda r: [{"title": "Flamengo vence", "url": "https://e.com", "source": "E"}]}


def run(d, now, src):
    return c.collect(Path(d), now, src, context=lambda *a: None)


class Parsers(unittest.TestCase):
    def test_trends24_uses_latest_card(self):
        page = ('<ol class=trend-card__list><li><a class=trend-link href="x">A &amp; B</a><span data-count=1200></span>'
                '</li><li><a href="y">#C</a></li></ol><ol class="trend-card__list"><li><a>velho</a></li></ol>')
        self.assertEqual(c.parse_trends24(page), [{"term": "A & B", "volume": 1200}, {"term": "#C", "volume": None}])

    def test_google(self):
        xml = ('<rss xmlns:ht="https://trends.google.com/trending/rss"><channel><item><title>copa</title>'
               '<ht:approx_traffic>2000+</ht:approx_traffic><ht:news_item><ht:news_item_title>T</ht:news_item_title>'
               '<ht:news_item_url>https://e.com</ht:news_item_url></ht:news_item></item></channel></rss>')
        self.assertEqual(c.parse_google(xml)[0]["volume"], 2000)
        self.assertEqual(c.parse_google(xml)[0]["news"][0]["title"], "T")

    def test_tiktok(self):
        got = c.parse_tiktok('{"items":[{"hashtagName":"natal","publishCnt":90}]}')
        self.assertEqual(got, [{"term": "#natal", "volume": 90, "unit": "posts"}])
        self.assertEqual(c.parse_tiktok('{"items":null}'), [])

    def test_number(self):
        self.assertEqual([c.number(s) for s in ("200K+", "12,345", "1,2 mil", "")], [200000, 12345, 1200, None])


class Topics(unittest.TestCase):
    def test_matching(self):
        self.assertTrue(same_topic("#Verão", "verao"))
        self.assertTrue(same_topic("Copa do Brasil", "#CopaDoBrasil2026".replace("2026", "")))
        self.assertFalse(same_topic("Brasil", "Copa do Brasil"))
        self.assertTrue(matches("Neymar", "Neymar volta ao Santos"))
        self.assertFalse(matches("gol", "Golpe na praça"))
        self.assertFalse(matches("Em 2027", "Lula em 2027"))
        self.assertFalse(matches("2026", "Os melhores de 2026"))
        self.assertEqual(category("Flamengo x Vasco"), "Esportes")
        self.assertEqual(category("#NFLnoSportv"), "Esportes")
        self.assertEqual([generic(t) for t in ("Feliz 2027", "2026", "hoje", "Ano Novo Chinês", "Cuba")],
                         [True, True, True, False, False])


class Collect(unittest.TestCase):
    def test_history_movement_and_merge(self):
        with tempfile.TemporaryDirectory() as d:
            run(d, NOW - dt.timedelta(hours=1), sources(["Flamengo", "Outro"]))
            out = run(d, NOW, sources(["Outro", "Flamengo", "Novidade"]))["regions"]["br"]
            x = {i["term"]: i for i in out["x"]}
            self.assertEqual((x["Outro"]["move"], x["Flamengo"]["move"]), (1, -1))
            self.assertTrue(x["Novidade"]["is_new"])
            self.assertEqual(x["Outro"]["since"], (NOW - dt.timedelta(hours=1)).isoformat())
            verao = next(t for t in out["hype"] if same_topic(t["term"], "verao"))
            self.assertEqual(set(verao["nets"]), {"google", "tiktok"})
            day = json.loads((Path(d) / "history/2026-01-10.json").read_text())
            self.assertEqual(len(day["snapshots"]), 2)

    def test_failed_source_keeps_last_data_marked_stale(self):
        def boom(r):
            raise RuntimeError("fora do ar")
        with tempfile.TemporaryDirectory() as d:
            run(d, NOW - dt.timedelta(hours=1), sources(["A1"]))
            br = run(d, NOW, sources(["A1"], boom))["regions"]["br"]
            self.assertFalse(br["status"]["tiktok"]["ok"])
            self.assertEqual(len(br["tiktok"]), 1)
            late = run(d, NOW + dt.timedelta(days=3), sources(["A1"], boom))["regions"]["br"]
            self.assertEqual(late["tiktok"], [])

    def test_all_down_does_not_overwrite(self):
        def boom(r):
            raise RuntimeError("x")
        with tempfile.TemporaryDirectory() as d, self.assertRaises(SystemExit):
            run(d, NOW, {k: boom for k in c.SOURCES})


if __name__ == "__main__":
    unittest.main()
