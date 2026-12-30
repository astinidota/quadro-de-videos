#!/usr/bin/env node
// Quadro de vídeos, skill grátis de astini.ai. Licença MIT. Node 20 ou mais novo, sem instalar nada.
//
//   node quadro.mjs redes <pasta-do-quadro>          lê as redes e grava posts.js
//   node quadro.mjs site <pasta-do-quadro>           monta o quadro com senha na pasta do site (config.json)
//   node quadro.mjs automatico <pasta-do-quadro>     põe no repositório do site a atualização a cada 6 horas
//   node quadro.mjs segredos <pasta-do-quadro> [redes]  manda a senha ao GitHub do site, sem mostrar; com "redes", manda as chaves também
//   node quadro.mjs nuvem <pasta-do-quadro-no-site>  usado pelo GitHub: relê as redes e grava de novo com senha
//
//   Postar (guias/postar.md). O código fica em postar.mjs, que nunca vai para o GitHub do site:
//   node quadro.mjs conectar youtube | contas | pedir | autorizar | postar | situacao | cancelar | responder | recomecar
//
// As chaves ficam em ~/.quadro-de-videos/segredos.env, fora da pasta dos vídeos e do site. Este arquivo só lê as redes.
import { createCipheriv, createDecipheriv, createHash, pbkdf2Sync, randomBytes, randomInt } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const CASA = process.env.QUADRO_CASA || path.join(homedir(), ".quadro-de-videos");
export const SEGREDOS = path.join(CASA, "segredos.env");
const DIA = 864e5, DIAS_GUARDADOS = 90, POSTS_COM_CAPA = 60, PUBLICADOS_COM_CAPA = 12, CAPA_MAXIMA = 1.5e6;
const META = "https://graph.facebook.com/v25.0", INSTAGRAM = "https://graph.instagram.com/v25.0";
const NAVEGADOR = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36", "Accept-Language": "pt-BR,pt;q=0.9", Cookie: "SOCS=CAI" };

export class Aviso extends Error {}
export const parar = (m) => { throw new Aviso(m); };

// ---------------------------------------------------------------- arquivos

export const lerJson = (f, padrao) => {
  if (!existsSync(f)) return padrao;
  try { return JSON.parse(readFileSync(f, "utf8").replace(/^\uFEFF/, "")); } catch (e) { return parar(`${path.basename(f)} tem um erro de escrita: ${e.message}`); }
};
/** videos.js e posts.js são "window.NOME = {json};": lidos como JSON, nunca executados. */
export function lerJs(f, nome) {
  if (!existsSync(f)) return null;
  const m = new RegExp(`window\\.${nome}\\s*=\\s*([\\s\\S]*?);?\\s*$`).exec(readFileSync(f, "utf8"));
  try { return JSON.parse(m[1]); } catch { return parar(`${path.basename(f)} não está no formato certo. Confira se depois de "window.${nome} =" vem JSON válido.`); }
}
/** Troca o arquivo de uma vez: quem lê no meio da gravação nunca pega metade. */
export function gravar(f, conteudo, opcoes) {
  writeFileSync(`${f}.novo`, conteudo, opcoes);
  renameSync(`${f}.novo`, f);
}
export function lerSegredos() {
  const r = {};
  if (existsSync(SEGREDOS)) for (const l of readFileSync(SEGREDOS, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*["']?(.*?)["']?\s*$/.exec(l);
    // Duas linhas INSTAGRAM_TOKEN são duas contas.
    if (m && m[2]) r[m[1]] = m[1] === "INSTAGRAM_TOKEN" && r[m[1]] ? `${r[m[1]]},${m[2]}` : m[2];
  }
  for (const k of ["QUADRO_SENHA", "INSTAGRAM_TOKEN", "META_TOKEN"]) if (process.env[k]) r[k] = process.env[k].trim();
  return r;
}
export function guardarSegredo(nome, valor) {
  mkdirSync(path.dirname(SEGREDOS), { recursive: true, mode: 0o700 });
  const linhas = existsSync(SEGREDOS) ? readFileSync(SEGREDOS, "utf8").replace(/\s+$/, "").split(/\r?\n/) : [];
  const dele = (l) => new RegExp(`^\\s*${nome}\\s*=`).test(l), onde = linhas.findIndex(dele);
  if (onde < 0) linhas.push(`${nome}=${valor}`); else linhas[onde] = `${nome}=${valor}`;
  gravar(SEGREDOS, linhas.filter((l, i) => i === onde || onde < 0 || !dele(l)).join("\n") + "\n", { mode: 0o600 });
}
/** O arquivo cifrado fica num endereço público: senha curta seria descoberta por tentativa. Por isso ela é sorteada. */
function senhaDoQuadro() {
  const s = lerSegredos().QUADRO_SENHA;
  if (s) return s.length >= 16 && new Set(s.toLowerCase()).size >= 8 ? s : parar("A QUADRO_SENHA precisa ter 16 letras ou mais, com pelo menos 8 diferentes. Apague a linha dela em segredos.env para eu sortear outra.");
  const letras = "abcdefghjkmnpqrstuvwxyz23456789";
  const nova = Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => letras[randomInt(letras.length)]).join("")).join("-");
  guardarSegredo("QUADRO_SENHA", nova);
  return nova;
}

// ---------------------------------------------------------------- cofre: "QDV1" + sal (16) + iv (12) + AES-256-GCM do gzip
//
// São dois arquivos com a mesma senha: dados.bin (plano e números, pequeno, muda sempre) e capas.bin (imagens, pesado, muda
// pouco). Separados, a atualização de 6 em 6 horas não engorda o repositório com as mesmas imagens trancadas de novo.

