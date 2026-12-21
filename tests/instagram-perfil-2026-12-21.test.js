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

test('versão e notas PT EN ES da fotinha com a foto do Map Music', () => {
  assert.match(html, /const APP_VERSION = '1\.4\.19';/);
  assert.match(html, /id="ob-versao">Versão 1\.4\.19</);
  assert.match(html, /'1\.4\.19': \{[\s\S]*?usa a foto do seu perfil do Map Music[\s\S]*?uses your Map Music profile photo[\s\S]*?usa la foto de tu perfil de Map Music/);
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
