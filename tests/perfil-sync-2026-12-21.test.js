// Sincronização foto/capa/Instagram entre aparelhos (1.4.22): abrir o
// Perfil busca os três da nuvem, salvar sem tocar não apaga nenhum,
// vazio da nuvem não sobrescreve cópia boa local e conta trocada não vaza.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');

function mesclador() {
  const ini = html.indexOf('function _perfilMesclarNuvem(local, nuvem, uid) {');
  const fim = html.indexOf('function _perfilLocalMinimo(uid, email, status) {', ini);
  assert.ok(ini > 0 && fim > ini);
  return new Function(html.slice(ini, fim) + '; return _perfilMesclarNuvem;')();
}
function sincronizador(ambiente) {
  const ini = html.indexOf('var _perfilInstagramEstado =');
  const fim = html.indexOf('function _perfilMostrarInstagramSalvo(valor) {', ini);
  assert.ok(ini > 0 && fim > ini);
  return new Function('window', '_getUid', '_lsGet', '_lsSet',
    '_perfilMostrarInstagramSalvo', 'showToast', '_perfilMesclarNuvem',
    '_aplicarBannerFoto', 'atualizarPreviewPerfil',
    html.slice(ini, fim) +
    '; return { sincronizar: _perfilSincronizarNuvem, estado: _perfilInstagramEstado,' +
    ' imagens: _perfilImagensEstado, marcarFoto: _perfilFotoMarcarEditada,' +
    ' marcarBanner: _perfilBannerMarcarEditado };'
  )(ambiente.window, ambiente._getUid, ambiente._lsGet, ambiente._lsSet,
    ambiente._perfilMostrarInstagramSalvo, ambiente.showToast, mesclador(),
    ambiente._aplicarBannerFoto, ambiente.atualizarPreviewPerfil);
}
function ambiente({ uid = 'u1', local = {}, nuvem = null, falha = false } = {}) {
  const amb = { local: { ...local }, mostrado: null, banner: undefined,
    toasts: [], uidAtual: uid, preview: 0 };
  amb.window = { _fb: { carregarPerfilPorUid: async (u) => {
    if (falha) { const e = new Error('network'); e.status = 0; throw e; }
    return u === uid ? nuvem : null;
  } } };
  amb._getUid = () => amb.uidAtual;
  amb._lsGet = () => ({ ...amb.local });
  amb._lsSet = (k, v) => { amb.local = { ...v }; return true; };
  amb._perfilMostrarInstagramSalvo = (v) => { amb.mostrado = v; };
  amb._aplicarBannerFoto = (v) => { amb.banner = v; };
  amb.atualizarPreviewPerfil = () => { amb.preview++; };
  amb.showToast = (m) => amb.toasts.push(m);
  return amb;
}
const tick = () => new Promise(r => setTimeout(r, 0));
const FOTO = 'data:image/webp;base64,FOTO';
const CAPA = 'data:image/webp;base64,CAPA';
const LINK = 'https://www.instagram.com/neto._guitars/';

test('aparelho sem cache mostra foto, capa e @ salvos na nuvem', async () => {
  const amb = ambiente({ local: { uid: 'u1', nome: 'Neto' },
    nuvem: { uid: 'u1', nome: 'Neto', foto: FOTO, bannerFoto: CAPA,
      link: LINK, instagram: 'neto._guitars' } });
  const s = sincronizador(amb);
  s.sincronizar({ uid: 'u1', nome: 'Neto' });
  assert.equal(s.imagens.fotoCarregada, false); // vazio local = desconhecido
  assert.equal(s.imagens.bannerCarregado, false);
  await tick();
  assert.equal(s.imagens.fotoCarregada, true);
  assert.equal(s.imagens.bannerCarregado, true);
  assert.equal(s.estado.carregado, true);
  assert.equal(amb.local.foto, FOTO);
  assert.equal(amb.local.bannerFoto, CAPA);
  assert.equal(amb.local.link, LINK);
  assert.equal(amb.banner, CAPA);
  assert.equal(amb.mostrado, LINK);
});

