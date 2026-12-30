# Quadro de vídeos

[![Downloads](https://img.shields.io/github/downloads/astinidota/quadro-de-videos/total?label=downloads)](https://github.com/astinidota/quadro-de-videos/releases)

Skill grátis para o [Claude Code](https://claude.com/product/claude-code). Você pede, e o Claude monta um quadro com todos os seus vídeos: o que sai hoje, o que espera a sua aprovação, os horários livres e as views do que já saiu, com as suas redes juntas.

![O quadro, com vídeos de exemplo](docs/quadro.png)

## O que faz

- Organiza os vídeos de uma pasta: agenda, na fila, em produção, esperando você, prontos e publicados.
- Junta YouTube, TikTok, Instagram e Facebook, com as views de cada vídeo somadas.
- Põe o quadro no seu site, no endereço que você pedir, trancado com senha. Abre no celular.
- Pode reler as redes sozinho a cada 6 horas, se o site estiver no GitHub.

Ele só mostra e organiza: não posta, não agenda e não apaga nada nas redes.

## Instalar

Cole no Claude Code:

> Baixe https://github.com/astinidota/quadro-de-videos/releases/latest/download/quadro-de-videos.zip e ponha a pasta quadro-de-videos dentro de .claude/skills, na minha pasta de usuário.

Prefere na mão? [Baixe o ZIP](https://github.com/astinidota/quadro-de-videos/releases/latest/download/quadro-de-videos.zip), extraia e coloque a pasta `quadro-de-videos` em `.claude/skills`, na sua pasta de usuário.

Depois abra uma conversa nova na pasta dos seus vídeos e peça:

- `/quadro-de-videos Monte o quadro com os vídeos desta pasta.`
- `Ligue o meu YouTube @canal e o meu TikTok @perfil no quadro.`
- `Ponha o quadro no meu site, em /quadro.`

## O que precisa

| Para | Precisa de |
|---|---|
| O quadro no computador | Só o Claude Code |
| Redes e site | [Node 20](https://nodejs.org) ou mais novo |
| YouTube e TikTok | O @ do perfil |
| Instagram e Facebook | Uma chave grátis da Meta. O passo a passo está em [guias/redes.md](guias/redes.md) |

## Segurança

- A senha do site é sorteada, e os dados sobem trancados com AES-256. O vídeo não sobe.
- Chaves e senha ficam em `~/.quadro-de-videos`, no seu computador, fora do site. A atualização automática guarda a senha, e as chaves se você quiser, nos segredos do seu repositório no GitHub.

## O que ainda não foi testado

Instagram e Facebook foram testados com um servidor de teste, ainda não com conta real. Testado no Windows, ainda não num Mac. Achou um problema? Abra uma [issue](https://github.com/astinidota/quadro-de-videos/issues), sem colar chave nem senha.

## Créditos

Feita por Astini, de [astini.ai](https://astini.ai/skill/quadro-de-videos). A ideia do painel veio de [um post de @umbarbudin](https://x.com/umbarbudin/status/2137581961493254423); esta versão foi escrita do zero. Licença MIT.
