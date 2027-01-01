import datetime as dt
import json
import tempfile
import unittest
from pathlib import Path

from collector import youtube as y

NOW = dt.datetime(2026, 1, 10, 15, tzinfo=dt.timezone.utc)


def vid(i, **kw):
    return {"videoRenderer": {"videoId": i, "title": {"runs": [{"text": "T" + i}]}, "ownerText": {"simpleText": "Canal"},
            "viewCountText": {"simpleText": "1.364 visualizações"}, "publishedTimeText": {"simpleText": "há 2 h"},
            "lengthText": {"simpleText": "2:21"}, **kw}}


def shelf(name, *videos):
    return {"shelfRenderer": {"title": {"simpleText": name}, "content": list(videos)}}


class Youtube(unittest.TestCase):
    def test_numbers(self):
        self.assertEqual([y.count(s) for s in ("2.560.680 visualizações", "3,2\xa0mi", "403\xa0mil", "")],
                         [2560680, 3200000, 403000, None])
        self.assertEqual([y.age_hours(s) for s in ("há 5 h", "Transmitido há 3 dias", "há 2 sem.", "há 1 mês", "x")],
                         [5, 72, 336, 730, None])
        self.assertEqual([y.seconds(s) for s in ("1:02:03", "2:21", "AO VIVO")], [3723, 141, None])

    def test_page(self):
        data = [shelf("História A", vid("1"), vid("2", upcomingEventData={"startTime": "1"})),
                shelf("Ao vivo agora: Notícias", vid("3", viewCountText={"runs": [{"text": "50"}, {"text": " assistindo"}]},
                                                    publishedTimeText=None, lengthText=None))]
        videos, stories = y.parse_page(data, "Notícias", NOW)
        self.assertEqual([v["id"] for v in videos], ["1", "3"])
        self.assertEqual((videos[0]["story"], videos[0]["seconds"], videos[0]["views"]), ("História A", 141, 1364))
        self.assertTrue(videos[1]["live"])
        self.assertEqual(stories, ["História A"])
        self.assertEqual(y.parse_page(data, "Ao vivo", NOW)[0][0]["category"], "Notícias")

    def test_failure_keeps_previous(self):
        good = {"Jogos": (y.parse_page([shelf("x", vid("1"))], "Jogos", NOW)[0], [])}
        with tempfile.TemporaryDirectory() as d:
            y.collect(Path(d), NOW, lambda r, n: good)
            y.collect(Path(d), NOW + dt.timedelta(hours=1), lambda r, n: {"Jogos": RuntimeError("x"), "Música": ([], [])})
            br = json.loads((Path(d) / "youtube.json").read_text())["regions"]["br"]
            self.assertEqual((len(br["videos"]), br["status"]["Jogos"]["ok"]), (1, False))
            grid = json.loads((Path(d) / "horarios.json").read_text())["grid"]["Jogos"]
            self.assertEqual((sum(grid), grid[6 * 24 + 10]), (1, 1))        # sábado, 15h UTC menos 2 h = 10h em Brasília


if __name__ == "__main__":
    unittest.main()
