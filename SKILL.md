---
name: quadro-de-videos
description: Monta um quadro visual com todos os vídeos da pessoa - agenda com capas e horários livres, na fila, em produção, esperando aprovação, prontos sem data e publicados. Junta YouTube, TikTok, Instagram e Facebook com views e seguidores, põe o quadro no site da pessoa, com senha, e posta por ela no Instagram, no Facebook e no YouTube, na hora marcada, só depois do sim dela para cada vídeo. Use quando a pessoa pedir para organizar vídeos, Reels, Shorts ou TikToks, ver a agenda de posts, saber o que falta aprovar ou publicar, ver as views de todas as redes num lugar só, ligar uma rede ao quadro, pôr o quadro no site, postar ou agendar um vídeo ("posta esse vídeo no Instagram hoje às 18h"), saber se um vídeo saiu, ou disser "quadro de vídeos". Use também para mudar o quadro que já existe - marcar data, aprovar, mover, incluir vídeo novo, cancelar um post. No TikTok não posta: deixa a legenda e o link prontos.
---

# Quadro de vídeos

O quadro fica dentro da pasta dos vídeos: `quadro-de-videos/quadro.html` (a tela, que você **copia pronta**) e `quadro-de-videos/videos.js` (o plano, que você **escreve**). Abre com dois cliques em qualquer navegador, no Windows e no Mac, sem internet nem conta. A tela relê os dados sozinha: você muda o arquivo e o cartão anda.

| A pessoa quer | Faça |
|---|---|
| Ter o quadro (não existe `quadro-de-videos/videos.js`) | **Montar**, abaixo |
| Mudar algo no quadro | **Mudar**, abaixo |
| Ligar as redes, ver views, atualizar os números | Leia `guias/redes.md` |
| Pôr no site, abrir no celular, atualizar sozinho | Leia `guias/site.md` |
| Postar, agendar post, cancelar post, saber se saiu | Leia `guias/postar.md` **antes de qualquer comando** |

Os guias e o script `scripts/quadro.mjs` estão ao lado deste arquivo. **Ligar as redes é só para ler. Postar é outra chave, que a pessoa liga se quiser, e nenhum vídeo sai sem o sim dela para aquele vídeo.** O script nunca apaga nem edita nada nas redes.

## Montar

1. **Ache os vídeos.** A pessoa disse a pasta: use essa. Não disse e a pasta atual tem vídeo: use a atual. Senão, pergunte só isso. Procure `mp4`, `mov`, `m4v`, `webm` e `mkv` também nas subpastas, sem abrir pasta de sistema nem de programa. Trecho bruto e arquivo temporário de editor não são vídeo do quadro.
2. **Procure pistas da situação**, nesta ordem: o que a pessoa disse, planilha ou nota com datas (`csv`, `txt`, `md`), nome da subpasta, nome do arquivo. Leia só o que parece falar dos vídeos.
3. **Copie a tela.** Copie `modelo/quadro.html`, que está ao lado deste arquivo, com o comando de copiar do sistema. Não reescreva nem "melhore": ela já foi testada.
4. **Escreva `videos.js`** no formato abaixo, com um item para cada vídeo.
5. **Confira.** Número de vídeos na pasta = número de itens com `arquivo` (ou diga quais ficaram fora). Todo `arquivo` existe. O texto depois de `window.QUADRO =` é JSON válido.
6. **Abra** a tela (`start` no Windows, `open` no Mac). Não deu? Diga à pessoa qual arquivo abrir com dois cliques.
7. **Conte em até 5 linhas:** onde está o quadro, quantos em cada etapa, o que você não conseguiu descobrir e um exemplo de pedido usando um vídeo dela. Feche dizendo que dá para ligar as redes (YouTube e TikTok só com o @), pôr o quadro no site com senha e postar por ela.

## O arquivo de dados

```js
window.QUADRO = {
  "nome": "Nome do canal",
  "horarios": ["12:00", "18:00"],
  "videos": [
    {
      "titulo": "Tomate no balde",
      "etapa": "agendado",
      "arquivo": "../prontos/tomate no balde.mp4",
      "data": "2027-03-14T18:00",
      "redes": ["Instagram", "TikTok"]
    }
  ]
};
```

