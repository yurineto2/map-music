const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
const rules = fs.readFileSync('firestore.rules.txt', 'utf8');

function normalizador() {
  const ini = html.indexOf('function _instagramNormalizar(valor) {');
  const fim = html.indexOf('window._instagramNormalizar = _instagramNormalizar;', ini);
  assert.ok(ini > 0 && fim > ini);
  return new Function(html.slice(ini, fim) + '; return _instagramNormalizar;')();
}

test('Instagram aceita @usuario, usuario e URL e canoniza', () => {
  const n = normalizador();
  for (const v of ['@enf_jurandirneto', 'enf_jurandirneto',
      'instagram.com/enf_jurandirneto', 'www.instagram.com/enf_jurandirneto/',
      'https://www.instagram.com/enf_jurandirneto/?igsh=abc']) {
    assert.deepEqual(n(v), { vazio: false, usuario: 'enf_jurandirneto',
      url: 'https://www.instagram.com/enf_jurandirneto/' }, v);
  }
  assert.deepEqual(n(''), { vazio: true, usuario: '', url: '' });
});

test('Instagram recusa outro domínio, caminho extra e usuário inválido', () => {
  const n = normalizador();
  for (const v of ['https://example.com/alice', 'https://instagram.com/p/ABC/',
      'https://instagram.com/explore/', '@.alice', '@alice.', '@al..ice',
      '@alice bob', 'javascript:alert(1)', 'https://user:pass@instagram.com/alice/']) {
    assert.equal(n(v), null, v);
  }
});

test('salvar mostra só fotinha + @, com editar/remover', () => {
  assert.match(html, /id="perfil-instagram-salvo"/);
  assert.match(html, /perfil-instagram-foto/);
  assert.match(html, /_perfilMostrarInstagramSalvo\(perfil\.link \|\| ''\)/);
  assert.match(html, /onclick="_perfilEditarInstagram\(\)">Editar/);
  assert.match(html, /onclick="_perfilRemoverInstagram\(\)">Remover/);
  assert.match(html, /editor\.style\.display = 'none'/);
  assert.match(html, /Instagram inválido\. Use @usuario ou instagram\.com\/usuario\./);
});

