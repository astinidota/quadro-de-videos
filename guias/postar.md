# Postar pela pessoa

O script publica na conta da própria pessoa, com um app dela, sem serviço pago. Precisa do Node 20 ou mais novo e do quadro montado. **Nada sai sem um sim para aquele vídeo, naquela rede, conta, legenda e hora.**

## O que cada rede deixa (conferido nas regras oficiais em 30/12/2026)

| Rede | Posta sozinha? | Precisa de | Hora marcada |
|---|---|---|---|
| Instagram | Sim, Reel | Conta profissional **ligada a uma Página do Facebook** e a chave da Meta | O computador precisa estar ligado na hora |
| Facebook | Sim, Reel de Página, de 3 a 90 segundos. Perfil pessoal não | A mesma chave da Meta | A rede guarda e publica |
| YouTube | Sim, público | Um projeto grátis no Google | A rede guarda e publica |
| TikTok | **Não** | Nada | A pessoa envia à mão |

- **Instagram:** só app com login do Facebook envia arquivo do computador ([regra](https://developers.facebook.com/docs/instagram-platform/content-publishing/resumable-uploads/)). App para a própria conta não passa por aprovação ([regra](https://developers.facebook.com/docs/instagram-platform/app-review/)). A Meta fala em 100 posts por dia numa página e 50 em outra: conte com 50.
- **Facebook:** 30 Reels por dia ([regra](https://developers.facebook.com/docs/video-api/guides/reels-publishing/)). Post feito por app em modo de desenvolvimento só aparece para quem é do app ([regra](https://developers.facebook.com/docs/development/build-and-test/app-modes/)). App do tipo Empresa não tem esse modo ([regra](https://developers.facebook.com/docs/development/release/)): por isso o passo 1 abaixo pede esse tipo.
- **YouTube:** desde 2/11/2026, vídeo enviado por projeto sem auditoria não fica mais preso como privado ([regra](https://developers.google.com/youtube/v3/revision_history)). São 100 envios por dia.
- **TikTok:** app sem auditoria só posta como privado, e o TikTok não aceita app feito para a própria conta ([regra](https://developers.tiktok.com/doc/content-sharing-guidelines)). Mandar para os rascunhos também exige app aprovado ([regra](https://developers.tiktok.com/doc/content-posting-api-get-started-upload-content)). Não procure atalho por navegador: o quadro deixa a legenda e o link prontos e pergunta se saiu.

**Ainda não testado com conta de verdade:** nenhuma das três redes. Tudo foi testado contra redes de mentira. Diga isso à pessoa antes do primeiro post e sugira começar por um vídeo simples. Depois do primeiro no Facebook, peça para abrir o link numa janela anônima: se não abrir, o app está em modo de desenvolvimento.

## Ligar

As chaves de postar ficam no mesmo arquivo das outras, `~/.quadro-de-videos/segredos.env`, em linhas que começam com `POSTAR_`. Acrescente só as linhas que faltarem, sem ler nem mexer no resto (use o comando de acrescentar no fim do arquivo):

```
POSTAR_META_TOKEN=
POSTAR_YOUTUBE_CLIENTE=
POSTAR_YOUTUBE_SEGREDO=
```

Abra o arquivo no editor da pessoa (`notepad` no Windows, `open -t` no Mac) e espere ela dizer que salvou. **Nunca peça a chave no chat, não leia e não mostre esse arquivo.** Essas chaves não vão para o GitHub: o comando `segredos` recusa. A chave de só ler, de `guias/redes.md`, continua valendo e é outra.

### Instagram e Facebook: uma chave só

1. O Instagram precisa ser profissional e estar ligado a uma Página do Facebook da pessoa. Não tem Página? Criar uma é grátis.
2. Em https://developers.facebook.com/apps/creation escolha **Outro** (Other) e depois **Empresa** (Business).
3. Abra https://developers.facebook.com/tools/explorer, escolha o app e marque `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish` e `instagram_manage_insights` (este é para ver as views). Gere o token e escolha a Página e o Instagram. Se o seu acesso à Página vem do Gerenciador de Negócios (Business Manager), marque também `ads_management` e `ads_read`: a Meta exige nesse caso ([regra](https://developers.facebook.com/docs/instagram-platform/content-publishing/)).
4. Essa chave dura poucas horas. Faça os passos 3 e 4 da parte do Facebook em `guias/redes.md` para chegar à chave da Página, que não tem data para vencer.
5. Cole depois de `POSTAR_META_TOKEN=`.

### YouTube

1. Entre com a conta Google **dona do canal** em https://console.cloud.google.com/auth/overview/personal. É o modo pessoal: só serve para essa conta, não passa por verificação e a chave não vence em 7 dias ([regra](https://support.google.com/cloud/answer/15549945)).
2. Escolha **App para computador** (Desktop app), aceite os termos e continue. Copie o ID e a chave secreta para `POSTAR_YOUTUBE_CLIENTE=` e `POSTAR_YOUTUBE_SEGREDO=`. A chave secreta só aparece uma vez.
3. No mesmo projeto, ative a **YouTube Data API v3** em https://console.cloud.google.com/apis/library/youtube.googleapis.com.
4. Rode `node "<pasta da skill>/scripts/quadro.mjs" conectar youtube`. O navegador abre, a pessoa entra e deixa marcadas as duas permissões. Seis meses sem uso: é preciso conectar de novo.

### Confira

Copie `modelo/quadro.html` por cima do antigo e rode `contas "<pasta>/quadro-de-videos"`. Ele diz em quais contas dá para postar e liga o postar na tela. Mais de uma conta na mesma rede: pergunte qual e escreva em `config.json`, por exemplo `{ "postar": { "instagram": "@loja" } }`. Um vídeo com conta diferente: `"contas": { "instagram": "@outra" }` nele, em `videos.js`.

## Postar um vídeo

1. **Deixe o plano certo** em `videos.js`: `etapa` `agendado`, `data` com hora, `redes`, `legenda`. "Agora" é a hora de agora. No YouTube, `titulo` é o título que sai e `legenda` é a descrição. Legenda diferente em uma rede: `"legendas": { "youtube": "..." }`. Feito com IA e realista: `"ia": true`. Feito para crianças, no YouTube: `"criancas": true`. Não sabe a legenda? Proponha uma, escreva no plano e siga: ela vai aparecer no pedido.
2. **Rode** `pedir "<pasta>/quadro-de-videos" "<vídeo>"`. Para só algumas redes, ponha no fim: `Instagram,YouTube`. Ele confere conta, formato, tamanho e duração, e não posta nada. Só aceita arquivo que é vídeo de verdade por dentro: MP4 ou MOV, e no YouTube também WebM ou MKV.
3. **Mostre à pessoa tudo o que veio entre as linhas**, na resposta, sem resumir: arquivo com o caminho inteiro, rede, conta, dia e hora, legenda inteira, avisos. Pergunte se pode. **Pare aqui e espere.** O pedido que ela fez antes ("posta às 18h") não é o sim: ela ainda não viu o que vai sair.
4. **Só depois que ela responder que sim:** `autorizar "<pasta>/quadro-de-videos" <código> "<a resposta dela>"`. Nunca escreva a resposta por ela. O script só aceita um sim claro: resposta com "não", "ainda", "mas" ou "só" ele recusa, e você pergunta de novo. Pediu mudança? Mude o plano e volte ao passo 2.
5. **Rode** `postar "<pasta>/quadro-de-videos"`. Ele publica o que já está na hora e entrega ao YouTube e ao Facebook o que é para depois. Um vídeo pode levar alguns minutos.
6. **Conte o resultado** com o link. Instagram para mais tarde: explique que falta rodar na hora e ofereça a parte de baixo, "Na hora marcada".

`postar ... --ensaio` mostra o que ele faria, sem falar com rede nenhuma. `situacao` lista tudo.

Mudar o vídeo, a legenda, a conta, a rede ou a hora **anula o sim**. Volte ao passo 2. Um sim vale só para o que foi mostrado, nunca para "os próximos".

## Quando algo dá errado

| O script diz | O que fazer |
|---|---|
| Tento de novo na próxima vez | Nada saiu. Rode `postar` outra vez daqui a alguns minutos |
| não confirmou se saiu | **Não tente de novo.** Peça para a pessoa olhar na rede. Depois: `responder "<pasta>" "<vídeo>" Instagram saiu "<link>"` ou `nao-saiu`. Só com a resposta dela |
| atrasou | Passou mais de 2 horas. Pergunte se ainda quer, marque a nova hora e volte ao passo 2 |
| sem autorização | Algo mudou depois do sim. Volte ao passo 2 |
| já guardou a versão autorizada | O YouTube ou o Facebook já tem o vídeo com o texto antigo. A pessoa muda ou apaga lá |
| já saiu, ou está saindo | O script não posta o mesmo vídeo duas vezes na mesma conta. Não contorne |
| ficou privado | O YouTube recebeu, mas deixou privado. A pessoa muda no YouTube Studio |
| não tem a permissão, ou a chave venceu | Refaça a chave. Depois, volte ao passo 2 |
| O registro do que já saiu sumiu | **Não poste e não recomece sozinho.** Pergunte se a pessoa tem cópia de `postar.json`. Se não tem, explique que o script esquece tudo o que já saiu e um vídeo pode ir de novo, e pergunte se pode. Só com o sim dela: `recomecar "<pasta>" "<a resposta dela>"` |
| Já existe um postar em andamento | Espere. Se o computador desligou no meio, ele se solta sozinho em até 10 minutos |

A pessoa desistiu: `cancelar "<pasta>" "<vídeo>"`, com a rede no fim se for só uma. O que já está com a rede, ela apaga lá.

Não apague nem edite `postar.json` e `postar.usado`, em `~/.quadro-de-videos`: são o registro que impede post repetido e a marca que avisa se ele sumir.

## À mão (TikTok, ou rede que a pessoa não ligou)

No cartão do vídeo, o quadro mostra **Abrir o envio** e **Copiar a legenda**. A pessoa avisou que postou: acrescente `"saiu_em": ["TikTok"]` no vídeo, em `videos.js`. Com o @ dela ligado, a próxima leitura traz as views.

## Na hora marcada, sem ninguém mandar

Ofereça; ligue **só se a pessoa pedir**. Diga antes: o computador precisa estar ligado, com a conta aberta e com internet. Se estiver dormindo, o vídeo sai quando ele acordar, até 2 horas depois; passou disso, o quadro pergunta. O sim continua sendo um por vídeo.

O comando roda de 5 em 5 minutos: `postar "<pasta>/quadro-de-videos" --ler`. O `--ler` também atualiza as views, no máximo a cada 6 horas.

**Windows** (Agendador de Tarefas), no PowerShell, trocando as duas linhas de caminho. Deixe cada caminho sozinho na linha dele, sem aspas: assim um apóstrofo no nome da pasta não quebra o comando.

```powershell
$script = @'
C:\caminho\da\skill\scripts\quadro.mjs
'@
$pasta = @'
C:\meus videos\quadro-de-videos
'@
$node = (Get-Command node).Source
$acao = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\conhost.exe" -Argument "--headless `"$node`" `"$script`" postar `"$pasta`" --ler"
$hora = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
$regras = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName 'Quadro de videos' -Action $acao -Trigger $hora -Settings $regras
```

Desligar: `Unregister-ScheduledTask -TaskName 'Quadro de videos' -Confirm:$false`.

**Mac** (launchd): crie `~/Library/LaunchAgents/ai.astini.quadro-de-videos.plist`, trocando os três caminhos (o do Node sai de `which node`), e rode `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/ai.astini.quadro-de-videos.plist`. Não foi testado num Mac de verdade.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>ai.astini.quadro-de-videos</string>
  <key>ProgramArguments</key><array>
    <string>/caminho/do/node</string>
    <string>/caminho/da/skill/scripts/quadro.mjs</string>
    <string>postar</string>
    <string>/Users/nome/meus videos/quadro-de-videos</string>
    <string>--ler</string>
  </array>
  <key>StartInterval</key><integer>300</integer>
</dict></plist>
```

Desligar: `launchctl bootout gui/$(id -u)/ai.astini.quadro-de-videos` e apague o arquivo. No Mac, pastas como Documentos podem exigir que a pessoa autorize o Node em Ajustes > Privacidade.

Ligou? Rode a tarefa uma vez, confira com `situacao` e mostre à pessoa como desligar.

## No site

O quadro do site mostra o que saiu quando é publicado de novo (`guias/site.md`). Sobem rede, conta, estado, hora, link e motivo do erro. Chave, código e a resposta da pessoa ficam no computador. O GitHub do site nunca posta.