const VOLTAS = 600_000;
const chaveDe = (senha, sal) => pbkdf2Sync(senha.normalize("NFKC"), sal, VOLTAS, 32, "sha256");
/** O sal pode se repetir entre gravações da mesma senha (o celular não refaz a conta); o iv é sempre novo. */
export function trancar(dados, senha, sal = randomBytes(16)) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", chaveDe(senha, sal), iv);
  return Buffer.concat([Buffer.from("QDV1"), sal, iv, c.update(gzipSync(JSON.stringify(dados))), c.final(), c.getAuthTag()]);
}
export function destrancar(b, senha) {
  if (b.length < 50 || b.subarray(0, 4).toString("latin1") !== "QDV1") parar("O arquivo de dados que está no site não é um quadro meu, ou veio cortado.");
  try {
    const d = createDecipheriv("aes-256-gcm", chaveDe(senha, b.subarray(4, 20)), b.subarray(20, 32));
    d.setAuthTag(b.subarray(-16));
    return JSON.parse(gunzipSync(Buffer.concat([d.update(b.subarray(32, -16)), d.final()])).toString());
  } catch { return parar("A senha guardada não abre o quadro que já está no site. Trocou de senha? Apague dados.bin e capas.bin da pasta do quadro no site e rode de novo."); }
}
const salDe = (f) => (existsSync(f) && statSync(f).size >= 50 ? readFileSync(f).subarray(4, 20) : undefined);
function lerSite(pasta, senha) {
  const [dados, capas] = ["dados.bin", "capas.bin"].map((n) => path.join(pasta, n));
  if (!existsSync(dados)) return null;
  return { ...destrancar(readFileSync(dados), senha), capas: existsSync(capas) ? destrancar(readFileSync(capas), senha).capas : {} };
}
const digitais = (capas) => Object.entries(capas).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => k + createHash("sha1").update(v).digest("hex")).join();
/** capas.bin só é regravado quando alguma imagem mudou. */
function gravarSite(pasta, { capas, ...dados }, senha, capasAntes) {
  const f = path.join(pasta, "dados.bin"), g = path.join(pasta, "capas.bin"), sal = salDe(f), b = trancar(dados, senha, sal);
  if (!existsSync(g) || !capasAntes || digitais(capas) !== digitais(capasAntes)) gravar(g, trancar({ capas }, senha, b.subarray(4, 20)));
  gravar(f, b);
  return b.length + statSync(g).size;
}

// ---------------------------------------------------------------- redes