test('vazio da nuvem não sobrescreve cópia boa deste aparelho', async () => {
  const amb = ambiente({
    local: { uid: 'u1', nome: 'Neto', foto: FOTO, bannerFoto: CAPA,
      link: LINK, instagram: 'neto._guitars' },
    nuvem: { uid: 'u1', nome: 'Neto', foto: null, bannerFoto: null,
      link: '', instagram: '' } });
  const s = sincronizador(amb);
  s.sincronizar(amb.local);
  await tick();
  assert.equal(amb.local.foto, FOTO);
  assert.equal(amb.local.bannerFoto, CAPA);
  assert.equal(amb.local.link, LINK);
  assert.equal(amb.banner, CAPA);
  assert.equal(amb.mostrado, LINK);
});

test('leitura falhando mantém local, avisa e estado segue desconhecido', async () => {
  const amb = ambiente({ local: { uid: 'u1', nome: 'Neto' }, falha: true });
  const s = sincronizador(amb);
  s.sincronizar({ uid: 'u1', nome: 'Neto' });
  await tick();
  assert.equal(s.estado.carregado, false);
  assert.equal(s.imagens.fotoCarregada, false);
  assert.equal(s.imagens.bannerCarregado, false);
  assert.equal(amb.local.foto, undefined);
  assert.match(amb.toasts[0], /Nada foi apagado/);
});

test('troca de conta não vaza foto, capa nem @ da conta anterior', async () => {
  const amb = ambiente({ local: { uid: 'u1', nome: 'Neto' },
    nuvem: { uid: 'u1', foto: FOTO, bannerFoto: CAPA, link: LINK } });
  const s = sincronizador(amb);
  s.sincronizar({ uid: 'u1', nome: 'Neto' });
  amb.uidAtual = 'u2'; // trocou de conta antes da resposta chegar
  await tick();
  assert.equal(amb.local.foto, undefined);
  assert.equal(amb.local.bannerFoto, undefined);
  assert.equal(amb.mostrado, null);
  // Merge descarta local de outra conta inteiro.
  const m = mesclador();
  const mesclado = m({ uid: 'u1', foto: FOTO, bannerFoto: CAPA, link: LINK },
    { uid: 'u2', nome: 'Outra' }, 'u2');
  assert.equal(mesclado.foto, undefined);
  assert.equal(mesclado.bannerFoto, undefined);
  assert.equal(mesclado.link, undefined);
  assert.equal(mesclado.nome, 'Outra');
});

test('merge: nuvem completa, vazio não apaga, valor novo da nuvem vence', () => {
  const m = mesclador();
  const local = { uid: 'u1', nome: 'Neto', foto: FOTO, bannerFoto: CAPA, pin: '1234' };
  const completo = m(local, { foto: null, bannerFoto: 'data:image/webp;base64,NOVA',
    link: LINK }, 'u1');
  assert.equal(completo.foto, FOTO);
  assert.equal(completo.bannerFoto, 'data:image/webp;base64,NOVA');
  assert.equal(completo.link, LINK);
  assert.equal(completo.pin, '1234');
});

