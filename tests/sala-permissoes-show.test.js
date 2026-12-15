const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');

test('visitante não vê contagem, nomes nem código da sala', () => {
  assert.match(html, /txt\.innerText = isHost \? 'SALA • ' \+ total : 'SALA'/);
  assert.match(html, /querySelectorAll\('\.sp-host-only'\)\.forEach\(function\(el\) \{ el\.style\.display = isHost \? '' : 'none'; \}\)/);
  assert.ok(!html.includes("na sala</span>"), 'sem linha +N na sala para visitante');
  for (const trecho of ['sp-linha sp-host-only"><span>Modo', 'sp-linha sp-host-only"><span>Código',
    'sp-linha sp-host-only"><span>Pessoas', 'sp-pessoas sp-host-only', 'sp-acao sp-host-only'])
    assert.ok(html.includes(trecho), trecho);
  // sair continua disponível para o visitante
  assert.ok(html.includes('onclick="_salaPainelSair()">Sair da sala</button>'));
});

test('botões Avisos e Sala empilhados no show, sem sobreposição', () => {
  assert.ok(html.includes('id="frases-prontas-btn" style="display:none;position:fixed;bottom:calc(24px'));
  assert.match(html, /body\.performance-mode #sala-fab\.anfitriao\{bottom:calc\(96px/);
  assert.match(html, /body\.performance-mode #sala-painel\.anfitriao\{bottom:calc\(152px/);
  assert.ok(html.includes('id="frases-prontas-painel" role="dialog" aria-label="Frases prontas" style="display:none;position:fixed;bottom:calc(152px'));
});

test('Avisos em vermelho elegante, sem roxo no botão', () => {
  const btn = html.match(/id="frases-toggle-btn"[\s\S]{0,400}/)[0];
  assert.ok(btn.includes('rgba(64,14,18,0.94)'), 'vermelho elegante opaco, sem blur sobre a cifra rolando');
  assert.ok(!btn.includes('138,92,246'), 'sem roxo');
});
