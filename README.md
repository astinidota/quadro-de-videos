# Quadro de vídeos

[![Downloads](https://img.shields.io/github/downloads/astinidota/quadro-de-videos/total?label=downloads)](https://github.com/astinidota/quadro-de-videos/releases)

Skill grátis para o [Claude Code](https://claude.com/product/claude-code). Você pede, e o Claude monta um quadro com todos os seus vídeos: o que sai hoje, o que espera a sua aprovação, os horários livres e as views do que já saiu, com as suas redes juntas.

![O quadro, com vídeos de exemplo](docs/quadro.png)

## O que faz

- Organiza os vídeos de uma pasta: agenda, na fila, em produção, esperando você, prontos e publicados.
- Junta YouTube, TikTok, Instagram e Facebook, com as views de cada vídeo somadas.
- Põe o quadro no seu site, no endereço que você pedir, trancado com senha. Abre no celular.
- Pode reler as redes sozinho a cada 6 horas, se o site estiver no GitHub.

- Posta por você no Instagram, no Facebook (Página) e no YouTube, na hora marcada, se você ligar. Antes de cada post ele mostra o vídeo, a conta, a legenda e a hora, e espera o seu sim. No TikTok, deixa a legenda e o link prontos, e você envia.

Ele não apaga nem edita nada nas redes. Se você não ligar o postar, ele só mostra e organiza.

## Instalar

Cole no Claude Code:

> Baixe https://github.com/astinidota/quadro-de-videos/releases/latest/download/quadro-de-videos.zip e ponha a pasta quadro-de-videos dentro de .claude/skills, na minha pasta de usuário.

Prefere na mão? [Baixe o ZIP](https://github.com/astinidota/quadro-de-videos/releases/latest/download/quadro-de-videos.zip), extraia e coloque a pasta `quadro-de-videos` em `.claude/skills`, na sua pasta de usuário.

Depois abra uma conversa nova na pasta dos seus vídeos e peça:

- `/quadro-de-videos Monte o quadro com os vídeos desta pasta.`
- `Ligue o meu YouTube @canal e o meu TikTok @perfil no quadro.`
- `Ponha o quadro no meu site, em /quadro.`
- `Poste o vídeo do girassol no Instagram amanhã às 18h.`

## O que precisa

| Para | Precisa de |
|---|---|
| O quadro no computador | Só o Claude Code |
| Redes e site | [Node 20](https://nodejs.org) ou mais novo |
| YouTube e TikTok | O @ do perfil |
| Ver Instagram e Facebook | Uma chave grátis da Meta. O passo a passo está em [guias/redes.md](guias/redes.md) |
| Postar no Instagram | Conta profissional ligada a uma Página do Facebook, chave da Meta e o computador ligado na hora. Veja [guias/postar.md](guias/postar.md) |
| Postar no Facebook | Uma Página e a mesma chave |
| Postar no YouTube | Um projeto grátis no Google |

## Segurança

- A senha do site é sorteada, e os dados sobem trancados com AES-256. O vídeo não sobe.
- Chaves e senha ficam em `~/.quadro-de-videos`, no seu computador, fora do site. A atualização automática guarda a senha, e as chaves se você quiser, nos segredos do seu repositório no GitHub.
- As chaves de postar são separadas das de leitura e nunca vão para o site nem para o GitHub.

## O que foi testado, e como

| | Conta real | Servidor de teste |
|---|---|---|
| Ler YouTube e TikTok | Sim | Sim |
| Ler Instagram e Facebook | Ainda não | Sim |
| Postar no Instagram, no Facebook e no YouTube | **Ainda não** | Sim |

Comece por um vídeo simples e confira se ele saiu. Testado no Windows, ainda não num Mac. Achou um problema? Abra uma [issue](https://github.com/astinidota/quadro-de-videos/issues), sem colar chave nem senha.

## Créditos

Feita por Astini, de [astini.ai](https://astini.ai/skill/quadro-de-videos). A ideia do painel veio de [um post de @umbarbudin](https://x.com/umbarbudin/status/2137581961493254423); esta versão foi escrita do zero. Licença MIT.