| Campo | O que é |
|---|---|
| `titulo` | Obrigatório. Legível, tirado do nome do arquivo ou da planilha |
| `etapa` | Obrigatório. `fila`, `producao`, `aprovar`, `pronto`, `agendado` ou `publicado` |
| `arquivo` | Caminho a partir da pasta `quadro-de-videos`, com `/` até no Windows. Vídeo em outro lugar: caminho completo. Ideia sem vídeo: não ponha |
| `capa` | Imagem de capa, se houver uma do lado do vídeo. Sem ela, a tela usa um quadro do próprio vídeo |
| `data` | `AAAA-MM-DDTHH:MM`, no horário da pessoa. Obrigatório em `agendado`; em `publicado`, o dia em que saiu |
| `redes`, `canal`, `nota`, `legenda`, `link` | Se souber. `nota` é uma linha curta: "falta a legenda" |
| `saiu_em` | Redes em que a pessoa disse que já postou à mão: `["TikTok"]` |

`horarios` são as horas em que a pessoa costuma postar; a tela mostra os livres dos próximos 7 dias. Ela não disse? Use as horas que se repetem na agenda. Não há agenda? Deixe `[]` e pergunte no fim.

## Em qual etapa

| Etapa | Só quando |
|---|---|
| `fila` | É ideia, roteiro ou gravação que ninguém começou a editar |
| `producao` | Há sinal de edição: pasta, planilha, ou "v2", "rascunho", "editando" no nome |
| `aprovar` | Espera a pessoa olhar. **Também é o lugar da dúvida:** sem pista, ponha aqui com `nota` "não achei a situação" |
| `pronto` | Está aprovado ou final, sem data |
| `agendado` | Há data **e** hora escritas pela pessoa ou por um arquivo dela |
| `publicado` | Há link, pasta de publicados ou a palavra da pessoa |

Data que já passou continua `agendado`: a tela pergunta se saiu. Nunca troque para `publicado` por conta própria. Com as redes ligadas, a tela passa sozinha para publicado o vídeo que ela achou numa rede perto da data; na dúvida ela pergunta. Nunca invente data, rede, link ou número. Duas pistas se contradizem: fique com a mais recente e conte isso.

## Mudar

1. Leia `videos.js` e a data de hoje no sistema.
2. Mude **só** o que foi pedido e deixe os outros itens como estão. "Marca para sexta às 18h": `etapa` vira `agendado` e `data` recebe o dia certo. Se já houver vídeo nesse horário, avise antes de marcar.
3. Pediu para atualizar: compare com a pasta, inclua os novos e não apague ninguém. Arquivo que sumiu ganha `nota` "arquivo não encontrado".
4. Confira se continua JSON válido e responda numa linha.
5. O vídeo tinha autorização para postar? Mudar legenda, hora, conta ou arquivo anula: avise e siga `guias/postar.md`.
6. `config.json` tem `site`? O quadro do site só muda quando é publicado de novo: ofereça, e siga `guias/site.md`.

A pessoa cola um pedido que começa com "No quadro de vídeos": veio de um botão da tela. Faça.

## Limites

- Não mova, renomeie, edite nem apague vídeo. O quadro só aponta para eles.
- "Agendado" é o plano da pessoa, não uma ordem de postar. Sem o postar ligado, quem posta é ela: diga isso na primeira vez que marcar uma data.
- **Postar só pelo `guias/postar.md`:** mostrar exatamente o que vai sair, esperar a resposta da pessoa e só então autorizar. "Posta às 18h" é o pedido, não o sim. Nunca responda por ela, nem poste por navegador ou por outro caminho.
- Nada vai para a internet sem pedido. Antes de publicar no site, mostre o que vai subir e espere o sim.
- Chave e senha ficam só em `~/.quadro-de-videos/segredos.env`. Não peça no chat, não leia e não mostre esse arquivo.
