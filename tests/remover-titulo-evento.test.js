'use strict';
// Regra 2026-12-15: título do evento só na Biblioteca/Eventos; na tela
// principal e no Modo Show não aparece selo/indicador com o nome do evento,
// sem perder a regra da fonte (show do evento só com músicas do evento).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('sem selo do evento na tela principal/show', () => {
  assert.doesNotMatch(html, /perf-evento-badge/);
  assert.doesNotMatch(html, /_atualizarBadgeEvento/);
  assert.doesNotMatch(html, /rep-evento-nome/);
  // repertório do show com título genérico, sem nome do evento
  assert.match(html, /<div class="rep-evento">Repertório da noite<\/div>/);
  const rep = html.slice(html.indexOf('function _repertorioDados()'),
    html.indexOf('function toggleRepertorioShow()'));
  assert.doesNotMatch(rep, /eventoNome/);
  // toast de entrada no show sem o nome do evento
  assert.match(html, /showToast\('Show do evento · ' \+ idsValidos\.length \+ ' músicas'\);/);
});

test('regra da fonte e título na biblioteca continuam', () => {
  // show do evento só anda nas músicas do evento
  assert.match(html, /window\._showFonteEventoId = ev\.id; \/\/ fonte amarrada: show só do evento/);
  assert.match(html, /if \(showSetlist && showSetlist\.length > 0\) \{\s*\n\s*return showSetlist\.map\(id => songs\.find\(s => s\.id === id\)\)\.filter\(Boolean\);/);
  // Biblioteca/Eventos mantém o título do evento
  assert.match(html, /<div class="evento-nome">\$\{ev\.nome\}<\/div>/);
  assert.match(html, /document\.getElementById\('evento-detalhe-title'\)\.textContent = ev\.nome;/);
  // vizinhos do painel principal intactos: TOM, botão + no fim, cabeçalho com BPM
  assert.match(html, /id="btn-adicionar-parte" onclick="adicionarParte\(\)" aria-label="Adicionar parte"/);
  assert.match(html, /id="cifra-titulo"/);
  assert.match(html, /id="cifra-bpm"/);
});