test('amigo vê @ embaixo e toca para abrir; link segue separado', () => {
  assert.match(html, /const linkAmigo = ehAmigo \? await window\._fb\.carregarLinkPerfilAmigo\(uid\) : null;/);
  assert.match(html, /ppLinkLabel\.textContent = '@' \+ instagramAmigo\.usuario/);
  assert.match(html, /ppLinkEl\.href = instagramAmigo\.url/);
  assert.match(html, /id="pp-link"[^>]*target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(html, /perfis_publicos' \+ uid, \{[^}]*link/);
});

test('regras só aceitam URL canônica do Instagram em perfis_links', () => {
  assert.match(rules, /match \/perfis_links\/\{uid\}/);
  assert.ok(rules.includes('instagram[.]com/[A-Za-z0-9._]{1,30}'));
  assert.match(rules, /acceptedFriend\(uid\)/);
});

test('versão e notas PT EN ES da sincronização do Instagram', () => {
  assert.match(html, /const APP_VERSION = '1\.4\.22';/);
  assert.match(html, /id="ob-versao">Versão 1\.4\.22</);
  assert.match(html, /'1\.4\.20': \{[\s\S]*?sincroniza entre aparelhos[\s\S]*?syncs across devices[\s\S]*?se sincroniza entre aparatos/);
  assert.match(html, /'1\.4\.19': \{[\s\S]*?usa a foto do seu perfil do Map Music/);
});

test('sem fonte externa de avatar do Instagram', () => {
  assert.doesNotMatch(html, /unavatar|_instagramFotoUrl/);
});

test('fotinha usa a foto do Map Music no Perfil próprio e no amigo, ícone só de reserva', () => {
  for (const id of ['perfil-instagram-foto', 'perfil-instagram-img',
      'pp-instagram-foto', 'pp-instagram-img']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.match(html, /class="instagram-foto-perfil"[^>]*loading="lazy"/);
  // Próprio: foto atual do perfil (em edição ou salva), com posição.
  assert.match(html, /src: perfilFotoBase64 \|\| perfil\.foto \|\| ''/);
  assert.match(html, /_instagramAplicarFoto\('perfil-instagram-foto', 'perfil-instagram-img',\s*fotoPerfil\.src, fotoPerfil\.posX, fotoPerfil\.posY\)/);
  // Trocar/remover a foto reflete no selo pelo preview do perfil.
  assert.match(html, /salvoInsta\.style\.display === 'flex'[\s\S]*?_instagramAplicarFoto\('perfil-instagram-foto', 'perfil-instagram-img',\s*foto \|\| '', perfil\.fotoPosX, perfil\.fotoPosY\)/);
  // Amigo: foto pública já exibida no perfil dele, só após amizade aceita.
  assert.match(html, /_instagramAplicarFoto\('pp-instagram-foto', 'pp-instagram-img',\s*_imgSeguraAmigo\(u\.foto \|\| u\.fotoUrl \|\| u\.fotoPerfil\), u\.fotoPosX, u\.fotoPosY\)/);
  // Só data:image ou https entram; falha volta ao ícone, sem imagem quebrada.
  assert.match(html, /!\/\^data:image\\\//);
  assert.match(html, /img\.onerror = function\(\) \{[\s\S]*?classList\.remove\('com-foto-perfil'\)[\s\S]*?removeAttribute\('src'\)/);
  assert.match(html, /\.com-foto-perfil \.instagram-foto-icone\{display:none\}/);
  assert.match(html, /_instagramAplicarFoto\('perfil-instagram-foto', 'perfil-instagram-img', ''\)/);
  assert.match(html, /_instagramAplicarFoto\('pp-instagram-foto', 'pp-instagram-img', ''\)/);
  // Editar/Remover e privacidade do amigo preservados.
  assert.match(html, /onclick="_perfilEditarInstagram\(\)">Editar/);
  assert.match(html, /onclick="_perfilRemoverInstagram\(\)">Remover/);
  assert.match(html, /const linkAmigo = ehAmigo \? await window\._fb\.carregarLinkPerfilAmigo\(uid\) : null;/);
});

// ── Sincronização entre aparelhos (1.4.20) ──────────────────────────────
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
  const corpo = html.slice(ini, fim);
  return new Function('window', '_getUid', '_lsGet', '_lsSet', '_perfilMostrarInstagramSalvo', 'showToast', '_perfilMesclarNuvem',
    corpo + '; return { sincronizar: _perfilSincronizarNuvem, estado: _perfilInstagramEstado, imagens: _perfilImagensEstado, marcar: _perfilInstagramMarcarEditado };'
  )(ambiente.window, ambiente._getUid, ambiente._lsGet, ambiente._lsSet,
    ambiente._perfilMostrarInstagramSalvo, ambiente.showToast, mesclador());
}
function ambienteSync({ uid = 'u1', local = {}, nuvem = null, falha = false } = {}) {
  const amb = { local: { ...local }, mostrado: null, toasts: [], uidAtual: uid };
  amb.window = { _instagramNormalizar: normalizador(),
    _fb: { carregarPerfilPorUid: async (u) => {
      if (falha) { const e = new Error('network'); e.status = 0; throw e; }
      if (u !== uid) return null;
      const n = normalizador()(nuvem || '');
      return { uid, nome: 'Neto', link: n && !n.vazio ? n.url : '',
        instagram: n && !n.vazio ? n.usuario : '' };
    } } };
  amb._getUid = () => amb.uidAtual;
  amb._lsGet = () => ({ ...amb.local });
  amb._lsSet = (k, v) => { amb.local = { ...v }; return true; };
  amb._perfilMostrarInstagramSalvo = (v) => { amb.mostrado = v; };
  amb.showToast = (m) => amb.toasts.push(m);
  return amb;
}
const tick = () => new Promise(r => setTimeout(r, 0));

test('aparelho novo sem cache local mostra o @ salvo na nuvem', async () => {
  const amb = ambienteSync({ local: { uid: 'u1', nome: 'Neto' },
    nuvem: 'https://www.instagram.com/neto._guitars/' });
  const s = sincronizador(amb);
  s.sincronizar({ uid: 'u1', nome: 'Neto' });
  assert.equal(s.estado.carregado, false); // vazio local = desconhecido
  await tick();
  assert.equal(s.estado.carregado, true);
  assert.equal(amb.local.link, 'https://www.instagram.com/neto._guitars/');
  assert.equal(amb.local.instagram, 'neto._guitars');
  assert.equal(amb.mostrado, 'https://www.instagram.com/neto._guitars/');
});

test('leitura falhando mantém local, avisa e estado segue desconhecido', async () => {
  const amb = ambienteSync({ local: { uid: 'u1' }, falha: true });
  const s = sincronizador(amb);
  s.sincronizar({ uid: 'u1' });
  await tick();
  assert.equal(s.estado.carregado, false);
  assert.equal(s.estado.editado, false);
  assert.equal(amb.local.link, undefined);
  assert.match(amb.toasts[0], /Nada foi apagado/);
});

test('troca de conta não vaza link da conta anterior', async () => {
  const amb = ambienteSync({ local: { uid: 'u1' },
    nuvem: 'https://www.instagram.com/neto._guitars/' });
  const s = sincronizador(amb);
  s.sincronizar({ uid: 'u1' });
  amb.uidAtual = 'u2'; // trocou de conta antes da resposta chegar
  await tick();
  assert.equal(amb.local.link, undefined);
  assert.equal(amb.mostrado, null);
});

test('edição em andamento não é sobrescrita pela resposta da nuvem', async () => {
  const amb = ambienteSync({ local: { uid: 'u1' },
    nuvem: 'https://www.instagram.com/neto._guitars/' });
  const s = sincronizador(amb);
  s.sincronizar({ uid: 'u1' });
  s.marcar();
  await tick();
  assert.equal(s.estado.carregado, true);
  assert.equal(amb.mostrado, null);
});

test('dono lê o próprio perfis_links; erro lança, ausência é null', () => {
  assert.match(html, /async carregarLinkPerfilProprio\(uid\)/);
  assert.match(html, /const doc = await _getComRetry\('perfis_links\/' \+ uid\);/);
  assert.match(html, /if \(!doc\.encontrado[^)]*\) return null;/);
  // carregarPerfilPorUid do dono mescla link/instagram; falha omite (não inventa vazio)
  assert.match(html, /const linkProprio = await this\.carregarLinkPerfilProprio\(uid\);/);
  assert.match(html, /mesclado\.link = \(igProprio && !igProprio\.vazio\) \? igProprio\.url : '';/);
  assert.match(html, /catch\(e\) \{\s*delete mesclado\.link;\s*delete mesclado\.instagram;/);
  // abrir o Perfil sincroniza da nuvem
  assert.match(html, /_perfilMostrarInstagramSalvo\(perfil\.link \|\| ''\);\s*_perfilSincronizarNuvem\(perfil\);/);
});

test('trava: salvar sem tocar no Instagram não apaga; remover intencional apaga', () => {
  // fbData só ganha a chave link quando conhecido/editado
  assert.match(html, /var instaConhecido = localDaConta\s*&& !!\(_perfilInstagramEstado\.editado \|\| _perfilInstagramEstado\.carregado\);/);
  assert.match(html, /if \(instaConhecido\) \{\s*perfil\.link = instagram\.vazio \? '' : instagram\.url;/);
  assert.match(html, /if \(instaConhecido\) fbData\.link = perfil\.link \|\| null;/);
  assert.doesNotMatch(html, /criadoEm: perfil\.criadoEm \|\| Date\.now\(\),\s*link:/);
  // digitar e Remover marcam edição intencional (remover apaga ao salvar)
  assert.match(html, /oninput="_perfilInstagramMarcarEditado\(\);_perfilAtualizarIconeLink\(this\.value\)"/);
  assert.match(html, /function _perfilRemoverInstagram\(\) \{\s*_perfilInstagramEstado\.editado = true;/);
  // salvarPerfilCompleto preserva a nuvem sem a chave (hasOwnProperty) e
  // só deleta com link explicitamente vazio
  assert.match(html, /if \(Object\.prototype\.hasOwnProperty\.call\(dados \|\| \{\}, 'link'\)\)/);
  assert.match(html, /linkSalvo = await _delete\('perfis_links\/' \+ uid\);/);
  // amigo aceito continua lendo o mesmo documento
  assert.match(html, /const linkAmigo = ehAmigo \? await window\._fb\.carregarLinkPerfilAmigo\(uid\) : null;/);
});
