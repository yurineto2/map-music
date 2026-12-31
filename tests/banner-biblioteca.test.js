const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const perfil = html.slice(html.indexOf('<!-- MODAL PERFIL -->'), html.indexOf('<!-- MODAL HISTÓRICO DE SHOWS -->'));
const publico = html.slice(html.indexOf('<!-- MODAL PERFIL PUBLICO -->'), html.indexOf('<!-- MODAL EXCLUIR CONTA -->'));
const biblioteca = html.slice(html.indexOf('<!-- BIBLIOTECA -->'), html.indexOf('<!-- MODAL EDITAR MÚSICA -->'));

test('banner do perfil sem letras: nome/instrumento/ID abaixo da capa', () => {
  // Identidade sobrepõe só 18px e o texto desce 26px: começa abaixo dos 92px da capa
  assert.match(html, /\.perfil-identidade\{[^}]*margin-top:-18px[^}]*align-items:flex-start/);
  assert.match(html, /\.perfil-identidade-txt\{[^}]*margin-top:26px/);
  assert.match(html, /#perfil-hero-banner\{[^}]*height:92px/);
  // Sem × superior esquerdo sobre a capa (pedido dele); menu da capa fica.
  const banner = perfil.slice(perfil.indexOf('perfil-hero-banner'), perfil.indexOf('perfil-identidade'));
  assert.doesNotMatch(banner, />×</);
  assert.ok(!banner.includes('perfil-hero-close'), 'sem × no Perfil');
  assert.match(banner, /id="perfil-banner-menu-btn"/);
  // Nome, instrumento e ID continuam presentes e legíveis abaixo
  for (const id of ['perfil-nome-display', 'perfil-inst-display', 'perfil-id-display']) {
    assert.match(perfil, new RegExp('id="' + id + '"'), id);
  }
});

test('banner do perfil público sem letras: sem rótulo Perfil sobre a capa', () => {
  const banner = publico.slice(publico.indexOf('pp-banner'), publico.indexOf('<!-- Avatar -->'));
  assert.doesNotMatch(banner, />Perfil</);
  assert.doesNotMatch(banner, /&times;/);
  assert.match(banner, /aria-label="Fechar perfil"[^>]*width:44px;height:44px/);
  assert.match(publico, /margin-top:-20px/);
  for (const id of ['pp-nome', 'pp-inst', 'pp-id']) {
    assert.match(publico, new RegExp('id="' + id + '"'), id);
  }
});

test('Biblioteca: Músicas primeiro, Eventos depois, sempre abre em Músicas', () => {
  const musicas = biblioteca.indexOf('id="tab-musicas"');
  const eventos = biblioteca.indexOf('id="tab-eventos"');
  assert.ok(musicas > -1 && musicas < eventos, 'Músicas vem antes de Eventos');
  assert.match(biblioteca, /class="biblioteca-tab active" id="tab-musicas" role="tab" aria-selected="true"/);
  assert.match(biblioteca, /class="biblioteca-tab" id="tab-eventos" role="tab" aria-selected="false"/);
  assert.match(html, /let bibTabAtiva = 'musicas';/);
  const abrir = html.slice(html.indexOf('function abrirBiblioteca()'), html.indexOf('function fecharBiblioteca()'));
  assert.match(abrir, /bibTabAtiva = 'musicas';/);
  assert.match(abrir, /ativarTab\('musicas'\)/);
  assert.match(abrir, /renderBiblioteca\(''\)/);
  assert.doesNotMatch(abrir, /abaInicial|renderEventos/);
});

test('Biblioteca: busca e abas coerentes, sem mapeamento que apaga rótulo', () => {
  // Mapeamento duplicado tab-eventos/tab-musicas apagava o span do rótulo
  assert.doesNotMatch(html, /'tab-eventos':'events'|'tab-musicas':'songs'/);
  assert.match(html, /'tab-eventos-label':'tabEvents','tab-musicas-label':'tabSongs'/);
  // Placeholder da busca segue a aba (música x evento)
  const ativar = html.slice(html.indexOf('function ativarTab(aba)'), html.indexOf('var _bibDebounceTimer'));
  assert.match(ativar, /aria-selected/);
  assert.match(ativar, /searchSong' : 'eventSearch'|searchSong.*eventSearch/);
  assert.match(html, /\.biblioteca-tab \{[^}]*min-height: 44px/);
  // Brilho dos álbuns não consulta o DOM com a Biblioteca fechada
  assert.match(html, /overlay\.classList\.contains\('show'\)/);
});
