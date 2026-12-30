# Ligar as redes

O script `scripts/quadro.mjs` (na pasta da skill) lê as redes e grava `posts.js` ao lado do quadro. Só lê: não posta, não comenta, não apaga. Para postar, a chave é outra (`guias/postar.md`). Precisa do Node 20 ou mais novo (`node -v`). Não tem? Peça à pessoa para instalar em https://nodejs.org. Sem Node o quadro continua funcionando, só com o plano.

Sem `quadro-de-videos/videos.js` ainda? Se há vídeos na pasta, monte o quadro primeiro, pelo SKILL.md. Se a pessoa só quer ver as redes, copie a tela e escreva `videos.js` com `"videos": []`.

## YouTube e TikTok: só o @

1. Escreva o @ em `quadro-de-videos/config.json`. O arquivo já existe? Mude só essa parte.

   ```json
   { "redes": { "youtube": ["@canal"], "tiktok": ["@perfil"] } }
   ```

2. Copie `modelo/quadro.html` por cima de `quadro-de-videos/quadro.html`: quadro antigo não mostra as redes.
3. Rode `node "<pasta da skill>/scripts/quadro.mjs" redes "<pasta>/quadro-de-videos"`.
4. Abra a tela e conte em até 4 linhas: o que cada conta trouxe e o que não deu, com o motivo que o script escreveu.

Pode haver mais de um @ por rede. A cada leitura vêm os 15 vídeos mais novos do YouTube e uns 10 do TikTok. O quadro guarda 90 dias, então ele enche com o tempo. O YouTube não mostra seguidores por esse caminho.

## Instagram: uma chave grátis da Meta

Serve para conta profissional (empresa ou criador, grátis, muda nas configurações do Instagram). Não precisa de Página do Facebook nem de aprovação da Meta quando a conta é da própria pessoa. Passe estes passos, um de cada vez se ela preferir:

1. Entre em https://developers.facebook.com com o seu Facebook e clique em **Criar app** (Create App).
2. Se perguntar o tipo, escolha **Outro** (Other) e depois **Empresa** (Business). Se mostrar uma lista de usos, escolha o do Instagram. O nome do app é livre.
3. No painel do app, no Instagram, clique em **Configurar** (Set up) e abra **Configuração da API com login do Instagram** (API setup with Instagram login).
4. Adicione a sua conta, que precisa ser pública. Clique em **Gerar token** (Generate token), entre no Instagram e aceite. Aceite só `instagram_business_basic` e `instagram_business_manage_insights`: chave que também posta não pode ir para o GitHub do site.
5. Copie a chave e cole no arquivo de segredos (abaixo), depois de `INSTAGRAM_TOKEN=`. Duas contas: separe as chaves com vírgula.

O Instagram recusou a conta no passo 4? No painel, em **Funções do app** (App roles), convide a conta como testadora do Instagram, e aceite o convite no Instagram, em Configurações > Apps e sites.

A chave vale 60 dias. O comando `redes` renova sozinho sempre que roda, depois das primeiras 24 horas. Dois meses sem rodar: é preciso gerar outra.

## Facebook: o caminho mais difícil

Avise antes: são mais telas, e só vale a pena para quem tem views em Página. A chave lê os Reels da Página e, se houver, o Instagram ligado a ela.

1. Use o mesmo app. Abra https://developers.facebook.com/tools/explorer e escolha o app.
2. Em permissões, marque `pages_show_list` e `pages_read_engagement`. Quer também o Instagram ligado à Página? Marque `instagram_basic` e `instagram_manage_insights`. Gere o token e escolha as suas Páginas.
3. Essa chave dura poucas horas. Cole em https://developers.facebook.com/tools/debug/accesstoken e clique em **Estender token de acesso** (Extend Access Token). A nova vale 60 dias.
4. Volte ao Explorer, cole a chave de 60 dias e, no campo **Usuário ou Página**, escolha a Página. A chave que aparece agora é a da Página e não tem data para vencer. Confira na ferramenta do passo 3.
5. Cole depois de `META_TOKEN=`. Tem várias Páginas? Use a chave de 60 dias do passo 3: ela lê todas, mas precisa ser refeita a cada dois meses.

## O arquivo de segredos

Fica em `~/.quadro-de-videos/segredos.env` (no Windows, `C:\Users\NOME\.quadro-de-videos\segredos.env`), fora da pasta dos vídeos e do site.

1. **Só se ele não existir**, crie com este conteúdo:

   ```
   # Cole cada chave depois do sinal de igual, salve e feche.
   INSTAGRAM_TOKEN=
   META_TOKEN=
   ```

2. Abra para a pessoa no editor do computador (`notepad` no Windows, `open -t` no Mac) e espere ela dizer que salvou.
3. Rode o comando `redes`.

**Nunca peça a chave no chat, não leia e não mostre esse arquivo**, nem para conferir. O script diz se a chave funcionou. Se a pessoa colar uma chave na conversa, não use: diga para apagar essa no painel da Meta e gerar outra.

## Quando algo não vem

| O script diz | O que fazer |
|---|---|
| a rede não mostrou as views | Falta `instagram_business_manage_insights` (ou `instagram_manage_insights`). Gere a chave de novo com ela |
| a chave venceu ou foi cancelada | Gere outra e cole no lugar |
| a chave não tem a permissão | Compare as permissões com a lista daqui |
| canal não encontrado | Confira o @ no endereço do perfil |
| o TikTok não mostrou os vídeos | Perfil privado, sem vídeo, ou o TikTok barrou agora. Tente mais tarde |

Rede que falha não apaga o que já foi lido. Não invente número: o que não veio aparece como não lido.

As telas da Meta mudam de nome. Se um botão não estiver onde o guia diz, confira em https://developers.facebook.com/docs/instagram-platform e siga pelo que a pessoa está vendo.