test('trava: salvar sem tocar não apaga foto/capa; remover intencional apaga', () => {
  // fbData nunca recebe null por campo não carregado.
  assert.doesNotMatch(html, /fbData\.bannerFoto = perfil\.bannerFoto \|\| null;/);
  assert.match(html, /if \(fotoConhecida && perfil\.foto\) fbData\.foto = perfil\.foto;/);
  assert.match(html, /else if \(_perfilImagensEstado\.fotoEditada && !perfil\.foto\) fbData\.foto = null;/);
  assert.match(html, /if \(bannerConhecido && perfil\.bannerFoto\) fbData\.bannerFoto = perfil\.bannerFoto;/);
  assert.match(html, /else if \(_perfilImagensEstado\.bannerEditado && !perfil\.bannerFoto\) fbData\.bannerFoto = null;/);
  // Posições só sobem junto da imagem conhecida/editada.
  assert.match(html, /hasOwnProperty\.call\(fbData, 'foto'\)/);
  assert.match(html, /hasOwnProperty\.call\(fbData, 'bannerFoto'\)/);
  // Trocar/remover/ajustar marcam edição intencional.
  assert.match(html, /function removerFotoPerfil\(\) \{\s*if \(typeof _perfilFotoMarcarEditada === 'function'\) _perfilFotoMarcarEditada\(\);/);
  assert.match(html, /function removerBannerFoto\(\) \{\s*if \(typeof _perfilBannerMarcarEditado === 'function'\) _perfilBannerMarcarEditado\(\);/);
  assert.match(html, /perfilFotoBase64 = _imagemPerfilDataUrl\(img, 1024, 1024, 800 \* 800\);\s*if \(perfilFotoBase64 && typeof _perfilFotoMarcarEditada === 'function'\) _perfilFotoMarcarEditada\(\);/);
  // Editor de capa sobe só posição, sem reenviar bannerFoto velho.
  assert.doesNotMatch(html, /_sincronizarBannerPerfil\(\{ bannerFoto: perfil\.bannerFoto/);
  // Cura do banner velho aposentada.
  assert.doesNotMatch(html, /function _curarBannerLocal\(\)/);
});

test('boot, login, PIN e reconfirmação usam o merge que não apaga', () => {
  assert.match(html, /var pLocal = _perfilMesclarNuvem\(_lsGet\('map_perfil_v1', \{\}\), perfilAtual, uid\);/);
  assert.match(html, /_perfilMesclarNuvem\(_perfilPendente, perfil, uid\)/);
  assert.match(html, /_perfilMesclarNuvem\(_perfilAnterior, perfil, uid\)/);
  assert.match(html, /if \(pf2\) pLocal2 = _perfilMesclarNuvem\(pLocal2, pf2, uid2\);/);
  assert.match(html, /var mescladoWatch = _perfilMesclarNuvem\(pLocalWatch, pf, uid\);/);
  // Reconfirmação completa mesmo com nome (sem foto/capa/@ neste aparelho).
  assert.doesNotMatch(html, /if \(!pLocalWatch\.nome \|\| pLocalWatch\.status === 'provisorio'\)/);
  // Local mínimo da mesma conta preserva foto/capa mesmo sem nome.
  assert.match(html, /if \(atual && atual\.uid === uid\) \{/);
  // Abrir o Perfil guarda conta e sincroniza da nuvem.
  assert.match(html, /perfilBruto\.uid !== uidPerfil/);
  assert.match(html, /_perfilSincronizarNuvem\(perfil\);/);
});

test('amigo aceito continua vendo foto, capa e Instagram', () => {
  assert.match(html, /const linkAmigo = ehAmigo \? await window\._fb\.carregarLinkPerfilAmigo\(uid\) : null;/);
  assert.match(html, /const bannerSrc = _imgSeguraAmigo\(u\.bannerFoto/);
  assert.match(html, /_instagramAplicarFoto\('pp-instagram-foto', 'pp-instagram-img',/);
});

test('versão 1.4.22 com notas PT EN ES da sincronização', () => {
  assert.ok(html.includes("const APP_VERSION = '1.4.22';"));
  assert.ok(html.includes('id="ob-versao">Versão 1.4.22<'));
  const ini = html.indexOf("'1.4.22': {");
  const bloco = html.slice(ini, html.indexOf("'1.4.21': {", ini));
  for (const lang of ['pt:', 'en:', 'es:']) assert.ok(bloco.includes(lang), lang);
  assert.match(bloco, /sincronizam entre aparelhos/);
  assert.match(bloco, /truly sync across devices/);
  assert.match(bloco, /se sincronizan entre aparatos/);
  assert.match(bloco, /não apaga mais nenhum dos três/);
});
