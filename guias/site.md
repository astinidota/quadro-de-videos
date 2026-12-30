# Pôr o quadro no site

O quadro vira uma página no endereço que a pessoa pedir, como `meusite.com/quadro`, e só abre com senha. Os vídeos ficam no computador: sobem títulos, datas, notas, legendas, números e capas pequenas, tudo trancado. Precisa do Node 20 ou mais novo e do quadro já montado.

## 1. Ache o site

Pergunte o endereço e onde está o projeto, se não der para descobrir. Depois ache a pasta pública, a que vai para o ar sem mudar nada:

| Site | Pasta do quadro para o endereço `/quadro` |
|---|---|
| Next.js | `public/quadro`, e falta a regra do passo 3 |
| Vite, Astro, Nuxt | `public/quadro` |
| SvelteKit | `static/quadro` |
| HTML puro, GitHub Pages | `quadro`, ao lado do `index.html` do site |
| WordPress | Uma pasta qualquer do computador; o passo 4 envia para `public_html/quadro` |
| Construtor fechado (Wix, Canva, Hotmart...) ou sem site | Um projeto novo e separado, veja o fim deste guia |

Já existe página nesse endereço? Pare e peça outro. O projeto tem git com servidor remoto? Rode `git pull` antes do passo 2, **sempre**: a atualização automática também grava ali.

## 2. Monte

Em `quadro-de-videos/config.json`, acrescente o caminho completo da pasta e o endereço, sem mexer no resto:

```json
{ "site": { "pasta": "C:/projetos/meu-site/public/quadro", "caminho": "/quadro" } }
```

`caminho` é o que vem depois do domínio. Site em subpasta, como `nome.github.io/loja`: use `/loja/quadro`.

Rode `node "<pasta da skill>/scripts/quadro.mjs" site "<pasta>/quadro-de-videos"`. Ele grava `index.html`, `dados.bin` e `capas.bin`. Não edite nenhum dos três.

A senha é sorteada na primeira vez e fica em `~/.quadro-de-videos/segredos.env`, na linha `QUADRO_SENHA`. **Não leia, não mostre e não escreva a senha na conversa.** Abra o arquivo no editor do computador da pessoa (`notepad` no Windows, `open -t` no Mac) e diga em qual linha ela está.

## 3. Regra do endereço

No Next.js, `public/quadro/index.html` não abre em `/quadro` sozinho. Acrescente em `next.config`, junto das regras que já existirem (troque `/quadro` pelo `caminho` do `config.json`):

```js
async rewrites() {
  return [{ source: "/quadro", destination: "/quadro/index.html" }];
}
```

O site tem `middleware` ou `proxy` que manda visitante para o login? Deixe `/quadro` de fora dele.

Nos outros, a regra só é necessária se `/quadro/index.html` abrir e `/quadro/` não. Nesse caso crie a mesma regra na hospedagem.

## 4. Confira aqui e peça o ok

Suba o site no computador do jeito que o projeto já faz e abra o endereço. Tem de aparecer a tela de senha. No modo de desenvolvimento do Vite e do SvelteKit o endereço curto pode não abrir: use a versão de produção (`build` e `preview`) ou `/quadro/index.html`.

Então **pergunte antes de publicar**, numa mensagem só: o endereço, o que vai subir (título, data, nota, legenda e números, trancados com senha) e quais arquivos mudaram. Sem o sim da pessoa, pare aqui.

## 5. Publique e abra

Publique do jeito que o site já é publicado: `git push`, comando da hospedagem ou envio dos arquivos. Não crie outro jeito. Mande só os arquivos do quadro e a regra do passo 3. No WordPress, envie a pasta pelo gerenciador de arquivos da hospedagem.

Depois abra o endereço de verdade e confira:

- `/quadro` mostra a tela de senha, e `/quadro/dados.bin` baixa um arquivo.
- Ficou parado em "Abrindo o quadro": o site tem uma regra de segurança (cabeçalho `Content-Security-Policy`) que barra o código da página. Libere só para `/quadro`: `script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'`.
- "O site entregou outra coisa no lugar de dados.bin": o arquivo não subiu, ou uma regra do site captura todos os endereços.
- O endereço precisa ser `https`.

Peça à pessoa para abrir no celular e digitar a senha. Ela fica guardada naquele aparelho até apertar **Sair**.

## Quando o plano mudar

O quadro do computador muda na hora. O do site muda quando você repete `git pull`, o comando `site` e a publicação. Pergunte antes de publicar, a não ser que a pessoa já tenha dito que pode sempre.

Trocar a senha: apague `dados.bin` e `capas.bin` da pasta do site, peça para a pessoa apagar a linha `QUADRO_SENHA`, e rode `site` de novo. Se a atualização automática estiver ligada, mande a senha nova ao GitHub.

## Atualização sozinha, a cada 6 horas

Só para site guardado no GitHub. Lê as redes de novo e publica os números; o plano continua vindo do computador. Ofereça, não ligue sem pedir.

1. Rode `node "<pasta da skill>/scripts/quadro.mjs" automatico "<pasta>/quadro-de-videos"`. Ele cria `.github/workflows/quadro-de-videos.yml` e uma cópia do script.
2. Mande a senha ao GitHub, sem mostrar: `node "<pasta da skill>/scripts/quadro.mjs" segredos "<pasta>/quadro-de-videos"`. Precisa do `gh` conectado. O script escreve em qual repositório guardou: confira se é o do site.
3. Instagram ou Facebook ligados? Pergunte se a pessoa quer guardar essas chaves no GitHub. Quer: repita o comando do passo 2 com `redes` no fim. O script pergunta à rede se a chave é só de leitura e recusa a que consegue postar: nesse caso, crie outra pelo `guias/redes.md`. Não quer: essas redes ficam com a última leitura do computador.
4. Com o ok da pessoa, publique, rode `gh workflow run quadro-de-videos.yml` e veja se terminou bem.

Avise o que vale para o caso dela:

- **GitHub Pages:** a gravação automática não publica o Pages sozinha, por regra do GitHub. Vercel, Netlify e Cloudflare publicam. No Pages, atualize pelo computador.
- **Instagram:** a chave do GitHub não se renova lá. Uma vez por mês, rode `redes` no computador e repita o passo 3.
- YouTube e TikTok às vezes barram o GitHub. O quadro fica com a leitura anterior e diz o motivo.
- Cada atualização é uma publicação do site: quatro por dia.

## Sem site, ou em construtor fechado

Crie um projeto só para o quadro: uma pasta com git, `site.pasta` nela mesma e `"caminho": "/"`. Publique numa hospedagem grátis ligada ao GitHub, como Cloudflare Pages ou Netlify. A conta é da pessoa: ela cria e entra. O endereço vem de graça (`nome.pages.dev`), e quem tem domínio pode apontar um subdomínio, como `quadro.meusite.com`.
