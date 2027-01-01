/* Regras do validador de ideias. Sem DOM, para dar para testar.
   Os números vêm de um levantamento de 01/01/2027: 2.470 vídeos longos (os ~30 mais recentes, com 4 dias ou mais)
   de 89 canais de notícia, política, economia, ciência e documentário, 31 brasileiros e 58 estrangeiros.
   "Estourou" = passou de 2x a mediana do próprio canal. */

export const ESTUDO = { videos: 2470, canais: 89, br: 31, base: 16, baseBr: 19, data: "01/01/2027" };

const ou = (...p) => new RegExp(p.join("|"), "iu");
const B = "(?<![\\p{L}\\p{N}])", F = "(?![\\p{L}\\p{N}])";

/* efeito: 2 e 1 ajudam, 0 não muda, -1 atrapalha. n e taxa: vídeos com o padrão e % que estourou. */
export const PADROES = [
  { id: "paradoxo", n: 61, taxa: 30, canais: 38, efeito: 2, nome: "“Ninguém consegue”, “impossível” ou “por que não”",
    re: ou(`${B}(por ?qu[eê]|why)${F}.*${B}(n[aã]o|nunca|not|never|ningu[eé]m|no one|nobody|nadie|stop|abandon\\p{L}*|deix\\p{L}*|sai\\p{L}*)${F}`, `ningu[eé]m (quer|consegue|pode|precisa)`, "no one", "nobody", "imposs[ií]vel", "impossible") },
  { id: "destruicao", n: 62, taxa: 26, canais: 38, efeito: 2, nome: "Algo está destruindo, quebrando ou colapsando",
    re: ou("destr(ui|oy|oz|uy|óz)", "matando", "killing", "arruin", "ruin(ing|ed)", "colaps", "collaps", "falling apart", "desmoron", "quebr(ou|ando)", "estour", "broken", "falência") },
  { id: "agora", n: 46, taxa: 26, canais: 33, efeito: 1, nome: "“E agora?”, “o que acontece”, “o que muda”",
    re: ou("e agora", "o que (pode )?acontec", "what (happens|next|now)", "what.s next", "next\\?", "vai acontecer", "acontece agora", "qué pasa", "o que muda") },
  { id: "duasfrases", n: 68, taxa: 25, canais: 31, efeito: 1, nome: "Duas frases: fato e reviravolta", re: /[a-zà-ú)]\. [A-ZÀ-Ú]/u },
  { id: "verdade", n: 67, taxa: 21, canais: 40, efeito: 1, nome: "“A verdade”, “o motivo real”, “o segredo”",
    re: ou("verdade", "truth", "segredo", "secret", "real reason", "motivo real", "verdadeiro motivo", "realmente diz") },
  { id: "extremo", n: 114, taxa: 20, canais: 52, efeito: 1, nome: "Extremos: maior, pior, primeiro",
    re: ou(`${B}(maior|melhor|pior|most|biggest|worst|best|largest|insane|insan\\p{L}+|primeir[oa]|first)${F}`) },
  { id: "pergunta", n: 493, taxa: 16, canais: 82, efeito: 0, nome: "Ponto de interrogação", re: /\?/ },
  { id: "caixa", n: 525, taxa: 18, canais: 37, efeito: 0, nome: "Palavras em CAIXA ALTA", re: /(\p{Lu}{4,}).*?\P{L}(\p{Lu}{4,})/u },
  { id: "numero", n: 416, taxa: 14, canais: 83, efeito: 0, nome: "Número no título", re: /\d/ },
  { id: "longo", n: 820, taxa: 16, canais: 81, efeito: 0, nome: "Título com mais de 60 letras", re: /^.{61,}$/u },
  { id: "como", n: 41, taxa: 7, canais: 17, efeito: -1, so: "br", nome: "Começa com “Como…” (tutorial ou processo)", re: ou(`^como${F}(?!.*(virou|constru|se envolveu|conseguiu))`) },
  { id: "bolso", n: 26, taxa: 0, canais: 8, efeito: -1, so: "br", nome: "Imposto ou valor em R$: não afunda, mas não estoura", re: ou("impost", `${B}tax(a|ar|as)?${F}`, "R\\$", "preço", `${B}caro${F}`) },
];
export const achar = (titulo) => PADROES.filter((p) => p.re.test(titulo));

