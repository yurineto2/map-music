const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');

test('notificações: 15s fechado, 5s com painel aberto, pausa e backoff intactos', () => {
  assert.match(html, /return rapido \? 5000 : 15000;/);
  assert.ok(!html.includes('45000'), 'sem o poll lento de 45s');
  const poll = html.slice(html.indexOf('function _pollQuery'), html.indexOf('// ── API pública'));
  assert.match(poll, /window\._appPaused/);
  assert.match(poll, /e\.status === 429/);
});

test('rajada de sinais limitada: 1s na janela, depois 4s/12s; convidado 1s por 60s', () => {
  assert.match(html, /Date\.now\(\) < _redePollRajadaAte \? 1000 : \(pendente \? 4000 : 12000\)/);
  assert.match(html, /_guestRapido \? 1000 : 4000/);
  assert.match(html, /Date\.now\(\) - _redeGuestSinal\.inicio < 60000/);
  // aceitar convite também entra na janela rápida (inicio registrado)
  assert.match(html, /respondido: false, inicio: Date\.now\(\)/);
  // backoff de erro preservado dos dois lados
  assert.match(html, /Math\.min\(12000 \* Math\.pow\(2, Math\.min\(_redeSinalErros, 4\)\), 120000\)/);
  assert.match(html, /Math\.min\(4000 \* Math\.pow\(2, Math\.min\(_redeGuestErros, 4\)\), 60000\)/);
});

test('espera mostra tempo decorrido e para sozinha ao sair do estado', () => {
  const ini = html.indexOf('function _redeEsperaStatus');
  const fim = html.indexOf('function _redeEnviar(dc, objeto)');
  const codigo = html.slice(ini, fim);
  const el = { innerText: '' };
  let tick = null;
  const ctx = {
    _redeEsperaTimer: null,
    document: { getElementById: () => el },
    _redeStatus: (id, msg) => { el.innerText = msg; },
    setInterval: (f) => { tick = f; return 1; },
    clearInterval: () => { tick = null; },
    Date,
  };
  vm.createContext(ctx);
  vm.runInContext(codigo, ctx);
  let ativo = true;
  ctx._redeEsperaStatus('rede-host-status',
    (seg) => 'Convite enviado para Ana há ' + seg + 's — aguardando aceitar.',
    () => ativo);
  assert.equal(el.innerText, 'Convite enviado para Ana há 0s — aguardando aceitar.');
  ativo = false;
  tick();
  assert.equal(tick, null, 'relógio para quando a espera acaba');
  assert.equal(el.innerText, 'Convite enviado para Ana há 0s — aguardando aceitar.');
});

test('textos de espera traduzem PT/EN/ES com nome e segundos', () => {
  const ini = html.indexOf('var _i18nPadroes = [');
  const fim = html.indexOf('\n];', ini) + 3;
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(html.slice(ini, fim), ctx);
  const traduz = (txt, en) => {
    for (const [re, fn] of ctx._i18nPadroes) {
      const m = txt.match(re);
      if (m) return fn(m, en);
    }
    return txt;
  };
  assert.equal(traduz('Convite enviado para Ana há 7s — aguardando aceitar.', true),
    'Invite sent to Ana 7s ago — waiting for them to accept.');
  assert.equal(traduz('Convite enviado para Ana há 7s — aguardando aceitar.', false),
    'Invitación enviada a Ana hace 7s — esperando que acepte.');
  assert.equal(traduz('Conectando com Ana... (mesmo Wi-Fi) há 3s', true),
    'Connecting to Ana... (same Wi-Fi) for 3s');
  assert.equal(traduz('Conectando com Ana... (mesmo Wi-Fi) há 3s', false),
    'Conectando con Ana... (misma Wi-Fi) hace 3s');
  assert.equal(traduz('Pedido enviado para Ana há 5s — aguardando ele aceitar.', true),
    'Request sent to Ana 5s ago — waiting for them to accept.');
});

test('Convidar desabilitado enquanto convida, sem clique duplo', () => {
  assert.match(html, /if \(!isHost \|\| !amigoUid \|\| _redeConvidando\[amigoUid\]\) return;/);
  assert.match(html, /_redeConvidando\[amigoUid\] = true;/);
  assert.match(html, /delete _redeConvidando\[amigoUid\];/);
  assert.match(html, /desativado = conectado \|\| !!sinal \|\| !_redeSimplesAtivo \|\| !!_redeConvidando\[a\.uid\]/);
  assert.match(html, /_redeConvidando\[a\.uid\] \? 'Convidando…'/);
});

test('visitante continua sem SALA flutuante e sala segue Wi-Fi sem STUN/TURN', () => {
  assert.match(html, /iceServers: \[\]/);
  assert.ok(!/stun:|turn:/.test(html), 'sem STUN/TURN');
  const sala = html.slice(html.indexOf('function _redeEsperaStatus'), html.indexOf('// ── Conexão simples (músico)'));
  assert.ok(!sala.includes('btn-sala-flutuante'), 'espera não cria botão para visitante');
});

test('versão 1.4.21 com notas nos três idiomas', () => {
  assert.ok(html.includes("const APP_VERSION = '1.4.21';"));
  const ini = html.indexOf("'1.4.21': {");
  const bloco = html.slice(ini, html.indexOf("'1.4.20': {", ini));
  for (const lang of ['pt:', 'en:', 'es:']) assert.ok(bloco.includes(lang), lang);
  assert.match(bloco, /15 segundos/);
  assert.match(bloco, /15 seconds/);
  assert.match(bloco, /15 segundos/);
});