async function pedir(url, opcoes = {}) {
  for (let vez = 1; ; vez++) {
    try {
      const r = await fetch(url, { ...opcoes, signal: AbortSignal.timeout(20_000) });
      if (r.status >= 500 && vez < 3) throw new Error(`HTTP ${r.status}`);
      return r;
    } catch (e) {
      // A mensagem de erro do fetch pode trazer o endereço, e o da renovação do Instagram leva a chave.
      if (vez >= 3) throw new Error(e.name === "TimeoutError" ? "a rede demorou demais" : "sem resposta da rede");
      await new Promise((ok) => setTimeout(ok, vez * 800));
    }
  }
}
/** Tira de qualquer mensagem as chaves guardadas e tudo que tenha cara de chave. */
export const semChave = (t) => {
  let r = String(t);
  for (const v of Object.values(lerSegredos())) for (const x of v.split(",")) if (x.trim().length > 7) r = r.replaceAll(x.trim(), "…");
  return r.replace(/[\w-]{40,}/g, "…");
};
const chaveVencida = () => Object.assign(new Error("a chave não serve"), { codigo: 190 });
/** A chave vai no cabeçalho, nunca no endereço, e um desvio para outro lugar não é seguido: ele levaria a chave junto. */
async function daMeta(endereco, campos, token) {
  // Letra que não cabe no cabeçalho: não é uma chave da Meta.
  if (/[^\x21-\x7e]/.test(token ?? "")) throw chaveVencida();
  const r = await pedir(`${endereco}?${new URLSearchParams(campos)}`, { redirect: "manual", ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}) });
  if (r.status >= 300 && r.status < 400) throw new Error("a Meta mandou para outro endereço, então parei");
  const j = await r.json().catch(() => null);
  if (!j) throw new Error(r.ok ? "a Meta respondeu algo que eu não entendi" : `HTTP ${r.status}`);
  if (j.error || !r.ok) {
    const c = j.error?.code;
    const e = new Error([10, 200, 210, 220].includes(c) ? "a chave não tem a permissão que falta aqui" : [4, 17, 32, 613].includes(c) ? "a Meta pediu para esperar um pouco, foram leituras demais" : semChave(j.error?.message ?? `HTTP ${r.status}`));
    e.codigo = c;
    throw e;
  }
  return j;
}
const tituloDoPost = (t) => {
  const linhas = String(t ?? "").split("\n").map((l) => l.replace(/#[\p{L}\p{N}_]+/gu, "").trim()).filter(Boolean);
  const l = linhas[0] ?? "";
  return l.length > 110 ? l.slice(0, 107).trimEnd() + "…" : l;
};
const doXml = (t) => t.replace(/&(lt|gt|quot|apos|amp|#\d{1,6});/g, (_, c) => ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[c] ?? String.fromCodePoint(+c.slice(1)));
/** Aceita "nome", "@nome" ou o endereço do perfil, mesmo com /videos ou ?lang no fim. */
export const arroba = (c) => /@([^\s/?#@]+)/.exec(c)?.[1] ?? String(c).trim().replace(/[?#].*$/, "").replace(/\/+$/, "").replace(/^.*\//, "");
const canalPeloId = (c) => /(?:^|\/)(UC[\w-]{22})(?=$|[/?#])/.exec(c)?.[1];
const numero = (n) => (Number.isFinite(Number(n)) && n !== null && n !== undefined && n !== "" ? Number(n) : null);

export function lerFeedDoYouTube(xml) {
  const um = (t, re) => re.exec(t)?.[1];
  return xml.split("<entry>").slice(1).flatMap((e) => {
    const id = um(e, /<yt:videoId>([\w-]+)</), em = Date.parse(um(e, /<published>([^<]+)</));
    if (!id || !Number.isFinite(em)) return [];
    return [{ id, titulo: tituloDoPost(doXml(um(e, /<title>([^<]*)</) ?? "")), em: new Date(em).toISOString(), link: `https://www.youtube.com/watch?v=${id}`, views: numero(um(e, /<media:statistics views="(\d+)"/)), imagem: [`https://i.ytimg.com/vi/${id}/hq720.jpg`, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`] }];
  });
}
async function doYouTube(conta, ids) {
  let id = canalPeloId(conta) ?? ids[conta];
  if (!id) {
    const r = await pedir(`https://www.youtube.com/@${encodeURIComponent(arroba(conta))}`, { headers: NAVEGADOR });
    if (r.status === 404) throw new Error("canal não encontrado, confira o @");
    const pagina = await r.text();
    id = (/"externalId":"(UC[\w-]{22})"/.exec(pagina) ?? /youtube\.com\/channel\/(UC[\w-]{22})/.exec(pagina))?.[1];
    if (!id) throw new Error("não achei o canal");
    ids[conta] = id;
  }
  const r = await pedir(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`, { headers: NAVEGADOR });
  if (!r.ok) throw new Error(`o YouTube não mostrou os vídeos (HTTP ${r.status})`);
  const xml = await r.text();
  if (!xml.includes("<feed")) throw new Error("o YouTube respondeu algo que eu não entendi");
  return [{ rede: "youtube", conta: canalPeloId(conta) ? doXml(/<title>([^<]*)</.exec(xml)?.[1] ?? conta) : "@" + arroba(conta), link: `https://www.youtube.com/channel/${id}`, seguidores: null, posts: lerFeedDoYouTube(xml) }];
}

export function lerPaginaDoTikTok(html, nome) {
  const bruto = /<script id="__FRONTITY_CONNECT_STATE__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
  const todos = bruto ? JSON.parse(bruto).source?.data ?? {} : {};
  const d = todos[Object.keys(todos).find((k) => k.toLowerCase() === `/embed/@${nome.toLowerCase()}`)];
  if (!d?.videoList) throw new Error("o TikTok não mostrou os vídeos desta conta");
  return {
    seguidores: numero(d.userInfo?.followerCount),
    // O número do vídeo no TikTok guarda a hora em que ele saiu.
    posts: d.videoList.filter((v) => !v.privateItem && /^\d{15,20}$/.test(v.id)).map((v) => ({ id: String(v.id), titulo: tituloDoPost(v.desc), em: new Date(Number(BigInt(v.id) >> 32n) * 1000).toISOString(), link: `https://www.tiktok.com/@${nome}/video/${v.id}`, views: numero(v.playCount), imagem: v.coverUrl ?? null })),
  };
}
async function doTikTok(conta) {
  const nome = arroba(conta), r = await pedir(`https://www.tiktok.com/embed/@${encodeURIComponent(nome)}`, { headers: NAVEGADOR });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return [{ rede: "tiktok", conta: "@" + nome, link: `https://www.tiktok.com/@${nome}`, ...lerPaginaDoTikTok(await r.text(), nome) }];
}

const viewsDe = (i) => numero(i?.data?.[0]?.values?.[0]?.value ?? i?.data?.[0]?.total_value?.value);
async function lerInstagram(base, id, token, conta) {
  const campos = "id,caption,timestamp,permalink,media_type,thumbnail_url";
  const pegar = (extra) => daMeta(`${base}/${id}/media`, { fields: campos + extra, limit: "50" }, token);
  let lista;
  try { lista = await pegar(",insights.metric(views)"); } catch (e) {
    if (e.codigo === 190) throw e;
    // Um post antigo que não aceita a métrica derruba a lista inteira: pede sem ela e depois um por um.
    lista = await pegar("");
    let falhas = 0;
    for (const p of lista.data ?? []) {
      if (p.media_type !== "VIDEO" || falhas > 2) continue;
      try { p.insights = await daMeta(`${base}/${p.id}/insights`, { metric: "views" }, token); falhas = 0; } catch { falhas++; }
    }
  }
  const posts = (lista.data ?? []).filter((p) => p.media_type === "VIDEO").map((p) => ({ id: String(p.id), titulo: tituloDoPost(p.caption), em: new Date(p.timestamp).toISOString(), link: p.permalink ?? null, views: viewsDe(p.insights), imagem: p.thumbnail_url ?? null }));
  return { rede: "instagram", conta: "@" + conta.username, link: `https://www.instagram.com/${conta.username}/`, seguidores: numero(conta.followers_count), ...(posts.length && posts.every((p) => p.views === null) ? { estado: "sem_views" } : {}), posts };
}
/** Chave do "login do Instagram": uma por conta, criada no painel da Meta. Vale 60 dias e é renovada aqui. */
async function doInstagram(token, renovar) {
  const eu = await daMeta(`${INSTAGRAM}/me`, { fields: "user_id,username,followers_count" }, token);
  const conta = await lerInstagram(INSTAGRAM, "me", token, eu);
  if (renovar) {
    // Única chamada com a própria chave no endereço: a Meta só documenta a renovação assim, com access_token obrigatório ali.
    // https://developers.facebook.com/docs/instagram-platform/reference/refresh_access_token
    try { renovar((await daMeta("https://graph.instagram.com/refresh_access_token", { grant_type: "ig_refresh_token", access_token: token })).access_token); } catch { /* chave com menos de 24 horas ainda não renova */ }
  }
  return [conta];
}
/** Só vira link o que é mesmo do facebook.com. A Meta costuma mandar só o fim do endereço. */
export function linkDoFacebook(u) {
  try { const l = new URL(u, "https://www.facebook.com"); return u && l.protocol === "https:" && !l.port && !l.username && /(^|\.)facebook\.com$/.test(l.hostname) ? l.href : null; } catch { return null; }
}
const falha = (e) => (e.codigo === 190 ? { estado: "chave", motivo: "a chave venceu ou foi cancelada" } : { estado: "falhou", motivo: e.message });
const DA_PAGINA = "id,name,followers_count,instagram_business_account{id,username,followers_count}";
/** Chave do Facebook: a de uma Página (não vence) ou a da pessoa (60 dias, lê todas as Páginas). Traz junto o Instagram ligado a elas. */
async function daPaginaDoFacebook(token) {
  let paginas;
  try { paginas = (await daMeta(`${META}/me/accounts`, { fields: DA_PAGINA + ",access_token", limit: "50" }, token)).data ?? []; } catch (e) {
    // Código 100: "accounts" não existe quando a chave já é da própria Página.
    if (e.codigo !== 100) throw e;
    paginas = [{ ...(await daMeta(`${META}/me`, { fields: DA_PAGINA }, token)), access_token: token }];
  }
  if (!paginas.length) throw new Error("a chave não dá acesso a nenhuma Página");
  const contas = [];
  for (const p of paginas) {
    const base = { rede: "facebook", conta: p.name, link: `https://www.facebook.com/${p.id}`, seguidores: numero(p.followers_count), posts: [] };
    try {
      const l = await daMeta(`${META}/${p.id}/video_reels`, { fields: "id,description,created_time,permalink_url,views,picture", limit: "50" }, p.access_token);
      contas.push({ ...base, posts: (l.data ?? []).map((v) => ({ id: String(v.id), titulo: tituloDoPost(v.description), em: new Date(v.created_time).toISOString(), link: linkDoFacebook(v.permalink_url), views: numero(v.views), imagem: v.picture ?? null })) });
    } catch (e) { contas.push({ ...base, ...falha(e) }); }
    const ig = p.instagram_business_account;
    if (ig) try { contas.push(await lerInstagram(META, ig.id, p.access_token, ig)); } catch (e) { contas.push({ rede: "instagram", conta: "@" + ig.username, link: `https://www.instagram.com/${ig.username}/`, seguidores: numero(ig.followers_count), posts: [], ...falha(e) }); }
  }
  return contas;
}

export const lista = (v) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => String(x).trim()).filter(Boolean);

const nomeDaConta = (c) => `${c.rede}:${c.conta.toLowerCase()}`;
const leu = (c) => c.estado === "ok" || c.estado === "sem_views";
/** Rede que falha não apaga o que já foi lido, e post que saiu da lista curta da rede continua no histórico por 90 dias. */
export function juntarLeitura(novas, antigas, agora) {
  const desde = new Date(agora - DIAS_GUARDADOS * DIA).toISOString(), antes = new Map(antigas.map((c) => [nomeDaConta(c), c]));
  return novas.map((c) => {
    const a = antes.get(nomeDaConta(c)), novos = new Map(c.posts.map((p) => [p.id, { ...p }]));
    // A lista vem do mais novo ao mais velho: post que sumiu do meio dela foi apagado na rede. O TikTok põe os fixados na frente, então lá não dá para saber.
    const fim = leu(c) && c.rede !== "tiktok" && c.posts.length ? c.posts.reduce((m, p) => (p.em < m ? p.em : m), "9") : "9";
    for (const p of a?.posts ?? []) {
      const n = novos.get(p.id);
      if (n) { n.views ??= p.views; if (p.capa) n.capa = p.capa; } else if (p.em < fim) novos.set(p.id, p);
    }
    return { ...c, lido_em: c.lido_em ?? a?.lido_em, seguidores: c.seguidores ?? a?.seguidores ?? null, posts: [...novos.values()].filter((p) => p.em >= desde).sort((x, y) => (x.em < y.em ? 1 : -1)) };
  });
}
/** Entre a leitura do computador e a do site, vale a mais nova de cada conta. Quem diz quais contas existem é o computador. */
export function juntarSite(daqui, doSite, agora) {
  if (!daqui || !doSite?.contas?.length) return daqui ?? doSite ?? null;
  const la = new Map(doSite.contas.map((c) => [nomeDaConta(c), c])), quando = (c, p) => c.lido_em ?? p.lido_em;
  const pares = daqui.contas.map((c) => { const s = la.get(nomeDaConta(c)); return s && quando(s, doSite) > quando(c, daqui) ? [s, c] : [c, s]; });
  return { lido_em: daqui.lido_em > doSite.lido_em ? daqui.lido_em : doSite.lido_em, contas: juntarLeitura(pares.map(([c]) => c), pares.flatMap(([, o]) => o ?? []), agora) };
}

async function lerRedes(redes, antes, guardarCapa, naNuvem) {
  const s = lerSegredos(), ids = { ...redes.ids }, lidas = [], agora = Date.now(), lido_em = new Date(agora).toISOString(), velhas = antes?.contas ?? [];
  const tentar = async (rede, conta, ler, dela) => {
    try { lidas.push(...(await ler()).map((c) => ({ estado: "ok", ...c })).map((c) => (leu(c) ? { ...c, lido_em } : c))); } catch (e) {
      const antigas = velhas.filter(dela);
      lidas.push(...(antigas.length ? antigas.map(({ motivo, ...c }) => ({ ...c, ...falha(e) })) : [{ rede, conta, link: null, seguidores: null, posts: [], ...falha(e) }]));
    }
  };
  for (const c of lista(redes.youtube)) {
    const nome = canalPeloId(c) ?? "@" + arroba(c);
    await tentar("youtube", nome, () => doYouTube(c, ids), (x) => x.rede === "youtube" && (x.conta.toLowerCase() === nome.toLowerCase() || x.link?.endsWith("/" + nome)));
  }
  for (const c of lista(redes.tiktok)) await tentar("tiktok", "@" + arroba(c), () => doTikTok(c), (x) => x.rede === "tiktok" && x.conta.toLowerCase() === "@" + arroba(c).toLowerCase());
  const tokens = lista(s.INSTAGRAM_TOKEN?.split(","));
  for (const [i, t] of tokens.entries()) await tentar("instagram", "conta da chave " + (i + 1), () => doInstagram(t, naNuvem ? null : (novo) => { if (novo && novo !== t) { tokens[i] = novo; guardarSegredo("INSTAGRAM_TOKEN", tokens.join(",")); } }), (x) => x.rede === "instagram");
  // Quem só tem a chave de postar usa a mesma para ler, mas apenas neste computador.
  const meta = s.META_TOKEN ?? (naNuvem ? undefined : s.POSTAR_META_TOKEN);
  if (meta) await tentar("facebook", "Página da chave", () => daPaginaDoFacebook(meta), (x) => x.rede === "facebook" || x.rede === "instagram");
  // Sem a chave no GitHub, o Instagram e o Facebook do site ficam com a última leitura feita no computador.
  if (naNuvem) lidas.push(...velhas.filter((c) => (c.rede === "instagram" && !tokens.length && !s.META_TOKEN) || (c.rede === "facebook" && !s.META_TOKEN)));
  // A mesma conta pode vir por duas chaves: vale a leitura que deu certo.
  const unicas = new Map();
  for (const c of lidas) if (!unicas.has(nomeDaConta(c)) || (leu(c) && !leu(unicas.get(nomeDaConta(c))))) unicas.set(nomeDaConta(c), c);
  const contas = juntarLeitura([...unicas.values()], velhas, agora);
  const recentes = contas.flatMap((c) => c.posts.map((p) => ({ c, p }))).sort((a, b) => (a.p.em < b.p.em ? 1 : -1)).slice(0, POSTS_COM_CAPA);
  for (let i = 0; i < recentes.length; i += 6) await Promise.all(recentes.slice(i, i + 6).map(async ({ c, p }) => { if (!p.capa && p.imagem) p.capa = await guardarCapa(`${c.rede}-${p.id}`, p.imagem); }));
  for (const c of contas) for (const p of c.posts) delete p.imagem;
  if (Object.keys(ids).length) redes.ids = ids;
  return { lido_em, contas };
}

// ---------------------------------------------------------------- capas

let ffmpeg;
const temFfmpeg = () => (ffmpeg ??= spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0);
const TIPO = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
async function baixarImagem(urls) {
  for (const url of [urls].flat()) { const i = await baixarUma(url); if (i) return i; }
  return null;
}
async function baixarUma(url) {
  try {
    if (!/^https:\/\//.test(url)) return null;
    const r = await pedir(url, { headers: { "User-Agent": NAVEGADOR["User-Agent"] } }), tipo = TIPO[(r.headers.get("content-type") ?? "").split(";")[0]];
    if (!r.ok || !tipo) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length && b.length <= CAPA_MAXIMA ? { b, tipo } : null;
  } catch { return null; }
}
const nomeSeguro = (n) => n.replace(/[^\w-]/g, "_");
/** Com ffmpeg a capa fica pequena e em pé, como aparece no quadro; sem ele, a imagem vai do tamanho que veio. */
function encolher(entrada, saida, segundo) {
  if (!temFfmpeg()) return false;
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...(segundo === undefined ? [] : ["-ss", String(segundo)]), "-i", entrada, "-frames:v", "1", "-vf", "scale=270:480:force_original_aspect_ratio=increase,crop=270:480", "-q:v", "5", "-update", "1", saida], { stdio: "ignore", timeout: 60_000 });
  return r.status === 0 && existsSync(saida) && statSync(saida).size > 0;
}
const guardarNaPasta = (pasta) => async (nome, url) => {
  const dir = path.join(pasta, "capas"), base = nomeSeguro(nome);
  mkdirSync(dir, { recursive: true });
  const pronta = readdirSync(dir).find((f) => f.startsWith(base + ".") && comoTexto(path.join(dir, f)));
  if (pronta) return `capas/${pronta}`;
  const i = await baixarImagem(url);
  if (!i) return null;
  const bruta = path.join(dir, `${base}.${i.tipo}`);
  writeFileSync(bruta, i.b);
  const menor = path.join(dir, `_${base}.jpg`);
  if (encolher(bruta, menor)) { unlinkSync(bruta); renameSync(menor, path.join(dir, `${base}.jpg`)); return `capas/${base}.jpg`; }
  return `capas/${base}.${i.tipo}`;
};
const comoTexto = (f) => {
  const ext = path.extname(f).slice(1).toLowerCase().replace("jpeg", "jpg"), tipo = Object.keys(TIPO).find((t) => TIPO[t] === ext);
  return tipo && existsSync(f) && statSync(f).size <= CAPA_MAXIMA ? `data:${tipo};base64,${readFileSync(f).toString("base64")}` : null;
};

// ---------------------------------------------------------------- comandos

export function abrirQuadro(pasta) {
  if (!pasta) parar("Falta dizer a pasta do quadro.");
  const p = path.resolve(pasta);
  if (!existsSync(path.join(p, "videos.js"))) parar(`Não achei videos.js em ${p}. Monte o quadro antes.`);
  return p;
}
export const lerConfig = (p) => lerJson(path.join(p, "config.json"), {});
const contar = (posts) => {
  for (const c of posts.contas) {
    const v = c.posts.filter((p) => p.views !== null);
    console.log(`${c.rede} ${c.conta}: ${c.posts.length} vídeos${v.length ? `, ${v.reduce((s, p) => s + p.views, 0).toLocaleString("pt-BR")} views` : ""}${c.estado === "ok" ? "" : ` (${c.estado === "sem_views" ? "a rede não mostrou as views" : c.motivo})`}`);
  }
};

export async function redes(pasta) {
  const p = abrirQuadro(pasta), config = lerConfig(p);
  config.redes ??= {};
  const s = lerSegredos();
  if (!lista(config.redes.youtube).length && !lista(config.redes.tiktok).length && !s.INSTAGRAM_TOKEN && !s.META_TOKEN && !s.POSTAR_META_TOKEN) parar('Nenhuma rede ligada. Escreva em config.json, por exemplo: { "redes": { "youtube": ["@canal"], "tiktok": ["@perfil"] } }');
  const posts = await lerRedes(config.redes, lerJs(path.join(p, "posts.js"), "POSTS"), guardarNaPasta(p), false);
  gravar(path.join(p, "posts.js"), `window.POSTS = ${JSON.stringify(posts, null, 1)};\n`);
  gravar(path.join(p, "config.json"), JSON.stringify(config, null, 2) + "\n");
  contar(posts);
}

/** O que sobe é só o que a tela mostra: campo que não está aqui fica no computador, e o caminho do vídeo vira só o nome dele. */
const CAMPOS = ["titulo", "etapa", "data", "redes", "canal", "nota", "legenda", "legendas", "saiu_em", "link", "arquivo"];
/** Do que a skill posta, sobe só o que aparece no cartão: nem código, nem a frase do sim, nem o número da conta. */
const DO_ENVIO = ["rede", "conta", "estado", "quando", "saiu_em", "link", "motivo"];
const CAPA_DE_POST = /^capas\/[\w-]+\.(jpg|png|webp)$/;
function pacote(p, posts) {
  const q = lerJs(path.join(p, "videos.js"), "QUADRO"), capas = {};
  if (!Array.isArray(q?.videos)) parar('videos.js não tem a lista "videos".');
  const web = (c) => /^https?:\/\//i.test(c ?? "");
  const local = (c) => { if (!c || web(c)) return null; try { const f = /^file:/i.test(c) ? fileURLToPath(c) : path.resolve(p, String(c)); return existsSync(f) && statSync(f).isFile() ? f : null; } catch { return null; } };
  const lista = q.videos.filter((v) => v && typeof v === "object"), saidos = lista.filter((v) => v.etapa === "publicado").sort((a, b) => (String(a.data ?? "") < String(b.data ?? "") ? 1 : -1));
  const semVez = new Set(saidos.slice(PUBLICADOS_COM_CAPA));
  const envios = lerJs(path.join(p, "envios.js"), "ENVIOS");
  let semCapa = 0;
  const videos = lista.map((v) => {
    const n = Object.fromEntries(CAMPOS.filter((c) => c in v).map((c) => [c, v[c]])), origem = semVez.has(v) ? null : local(v.capa) ?? local(v.arquivo);
    if (origem) {
      const nome = `capas/plano-${createHash("sha1").update(origem + statSync(origem).mtimeMs).digest("hex").slice(0, 16)}.jpg`, f = path.join(p, nome);
      mkdirSync(path.dirname(f), { recursive: true });
      const imagem = /\.(jpe?g|png|webp)$/i.test(origem);
      const ok = existsSync(f) || (imagem ? encolher(origem, f) : encolher(origem, f, 1) || encolher(origem, f, 0));
      const texto = ok ? comoTexto(f) : imagem ? comoTexto(origem) : null;
      if (texto) { capas[nome] = texto; n.capa = nome; } else semCapa++;
    }
    const dele = (envios?.envios ?? []).filter((e) => v.arquivo && e.arquivo === String(v.arquivo));
    if (dele.length) n.envios = dele.map((e) => Object.fromEntries(DO_ENVIO.filter((c) => c in e).map((c) => [c, e[c]])));
    if (v.arquivo && !web(v.arquivo)) n.arquivo = String(v.arquivo).split(/[\\/]/).pop();
    return n;
  });
  for (const c of posts?.contas ?? []) for (const x of c.posts) if (CAPA_DE_POST.test(x.capa ?? "") && !capas[x.capa]) { const t = comoTexto(path.join(p, x.capa)); if (t) capas[x.capa] = t; }
  if (semCapa) console.log(`${semCapa} vídeos vão sem capa${temFfmpeg() ? "" : ": instale o ffmpeg se quiser as capas no site"}.`);
  return { quadro: { nome: q.nome, horarios: q.horarios, ...(envios ? { postar: envios.redes } : {}), videos }, posts, capas };
}
/** Ficam só as capas do plano e as dos posts mais novos: o resto pesaria no celular à toa. */
function capasEmUso({ quadro, posts, capas }) {
  const novos = (posts?.contas ?? []).flatMap((c) => c.posts).sort((a, b) => (a.em < b.em ? 1 : -1)).slice(0, POSTS_COM_CAPA);
  const usadas = new Set([...quadro.videos, ...novos].map((x) => x.capa));
  return Object.fromEntries(Object.entries(capas).filter(([k]) => usadas.has(k)));
}
const SEGURANCA = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'";

function site(pasta) {
  const p = abrirQuadro(pasta), config = lerConfig(p), s = config.site ?? {};
  if (!s.pasta || !path.isAbsolute(s.pasta)) parar('Falta "site.pasta" em config.json: o caminho completo da pasta do quadro dentro do projeto do site.');
  const caminho = `/${String(s.caminho ?? "quadro").replace(/^\/+|\/+$/g, "")}/`.replace("//", "/");
  if (!/^\/[\w\-./]*$/.test(caminho) || caminho.includes("..")) parar("O endereço do quadro só pode ter letras sem acento, números, ponto, barra e hífen.");
  const tela = path.join(s.pasta, "index.html");
  if (existsSync(tela) && !readFileSync(tela, "utf8").includes("Quadro de vídeos, skill grátis de astini.ai")) parar(`Já existe uma página em ${tela} que não é o quadro. Escolha outro endereço.`);
  const senha = senhaDoQuadro(), posts = lerJs(path.join(p, "posts.js"), "POSTS");
  const novo = { ...pacote(p, posts), redes: config.redes ?? {} };
  // A cópia do site pode ter leitura mais nova das redes, feita pelo GitHub.
  const velho = lerSite(s.pasta, senha);
  if (velho) { novo.posts = juntarSite(posts, velho.posts, Date.now()); novo.capas = { ...velho.capas, ...novo.capas }; }
  novo.capas = capasEmUso(novo);
  mkdirSync(s.pasta, { recursive: true });
  const modelo = readFileSync(path.join(AQUI, "..", "modelo", "quadro.html"), "utf8");
  gravar(tela, modelo.replace('<html lang="pt-BR">', `<html lang="pt-BR" data-site="${caminho}">`).replace("<title>", `<meta name="robots" content="noindex, nofollow">\n<meta name="referrer" content="no-referrer">\n<meta http-equiv="Content-Security-Policy" content="${SEGURANCA}">\n<title>`));
  const bytes = gravarSite(s.pasta, novo, senha, velho?.capas);
  console.log(`Pronto em ${s.pasta}: ${novo.quadro.videos.length} vídeos do plano, ${(bytes / 1e6).toFixed(1)} MB, trancado com senha.`);
  console.log(`A senha está em ${SEGREDOS}, na linha QUADRO_SENHA.`);
}

function automatico(pasta) {
  const p = abrirQuadro(pasta), s = lerConfig(p).site ?? {};
  if (!s.pasta || !existsSync(path.join(s.pasta, "dados.bin"))) parar("Rode o comando site antes.");
  const git = (...a) => spawnSync("git", ["-C", s.pasta, "rev-parse", ...a], { encoding: "utf8" });
  const topo = git("--show-toplevel");
  if (topo.status !== 0) parar("A pasta do site não é um repositório do git. A atualização sozinha só funciona em site guardado no GitHub.");
  const raiz = path.resolve(topo.stdout.trim()), dentro = git("--show-prefix").stdout.trim().replace(/\/$/, "") || ".";
  if (!/^[\w\-./ ]+$/.test(dentro)) parar("O caminho da pasta do quadro tem um caractere que o GitHub não aceita bem. Use letras sem acento, números, ponto e hífen.");
  mkdirSync(path.join(raiz, ".github", "workflows"), { recursive: true });
  mkdirSync(path.join(raiz, ".github", "quadro-de-videos"), { recursive: true });
  copyFileSync(fileURLToPath(import.meta.url), path.join(raiz, ".github", "quadro-de-videos", "quadro.mjs"));
  writeFileSync(path.join(raiz, ".github", "workflows", "quadro-de-videos.yml"), readFileSync(path.join(AQUI, "..", "modelo", "atualizar.yml"), "utf8").replaceAll("PASTA_DO_QUADRO", dentro));
  console.log(`Pronto em ${raiz}/.github. Falta guardar QUADRO_SENHA nos segredos do repositório e publicar.`);
}

/** Pergunta à rede, só lendo, se a chave também consegue postar. Sem resposta clara, vale como "não sei", e não sai daqui. */
async function podePostar(nome, token) {
  if (nome === "META_TOKEN") {
    // A chave a examinar é um campo da pergunta (input_token): https://developers.facebook.com/docs/graph-api/reference/debug_token
    const d = (await daMeta(`${META}/debug_token`, { input_token: token }, token)).data;
    if (!Array.isArray(d?.scopes)) throw new Error("a Meta não disse as permissões");
    return d.scopes.some((x) => /^(pages_manage_posts|instagram(_business)?_content_publish|publish_video)$/.test(x));
  }
  const eu = await daMeta(`${INSTAGRAM}/me`, { fields: "user_id" }, token);
  // Este endereço só responde para chave com permissão de publicar.
  try { await daMeta(`${INSTAGRAM}/${eu.user_id}/content_publishing_limit`, {}, token); return true; } catch (e) { if ([10, 200].includes(e.codigo)) return false; throw e; }
}
/** O gh recebe cada valor pela entrada dele: nada passa pela conversa nem pela lista de programas abertos. */
async function segredos(pasta, extra) {
  const p = abrirQuadro(pasta), s = lerConfig(p).site ?? {};
  if (!s.pasta || !existsSync(path.join(s.pasta, "dados.bin"))) parar("Rode o comando site antes.");
  const gh = (a, input) => spawnSync("gh", a, { cwd: s.pasta, input, encoding: "utf8", timeout: 60_000 });
  const repo = gh(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]);
  if (repo.error) parar("Falta o programa do GitHub (gh): https://cli.github.com");
  if (repo.status !== 0) parar("Não achei o repositório do site no GitHub. Confira se o gh está conectado (gh auth status) e se o projeto tem um endereço no GitHub.");
  const dono = repo.stdout.trim(), valores = { QUADRO_SENHA: senhaDoQuadro() }, guardados = lerSegredos();
  if (extra === "redes") for (const k of ["INSTAGRAM_TOKEN", "META_TOKEN"]) if (guardados[k]) {
    // Chave que posta não sai do computador: quem abrisse o GitHub do site postaria no lugar da pessoa.
    const dePostar = Object.entries(guardados).filter(([n]) => n.startsWith("POSTAR_")).map(([, v]) => v);
    for (const t of lista(guardados[k].split(","))) {
      if (dePostar.includes(t)) parar(`A chave em ${k} é a mesma de postar. Ela não vai para o GitHub. Crie uma só de leitura (guias/redes.md) e ponha em ${k}.`);
      let posta;
      try { posta = await podePostar(k, t); } catch (e) { parar(`Não consegui confirmar que a chave em ${k} é só de leitura (${semChave(e.message)}). Por segurança ela não foi para o GitHub.`); }
      if (posta) parar(`A chave em ${k} tem permissão de postar. Ela não vai para o GitHub. Crie outra só com as permissões de leitura (guias/redes.md) e ponha em ${k}.`);
    }
    valores[k] = guardados[k];
  }
  for (const [k, v] of Object.entries(valores)) if (gh(["secret", "set", k, "--repo", dono], v).status !== 0) parar(`O GitHub não aceitou ${k} em ${dono}.`);
  console.log(`Guardado em ${dono}: ${Object.keys(valores).join(", ")}.`);
}

async function nuvem(pasta) {
  const alvo = path.resolve(pasta ?? "."), senha = lerSegredos().QUADRO_SENHA;
  if (!senha) parar("Falta o segredo QUADRO_SENHA no repositório.");
  const d = lerSite(alvo, senha);
  if (!d) parar(`Não achei dados.bin em ${alvo}.`);
  const antes = { ...d.capas };
  const posts = await lerRedes(d.redes ?? {}, d.posts, async (nome, url) => {
    const i = await baixarImagem(url), chave = `capas/${nomeSeguro(nome)}.${i?.tipo}`;
    if (!i) return null;
    d.capas[chave] = `data:image/${i.tipo === "jpg" ? "jpeg" : i.tipo};base64,${i.b.toString("base64")}`;
    return chave;
  }, true);
  gravarSite(alvo, { ...d, posts, capas: capasEmUso({ ...d, posts }) }, senha, antes);
  // O registro do GitHub é público em repositório público: só a contagem, sem nome de conta nem título.
  console.log(`${posts.contas.length} contas lidas, ${posts.contas.filter((c) => c.estado !== "ok").length} com problema.`);
}

/** Postar mora em outro arquivo, que o comando "automatico" não copia: o GitHub do site não tem nem o código. */
const DE_POSTAR = ["conectar", "contas", "pedir", "autorizar", "postar", "situacao", "cancelar", "responder", "recomecar"];
const COMANDOS = { redes, site, automatico, segredos, nuvem };
for (const c of DE_POSTAR) COMANDOS[c] = async (...a) => {
  const f = path.join(AQUI, "postar.mjs");
  if (!existsSync(f)) parar("Aqui não dá para postar: isso só funciona no computador da pessoa.");
  return (await import(pathToFileURL(f).href)).COMANDOS[c](...a);
};
// A pasta de skills pode ser um atalho para outra: compara o caminho de verdade.
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url))) {
  // Sem "await" aqui fora: postar.mjs importa este arquivo, e um esperaria o outro para sempre.
  const [nome, ...resto] = process.argv.slice(2);
  (async () => { try {
    if (+process.versions.node.split(".")[0] < 20) parar("Precisa do Node 20 ou mais novo: https://nodejs.org");
    if (!Object.hasOwn(COMANDOS, nome ?? "")) parar(`Comandos: ${Object.keys(COMANDOS).join(", ")}.`);
    await COMANDOS[nome](...resto);
  } catch (e) {
    console.error(e instanceof Aviso ? e.message : `Não deu certo: ${semChave(e.message)}`);
    process.exitCode = 1;
  } })();
}