/* Soma dos efeitos, de -1 a 2. Nos 2.470 vídeos, cada degrau teve a taxa de estouro abaixo. */
export const DEGRAUS = { "-1": 5, 0: 14, 1: 22, 2: 29 };
export function degrau(titulo) {
  const s = achar(titulo).reduce((a, p) => a + p.efeito, 0);
  return Math.max(-1, Math.min(2, s));
}

/* ---------- Estruturas ---------- */
const v = (x, views, id, canal, titulo) => ({ x, views, id, canal, titulo });
export const ESTRUTURAS = [
  { id: "paradoxo", padrao: "paradoxo", nome: "O paradoxo", molde: "Por que ninguém consegue [resolver] X?",
    gera: (a) => `Por que ninguém consegue [resolver] ${a}?`,
    quando: "O público já sabe que o problema existe e estranha que ninguém resolva. Serve para país, estatal, serviço público ou guerra parada.",
    capa: "Um lugar ou rosto conhecido e até 3 palavras que contradizem a imagem. Ex.: “IMPOSSÍVEL”.",
    roteiro: [["0:00", "Mostre o contraste com um número: devia funcionar, e não funciona."], ["0:30", "Diga a resposta óbvia e por que ela está errada."], ["2:00", "Primeira causa, com documento ou dado na tela."], ["5:00", "Segunda causa: quem ganha deixando como está."], ["8:30", "Quem tentou resolver e o que deu errado."], ["11:00", "O que teria de acontecer, e o que isso muda para quem assiste."]],
    erro: "Repetir a fórmula trocando só o nome. Irlanda fez 14,4x; Havaí, com o mesmo molde e capa quase igual, 0,1x.",
    exemplos: [v(14.4, 2500000, "fKmem7Epk8E", "Explained with Dom", "Por que ninguém quer viver no país mais rico da Europa?"), v(12.4, 1700000, "StrQZqKjL5I", "2 and 20", "Por que ninguém consegue consertar a Grã-Bretanha?"), v(0.1, 12000, "TZ3f7eVudXI", "Explained with Dom", "Why No One Can Afford To Live in Hawaii Anymore")] },
  { id: "destruicao", padrao: "destruicao", nome: "A força destruidora", molde: "O que está destruindo X",
    gera: (a) => `O que está destruindo ${a}`,
    quando: "Há uma causa clara e um efeito que dá para mostrar: economia, cidade, empresa, profissão.",
    capa: "O objeto sendo corroído ou afundando. Uma frase curta: “ACABOU”, “VAI ESTOURAR”.",
    roteiro: [["0:00", "A cena do estrago, com data e lugar."], ["0:30", "“Isso tem uma causa, e não é a que você ouviu.”"], ["2:00", "Como era antes: o gráfico ou a imagem do auge."], ["4:00", "A causa, passo a passo."], ["8:00", "O outro lado: quem discorda e o melhor argumento dele."], ["10:30", "Até onde pode ir, com cenário bom e ruim."]],
    erro: "Prometer colapso e entregar queda leve. Quem se sente enganado sai cedo, e isso pesa na recomendação.",
    exemplos: [v(22.5, 3100000, "JiEFDJxGx2s", "2 and 20", "Por que a cirurgia plástica está destruindo a Coreia"), v(40.8, 108000, "3I4oT_mb7vI", "Geobrasil", "Milei está destruindo a Argentina?"), v(6.6, 2200000, "YHqZPfxfUXI", "Atila Iamarino", "Finalmente a bolha da IA vai estourar")] },
  { id: "agora", padrao: "agora", nome: "E agora?", molde: "[Fato de hoje]. E agora, o que muda para o Brasil?",
    gera: (a) => `${a}: o que acontece agora com o Brasil?`,
    quando: "Notícia das últimas 48 horas que o público já viu, mas ainda não entendeu. Velocidade conta.",
    capa: "Dois elementos em choque (bandeiras, rostos, mapa) e “E AGORA?”.",
    roteiro: [["0:00", "O fato em uma frase, com a hora da última checagem."], ["0:20", "A pergunta que ficou no ar e a promessa de resposta."], ["1:00", "O que está confirmado e o que ainda é boato."], ["3:00", "Por que aconteceu: só o contexto necessário."], ["6:00", "Três consequências, da mais provável à mais grave."], ["9:00", "O que observar nos próximos dias, com datas."]],
    erro: "Gastar três minutos em história antes de dizer o que muda. Quem clicou já conhece o fato.",
    exemplos: [v(18.6, 1900000, "D2NSsQY2Oao", "BBC News Brasil", "A IA resolveu a Hipótese de Riemann? O que muda para os matemáticos"), v(3.7, 565000, "tOEoL7RGrpU", "Memorias de Pez", "Ucrânia destrói o orgulho da Rússia. E agora?"), v(2.9, 1100000, "FVxmNVMSAhU", "OBF", "Os Estados Unidos não podem falir. Eis o que acontece em vez disso.")] },
  { id: "verdade", padrao: "verdade", nome: "A checagem", molde: "O que [a ciência / os dados] realmente dizem sobre X",
    gera: (a) => `A verdade sobre ${a}`,
    quando: "Existe uma crença popular forte que você consegue confirmar ou derrubar com fonte primária.",
    capa: "O objeto da crença em close e uma pergunta de 2 ou 3 palavras: “FAZ BEM?”.",
    roteiro: [["0:00", "A crença, dita do jeito que as pessoas repetem."], ["0:30", "Como dá para saber? Mostre a fonte que você vai abrir."], ["2:00", "A origem da história: quem disse primeiro."], ["4:30", "A melhor evidência a favor."], ["7:00", "A melhor evidência contra."], ["10:00", "Veredito claro, com o grau de certeza."]],
    erro: "Terminar em “depende”. Dê um veredito e diga o quanto você confia nele.",
    exemplos: [v(15.7, 1600000, "uK_1UiwTANw", "Vox", "Creatina: a verdade revelada"), v(6.1, 5200000, "tdIUMkXxtHg", "Howtown", "O que a ciência realmente diz sobre “apodrecimento cerebral”"), v(3.2, 563000, "bIkxl4BieaM", "Explained with Dom", "O verdadeiro motivo pelo qual a Coreia do Sul está desaparecendo")] },
  { id: "virada", padrao: "duasfrases", nome: "Duas frases", molde: "X poderia ter sido [grande]. Agora, [está quebrando].",
    gera: (a) => `${a} poderia ter sido [uma potência]. Agora, [está quebrando].`,
    quando: "A história tem um antes e um depois. A primeira frase cria a expectativa e a segunda quebra.",
    capa: "Antes e depois lado a lado, quase sem texto.",
    roteiro: [["0:00", "O auge, com a melhor imagem que existir."], ["0:40", "O corte: como está hoje."], ["1:30", "O momento exato em que virou."], ["4:00", "As decisões que levaram até ali, em ordem."], ["9:00", "Alguém que fez diferente e deu certo."], ["11:30", "Ainda dá para reverter?"]],
    erro: "As duas frases dizerem a mesma coisa. A segunda precisa surpreender.",
    exemplos: [v(3.9, 673000, "2WUo42e0Tpw", "Explained with Dom", "A Argentina poderia ter sido uma superpotência. Agora, está se desintegrando."), v(3.5, 3000000, "zvCgC1yA7_w", "Howtown", "Talvez tenhamos encontrado alienígenas. Então o dinheiro acabou."), v(3.3, 1200000, "gwWPbOq6kks", "DW Brasil", "O fim da era dos influencers já começou. O que vem agora?")] },
  { id: "extremo", padrao: "extremo", nome: "O extremo", molde: "O maior X que [quase ninguém conhece]",
    gera: (a) => `O maior [erro] de ${a}`,
    quando: "Você tem prova de que é mesmo o maior, o pior ou o primeiro. Bom para tema que não envelhece.",
    capa: "Escala: algo enorme perto de algo pequeno. Um número, no máximo.",
    roteiro: [["0:00", "O tamanho da coisa, comparado com algo do dia a dia."], ["0:30", "Por que quase ninguém fala disso."], ["2:00", "Como começou."], ["5:00", "O ponto mais alto da história."], ["9:00", "O que deu errado ou o preço que custou."], ["12:00", "O que sobrou e o que isso ensina."]],
    erro: "Superlativo sem prova. Mostre na tela o ranking ou a fonte.",
    exemplos: [v(9.5, 7800000, "fNh_GyRbJDA", "MagnatesMedia", "Rockefeller: O Primeiro Bilionário do Mundo"), v(3.0, 519000, "mARuprQI_-M", "Explained with Dom", "Como a Coreia do Norte construiu o maior império criminoso do mundo")] },
  { id: "origem", padrao: null, nome: "Como X virou Y", molde: "Como X virou [o que é hoje]",
    gera: (a) => `Como ${a} virou [o que é hoje]`,
    quando: "Personagem, grupo ou empresa que todo mundo conhece hoje e pouca gente sabe de onde veio.",
    capa: "O personagem jovem e o atual. Só o nome, se precisar.",
    roteiro: [["0:00", "Uma cena pouco conhecida do começo."], ["0:45", "A distância entre aquela cena e hoje."], ["2:00", "Primeiro ato: de onde veio."], ["8:00", "Segundo ato: a decisão que mudou tudo."], ["16:00", "Terceiro ato: o preço e os escândalos."], ["24:00", "O que essa trajetória explica do presente."]],
    erro: "Virar biografia em ordem de data. Escolha uma pergunta e corte o que não responde.",
    nota: "Raramente explode e raramente fracassa: dos 10 vídeos medidos, 8 ficaram na mediana do canal ou acima.",
    exemplos: [v(1.8, 1800000, "B_yj29UV5qI", "Spotniks", "Como Luiz Inácio virou Lula"), v(1.8, 1800000, "4oZ-jqp4zQc", "Spotniks", "Como o PCC virou um banco"), v(1.5, 1700000, "gokC5fXEM00", "Wendover Productions", "Como a Red Bull construiu seu império")] },
];

