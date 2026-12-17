'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('repertório desceu e não cobre o topo da primeira seção', () => {
  assert.match(html, /#perf-repertorio-btn \{\s+display:none; position:fixed; top:calc\(122px/);
  assert.match(html, /#perf-repertorio-btn \{ right:12px; top:calc\(116px/);
  assert.doesNotMatch(html, /#perf-repertorio-btn \{[^}]*top:calc\((84|78)px/);
});

test('seções sem setinhas nem xzinho; opções discretas são o caminho acessível', () => {
  assert.doesNotMatch(html, /_partMover|Mover para cima|Mover para baixo/);
  assert.doesNotMatch(html, /closest\('\\.song-part'\)\.remove\(\); broadcastEstado/);
  assert.match(html, /class="part-opcoes-btn" onclick="_partAlternarAcoes\(this\)"[^>]*aria-label="Opções da seção" aria-expanded="false"/);
  assert.doesNotMatch(html, /part-gestos-dica|Puxe uma seção/); // dica removida a pedido
  assert.match(html, /id="cifra-cabecalho"/);
});

test('puxar para a esquerda revela Limpar/Excluir; direita revela Editar/Duplicar', () => {
  assert.match(html, /\.song-part\.acoes-abertas \.part-conteudo \{ transform: translateX\(-168px\); \}/);
  assert.match(html, /part-acoes-esquerda/); assert.match(html, /_partEditarAcao\(this\)/); assert.match(html, /_partDuplicar\(this\)/);
  assert.match(html, /class="part-acao-btn part-acao-excluir"[^>]*onclick="_partExcluir\(this\)"/);
  // swipe só com horizontal dominante; vertical continua rolagem da página
  assert.match(html, /Math\.abs\(dx\) > 12 && Math\.abs\(dx\) > Math\.abs\(dy\) \* 1\.4/);
  assert.match(html, /Math\.abs\(dy\) > 12 && Math\.abs\(dy\) >= Math\.abs\(dx\)[\s\S]{0,80}_partGestoLimpar\(\)/);
  assert.match(html, /\.part-conteudo \{[^}]*touch-action: pan-y pinch-zoom;/);
});

test('segurar e arrastar reordena com placeholder e feedback', () => {
  assert.match(html, /g\.timer = setTimeout\(function\(\) \{[\s\S]*?_partArrastarIniciar\(g\);[\s\S]*?\}, 450\);/);
  assert.match(html, /placeholder\.className = 'part-placeholder'/);
  assert.match(html, /\.song-part\.arrastando-secao \{/);
  assert.match(html, /navigator\.vibrate\(18\)/);
  assert.match(html, /Seção movida para a posição /);
});

test('puxar até o fim exclui direto com desfazer; botão pede confirmação', () => {
  assert.match(html, /function _partSwipeExcluirLimite\(part\)/);
  assert.match(html, /Math\.max\(180, Math\.min\(320, largura \* 0\.55\)\)/);
  assert.match(html, /posicaoFinal <= -_partSwipeExcluirLimite\(g\.part\)/);
  assert.match(html, /_partExcluir\(btnExcluir, true\)/);
  assert.match(html, /var ok = direto \? true :/);
  assert.match(html, /swipe-excluir-total/);
});

test('excluir pede confirmação e oferece desfazer', () => {
  assert.match(html, /_modalConfirmar\('Excluir seção\?'/);
  assert.match(html, /_partMostrarDesfazer\(nome, function\(\) \{/);
  assert.match(html, /btn\.textContent = 'Desfazer'/);
});

test('ordem é rascunho até Salvar e sincroniza a sala; visitante não edita', () => {
  assert.match(html, /function _partesRascunho\(\) \{\s+if \(!isViewer\) _markDirty\(\);\s+broadcastEstado\(\);\s+\}/);
  assert.doesNotMatch(html, /_partesPersistir/);
  assert.match(html, /if \(!grid \|\| isViewer \|\| _partGesto \|\| _emModoShow\(\)\) return;/);
  assert.match(html, /body\.viewer-mode \.part-opcoes-btn, body\.viewer-mode \.part-acoes \{ display: none !important; \}/);
});

test('cursor de texto só em campo editável; tocar fora encerra a edição', () => {
  assert.match(html, /body, body \*:not\(input\):not\(textarea\):not\(\[contenteditable="true"\]\) \{\s+cursor: default;\s+caret-color: transparent;\s+-webkit-user-select: none;\s+user-select: none;\s+\}/);
  assert.match(html, /textarea:not\(\[readonly\]\), \[contenteditable="true"\] \{\s+cursor: text;\s+caret-color: auto;\s+\}/);
  assert.match(html, /body\.performance-mode \.chord-area, body\.performance-mode \.part-title-input,[\s\S]*?cursor: default;/);
  assert.match(html, /Apertar fora de um campo editável encerra a edição[\s\S]*?ativo\.blur\(\);/);
});
