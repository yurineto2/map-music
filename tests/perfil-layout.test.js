const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const modal = html.slice(html.indexOf('<!-- MODAL PERFIL -->'), html.indexOf('<!-- MODAL HISTÓRICO DE SHOWS -->'));

test('Meu Perfil enxuto: sem estatísticas, selo oculto nem repetições decorativas', () => {
  assert.doesNotMatch(html, /perfil-stat-musicas|perfil-stat-eventos|perfil-google-badge|id="perfil-label"/);
  assert.doesNotMatch(modal, /MÚSICAS|EVENTOS|radial-gradient/);
});

test('Meu Perfil agrupa Conta, Aparência e Segurança com essencial primeiro', () => {
  const conta = modal.indexOf('>Conta<');
  const aparencia = modal.indexOf('>Aparência<');
  const seguranca = modal.indexOf('>Segurança<');
  assert.ok(conta > -1 && conta < aparencia && aparencia < seguranca);
  assert.match(modal, /id="perfil-nome-input"[^>]*class="perfil-input"/);
  assert.match(modal, /id="perfil-id-display"/);
  assert.match(modal, /onclick="copiarProfileId\(event\)"/);
  assert.match(modal, /id="perfil-inst-display"/);
});

test('Meu Perfil mantém funções úteis e alvos grandes', () => {
  for (const fn of ['toggleBannerMenu', 'toggleFotoMenu', 'salvarPerfil', 'fecharModalPerfil',
    'setAppTheme', 'perfilTogglePin', 'abrirAlterarSenha', 'abrirHistoricoShows',
    'sairDaConta', 'excluirConta', 'abrirFormalizarConta']) {
    assert.match(modal, new RegExp(fn + '\\('), fn);
  }
  assert.match(html, /\.perfil-hero-btn\{[^}]*width:44px;height:44px/);
  assert.match(html, /\.perfil-input\{[^}]*min-height:52px/);
  assert.match(html, /\.perfil-linha\{[^}]*min-height:56px/);
  assert.match(html, /#perfil-btn-salvar\{[^}]*min-height:52px/);
  assert.match(modal, /role="dialog" aria-modal="true" aria-label="Meu Perfil"/);
  assert.ok(!modal.includes('perfil-hero-close'), 'sem × superior esquerdo');
});

test('Meu Perfil tem tema claro e rodapé só Cancelar/Salvar', () => {
  assert.match(html, /body\.theme-light \.perfil-sheet/);
  const rodape = modal.slice(modal.indexOf('perfil-rodape'));
  assert.match(rodape, /perfil-btn-cancelar/);
  assert.match(rodape, /perfil-btn-salvar/);
  assert.doesNotMatch(rodape, /perfil-btn-sair|perfil-btn-excluir|btn-historico/);
});