/* ---------- Público, tema, formato ---------- */
export const TEMAS = ["Mundo", "Política", "Economia", "Ciência e saúde", "Tecnologia", "História", "Esportes", "Famosos e TV", "Clima e tragédias"];
/* afinidade e janela são critério editorial, não medição. Hora de Brasília, [início, fim). */
export const PUBLICOS = {
  geral: { nome: "Público geral", temas: ["Mundo", "Política", "Economia", "Ciência e saúde", "Clima e tragédias", "Esportes", "Famosos e TV"], util: [17, 20], fds: [10, 13], dica: "Explique cada sigla na primeira vez e comece pelo efeito no dia a dia." },
  jovem: { nome: "Jovens, 16 a 24", temas: ["Tecnologia", "Ciência e saúde", "Famosos e TV", "Esportes", "Mundo"], util: [16, 20], fds: [13, 18], dica: "Corte a introdução e mostre o conflito na primeira frase." },
  adulto: { nome: "Adultos, 25 a 44", temas: ["Economia", "Política", "Mundo", "Tecnologia", "História", "Ciência e saúde"], util: [17, 20], fds: [9, 12], dica: "Ligue o assunto a trabalho, dinheiro ou família nos primeiros 30 segundos." },
  maduro: { nome: "45 ou mais", temas: ["Política", "História", "Mundo", "Ciência e saúde", "Economia"], util: [16, 19], fds: [8, 11], dica: "Ritmo mais calmo, letra grande na tela e fontes lidas em voz alta. Muita gente vê na TV." },
  estudante: { nome: "Estudantes e concurseiros", temas: ["História", "Mundo", "Política", "Ciência e saúde", "Economia"], util: [13, 17], fds: [9, 13], dica: "Separe em capítulos e feche com um resumo que dê para anotar." },
  investidor: { nome: "Investidores e empreendedores", temas: ["Economia", "Mundo", "Tecnologia", "Política"], util: [6, 9], fds: [9, 12], dica: "Traga o número logo e diga que setor ganha e qual perde." },
  exterior: { nome: "Brasileiros no exterior", temas: ["Mundo", "Política", "Economia", "História"], util: [14, 17], fds: [9, 13], dica: "Não suponha que a pessoa viu a notícia no Brasil: uma frase de contexto basta." },
};
export const FORMATOS = { quente: "Notícia quente", explicador: "Explicador", documentario: "Documentário" };
export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

