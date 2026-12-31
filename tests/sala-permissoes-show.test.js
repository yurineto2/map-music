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




