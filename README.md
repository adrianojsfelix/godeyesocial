# God Eye Social

Central de trends do Brasil e do mundo: X, TikTok, Instagram, YouTube, buscas no Google e notícias em uma página só, atualizada sozinha ao longo do dia.

## O que tem

- **Mais quentes agora**: ranking que cruza as redes, com as manchetes que explicam cada assunto.
- **Temas**: esportes, política, música etc., para filtrar a página.
- **Rede por rede**: a lista de cada fonte, com o que é novo, subiu ou caiu.
- **Aba YouTube**: vídeos em alta com busca, filtros (tema, tipo, data, duração), ordenação e as histórias do dia.
- **Aba Criar vídeo**:
  - *Validar ideia*: nota de 0 a 100 a partir do título, público, duração, capa, dia e hora, com o motivo de cada ponto. Guarda e compara ideias no navegador.
  - *Pautas de hoje*: os assuntos que mais ganham visualizações agora, prontos para validar.
  - *Estruturas*: sete modelos com molde de título, roteiro, capa, erro comum e exemplos medidos.
  - *O que funciona* e *Horários*: os números por trás das notas.
- **O que você pode ter perdido**: tudo o que passou pelo topo em cada dia, mesmo o que já saiu.

## Fontes

| Rede | Fonte | Observação |
|---|---|---|
| X | Trends24, com GetDayTrends de reserva | Sites de terceiros; a API oficial é paga |
| TikTok | Creative Center | Últimos 7 dias; sem login o TikTok libera só as 3 primeiras hashtags de cada país. Completamos com o que a imprensa noticia |
| Instagram | Google Notícias | O Instagram não divulga ranking de trends; mostramos o que a imprensa diz que viralizou |
| YouTube | Páginas públicas por tema (jogos, notícias, esportes, música, ao vivo) | Sem chave. A página geral "Em alta" foi encerrada em 2025 |
| Buscas | Google Trends | "Mundo" soma 10 países (lista `WORLD` em `collector/collect.py`) |
| Notícias | Google Notícias | |

Nenhuma precisa de chave ou senha. São páginas públicas sem garantia de estabilidade: se uma mudar, o site mantém o último dado por até 48 h e avisa qual fonte caiu.

## De onde saem as notas do validador

Os padrões de título vêm de um levantamento de 01/01/2027: 2.470 vídeos longos, com pelo menos 4 dias, de 89 canais de notícia, política, economia, ciência e documentário (31 brasileiros). "Estourar" é passar do dobro da mediana do próprio canal. Títulos com os padrões fortes estouraram em 29% dos casos, contra 14% dos neutros. É associação, não previsão. Público, capa e horário são critério editorial, e o site diz isso. As regras e os números estão em `site/ideias.js`.

`site/data/horarios.json` acumula, a cada coleta, o dia e a hora em que saíram os vídeos que chegaram ao Em alta no Brasil.

## Colocar no ar

1. O código precisa estar na branch padrão do repositório; é dela que saem a coleta e a publicação.
2. Em **Settings > Pages**, escolha **GitHub Actions** em *Source*.
3. Em **Actions**, abra **Atualizar trends e publicar site** e clique em **Run workflow**. Depois disso roda sozinho: tenta 4 vezes por hora e coleta no máximo a cada 40 minutos. O GitHub não garante o horário, então pode haver intervalos maiores.

## Rodar no computador

```bash
python3 collector/collect.py
```

```bash
python3 collector/youtube.py
```

```bash
python3 -m http.server 8000 --directory site
```

Testes: `python3 -m unittest` e `node --test tests/*.mjs`. Sem dependências para instalar.