const PISTAS = {
  "Mundo": "eua estados unidos trump cuba venezuela russia ucrania china taiwan israel palestina gaza ira guerra otan europa argentina milei putin haiti coreia japao africa geopolitica embaixada invasao haiti bukele",
  "Política": "lula bolsonaro stf congresso senado camara ministro governo eleicao eleicoes deputado senador presidente moraes pt pl impeachment cpi fachin",
  "Economia": "dolar imposto juros selic inflacao pix salario economia banco bolsa preco divida emprego cbs ibs tributaria aposentadoria inss",
  "Ciência e saúde": "ciencia saude vacina virus doenca cancer cerebro estudo medicina remedio mpox ozempic planeta espaco clima",
  "Tecnologia": "ia inteligencia artificial celular whatsapp google apple openai chatgpt tecnologia internet hacker criptografia app",
  "História": "historia ditadura imperio seculo antigo revolucao hitler segunda roma",
  "Esportes": "futebol copa flamengo corinthians palmeiras selecao neymar nba nfl olimpiadas",
  "Famosos e TV": "novela bbb netflix ator atriz cantora cantor famoso influenciador processado treta",
  "Clima e tragédias": "chuva enchente terremoto furacao temporal incendio acidente tragedia",
};
const limpa = (s) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
export const palavras = (s) => limpa(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
export function tema(texto) {
  const w = new Set(palavras(texto));
  const [t, n] = Object.entries(PISTAS).map(([t, k]) => [t, new Set(k.split(" ").filter((x) => w.has(x))).size]).sort((a, b) => b[1] - a[1])[0];
  return n ? t : "";
}

/* Assunto de uma manchete: a sequência de nomes próprios mais longa. É só um ponto de partida, a pessoa edita. */
export function assunto(manchete) {
  const t = manchete.trim();
  if (t.split(/\s+/).length <= 4) return t;
  const nomes = [...t.matchAll(/\p{Lu}[\p{L}\p{N}-]*(?:\s+(?:(?:d[aeo]s?|e)\s+)?\p{Lu}[\p{L}\p{N}-]*)*/gu)]
    .map((m) => ({ s: m.index ? m[0] : m[0].replace(/^(?!Rio|Mato|Copa)\p{L}+ d[aeo]s? /u, ""), i: m.index })).filter((m) => m.i > 0 || / /.test(m.s) || !t.startsWith(m.s) || /^\p{Lu}{2,}$/u.test(m.s));
  const AMPLO = /^(Brasil|EUA|Estados Unidos)$/;                // amplo demais quando há outro nome
  return nomes.sort((a, b) => AMPLO.test(a.s) - AMPLO.test(b.s) || b.s.length - a.s.length)[0]?.s ?? t.split(/\s+/).slice(0, 4).join(" ");
}

/* ---------- Nota ---------- */
const SIGLAS = /\b(split payment|CBS|IBS|FGC|CPMI|ADI|ADPF|PEC|LDO|FED|BRICS|OTAN|pós-quântic\p{L}*|criptografia)\b/iu;
export const capitaliza = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const teto = (n, max) => Math.max(0, Math.min(max, Math.round(n)));

/* ideia: {titulo, assunto, tema, publico, formato, minutos, dia, hora, capa, iaPessoa}
   radar: {posicao, pontos, redes, videos, porHora} do assunto nas coletas de hoje, ou null. */
export function avaliar(ideia, radar) {
  const { titulo = "", publico = "geral", formato = "explicador", minutos = 12, dia = 1, hora = 18, capa = "" } = ideia;
  const itens = [], alertas = [], p = PUBLICOS[publico], t = ideia.tema || tema(`${titulo} ${ideia.assunto || ""}`);
  const item = (nome, pontos, max, porque, ajuste = "") => itens.push({ nome, pontos: teto(pontos, max), max, porque, ajuste });

  const quente = formato === "quente", sinal = radar && (radar.posicao || radar.videos);
  if (sinal) {
    const onde = [radar.posicao && `está em ${radar.posicao}º no ranking geral`, radar.videos && `tem ${radar.videos} ${radar.videos === 1 ? "vídeo" : "vídeos"} em alta no YouTube`].filter(Boolean).join(" e ");
    item("Procura hoje", (radar.posicao ? 17 - Math.min(9, radar.posicao / 5) : 6) + 4 * Math.max(0, (radar.redes || 0) - 1) + Math.min(13, 3 * (radar.videos || 0) + (radar.porHora || 0) / 4000), 30,
      `${capitaliza(onde)}.`, radar.videos > 8 ? "Muita gente já publicou. Escolha um ângulo que esses vídeos não deram." : "");
  } else item("Procura hoje", quente ? 4 : 15, 30, "Não achei o assunto nas coletas de hoje.",
    quente ? "Notícia quente sem sinal nas redes costuma passar batida. Troque o assunto ou trate como explicador." : "Tudo bem para tema que não envelhece. Confira no Google Trends se há busca constante.");

  const g = degrau(titulo), ach = achar(titulo), bons = ach.filter((x) => x.efeito > 0), ruins = ach.filter((x) => x.efeito < 0);
  const vazio = /\[[^\]]*\]/.test(titulo);
  if (!titulo.trim()) item("Título", 0, 35, "Falta o título.", "Use uma das sugestões abaixo.");
  else item("Título", vazio ? 5 : { "-1": 7, 0: 17, 1: 27, 2: 35 }[g], 35,
    `${bons.length ? `Usa ${bons.map((x) => x.nome[0].toLowerCase() + x.nome.slice(1)).join("; ")}.` : ruins.length ? `${ruins[0].nome}: atrapalhou nos canais brasileiros.` : "Não usa nenhum dos padrões que se destacaram."} Títulos assim estouraram em ${DEGRAUS[g]}% dos casos; a média é ${ESTUDO.base}%.`,
    vazio ? "Complete o que está entre colchetes." : g < 1 ? "Mostre o conflito: o que não fecha, o que está quebrando ou o que muda agora." : "");

  const casa = !t || p.temas.includes(t), sigla = `${titulo} ${capa}`.match(SIGLAS)?.[0];
  item("Público", (casa ? 12 : 5) - (sigla && publico !== "investidor" ? 4 : 0), 12,
    !t ? "Escolha o tema para eu comparar com o público." : casa ? `${t} combina com ${p.nome.toLowerCase()}.` : `${t} não está entre os temas mais fortes para ${p.nome.toLowerCase()}.`,
    sigla && publico !== "investidor" ? `Troque “${sigla}” pelo efeito prático. Quem não conhece o termo não clica.` : casa ? "" : "Ligue o assunto a algo da vida desse público, ou mude o público.");

  const faixa = [[4, 2, 8], [8, 7, 22], [12, 9, 15], [30, 10, 17], [60, 8, 12], [1e9, 6, 21]].find(([m]) => minutos < m);
  item("Duração", faixa[1], 10, `Vídeos longos dessa faixa estouraram em ${faixa[2]}% dos casos.`,
    minutos < 4 ? "Abaixo de 4 minutos a mediana caiu para 0,6x. Faça um Short ou aprofunde." : minutos >= 60 ? "Acima de uma hora a mediana cai para 0,8x. Só vale com público que já te acompanha." : "");

  const nc = palavras(capa), fortes = nc.filter((w) => w.length > 3), repete = fortes.length && fortes.every((w) => palavras(titulo).includes(w));
  item("Capa", !nc.length ? 3 : (nc.length <= 4 ? 5 : nc.length <= 6 ? 3 : 1) - (repete ? 2 : 0), 5,
    !nc.length ? "Sem texto de capa." : `${nc.length} ${nc.length === 1 ? "palavra" : "palavras"} na capa.`,
    repete ? "A capa repete o título. Use o espaço para somar uma emoção ou pergunta." : nc.length > 4 ? "Corte para até 4 palavras: no celular a capa tem poucos centímetros." : "");

  const fds = dia === 0 || dia === 6, [a, b] = fds ? p.fds : p.util, dist = hora >= a && hora < b ? 0 : Math.min(Math.abs(hora - a), Math.abs(hora - b + 1));
  if (quente) item("Horário", 8, 8, "Notícia quente: publique assim que estiver checado.", "");
  else item("Horário", 8 - 2 * dist, 8, dist ? `Fora da faixa sugerida para ${p.nome.toLowerCase()} (${a}h às ${b}h).` : `Dentro da faixa sugerida para ${p.nome.toLowerCase()}.`,
    dist ? "Pesa pouco: o YouTube diz que o horário não muda o resultado a longo prazo. Confira no Studio quando o seu público está on-line." : "");

  if (ideia.iaPessoa) alertas.push("Imagem realista de pessoa real feita por IA: o YouTube exige marcar “conteúdo alterado”. Prefira foto de agência, arquivo público ou ilustração que não passe por foto.");
  if (/\b(urgente|bomba|chocante|você não vai acreditar)\b/iu.test(titulo)) alertas.push("“Urgente” e parecidos cansam quem já te segue. Diga o que aconteceu.");
  if (/parte\s*\d|\bpt\.?\s*\d/iu.test(titulo)) alertas.push("Evite “parte 2” no título: quem não viu a primeira acha que não é para ela.");
  if (quente && /guerra|atac|invad|morr|pres[oa]\b|processad/iu.test(titulo)) alertas.push("Afirmação grave: confirme em duas fontes independentes e mostre as fontes no vídeo.");

  const total = itens.reduce((s, i) => s + i.pontos, 0);
  return { total, itens, alertas, tema: t, veredito: total >= 75 && !vazio ? "Pode gravar" : total >= 55 ? "Ajuste antes de gravar" : "Repense a ideia" };
}

export const sugestoes = (a) => ESTRUTURAS.map((e) => ({ id: e.id, titulo: e.gera(a) })).map((s) => ({ ...s, titulo: capitaliza(s.titulo) }));

/* Da manchete do dia para um ponto de partida. Com morte ou acidente, não sugerimos gancho. */
export function pautaDe(manchete) {
  const sensivel = /\b(mata|matou|morre\p{L}*|mort[eo]s?|acidente|corpo|vítimas?|estupro|suicídio|tumor|câncer|quimioterapia|internad[oa])(?!\p{L})/iu.test(manchete);
  const limpo = manchete.replace(/[.?!…\s]+$/u, "");
  return { assunto: assunto(manchete), sensivel, titulo: sensivel || limpo.length > 88 ? "" : `${capitaliza(limpo)}. E agora?` };
}
