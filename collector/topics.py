"""Comparação de termos e classificação por assunto."""
import re
import unicodedata

CATEGORIES = {
    "Esportes": "futebol flamengo palmeiras corinthians santos vasco botafogo fluminense gremio internacional cruzeiro "
                "atletico brasileirao libertadores champions copa gol gols partida escalacao tecnico atacante "
                "goleiro neymar nba nfl ufc f1 tenis volei olimpiadas premier league football soccer "
                "knicks lakers celtics bulls heat packers bears cowboys eagles chiefs messi vinicius mbappe hazard "
                "touchdown selecao campeonato mundial madrid barcelona arsenal chelsea liverpool",
    "Política": "lula bolsonaro stf senado congresso deputado senador presidente ministro governo eleicao eleicoes "
                "pf trump election senate president minister government parliament putin netanyahu "
                "prefeito governador moraes congress politics zanin fachin gleisi damares aecio haddad tarcisio "
                "ministerio ministros deputada senadora pt pl psol camara republicano democrata democrats republicans",
    "Mundo": "guerra war cuba venezuela ucrania ukraine russia russo israel gaza palestina ira iran china taiwan "
             "otan nato onu haiti argentina milei europa embaixada sancoes forcas armadas exercito militar military",
    "TV e reality": "bbb bbb26 bbb27 novela reality fazenda paredao episodio serie temporada netflix capitulo "
                    "masterchef sbt globo sportv multishow record",
    "Música": "album musica turne clipe feat single cantor cantora banda grammy spotify funk sertanejo kpop bts "
              "blackpink anitta concert song singer tour music rapper",
    "Cinema e games": "filme trailer cinema oscar marvel dc game games playstation xbox nintendo steam gta anime manga "
                      "movie film disney potter hogwarts snape marvel",
    "Famosos": "ator atriz influenciador influenciadora famoso famosa namoro casamento separacao celebridade celebrity "
               "actor actress gravida influencer fofoca",
    "Tecnologia": "iphone apple google openai chatgpt claude android samsung tecnologia whatsapp "
                  "tesla nasa spacex tech",
    "Economia": "dolar bolsa ibovespa juros selic inflacao imposto pix salario inss mega sena loteria stock stocks "
                "market fed bitcoin economia economy tarifa",
    "Clima e tragédias": "chuva temporal tempestade furacao terremoto acidente incendio enchente alerta storm hurricane "
                         "earthquake flood weather",
    "Datas": "virada natal reveillon carnaval pascoa feriado feliz christmas easter halloween thanksgiving xmas",
}
CATEGORIES = {k: set(v.split()) for k, v in CATEGORIES.items()}
ACRONYMS = ("nfl", "nba", "nhl", "ufc", "bbb", "stf")      # #NFLnoSportv vem sem separação
# Cumprimentos e palavras soltas: aparecem no X todo dia e não são assunto.
GENERIC = set("feliz happy new year ano novo bom boa bons dia tarde noite semana mes que pra ate meu minha otimo obrigado "
              "obrigada adeus tchau hoje amanha ontem agora vc voce eu aos tem countdown calendario hora brasil segunda terca "
              "quarta quinta sexta sabado domingo comecei comecando comecou ola chegou day years good morning today tomorrow sextou bem vindo vinda welcome goodbye".split())
STOP = set("a o as os de da do das dos e em no na the of and to in on x vs em que com por para um uma".split())


def plain(s):
    s = unicodedata.normalize("NFKD", s)
    return "".join(c for c in s if not unicodedata.combining(c)).lower()


def norm(s):
    return re.sub(r"[\W_]+", "", plain(s))


def words(s):
    s = re.sub(r"(?<=[a-zà-ÿ])(?=[A-Z])", " ", s)          # #CopaDoBrasil -> Copa Do Brasil
    return [w for w in re.split(r"[\W_]+", plain(s)) if w]


def same_topic(a, b):
    if norm(a) == norm(b):
        return bool(norm(a))
    wa, wb = set(words(a)) - STOP, set(words(b)) - STOP
    small, big = sorted((wa, wb), key=len)
    return len(small) >= 2 and small <= big


def matches(term, title):
    """O título fala do termo? Exige todas as palavras, inteiras."""
    w = set(words(term)) - STOP
    tw = set(words(title))
    n = norm(term)
    return (any(len(x) >= 4 and not x.isdigit() for x in w) and w <= tw) or (len(n) >= 4 and not n.isdigit() and n in tw)


def generic(term):
    """'Feliz 2027', 'hoje', 'Em 2027': em alta, mas não dizem do que se fala."""
    return all(w.isdigit() or len(w) < 2 or w in GENERIC for w in set(words(term)) - STOP)


def category(term, titles=()):
    """O termo decide sozinho; só pelas manchetes são precisos dois sinais."""
    score = {}
    for text, weight in [(term, 3)] + [(t, 1) for t in titles]:
        w = set(words(text))
        w |= {a for a in ACRONYMS for x in w if x.startswith(a)}
        for cat, keys in CATEGORIES.items():
            if cat == "Datas" and weight == 1:      # no Natal toda manchete cita o Natal
                continue
            if hits := len(w & keys):
                score[cat] = score.get(cat, 0) + hits * weight
    best = max(score, key=score.get, default=None)
    return best if best and score[best] >= 2 else "Outros"
