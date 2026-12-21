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

test('versão e notas PT EN ES da foto real do Instagram', () => {
  assert.match(html, /const APP_VERSION = '1\.4\.18';/);
  assert.match(html, /id="ob-versao">Versão 1\.4\.18</);
  assert.match(html, /'1\.4\.18': \{[\s\S]*?foto real do seu perfil do Instagram[\s\S]*?real Instagram profile photo[\s\S]*?foto real de tu perfil de Instagram/);
});

function fotoUrl() {
  const ini = html.indexOf('function _instagramNormalizar(valor) {');
  const fim = html.indexOf('window._instagramFotoUrl = _instagramFotoUrl;', ini);
  assert.ok(ini > 0 && fim > ini);
  return new Function('window', html.slice(ini, fim) + '; return _instagramFotoUrl;')({});
}

test('foto real deriva só do @ validado, com fallback=false', () => {
  const f = fotoUrl();
  assert.equal(f('neto._guitars'),
    'https://unavatar.io/instagram/neto._guitars?fallback=false');
  for (const v of ['', 'alice bob', '.alice', 'al..ice', 'explore',
      'https://example.com/alice', 'a/b', 'a?x=1']) {
    assert.equal(f(v), '', v);
  }
});

test('foto real no Perfil próprio e no amigo, ícone só de reserva', () => {
  for (const id of ['perfil-instagram-foto', 'perfil-instagram-img',
      'pp-instagram-foto', 'pp-instagram-img']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.match(html, /class="instagram-foto-real"[^>]*loading="lazy"[^>]*referrerpolicy="no-referrer"/);
  assert.match(html, /_instagramAplicarFoto\('perfil-instagram-foto', 'perfil-instagram-img', instagram\.usuario\)/);
  assert.match(html, /_instagramAplicarFoto\('pp-instagram-foto', 'pp-instagram-img', instagramAmigo\.usuario\)/);
  // Falha volta ao ícone, sem imagem quebrada; limpar remove a foto.
  assert.match(html, /img\.onerror = function\(\) \{[\s\S]*?classList\.remove\('com-foto-real'\)[\s\S]*?removeAttribute\('src'\)/);
  assert.match(html, /\.com-foto-real \.instagram-foto-icone\{display:none\}/);
  assert.match(html, /_instagramAplicarFoto\('perfil-instagram-foto', 'perfil-instagram-img', ''\)/);
  assert.match(html, /_instagramAplicarFoto\('pp-instagram-foto', 'pp-instagram-img', ''\)/);
  // Editar/Remover e privacidade do amigo preservados.
  assert.match(html, /onclick="_perfilEditarInstagram\(\)">Editar/);
  assert.match(html, /onclick="_perfilRemoverInstagram\(\)">Remover/);
  assert.match(html, /const linkAmigo = ehAmigo \? await window\._fb\.carregarLinkPerfilAmigo\(uid\) : null;/);
});
