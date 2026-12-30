// Quadro de vídeos, skill grátis de astini.ai. Licença MIT. A parte que posta, usada por quadro.mjs.
//
//   conectar youtube                                  entra no YouTube pelo navegador e guarda a chave neste computador
//   contas <pasta>                                    diz em quais contas dá para postar e liga o postar no quadro
//   pedir <pasta> "<vídeo>" [redes]                   mostra exatamente o que sairia e dá um código; não posta nada
//   autorizar <pasta> <código> "<resposta da pessoa>" grava o sim da pessoa, um por vídeo e rede
//   postar <pasta> [--ensaio] [--ler]                 publica o que está autorizado e na hora
//   situacao <pasta>                                  o que está autorizado, saindo, saiu e deu erro
//   cancelar <pasta> "<vídeo>" [rede]                 desfaz o sim
//   responder <pasta> "<vídeo>" <rede> saiu|nao-saiu [link]   quando nem a rede soube dizer se saiu
//   recomecar <pasta> "<resposta da pessoa>"          o registro do que já saiu sumiu, e a pessoa aceitou começar outro
//
// Regra de ouro: na dúvida, para e pergunta. Um post a menos se resolve; um post repetido, não.
import { createHash, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { closeSync, existsSync, fstatSync, fsyncSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, statSync, unlinkSync, utimesSync, writeFileSync, writeSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CASA, SEGREDOS, abrirQuadro, gravar, guardarSegredo, lerConfig, lerJs, lerJson, lerSegredos, linkDoFacebook, lista, parar, redes as lerAsRedes, semChave } from "./quadro.mjs";

const NOMES = { instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", tiktok: "TikTok" };
const ENVIO_A_MAO = { instagram: "https://www.instagram.com/", facebook: "https://www.facebook.com/reels/create", youtube: "https://www.youtube.com/upload", tiktok: "https://www.tiktok.com/tiktokstudio/upload" };
const MIN = 6e4, HORA = 60 * MIN, DIA = 24 * HORA;
/** Atrasou mais que isto, não sai sozinho. Com esta folga ou mais, a própria rede guarda e publica na hora. */
const ATRASO = 2 * HORA, FOLGA = 15 * MIN, LIMITE_FACEBOOK = 29 * DIA, VALE_PEDIDO = DIA;
const ESPERA = Number(process.env.QUADRO_ESPERA ?? MIN), VEZES = 5, PEDACO = 8 * 1024 * 1024;
const VERSAO = "v27.0", META = `https://graph.facebook.com/${VERSAO}`, SOBE = "https://rupload.facebook.com", GOOGLE = "https://www.googleapis.com";
const REGISTRO = path.join(CASA, "postar.json"), TRAVA = path.join(CASA, "postar.trava"), MARCA = path.join(CASA, "postar.usado");
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const redeDe = (n) => { const x = String(n).toLowerCase().replace(/[^a-z]/g, ""); return x.startsWith("youtube") || x === "shorts" ? "youtube" : x.startsWith("instagram") || x === "reels" ? "instagram" : Object.hasOwn(NOMES, x) ? x : null; };

// ---------------------------------------------------------------- registro em disco e trava

const VAZIO = () => ({ versao: 1, pedidos: {}, envios: {} });
const temEnvio = (r) => !!r && Object.keys(r.envios).length > 0;
/** Registro estragado para tudo: tratar como vazio seria esquecer o que já saiu. */
const doDisco = () => { const r = lerJson(REGISTRO, null); if (r && [r.envios, r.pedidos].some((x) => !x || typeof x !== "object")) parar("O registro do que já saiu está estragado. Não posto nada enquanto ele não for conferido."); return r; };
/** Nenhum envio sai do registro. Se a marca diz que já houve um e ele não está lá, o registro sumiu. */
function lerRegistro() {
  const r = doDisco();
  if (!temEnvio(r) && existsSync(MARCA)) parar(`O registro do que já saiu (${REGISTRO}) sumiu, e sem ele eu posso postar um vídeo repetido. Não posto nada. Pergunte à pessoa se ela tem uma cópia para pôr de volta. Se não tem, explique que eu esqueço tudo o que já saiu, peça para ela conferir nas redes, e pergunte se pode recomeçar. Só com o sim dela: recomecar "<pasta>" "<o que ela respondeu>"`);
  return r ?? VAZIO();
}
/** Só segue depois que o disco confirma: se a energia cair no passo seguinte, este passo está escrito. */
function escrever(arquivo, texto) { const f = openSync(arquivo, "w", 0o600); try { writeSync(f, texto); fsyncSync(f); } finally { closeSync(f); } }
function gravarRegistro(r) {
  trocarRegistro(r);
  if (temEnvio(r) && !existsSync(MARCA)) escrever(MARCA, "O postar já foi usado neste computador. Este arquivo avisa se o registro (postar.json) sumir. Não apague.\n");
}
function trocarRegistro(r) {
  escrever(`${REGISTRO}.novo`, JSON.stringify(r, null, 1));
  for (let vez = 1; ; vez++) try { return renameSync(`${REGISTRO}.novo`, REGISTRO); } catch (e) {
    // No Windows o antivírus pode estar olhando o arquivo.
    if (vez > 20) throw e;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
}
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
/** Uma execução por vez. A trava de um programa que morreu, ou parada há 10 minutos, é trocada. */
async function comTrava(fazer) {
  mkdirSync(CASA, { recursive: true, mode: 0o700 });
  const dono = randomBytes(8).toString("hex"), ler = () => { try { return JSON.parse(readFileSync(TRAVA, "utf8")); } catch { return null; } };
  for (let vez = 1; ; vez++) {
    try { writeFileSync(TRAVA, JSON.stringify({ dono, pid: process.pid }), { flag: "wx", mode: 0o600 }); break; } catch (e) {
      if (e.code !== "EEXIST" && e.code !== "EPERM") throw e;
      let idade = 0;
      try { idade = Date.now() - statSync(TRAVA).mtimeMs; } catch { /* acabou de ser solta */ }
      const outra = ler();
      if (vez > 5 || (outra ? vivo(outra.pid) && idade < 10 * MIN : idade < 10_000 && vez > 3)) parar("Já existe um postar em andamento. Não comecei outro.");
      if (outra || idade >= 10_000) try { renameSync(TRAVA, `${TRAVA}.${dono}`); unlinkSync(`${TRAVA}.${dono}`); } catch { /* outro programa trocou antes */ }
      await dormir(60);
    }
  }
  const pulso = setInterval(() => { try { if (ler()?.dono === dono) utimesSync(TRAVA, new Date(), new Date()); } catch { /* conferida antes de cada passo */ } }, 30_000);
  pulso.unref();
  // Computador que dormiu no meio pode perder a trava: confere antes de cada passo que não tem volta.
  const minha = () => { if (ler()?.dono !== dono) parar("Outra execução assumiu o postar. Parei esta antes de publicar."); };
  try { await dormir(20); minha(); return await fazer(minha); } finally { clearInterval(pulso); if (ler()?.dono === dono) try { unlinkSync(TRAVA); } catch { /* sai sozinha depois */ } }
}

// ---------------------------------------------------------------- conversa com as redes

/** A chave só vai para o endereço oficial de cada rede, e nunca segue um desvio. */
const OFICIAIS = { meta: ["graph.facebook.com", "rupload.facebook.com"], google: ["oauth2.googleapis.com", "www.googleapis.com", "youtube.googleapis.com"] };
const oficial = (dono, url) => { try { const u = new URL(url); return u.protocol === "https:" && !u.port && !u.username && OFICIAIS[dono].includes(u.hostname); } catch { return false; } };
const falhou = (mensagem, mais) => Object.assign(new Error(mensagem), mais);
/** Uma tentativa só. "perdida" quer dizer que não dá para saber se a rede fez ou não o que foi pedido. */
async function chamar(dono, url, opcoes = {}, limite = 60_000) {
  if (!oficial(dono, url)) throw falhou("a rede mandou para um endereço que não é o oficial, então parei");
  try {
    const r = await fetch(url, { ...opcoes, redirect: "manual", signal: AbortSignal.timeout(limite) });
    return { status: r.status, cabecalho: r.headers, texto: await r.text() };
  } catch { throw falhou("sem resposta da rede", { perdida: true }); }
}
const comoJson = (t) => { try { return JSON.parse(t); } catch { return null; } };
async function meta(url, token, corpo) {
  const r = await chamar("meta", url, corpo ? { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: new URLSearchParams(corpo) } : { headers: { Authorization: `Bearer ${token}` } });
  const j = comoJson(r.texto), e = j?.error;
  if (r.status < 300 && j && !e) return j;
  if (e?.code === 190) throw falhou("a chave da Meta venceu ou foi cancelada. Crie outra (guias/postar.md)", { codigo: 190 });
  if ([10, 200].includes(e?.code)) throw falhou("a chave da Meta não tem a permissão de postar (guias/postar.md)", { codigo: e.code });
  if ([4, 9, 17, 32, 613].includes(e?.code)) throw falhou("a Meta pediu para esperar: limite de uso ou de posts do dia", { codigo: e.code, espera: true });
  if (!e || r.status >= 500 || e.is_transient || [1, 2, -1, -2].includes(e.code)) throw falhou(e?.message ? semChave(e.message) : `a Meta respondeu com erro ${r.status}`, { codigo: e?.code, perdida: true });
  throw falhou(semChave(e.error_user_msg ?? e.message ?? `erro ${r.status}`), { codigo: e.code });
}
async function contasDaMeta(token) {
  const campos = "id,name,instagram_business_account{id,username}";
  let paginas;
  try { paginas = (await meta(`${META}/me/accounts?${new URLSearchParams({ fields: `${campos},access_token`, limit: "50" })}`, token)).data ?? []; } catch (e) {
    // Código 100: a chave já é a de uma Página.
    if (e.codigo !== 100) throw e;
    paginas = [{ ...(await meta(`${META}/me?${new URLSearchParams({ fields: campos })}`, token)), access_token: token }];
  }
  return paginas.filter((p) => p.access_token).flatMap((p) => [{ rede: "facebook", id: String(p.id), conta: p.name, token: p.access_token }, ...(p.instagram_business_account ? [{ rede: "instagram", id: String(p.instagram_business_account.id), conta: "@" + p.instagram_business_account.username, token: p.access_token }] : [])]);
}
async function google(url, token, opcoes = {}, limite) {
  const r = await chamar("google", url, { ...opcoes, headers: { ...opcoes.headers, Authorization: `Bearer ${token}` } }, limite);
  if (r.status < 300 || r.status === 308) return r;
  throw erroDoGoogle(r);
}
function erroDoGoogle(r) {
  const e = comoJson(r.texto)?.error, motivo = e?.errors?.[0]?.reason ?? e?.status ?? "";
  if (r.status >= 500) return falhou(`o YouTube respondeu com erro ${r.status}`, { perdida: true, status: r.status });
  if (r.status === 401) return falhou("a chave do YouTube venceu ou foi cancelada. Conecte de novo (guias/postar.md)", { status: 401 });
  if (/quota|rateLimit|uploadLimit/i.test(motivo) || r.status === 429) return falhou("o YouTube pediu para esperar: limite de envios do dia", { espera: true, status: r.status });
  return falhou(semChave(e?.message ?? `o YouTube respondeu com erro ${r.status}`).replace(/<[^>]*>/g, ""), { status: r.status });
}
async function trocarNoGoogle(corpo) {
  const r = await chamar("google", "https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams(corpo) }), j = comoJson(r.texto);
  if (r.status < 300 && j?.access_token) return j;
  if (r.status >= 500) throw falhou("o Google não respondeu", { perdida: true });
  throw falhou(j?.error === "invalid_grant" ? "a chave do YouTube venceu ou foi cancelada. Conecte de novo (guias/postar.md)" : `o Google recusou a chave do YouTube (${semChave(j?.error ?? r.status)})`);
}
async function contaDoYouTube(s) {
  const { access_token } = await trocarNoGoogle({ grant_type: "refresh_token", client_id: s.POSTAR_YOUTUBE_CLIENTE ?? "", client_secret: s.POSTAR_YOUTUBE_SEGREDO ?? "", refresh_token: s.POSTAR_YOUTUBE_CHAVE });
  const c = comoJson((await google(`${GOOGLE}/youtube/v3/channels?part=snippet,contentDetails&mine=true`, access_token)).texto)?.items?.[0];
  if (!c) throw falhou("esta conta do Google não tem canal no YouTube");
  return [{ rede: "youtube", id: c.id, conta: c.snippet?.customUrl ?? c.snippet?.title ?? c.id, envios: c.contentDetails?.relatedPlaylists?.uploads, token: access_token }];
}
/** As contas de cada chave, lidas uma vez por execução. Erro de uma não esconde a outra. */
function carteira() {
  const s = lerSegredos(), prontas = new Map();
  const pegar = (nome, ler) => { if (!prontas.has(nome)) prontas.set(nome, ler()); return prontas.get(nome); };
  return {
    ligadas: [...(s.POSTAR_META_TOKEN ? ["instagram", "facebook"] : []), ...(s.POSTAR_YOUTUBE_CHAVE ? ["youtube"] : [])],
    async de(rede) {
      if (rede === "youtube") return s.POSTAR_YOUTUBE_CHAVE ? pegar("youtube", () => contaDoYouTube(s)) : [];
      return s.POSTAR_META_TOKEN && (rede === "instagram" || rede === "facebook") ? (await pegar("meta", () => contasDaMeta(s.POSTAR_META_TOKEN))).filter((c) => c.rede === rede) : [];
    },
  };
}

// ---------------------------------------------------------------- o vídeo: formato, tamanho e duração, sem programa extra

function digital(arquivo) {
  const h = createHash("sha256"), f = openSync(arquivo, "r"), b = Buffer.allocUnsafe(4 * 1024 * 1024);
  try { for (let n; (n = readSync(f, b, 0, b.length, null)) > 0;) h.update(b.subarray(0, n)); } finally { closeSync(f); }
  return h.digest("hex");
}
const caixas = (b) => { const r = []; for (let i = 0; i + 8 <= b.length;) { let t = b.readUInt32BE(i), c = 8; if (t === 1 && i + 16 <= b.length) { t = Number(b.readBigUInt64BE(i + 8)); c = 16; } if (t === 0) t = b.length - i; if (t < c) break; r.push([b.toString("latin1", i + 4, i + 8), b.subarray(i + c, i + t)]); i += t; } return r; };
const caixa = (b, ...nomes) => nomes.reduce((x, n) => x && caixas(x).find(([k]) => k === n)?.[1], b);
/** Lê o cabeçalho de MP4 e MOV. Devolve null quando o arquivo é de outro tipo ou está cortado. */
export function lerVideo(arquivo) {
  const f = openSync(arquivo, "r");
  try {
    const total = statSync(arquivo).size, cab = Buffer.alloc(16);
    let tipo = null, moov = null, dados = false, noFim = false;
    for (let i = 0; i + 8 <= total;) {
      readSync(f, cab, 0, 16, i);
      const nome = cab.toString("latin1", 4, 8);
      let t = cab.readUInt32BE(0), c = 8;
      if (t === 1) { t = Number(cab.readBigUInt64BE(8)); c = 16; }
      if (t === 0) t = total - i;
      if (t < c || i + t > total) return null;
      if (nome === "ftyp") tipo = cab.toString("latin1", 8, 12) === "qt  " ? "mov" : "mp4";
      if (nome === "mdat") dados = true;
      if (nome === "moov") { if (t > 64 * 1024 * 1024) return null; noFim = dados; moov = Buffer.alloc(t - c); readSync(f, moov, 0, moov.length, i + c); }
      i += t;
    }
    const m = moov && caixa(moov, "mvhd");
    if (!m || !dados) return null;
    const v1 = m[0] === 1, escala = m.readUInt32BE(v1 ? 20 : 12), dura = v1 ? Number(m.readBigUInt64BE(24)) : m.readUInt32BE(16);
    const r = { tipo: tipo ?? "mov", segundos: escala ? dura / escala : 0, largura: 0, altura: 0, codec: null, noFim };
    for (const [k, trilha] of caixas(moov)) {
      if (k !== "trak" || caixa(trilha, "mdia", "hdlr")?.toString("latin1", 8, 12) !== "vide") continue;
      const h = caixa(trilha, "tkhd"), p = h[0] === 1 ? 52 : 40, deitado = h.readInt32BE(p) === 0 && h.readInt32BE(p + 16) === 0;
      const [a, b] = [h.readUInt32BE(p + 36) / 65536, h.readUInt32BE(p + 40) / 65536];
      Object.assign(r, { largura: deitado ? b : a, altura: deitado ? a : b, codec: caixa(trilha, "mdia", "minf", "stbl", "stsd")?.toString("latin1", 12, 16) ?? null });
      break;
    }
    return r;
  } catch { return null; } finally { closeSync(f); }
}
/** WebM e MKV, que só o YouTube aceita: confere a assinatura do começo do arquivo. */
function ehWebm(arquivo) {
  const f = openSync(arquivo, "r"), b = Buffer.alloc(4096);
  try { const c = b.subarray(0, readSync(f, b, 0, b.length, 0)).toString("latin1"); return c.startsWith("\x1a\x45\xdf\xa3") && /\x42\x82(\x84webm|\x88matroska)/.test(c) && c.includes("\x18\x53\x80\x67"); } finally { closeSync(f); }
}
/** Assinatura e formato se imitam: se alguma chave guardada aparece dentro do arquivo, ele não sai, seja o que for. */
function levaChave(arquivo) {
  const chaves = Object.values(lerSegredos()).flatMap((v) => v.split(",")).map((x) => x.trim()).filter((x) => x.length > 7).map((x) => Buffer.from(x));
  if (!chaves.length) return false;
  const sobra = Math.max(...chaves.map((c) => c.length)) - 1, b = Buffer.alloc(PEDACO + sobra), f = openSync(arquivo, "r");
  try {
    for (let pos = 0, tem = 0, n; (n = readSync(f, b, tem, PEDACO, pos)) > 0; pos += n) {
      const visto = b.subarray(0, tem + n);
      if (chaves.some((c) => visto.includes(c))) return true;
      tem = Math.min(sobra, visto.length); b.copyWithin(0, visto.length - tem, visto.length);
    }
    return false;
  } finally { closeSync(f); }
}
const mesmo = (a, b) => a.ino === b.ino && BigInt.asUintN(32, a.dev) === BigInt.asUintN(32, b.dev);
/** Por que este arquivo não pode sair, em rede nenhuma; null quando é um vídeo de verdade. Recebe o caminho real, já sem atalhos. */
function recusaDoArquivo(caminho) {
  try {
    if (realpathSync.native(caminho) !== caminho) return "o arquivo do vídeo virou um atalho para outro lugar";
    if (existsSync(CASA)) {
      const casa = realpathSync.native(CASA), r = path.relative(casa, caminho), eu = statSync(caminho, { bigint: true }), motivo = "este arquivo é da pasta das chaves (.quadro-de-videos), e nada dela sai daqui";
      if (!path.isAbsolute(r) && r.split(path.sep)[0] !== "..") return motivo;
      // O mesmo arquivo pode ter outro nome fora da pasta (hard link): compara o número dele no disco.
      for (const n of readdirSync(casa, { recursive: true })) { let s; try { s = statSync(path.join(casa, n), { bigint: true }); } catch { continue; } if (s.isFile() && s.ino && mesmo(s, eu)) return motivo; }
    }
    if (levaChave(caminho)) return "este arquivo tem uma das suas chaves dentro dele, então não sai daqui";
    return lerVideo(caminho)?.codec || ehWebm(caminho) ? null : "o conteúdo do arquivo não é um vídeo MP4, MOV, WebM ou MKV que eu consiga ler, ou está cortado";
  } catch { return "não consegui ler o arquivo do vídeo"; }
}
const MB = 1024 * 1024, BONS = ["avc1", "avc3", "hvc1", "hev1"];
/** Os limites que cada rede publica. "impede" não deixa pedir; "avisos" vão junto do pedido. */
export function conferirRegras(rede, v, bytes, { titulo, legenda }) {
  const impede = [], avisos = [], contar = (re) => (legenda.match(re) ?? []).length;
  if (rede === "youtube") {
    if (!titulo || [...titulo].length > 100) impede.push("o título precisa ter de 1 a 100 letras");
    if (/[<>]/.test(titulo + legenda)) impede.push("o YouTube não aceita < nem > no título e na descrição");
    if ([...legenda].length > 5000) impede.push("a descrição passa de 5.000 letras");
    if (!v) avisos.push("não consegui ler a duração deste arquivo; o YouTube decide se aceita");
    else if (v.segundos > 15 * 60) avisos.push("passa de 15 minutos: só entra em conta verificada (youtube.com/verify)");
    return { impede, avisos };
  }
  if (!v || !v.codec) return { impede: ["o arquivo não é um MP4 ou MOV que eu consiga ler, ou está cortado"], avisos };
  if (!BONS.includes(v.codec)) impede.push(`o vídeo está em ${v.codec}; a Meta pede H.264 ou HEVC`);
  if (bytes > 300 * MB) impede.push("passa de 300 MB");
  if (v.segundos < 3) impede.push("tem menos de 3 segundos");
  if (v.noFim) avisos.push("o arquivo não está pronto para internet (o índice está no fim); a Meta pode recusar");
  if (rede === "instagram") {
    if (v.segundos > 15 * 60) impede.push("passa de 15 minutos");
    if (v.largura > 1920) impede.push("tem mais de 1920 pontos de largura");
    if ([...legenda].length > 2200) impede.push("a legenda passa de 2.200 letras");
    if (contar(/#[\p{L}\p{N}_]+/gu) > 30) impede.push("a legenda tem mais de 30 hashtags");
    if (contar(/(^|[^\w.])@[\w.]+/g) > 20) impede.push("a legenda marca mais de 20 contas");
  } else {
    if (v.segundos > 90) impede.push("passa de 90 segundos, o limite do Reel de Página");
    if (Math.min(v.largura, v.altura) < 540 || Math.max(v.largura, v.altura) < 960) impede.push("é menor que 540 por 960 pontos");
    const forma = v.largura / v.altura;
    if (forma < 9 / 16 - 0.01 || forma > 16 / 9 + 0.01) impede.push("tem um formato que o Facebook não aceita (entre 9:16 e 16:9)");
  }
  if (v.largura >= v.altura) avisos.push("o vídeo está deitado; Reel pede em pé");
  return { impede, avisos };
}

// ---------------------------------------------------------------- plano

const naPasta = (pasta) => realpathSync.native(abrirQuadro(pasta));
function lerPlano(p) {
  const q = lerJs(path.join(p, "videos.js"), "QUADRO");
  if (!Array.isArray(q?.videos)) parar('videos.js não tem a lista "videos".');
  return q.videos.filter((v) => v && typeof v === "object");
}
/** Só vídeo deste computador que está no plano. Endereço da internet não serve. */
function arquivoDe(p, v) {
  const a = String(v.arquivo ?? "");
  if (!a || (/^[a-z][a-z\d+.-]+:/i.test(a) && !/^file:/i.test(a))) return null;
  try { const f = /^file:/i.test(a) ? fileURLToPath(a) : path.resolve(p, a); return existsSync(f) && statSync(f).isFile() ? realpathSync.native(f) : null; } catch { return null; }
}
function instante(d) {
  const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/.exec(String(d ?? ""));
  if (!m) return null;
  const t = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
  return t.getMonth() === m[2] - 1 && t.getDate() === +m[3] && t.getHours() === +m[4] ? +t : null;
}
const quandoPorExtenso = (t) => { const d = new Date(t), dia = (x) => new Date(x).setHours(0, 0, 0, 0), n = Math.round((dia(t) - dia(Date.now())) / DIA); return `${n === 0 ? "hoje, " : n === 1 ? "amanhã, " : ""}${d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })}, às ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`; };
const simples = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function acharVideo(videos, qual) {
  const q = simples(qual);
  if (!q) parar("Falta dizer qual vídeo.");
  const nomes = (v) => [v.titulo, v.arquivo, String(v.arquivo ?? "").split(/[\\/]/).pop()].map(simples);
  for (const serve of [(v) => nomes(v).includes(q), (v) => nomes(v).some((n) => n.includes(q))]) {
    const r = videos.filter(serve);
    if (r.length === 1) return r[0];
    if (r.length > 1) parar(`Mais de um vídeo combina com "${qual}": ${r.map((v) => `${v.titulo} (${v.arquivo ?? "sem arquivo"})`).join("; ")}. Diga o arquivo.`);
  }
  return parar(`Não achei "${qual}" no plano. Só posto vídeo que está em videos.js.`);
}
const redesDo = (v) => [...new Set(lista(v.redes).map((x) => redeDe(x) ?? x))];
/** O que o plano pede agora para um vídeo numa rede. É isto que a pessoa autoriza, campo por campo. */
function desejo(v, rede, config) {
  const legenda = String(v.legendas?.[rede] ?? v.legenda ?? "").replace(/\r\n/g, "\n").trim();
  return { titulo: rede === "youtube" ? String(v.titulo ?? "").trim() : "", legenda, quando: instante(v.data), conta: String(v.contas?.[rede] ?? config.postar?.[rede] ?? ""), ia: v.ia === true, criancas: rede === "youtube" && v.criancas === true };
}
const MUDOU = { titulo: "o título mudou", legenda: "a legenda mudou", quando: "a hora mudou", ia: "o aviso de IA mudou", criancas: "a marca de vídeo para crianças mudou" };
/** null quando tudo continua igual ao que a pessoa autorizou; senão, o motivo. */
function mudouNoPlano(e) {
  const videos = lerPlano(e.pasta), v = videos.find((x) => arquivoDe(e.pasta, x) === e.caminho);
  if (!v) return "o vídeo saiu do plano ou o arquivo mudou de lugar";
  if (v.etapa !== "agendado") return "o vídeo não está mais marcado para sair";
  if (!redesDo(v).includes(e.rede)) return `${NOMES[e.rede]} saiu do plano deste vídeo`;
  const d = desejo(v, e.rede, lerConfig(e.pasta));
  // Compara a escolha escrita, não só a conta: tirar a escolha também é mudar.
  if (d.conta !== e.escolha) return "a conta mudou";
  return MUDOU[Object.keys(MUDOU).find((k) => d[k] !== e[k])] ?? null;
}

// ---------------------------------------------------------------- o que a tela lê

const chaveDoEnvio = (pasta, caminho, rede) => createHash("sha1").update([pasta, caminho, rede].join("\n")).digest("hex").slice(0, 16);
/** envios.js leva só o que aparece na tela: nem chave, nem código, nem a frase da pessoa. */
function mostrarNaTela(p, r) {
  const f = path.join(p, "envios.js"), antes = existsSync(f) ? lerJs(f, "ENVIOS") : null;
  const envios = Object.values(r.envios).filter((e) => e.pasta === p).map((e) => ({ arquivo: e.arquivo, rede: e.rede, conta: e.conta, estado: e.estado, quando: new Date(e.quando).toISOString(), ...(e.saiu_em ? { saiu_em: e.saiu_em } : {}), ...(e.link ? { link: e.link } : {}), ...(e.post_id ? { id: e.post_id } : {}), ...(e.motivo ? { motivo: e.motivo } : {}) }));
  gravar(f, `window.ENVIOS = ${JSON.stringify({ redes: carteira().ligadas.length ? carteira().ligadas : antes?.redes ?? [], envios }, null, 1)};\n`);
}

// ---------------------------------------------------------------- conectar e contas

async function conectar(rede) {
  if (redeDe(rede ?? "") !== "youtube") parar("Só o YouTube se conecta por aqui. Instagram e Facebook usam a chave da Meta (guias/postar.md).");
  const s = lerSegredos();
  if (!s.POSTAR_YOUTUBE_CLIENTE || !s.POSTAR_YOUTUBE_SEGREDO) parar(`Falta colar POSTAR_YOUTUBE_CLIENTE e POSTAR_YOUTUBE_SEGREDO em ${SEGREDOS} (guias/postar.md).`);
  const estado = randomBytes(16).toString("hex"), prova = randomBytes(48).toString("base64url");
  const volta = await new Promise((ok, erro) => {
    const servidor = createServer((q, r) => {
      const u = new URL(q.url, "http://127.0.0.1"), aqui = `http://127.0.0.1:${servidor.address().port}`;
      const dizer = (t) => { r.writeHead(200, { "content-type": "text/html; charset=utf-8" }); r.end(`<!doctype html><meta charset="utf-8"><title>Quadro de vídeos</title><p style="font:18px system-ui;margin:15vh auto;max-width:32em">${t}</p>`); };
      if (u.pathname === "/") { r.writeHead(302, { location: `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: s.POSTAR_YOUTUBE_CLIENTE, redirect_uri: aqui + "/volta", response_type: "code", scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly", code_challenge: createHash("sha256").update(prova).digest("base64url"), code_challenge_method: "S256", state: estado, access_type: "offline", prompt: "consent" })}` }); return r.end(); }
      if (u.pathname !== "/volta" || u.searchParams.get("state") !== estado) { r.writeHead(404); return r.end(); }
      const code = u.searchParams.get("code");
      dizer(code ? "Pronto. Pode fechar esta aba e voltar para a conversa." : "Você não deu a permissão. Nada foi ligado.");
      fechar(code ? null : new Error("a permissão não foi dada no Google"), code && { code, redirect_uri: aqui + "/volta" });
    });
    const fechar = (e, v) => { clearTimeout(limite); servidor.close(); setTimeout(() => servidor.closeAllConnections(), 500); e ? erro(e) : ok(v); };
    const limite = setTimeout(() => fechar(new Error("ninguém entrou em 10 minutos. Rode de novo")), 10 * MIN);
    servidor.listen(0, "127.0.0.1", () => {
      const u = `http://127.0.0.1:${servidor.address().port}/`;
      console.log(`Abra ${u} no navegador deste computador, entre no Google e aceite. Espero 10 minutos.`);
      if (process.env.QUADRO_NAO_ABRIR) return;
      const [prog, ...args] = process.platform === "win32" ? ["rundll32", "url.dll,FileProtocolHandler", u] : [process.platform === "darwin" ? "open" : "xdg-open", u];
      spawn(prog, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
    });
  });
  const t = await trocarNoGoogle({ grant_type: "authorization_code", client_id: s.POSTAR_YOUTUBE_CLIENTE, client_secret: s.POSTAR_YOUTUBE_SEGREDO, code_verifier: prova, ...volta });
  if (!t.refresh_token) parar("O Google não mandou a chave que dura. Rode de novo.");
  if (t.scope && !["youtube.upload", "youtube.readonly"].every((x) => t.scope.includes(x))) parar("Faltou marcar uma das duas permissões do YouTube. Rode de novo e deixe as duas marcadas.");
  guardarSegredo("POSTAR_YOUTUBE_CHAVE", t.refresh_token);
  const [c] = await contaDoYouTube(lerSegredos());
  console.log(`YouTube ligado: ${c.conta}. Vídeo só sai com o sim da pessoa.`);
}

async function contas(pasta) {
  const p = naPasta(pasta), c = carteira();
  if (!c.ligadas.length) parar(`Nenhuma chave de postar em ${SEGREDOS}. Siga guias/postar.md.`);
  for (const rede of c.ligadas) try { const l = await c.de(rede); console.log(`${NOMES[rede]}: ${l.length ? l.map((x) => x.conta).join(", ") : "a chave não dá acesso a nenhuma conta"}`); } catch (e) { console.log(`${NOMES[rede]}: ${semChave(e.message)}`); process.exitCode = 1; }
  console.log("TikTok: só à mão, por regra do TikTok. O quadro deixa a legenda e o link prontos.");
  await comTrava(async () => mostrarNaTela(p, lerRegistro()));
}

// ---------------------------------------------------------------- pedir e autorizar

const JA_FOI = ["publicando", "processando", "agendado_la", "saiu", "duvida"], podeEstarLa = (e) => JA_FOI.includes(e.estado) || (e.estado === "erro" && !!e.post_id), VIVOS = ["autorizado", "enviando", "publicando", "processando", "agendado_la"];
const jaFoi = (r, { sha, caminho, rede, contaId }) => Object.values(r.envios).find((e) => podeEstarLa(e) && e.rede === rede && e.contaId === contaId && (e.sha === sha || e.caminho === caminho));
const ondeEsta = (e) => ({ saiu: `este vídeo já saiu no ${NOMES[e.rede]} em ${e.conta}${e.link ? `: ${e.link}` : ""}`, agendado_la: `este vídeo já está marcado dentro do ${NOMES[e.rede]}`, duvida: `não sei se este vídeo saiu no ${NOMES[e.rede]}. Confira na rede e use o comando responder`, erro: `este vídeo já está no ${NOMES[e.rede]}, mas ${e.motivo}` })[e.estado] ?? `este vídeo está saindo agora no ${NOMES[e.rede]}`;
const daRede = (rede, t) => (rede === "youtube" || rede === "facebook") && t - Date.now() >= FOLGA && (rede !== "facebook" || t - Date.now() <= LIMITE_FACEBOOK);
const minutos = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Nome de arquivo com quebra de linha ou letra que inverte o texto poderia mostrar outro caminho. */
const semControle = (t) => t.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, "?");
async function pedir(pasta, qual, quais) {
  const p = naPasta(pasta), v = acharVideo(lerPlano(p), qual), config = lerConfig(p), caminho = arquivoDe(p, v), quando = instante(v.data);
  if (!caminho) parar(`"${v.titulo}" não tem um arquivo de vídeo neste computador. Só posto vídeo local que está no plano.`);
  const recusa = recusaDoArquivo(caminho);
  if (recusa) parar(`Não posto ${semControle(caminho)}: ${recusa}.`);
  if (v.etapa !== "agendado" || quando === null) parar(`"${v.titulo}" precisa estar como "agendado", com dia e hora, em videos.js. Para sair já, ponha a hora de agora.`);
  if (quando < Date.now() - ATRASO) parar(`A hora marcada (${quandoPorExtenso(quando)}) já passou há mais de 2 horas. Pergunte à pessoa o novo dia e hora.`);
  const doPlano = redesDo(v), pedidas = quais ? [...new Set(quais.split(",").map((x) => redeDe(x) ?? x.trim()))] : doPlano;
  if (!pedidas.length) parar(`"${v.titulo}" não tem rede no plano. Pergunte à pessoa em quais postar e escreva em "redes".`);
  for (const x of pedidas) if (!doPlano.includes(x)) parar(`${NOMES[x] ?? x} não está em "redes" deste vídeo no plano. Se a pessoa pediu, escreva lá antes.`);
  const c = carteira(), video = lerVideo(caminho), bytes = statSync(caminho).size, sha = digital(caminho), registro = lerRegistro(), itens = [], naoDa = [], aMao = [];
  for (const rede of pedidas) {
    const d = desejo(v, rede, config);
    if (!c.ligadas.includes(rede)) { aMao.push({ rede, d }); continue; }
    let conta;
    try {
      const todas = await c.de(rede), dela = d.conta ? todas.filter((x) => simples(x.conta) === simples(d.conta)) : todas;
      if (dela.length !== 1) { naoDa.push([rede, !todas.length ? "a chave não dá acesso a nenhuma conta" : dela.length ? `há mais de uma conta (${todas.map((x) => x.conta).join(", ")}). Pergunte qual e escreva em config.json, em "postar"` : `a conta ${d.conta} não está nesta chave. Há: ${todas.map((x) => x.conta).join(", ")}`]); continue; }
      conta = dela[0];
    } catch (e) { naoDa.push([rede, semChave(e.message)]); continue; }
    const { impede, avisos } = conferirRegras(rede, video, bytes, d), antes = jaFoi(registro, { sha, caminho, rede, contaId: conta.id });
    if (antes) impede.unshift(ondeEsta(antes));
    if (impede.length) { naoDa.push([rede, impede.join("; ")]); continue; }
    const achado = (lerJs(path.join(p, "posts.js"), "POSTS")?.contas ?? []).filter((x) => x.rede === rede).flatMap((x) => x.posts ?? []).find((x) => simples(x.titulo) && [simples(v.titulo), simples(d.legenda.split("\n")[0].replace(/#\S+/g, ""))].includes(simples(x.titulo)));
    if (achado) avisos.push(`já existe um post com este texto na rede (${achado.link ?? "sem link"}). Confira se não é repetido`);
    itens.push({ ...d, rede, escolha: d.conta, conta: conta.conta, contaId: conta.id, avisos });
  }
  const linhas = [`Vídeo: ${v.arquivo}${video ? ` (${minutos(video.segundos)}, ${Math.round(video.largura)} por ${Math.round(video.altura)}, ${Math.max(0.1, bytes / MB).toFixed(1).replace(".", ",")} MB)` : ""}`, `Arquivo que vai sair: ${semControle(caminho)}`];
  for (const i of itens) linhas.push("", `${NOMES[i.rede]}, conta ${i.conta}`, `  Quando: ${quandoPorExtenso(i.quando)}${i.quando <= Date.now() ? " (sai assim que a pessoa disser sim)" : daRede(i.rede, i.quando) ? ` (eu envio antes e o ${NOMES[i.rede]} publica na hora)` : " (este computador precisa estar ligado e com internet)"}`, ...(i.rede === "youtube" ? [`  Título: ${i.titulo}`, `  Para todo mundo ver, como público. Feito para crianças: ${i.criancas ? "sim" : "não"}`] : ["  Como Reel, para todo mundo ver"]), `  Aviso de conteúdo feito com IA: ${i.ia ? "sim" : "não"}`, `  ${i.rede === "youtube" ? "Descrição" : "Legenda"}: ${i.legenda ? "" : "(vazia)"}`, ...(i.legenda ? i.legenda.split("\n").map((l) => `    ${l}`) : []), ...i.avisos.map((a) => `  Atenção: ${a}`));
  for (const [rede, motivo] of naoDa) linhas.push("", `${NOMES[rede]}: não dá para postar. Motivo: ${motivo}.`);
  for (const { rede, d } of aMao) linhas.push("", `${NOMES[rede] ?? rede}: esta a pessoa posta à mão.${ENVIO_A_MAO[rede] ? ` Enviar em ${ENVIO_A_MAO[rede]}` : ""}`, `  Arquivo: ${caminho}`, `  Legenda: ${d.legenda || "(vazia)"}`);
  if (!itens.length) { console.log(linhas.join("\n")); console.log("\nNada para autorizar."); process.exitCode = naoDa.length ? 1 : 0; return; }
  const letras = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", codigo = Array.from(randomBytes(6), (b) => letras[b % letras.length]).join("");
  await comTrava(async () => {
    const r = lerRegistro();
    for (const [k, x] of Object.entries(r.pedidos)) if (Date.now() - x.em > VALE_PEDIDO || (x.pasta === p && x.caminho === caminho)) delete r.pedidos[k];
    r.pedidos[codigo] = { em: Date.now(), pasta: p, caminho, arquivo: String(v.arquivo), nome: String(v.titulo), sha, bytes, itens: itens.map(({ avisos, ...i }) => i) };
    gravarRegistro(r);
    mostrarNaTela(p, r);
  });
  console.log(["NADA SAIU AINDA. Mostre à pessoa tudo o que está entre as linhas, sem resumir, e pergunte se pode.", "----------", ...linhas, "----------", `Código deste pedido: ${codigo}`, `Só depois que ELA responder que sim: autorizar "<pasta>" ${codigo} "<o que ela respondeu>"`].join("\n"));
}

/** Precisa ter um sim, e nada que recuse, adie ou peça mudança. Na dúvida é não: perguntar de novo custa pouco. */
export function ehSim(frase) {
  const limpa = String(frase).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\b(sem|nao tem|nao ha) (nenhum )?(problemas?|duvidas?)\b/g, " ");
  const palavras = limpa.match(/[\p{L}\p{N}]+|👍/gu) ?? [];
  const recusa = /^(n|nn|nao|nops?|nunca|jamais|nada|nem|nenhum\w*|sem|cancel\w*|esper\w*|aguard\w*|calma|par[ae]|pera|pere|ainda|depois|talvez|mas|porem|so|exceto|menos|antes|mud\w*|troc\w*|corrig\w*|errad\w*|not|dont|wait|stop)$/;
  const aceita = /^(s|sim|pode|podem|ok|okay|isso|manda|mande|posta|poste|postar|publica|publique|publicar|autorizo|autorizado|confirmo|confirmado|aprovo|aprovado|claro|bora|beleza|blz|certo|certeza|perfeito|fechado|yes|👍)$/;
  return palavras.some((x) => aceita.test(x)) && !palavras.some((x) => recusa.test(x));
}

async function autorizar(pasta, codigo, frase) {
  const p = naPasta(pasta);
  if (!String(frase ?? "").trim()) parar("Falta a resposta da pessoa. Mostre o pedido, espere ela responder e passe a resposta dela.");
  if (!ehSim(frase)) parar("Isso não parece um sim claro. Não autorizei nada. Pergunte de novo à pessoa, e se ela pediu mudança, mude o plano e rode pedir outra vez.");
  await comTrava(async () => {
    const r = lerRegistro(), x = r.pedidos[String(codigo ?? "").toUpperCase()];
    if (!x || x.pasta !== p || Date.now() - x.em > VALE_PEDIDO) parar("Este código não existe ou venceu. Rode pedir de novo e mostre o resultado à pessoa.");
    if (!existsSync(x.caminho) || digital(x.caminho) !== x.sha) parar("O arquivo do vídeo mudou depois do pedido. Rode pedir de novo.");
    const recusa = recusaDoArquivo(x.caminho);
    if (recusa) parar(`Não autorizei: ${recusa}.`);
    const novos = x.itens.map((i) => ({ ...i, pasta: p, caminho: x.caminho, arquivo: x.arquivo, nome: x.nome, sha: x.sha, bytes: x.bytes }));
    for (const e of novos) {
      const m = mudouNoPlano(e), antes = jaFoi(r, e);
      if (m) parar(`Depois do pedido, ${m}. Rode pedir de novo e mostre à pessoa.`);
      if (antes) parar(`Não autorizei: ${ondeEsta(antes)}.`);
      if (e.quando < Date.now() - ATRASO) parar("A hora marcada passou há mais de 2 horas. Pergunte o novo horário.");
    }
    for (const e of novos) r.envios[chaveDoEnvio(p, e.caminho, e.rede)] = { ...e, estado: "autorizado", sim: { em: new Date().toISOString(), resposta: String(frase).slice(0, 300) }, passos: [{ em: new Date().toISOString(), estado: "autorizado" }] };
    delete r.pedidos[String(codigo).toUpperCase()];
    gravarRegistro(r);
    mostrarNaTela(p, r);
    console.log(`Autorizado: ${novos.map((e) => `${NOMES[e.rede]} (${e.conta}), ${quandoPorExtenso(e.quando)}`).join("; ")}.`);
    console.log("Mudar o vídeo, a legenda, a conta ou a hora anula. Agora rode postar: ele publica o que já está na hora e entrega à rede o que ela mesma agenda.");
  });
}

// ---------------------------------------------------------------- postar

/** Cada passo é escrito no disco antes de acontecer. */
function caderno(r, minha) {
  return (e, estado, mais = {}) => {
    minha();
    Object.assign(e, { motivo: undefined }, mais, { estado });
    e.passos = [...(e.passos ?? []).slice(-30), { em: new Date().toISOString(), estado, ...(e.motivo ? { motivo: e.motivo } : {}) }];
    gravarRegistro(r);
    // A tela é só um espelho: se ela não puder ser gravada agora, o registro já está certo.
    try { mostrarNaTela(e.pasta, r); } catch { /* vai no próximo passo */ }
  };
}
/** Última conferida antes do passo que não tem volta. */
function aindaVale(e, x) {
  x.minha();
  const m = mudouNoPlano(e);
  if (m) throw falhou(`depois do sim, ${m}. Precisa de outro sim`, { anula: true });
}
/** O arquivo inteiro na memória: o que é conferido é exatamente o que sobe. */
function lerConferido(e) {
  const recusa = recusaDoArquivo(e.caminho);
  if (recusa) throw falhou(recusa, { anula: true });
  const b = readFileSync(e.caminho);
  if (createHash("sha256").update(b).digest("hex") !== e.sha) throw falhou("o arquivo do vídeo mudou depois do sim. Precisa de outro sim", { anula: true });
  return b;
}
async function subirParaMeta(url, token, b) {
  const r = await chamar("meta", url, { method: "POST", headers: { Authorization: `OAuth ${token}`, offset: "0", file_size: String(b.length), "content-type": "application/octet-stream" }, body: b }, 60 * MIN), j = comoJson(r.texto);
  if (r.status < 300 && j?.success) return;
  if (r.status >= 500 || !j) throw falhou("o envio do vídeo para a Meta caiu no meio", { perdida: true });
  throw falhou(semChave(j.error?.message ?? j.debug_info?.message ?? `a Meta não aceitou o arquivo (erro ${r.status})`));
}
const noAr = (e, x, mais) => x.passo(e, "saiu", { saiu_em: new Date().toISOString(), remoto: undefined, ...mais });
const DUVIDA = (rede) => `a rede não confirmou se saiu. Olhe no ${NOMES[rede]} e diga se está lá`;

/** Procura o post nas publicações da conta, pela hora e pela legenda. */
async function acharNoInstagram(e, c) {
  const l = (await meta(`${META}/${c.id}/media?${new URLSearchParams({ fields: "id,caption,timestamp,permalink", limit: "25" })}`, c.token)).data ?? [];
  return l.find((m) => Date.parse(m.timestamp) >= e.publicando_em - 2 * MIN && String(m.caption ?? "").trim() === e.legenda);
}
async function conferirInstagram(e, c, x) {
  for (let vez = 0; ; vez++) {
    try {
      const { status_code } = await meta(`${META}/${e.remoto.container}?fields=status_code`, c.token), post = await acharNoInstagram(e, c);
      // Sem legenda, um post parecido não prova nada: aí só vale a palavra da rede.
      if ((post && e.legenda) || status_code === "PUBLISHED") return noAr(e, x, { post_id: post?.id, link: post?.permalink });
      if (status_code === "ERROR" || status_code === "EXPIRED") return x.passo(e, "erro", { motivo: "o Instagram não conseguiu publicar este vídeo" });
    } catch (f) { if (!f.perdida && !f.espera) throw f; }
    if (vez >= VEZES) return x.passo(e, "duvida", { motivo: DUVIDA(e.rede) });
    await dormir(ESPERA);
  }
}
async function noInstagram(e, c, x) {
  if (e.estado === "publicando") return conferirInstagram(e, c, x);
  if (!e.remoto?.subiu) {
    const uso = (await meta(`${META}/${c.id}/content_publishing_limit?fields=quota_usage,config`, c.token)).data?.[0];
    if (uso?.config?.quota_total && uso.quota_usage >= uso.config.quota_total) throw falhou("o Instagram já recebeu o limite de posts das últimas 24 horas", { espera: true });
    const b = lerConferido(e);
    x.passo(e, "enviando", { remoto: undefined });
    const { id } = await meta(`${META}/${c.id}/media`, c.token, { media_type: "REELS", upload_type: "resumable", caption: e.legenda, ...(e.ia ? { is_ai_generated: "true" } : {}) });
    if (!/^\d+$/.test(id ?? "")) throw falhou("o Instagram respondeu algo que eu não entendi");
    await subirParaMeta(`${SOBE}/ig-api-upload/${VERSAO}/${id}`, c.token, b);
    x.passo(e, "enviando", { remoto: { container: id, subiu: true } });
  }
  for (let vez = 0; ; vez++) {
    const { status_code, status } = await meta(`${META}/${e.remoto.container}?fields=status_code,status`, c.token);
    if (status_code === "FINISHED") break;
    if (status_code === "PUBLISHED") return conferirInstagram({ ...e, publicando_em: 0 }, c, { ...x, passo: (_, ...a) => x.passo(e, ...a) });
    if (status_code === "EXPIRED") { e.remoto = undefined; throw falhou("o envio venceu antes de publicar", { espera: true }); }
    if (status_code === "ERROR") throw falhou(`o Instagram não aceitou o vídeo${status ? ` (${semChave(status)})` : ""}`);
    if (vez >= VEZES) throw falhou("o Instagram ainda está preparando o vídeo", { espera: true });
    await dormir(ESPERA);
  }
  aindaVale(e, x);
  x.passo(e, "publicando", { publicando_em: Date.now() });
  let r;
  try { r = await meta(`${META}/${c.id}/media_publish`, c.token, { creation_id: e.remoto.container }); } catch (f) { if (f.perdida) return conferirInstagram(e, c, x); throw Object.assign(f, { recusado: true }); }
  let link;
  try { link = (await meta(`${META}/${r.id}?fields=permalink`, c.token)).permalink; } catch { /* saiu; o link vem na próxima leitura */ }
  noAr(e, x, { post_id: r.id, link, ...(r.config_issue === "CAPTION_NOT_ATTACHED" ? { motivo: "saiu, mas o Instagram não pôs a legenda. Edite o post no aplicativo" } : {}) });
}

async function conferirFacebook(e, c, x, vezes = VEZES) {
  for (let vez = 0; ; vez++) {
    try {
      const v = await meta(`${META}/${e.remoto.video}?fields=status,permalink_url`, c.token), s = v.status ?? {}, pub = s.publishing_phase ?? {};
      const erro = pub.error ?? pub.errors?.[0] ?? s.processing_phase?.error ?? s.processing_phase?.errors?.[0];
      if (s.video_status === "error" || erro) return x.passo(e, "erro", { motivo: `o Facebook não publicou${erro?.message ? `: ${semChave(erro.message)}` : ""}` });
      const guardado = /^(scheduled|draft)$/i.test(pub.publish_status ?? "");
      if (pub.status === "complete" && !guardado) return noAr(e, x, { post_id: e.remoto.video, link: linkDoFacebook(v.permalink_url) ?? undefined });
      if (e.remoto.marcado && (guardado || pub.status === "complete") && e.quando > Date.now()) return e.estado === "agendado_la" || x.passo(e, "agendado_la");
      // O Facebook recebeu o pedido de publicar e ainda trabalha nele.
      if (e.estado === "publicando" && pub.status === "in_progress") x.passo(e, "processando");
    } catch (f) { if (!f.perdida && !f.espera) throw f; }
    if (vez >= vezes) break;
    await dormir(ESPERA);
  }
  if (e.estado === "publicando" || (e.estado === "processando" && Date.now() - e.publicando_em > ATRASO) || (e.estado === "agendado_la" && Date.now() - e.quando > ATRASO)) x.passo(e, "duvida", { motivo: DUVIDA(e.rede) });
}
async function noFacebook(e, c, x) {
  if (e.estado === "agendado_la" && e.quando > Date.now()) return;
  if (e.estado !== "autorizado" && e.estado !== "enviando") return conferirFacebook(e, c, x, e.estado === "publicando" ? VEZES : 0);
  const b = lerConferido(e);
  x.passo(e, "enviando", { remoto: undefined });
  const { video_id } = await meta(`${META}/${c.id}/video_reels`, c.token, { upload_phase: "start" });
  if (!/^\d+$/.test(video_id ?? "")) throw falhou("o Facebook respondeu algo que eu não entendi");
  await subirParaMeta(`${SOBE}/video-upload/${VERSAO}/${video_id}`, c.token, b);
  aindaVale(e, x);
  // O envio pode ter demorado: só agora decide se a rede ainda tem tempo de agendar.
  const marcado = daRede("facebook", e.quando);
  if (!marcado && e.quando > Date.now()) await dormir(e.quando - Date.now());
  if (!marcado) aindaVale(e, x);
  x.passo(e, "publicando", { publicando_em: Date.now(), remoto: { video: video_id, marcado } });
  try { await meta(`${META}/${c.id}/video_reels`, c.token, { upload_phase: "finish", video_id, description: e.legenda, video_state: marcado ? "SCHEDULED" : "PUBLISHED", ...(marcado ? { scheduled_publish_time: String(Math.floor(e.quando / 1000)) } : {}), ...(e.ia ? { is_ai_generated: "true" } : {}) }); } catch (f) { if (f.perdida) return conferirFacebook(e, c, x); throw Object.assign(f, { recusado: true }); }
  x.passo(e, marcado ? "agendado_la" : "processando");
  if (!marcado) await conferirFacebook(e, c, x);
}

const linkDoYouTube = (id) => `https://www.youtube.com/watch?v=${id}`;
async function acharNoYouTube(e, c) {
  if (!c.envios) return null;
  const l = comoJson((await google(`${GOOGLE}/youtube/v3/playlistItems?${new URLSearchParams({ part: "snippet", maxResults: "20", playlistId: c.envios })}`, c.token)).texto)?.items ?? [];
  return l.find((i) => Date.parse(i.snippet?.publishedAt) >= e.publicando_em - 2 * MIN && i.snippet.title === e.titulo)?.snippet?.resourceId?.videoId;
}
/** O vídeo está no YouTube: público, esperando a hora marcada ou recusado? */
async function conferirYouTube(e, c, x) {
  const id = e.remoto?.video ?? e.post_id, la = { post_id: id, link: linkDoYouTube(id) }, ir = (estado, mais) => (e.estado !== estado || (mais?.motivo ?? undefined) !== e.motivo) && x.passo(e, estado, { ...la, ...mais });
  let s;
  try { s = comoJson((await google(`${GOOGLE}/youtube/v3/videos?${new URLSearchParams({ part: "status", id })}`, c.token)).texto)?.items?.[0]?.status; } catch (f) { if (f.perdida || f.espera) return; throw f; }
  if (!s) return Date.now() - e.publicando_em > ATRASO ? ir("duvida", { motivo: DUVIDA(e.rede) }) : ir("processando");
  if (["failed", "rejected"].includes(s.uploadStatus)) return x.passo(e, "erro", { remoto: undefined, post_id: undefined, link: la.link, motivo: `o YouTube recebeu e recusou o vídeo (${s.failureReason ?? s.rejectionReason ?? "sem motivo"})` });
  if (s.privacyStatus === "public") return noAr(e, x, la);
  if (e.remoto?.marcado && e.quando > Date.now() - 10 * MIN) return ir("agendado_la", { motivo: e.estado === "agendado_la" ? e.motivo : undefined });
  return ir("erro", { motivo: "ele ficou privado. Abra o YouTube Studio e mude para público" });
}
const chegouAte = (r) => { const m = /bytes=0-(\d+)/.exec(r.cabecalho.get("range") ?? ""); return m ? Number(m[1]) + 1 : 0; };
/** Pergunta à sessão de envio quanto chegou. Vídeo completo devolve o número dele, mesmo que a primeira resposta tenha se perdido. */
async function perguntarSessao(e, c) {
  try {
    const r = await google(e.remoto.sessao, c.token, { method: "PUT", headers: { "content-range": `bytes */${e.bytes}` } });
    return r.status === 308 ? { ate: chegouAte(r) } : { video: comoJson(r.texto)?.id };
  } catch (f) { if ([400, 403, 404, 410].includes(f.status)) return { venceu: true }; throw f; }
}
async function noYouTube(e, c, x) {
  if (e.remoto?.video || e.post_id) { if (e.estado === "agendado_la" && e.quando > Date.now()) return; return conferirYouTube(e, c, x); }
  const chegou = (video) => { x.passo(e, "processando", { post_id: video, remoto: { video, marcado: e.remoto.marcado } }); return conferirYouTube(e, c, x); };
  let ate = 0;
  const retomar = async () => {
    for (let vez = 0; ; vez++) {
      let s = null;
      try { s = await perguntarSessao(e, c); } catch (f) { if (!f.perdida && !f.espera) throw f; }
      if (s?.video) return s.video;
      if (s?.ate !== undefined) { ate = s.ate; return null; }
      if (s && e.estado !== "publicando") { e.remoto = undefined; return null; }
      if (s) { const id = await acharNoYouTube(e, c).catch(() => null); if (id) return id; }
      if (vez >= VEZES) { if (e.estado !== "publicando") throw falhou("sem resposta do YouTube", { perdida: true }); x.passo(e, "duvida", { motivo: DUVIDA(e.rede) }); return false; }
      await dormir(ESPERA);
    }
  };
  if (e.remoto?.sessao) { const id = await retomar(); if (id === false) return; if (id) return chegou(id); }
  if (statSync(e.caminho).size !== e.bytes) throw falhou("o arquivo do vídeo mudou depois do sim. Precisa de outro sim", { anula: true });
  // Sessão marcada para uma hora que já ficou perto demais não serve mais.
  if (e.remoto?.sessao && e.estado !== "publicando" && e.remoto.marcado !== daRede("youtube", e.quando)) { e.remoto = undefined; ate = 0; }
  if (!e.remoto?.sessao) {
    const marcado = daRede("youtube", e.quando);
    x.passo(e, "enviando", { remoto: undefined });
    const r = await google(`${GOOGLE}/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status`, c.token, { method: "POST", headers: { "content-type": "application/json; charset=UTF-8", "x-upload-content-length": String(e.bytes), "x-upload-content-type": "video/*" }, body: JSON.stringify({ snippet: { title: e.titulo, description: e.legenda }, status: { privacyStatus: marcado ? "private" : "public", ...(marcado ? { publishAt: new Date(e.quando).toISOString() } : {}), selfDeclaredMadeForKids: e.criancas, containsSyntheticMedia: e.ia } }) });
    const sessao = r.cabecalho.get("location");
    if (!oficial("google", sessao)) throw falhou("o YouTube mandou para um endereço que não é o oficial, então parei");
    x.passo(e, "enviando", { remoto: { sessao, marcado } });
  }
  // O último pedaço é o que faz o vídeo existir: ele só vai depois de conferir que o arquivo todo é o autorizado.
  const f = openSync(e.caminho, "r"), h = createHash("sha256"), b = Buffer.allocUnsafe(PEDACO);
  const encher = (de, quanto) => { let n = 0; while (n < quanto) { const k = readSync(f, b, n, quanto - n, de + n); if (!k) break; n += k; } return b.subarray(0, n); };
  try {
    // O arquivo aberto tem de ser o mesmo que foi conferido: o primeiro pedaço já sai daqui.
    const recusa = recusaDoArquivo(e.caminho) ?? (mesmo(fstatSync(f, { bigint: true }), statSync(e.caminho, { bigint: true })) ? null : "o arquivo do vídeo mudou depois do sim. Precisa de outro sim");
    if (recusa) throw falhou(recusa, { anula: true });
    for (let i = 0; i < ate; i += PEDACO) h.update(encher(i, Math.min(PEDACO, ate - i)));
    while (ate < e.bytes) {
      const parte = encher(ate, Math.min(PEDACO, e.bytes - ate)), fim = ate + parte.length;
      h.update(parte);
      const ultimo = fim >= e.bytes;
      if (ultimo) {
        if (h.copy().digest("hex") !== e.sha) throw falhou("o arquivo do vídeo mudou depois do sim. Precisa de outro sim", { anula: true });
        aindaVale(e, x);
        x.passo(e, "publicando", { publicando_em: e.publicando_em ?? Date.now() });
      } else x.minha();
      let r;
      try { r = await google(e.remoto.sessao, c.token, { method: "PUT", headers: { "content-type": "video/*", "content-range": `bytes ${ate}-${fim - 1}/${e.bytes}` }, body: parte }, 60 * MIN); } catch (g) {
        if (!ultimo || !g.perdida) throw Object.assign(g, { recusado: true });
        const id = await retomar();
        if (id === false) return;
        if (id) return await chegou(id);
        throw falhou("o último pedaço do vídeo não chegou ao YouTube", { perdida: true, incompleto: true });
      }
      if (r.status === 308) { const agora = chegouAte(r); if (ultimo || agora !== fim) throw falhou("o envio para o YouTube ficou pela metade", { perdida: true, incompleto: true }); ate = agora; continue; }
      const id = comoJson(r.texto)?.id;
      if (id) return await chegou(id);
      x.passo(e, "duvida", { motivo: DUVIDA(e.rede) });
      return;
    }
  } finally { closeSync(f); }
}
const COMO = { instagram: noInstagram, facebook: noFacebook, youtube: noYouTube };

function oQueFazer(e) {
  const falta = e.quando - Date.now();
  if (e.estado === "agendado_la") return { conferir: true, texto: falta > 0 ? "já está marcado dentro da rede" : "conferir se a rede publicou" };
  if (podeEstarLa(e)) return { conferir: true, texto: "conferir na rede se saiu, sem enviar de novo" };
  const m = mudouNoPlano(e) ?? (!existsSync(e.caminho) || statSync(e.caminho).size !== e.bytes || digital(e.caminho) !== e.sha ? "o arquivo do vídeo mudou" : recusaDoArquivo(e.caminho));
  if (m) return { anula: `depois do sim, ${m}. Precisa de outro sim` };
  if (falta < -ATRASO) return { atrasou: "passou mais de 2 horas da hora marcada. Pergunte se ainda é para postar" };
  if (daRede(e.rede, e.quando)) return { vai: true, texto: "enviar agora, para a rede publicar na hora marcada" };
  if (falta > 0) return { texto: "esperar a hora" };
  return { vai: true, texto: "publicar agora" };
}
const SITUACAO = { autorizado: "autorizado", enviando: "saindo", publicando: "saindo", processando: "saindo", agendado_la: "marcado dentro da rede", saiu: "saiu", erro: "deu erro", duvida: "não sei se saiu", atrasou: "atrasou", anulado: "sem autorização" };
const linha = (e, mais) => `${e.nome}, ${NOMES[e.rede]} (${e.conta}), ${quandoPorExtenso(e.quando)}: ${mais ?? SITUACAO[e.estado]}${!mais && e.link ? ` ${e.link}` : ""}${!mais && e.motivo ? `. ${e.motivo}` : ""}`;

async function postar(pasta, ...opcoes) {
  if (process.env.GITHUB_ACTIONS) parar("Postar só funciona no computador da pessoa.");
  for (const o of opcoes) if (!["--ensaio", "--ler"].includes(o)) parar(`Não conheço a opção ${o}. Use --ensaio ou --ler.`);
  const p = naPasta(pasta), meus = (r) => Object.values(r.envios).filter((e) => e.pasta === p && (VIVOS.includes(e.estado) || podeEstarLa(e)) && !["saiu", "duvida"].includes(e.estado)).sort((a, b) => a.quando - b.quando);
  if (opcoes.includes("--ensaio")) {
    const l = meus(lerRegistro());
    console.log("Ensaio: nada foi enviado e nada mudou.");
    for (const e of l) { const o = oQueFazer(e); console.log(linha(e, o.anula ?? o.atrasou ?? o.texto)); }
    if (!l.length) console.log("Nada autorizado.");
    return;
  }
  await comTrava(async (minha) => {
    const r = lerRegistro(), x = { minha, passo: caderno(r, minha) }, c = carteira(), l = meus(r);
    if (!l.length) console.log("Nada autorizado para postar.");
    for (const e of l) {
      const o = oQueFazer(e);
      if (o.anula) x.passo(e, "anulado", { motivo: o.anula });
      else if (o.atrasou) x.passo(e, "atrasou", { motivo: o.atrasou });
      else if (o.vai || o.conferir) try {
        const m = o.conferir && e.estado === "agendado_la" && e.quando > Date.now() ? mudouNoPlano(e) : null;
        if (m && !e.motivo) x.passo(e, "agendado_la", { motivo: `${m} no plano, mas o ${NOMES[e.rede]} já guardou a versão autorizada. Mude ou apague lá` });
        const conta = (await c.de(e.rede)).find((k) => k.id === e.contaId);
        if (!conta) throw falhou(`a chave não dá mais acesso à conta ${e.conta}`);
        await COMO[e.rede](e, conta, x);
      } catch (f) {
        if (!(f instanceof Error) || f.constructor !== Error) throw f;
        const motivo = semChave(f.message);
        if (f.anula) x.passo(e, "anulado", { motivo });
        // Antes de publicar, ou se a rede recusou, tentar de novo é seguro. Fora disso o vídeo pode estar no ar: só conferindo.
        else if (podeEstarLa(e) && !f.recusado && !f.incompleto) x.passo(e, e.estado, { motivo: `${motivo}. Ainda não consegui conferir se saiu` });
        else if (f.perdida || f.espera) x.passo(e, e.remoto ? "enviando" : "autorizado", { motivo: `${motivo}. Tento de novo na próxima vez` });
        else x.passo(e, "erro", { motivo });
      }
      console.log(linha(e));
      if (["erro", "duvida", "atrasou", "anulado"].includes(e.estado)) process.exitCode = 2;
    }
  });
  if (opcoes.includes("--ler")) {
    const lido = Date.parse(lerJs(path.join(p, "posts.js"), "POSTS")?.lido_em);
    if (!(Date.now() - lido < 6 * HORA)) try { await lerAsRedes(p); } catch (e) { console.log(`Não li as redes: ${semChave(e.message)}`); }
  }
}

// ---------------------------------------------------------------- situação, cancelar e responder

async function situacao(pasta) {
  const p = naPasta(pasta), l = Object.values(lerRegistro().envios).filter((e) => e.pasta === p).sort((a, b) => a.quando - b.quando);
  console.log(l.length ? l.map((e) => linha(e)).join("\n") : "Nada autorizado até agora.");
}
async function noRegistro(pasta, qual, fazer) {
  const p = naPasta(pasta);
  await comTrava(async (minha) => {
    const r = lerRegistro(), todos = Object.values(r.envios).filter((e) => e.pasta === p), q = simples(qual);
    const nomes = (e) => [e.nome, e.arquivo, e.arquivo.split(/[\\/]/).pop()].map(simples), exatos = todos.filter((e) => nomes(e).includes(q)), dele = exatos.length ? exatos : todos.filter((e) => q && nomes(e).some((n) => n.includes(q)));
    if (!dele.length) parar(`Não achei "${qual ?? ""}" entre os vídeos autorizados.`);
    if (new Set(dele.map((e) => e.caminho)).size > 1) parar(`Mais de um vídeo combina com "${qual}". Diga o arquivo.`);
    fazer(dele, caderno(r, minha));
  });
}
const cancelar = (pasta, qual, rede) => noRegistro(pasta, qual, (dele, passo) => {
  const l = dele.filter((e) => VIVOS.includes(e.estado) && (!rede || e.rede === redeDe(rede)));
  if (!l.length) parar("Não há nada autorizado para cancelar.");
  for (const e of l) {
    if (e.estado === "autorizado" || e.estado === "enviando") { passo(e, "anulado", { motivo: "cancelado a pedido", remoto: undefined }); console.log(linha(e)); } else { console.log(`${NOMES[e.rede]}: já está com a rede. Para não sair, apague ou mude lá${e.link ? `: ${e.link}` : " no aplicativo"}.`); process.exitCode = 1; }
  }
});
const responder = (pasta, qual, rede, resposta, link) => noRegistro(pasta, qual, (dele, passo) => {
  const e = dele.find((k) => k.rede === redeDe(rede ?? ""));
  if (!e || e.estado !== "duvida") parar("Este vídeo não está esperando resposta nesta rede.");
  if (resposta === "saiu") passo(e, "saiu", { saiu_em: new Date(e.publicando_em ?? e.quando).toISOString(), remoto: undefined, ...(/^https:\/\//.test(link ?? "") ? { link } : {}) });
  else if (resposta === "nao-saiu") passo(e, "anulado", { motivo: "a pessoa conferiu e não saiu. Para postar, peça de novo", remoto: undefined });
  else parar('Diga "saiu" ou "nao-saiu", conforme o que a pessoa viu na rede.');
  console.log(linha(e));
});

/** Só para o registro que sumiu. Com o registro no lugar não faz nada: não serve para repetir um vídeo que já saiu. */
async function recomecar(pasta, frase) {
  naPasta(pasta);
  await comTrava(async () => {
    if (!existsSync(MARCA) || temEnvio(doDisco())) parar("O registro está no lugar. Não há o que recomeçar.");
    if (!ehSim(frase ?? "")) parar("Falta um sim claro da pessoa. Explique que eu esqueço tudo o que já saiu e pergunte se pode recomeçar.");
    trocarRegistro(VAZIO());
    unlinkSync(MARCA);
    console.log("Registro novo, vazio. Eu não sei mais o que já saiu: antes de cada pedido, confira na rede se o vídeo não está lá.");
  });
}

export const COMANDOS = { conectar, contas, pedir, autorizar, postar, situacao, cancelar, responder, recomecar };
