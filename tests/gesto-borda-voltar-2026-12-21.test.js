// Gesto de voltar do iPhone: arrastar da borda esquerda para a direita
// aciona o voltar/fechar existente (detalhe do evento -> Eventos,
// painel -> fecha e o retorno ao menu lateral segue valendo).
// Show e sala ficam fora; rolagem, botões e swipe das seções intactos.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const ini = html.indexOf('<script id="mm-cabecalhos-padrao-script">');
const fim = html.indexOf('</script>', ini);
const script = html.slice(html.indexOf('>', ini) + 1, fim);

class El {
  constructor(tag, cls) {
    this.tagName = (tag || 'div').toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this.dataset = {};
    this.style = {};
    this.attrs = {};
    this.listeners = [];
    this.isConnected = true;
    this._cls = new Set((cls || '').split(/\s+/).filter(Boolean));
    const self = this;
    this.classList = {
      add: (...c) => c.forEach(x => self._cls.add(x)),
      remove: (...c) => c.forEach(x => self._cls.delete(x)),
      contains: c => self._cls.has(c),
      toggle: (c, on) => { if (on) self._cls.add(c); else self._cls.delete(c); }
    };
  }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  setAttribute(k, v) { this.attrs[k] = v; if (k === 'id') this.id = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  appendChild(c) { c.parentNode = this; c.parentElement = this; this.children.push(c); return c; }
  insertBefore(c, ref) {
    c.parentNode = this; c.parentElement = this;
    const i = this.children.indexOf(ref);
    if (i < 0) this.children.push(c); else this.children.splice(i, 0, c);
    return c;
  }
  set innerHTML(v) { this._html = v; this.children = []; }
  get innerHTML() { return this._html || ''; }
  set textContent(v) { this._text = v; }
  get textContent() { return this._text || ''; }
  matches(sel) {
    return sel.split(',').some(s => {
      s = s.trim();
      if (s.startsWith('.')) return this._cls.has(s.slice(1));
      if (s.startsWith('#')) return this.id === s.slice(1);
      return this.tagName === s.toUpperCase();
    });
  }
  closest(sel) {
    let n = this;
    while (n) { if (n.matches && n.matches(sel)) return n; n = n.parentNode; }
    return null;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = n => n.children.forEach(c => { if (c.matches(sel)) out.push(c); walk(c); });
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  addEventListener(type, fn, opts) {
    this.listeners.push({ type, fn, capture: !!(opts && opts.capture), once: !!(opts && opts.once) });
  }
  removeEventListener(type, fn, capture) {
    this.listeners = this.listeners.filter(l => !(l.type === type && l.fn === fn && l.capture === !!capture));
  }
  click() { this.listeners.filter(l => l.type === 'click').forEach(l => l.fn({ target: this })); }
}

function montar(largura, opcoes) {
  opcoes = opcoes || {};
  const body = new El('body');
  const app = new El('div', opcoes.show ? 'performance-mode' : '');
  app.id = 'app-body';
  body.appendChild(app);
  const overlay = new El('div', 'biblioteca-overlay show');
  overlay.id = 'biblioteca-overlay';
  overlay.getBoundingClientRect = () => ({ width: largura, height: 800 });
  const detalhe = new El('div', 'evento-detalhe' + (opcoes.semDetalhe ? '' : ' show'));
  detalhe.id = 'evento-detalhe';
  detalhe.getBoundingClientRect = () => ({ width: largura, height: 800 });
  const conteudo = new El('div', 'biblioteca-grid');
  const botao = new El('button', 'evento-acao-btn');
  detalhe.appendChild(conteudo);
  detalhe.appendChild(botao);
  overlay.appendChild(detalhe);
  body.appendChild(overlay);
  if (opcoes.sala) {
    const sala = new El('div', 'modal-overlay show');
    sala.id = 'modal-sala';
    body.appendChild(sala);
  }

  const acoes = { voltar: 0, fecharBiblioteca: 0 };
  const docListeners = [];
  const document = {
    body, readyState: 'complete',
    createElement: t => new El(t),
    querySelectorAll: sel => body.querySelectorAll(sel),
    querySelector: sel => body.querySelector(sel),
    getElementById: id => body.querySelector('#' + id),
    addEventListener: (type, fn, opts) =>
      docListeners.push({ type, fn, capture: !!(opts && opts.capture), once: !!(opts && opts.once) }),
    removeEventListener: (type, fn, capture) => {
      const i = docListeners.findIndex(l => l.type === type && l.fn === fn && l.capture === !!capture);
      if (i >= 0) docListeners.splice(i, 1);
    }
  };
  const timers = [];
  const sandbox = {
    document, console, window: null,
    innerWidth: largura,
    getComputedStyle: () => ({ transform: 'none', opacity: '1' }),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    setInterval: () => 0, clearInterval: () => {},
    MutationObserver: undefined,
    Date,
    voltarEventos: () => { acoes.voltar++; detalhe.classList.remove('show'); },
    fecharBiblioteca: () => { acoes.fecharBiblioteca++; overlay.classList.remove('show'); }
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  const disparar = ev => {
    ev.target = ev.target || conteudo;
    ev.cancelable = true;
    ev.preventDefault = () => { ev.defaultPrevented = true; };
    ev.stopPropagation = () => { ev._stop = true; };
    for (const l of [...docListeners]) {
      if (ev._stop) break; // stopPropagation na captura barra o alvo
      if (l.type !== ev.type) continue;
      if (l.once) document.removeEventListener(l.type, l.fn, l.capture);
      l.fn(ev);
    }
    return ev;
  };
  const rodarTimers = () => { while (timers.length) timers.shift().fn(); };
  return { overlay, detalhe, conteudo, botao, acoes, disparar, rodarTimers, sandbox };
}

function arrastar(cena, dx, duracaoMs, inicio) {
  inicio = inicio || {};
  const x0 = inicio.x ?? 8, y0 = inicio.y ?? 300;
  const alvo = inicio.alvo || cena.conteudo;
  cena.disparar({ type: 'pointerdown', pointerId: 1, pointerType: 'touch',
    isPrimary: true, clientX: x0, clientY: y0, timeStamp: 0, target: alvo });
  const passos = 6;
  for (let i = 1; i <= passos; i++) {
    cena.disparar({ type: 'pointermove', pointerId: 1, pointerType: 'touch',
      clientX: x0 + (dx * i) / passos,
      clientY: y0 + ((inicio.dy || 0) * i) / passos,
      timeStamp: (duracaoMs * i) / passos, target: alvo });
  }
  cena.disparar({ type: inicio.cancel ? 'pointercancel' : 'pointerup',
    pointerId: 1, pointerType: 'touch', clientX: x0 + dx,
    clientY: y0 + (inicio.dy || 0), timeStamp: duracaoMs, target: alvo });
  cena.rodarTimers();
}

for (const [nome, largura] of [['celular', 390], ['tablet', 820], ['PC', 1280]]) {
  test(`detalhe do evento ${nome}: borda esquerda volta para Eventos`, () => {
    const cena = montar(largura);
    arrastar(cena, 150, 600);
    assert.strictEqual(cena.acoes.voltar, 1, 'voltarEventos acionado');
    assert.strictEqual(cena.acoes.fecharBiblioteca, 0, 'Biblioteca não fecha junto');
    assert.ok(cena.overlay.classList.contains('show'), 'continua na Biblioteca/Eventos');
  });

  test(`detalhe do evento ${nome}: curto devagar cancela, rápido volta`, () => {
    const a = montar(largura);
    arrastar(a, 40, 600);
    assert.strictEqual(a.acoes.voltar, 0, '40px devagar cancela');
    assert.ok(a.detalhe.classList.contains('show'), 'detalhe continua aberto');
    const b = montar(largura);
    arrastar(b, 55, 70);
    assert.strictEqual(b.acoes.voltar, 1, 'rápida a partir de ~40px volta');
  });
}

test('sem transform no painel e pointercancel após o limiar volta', () => {
  const cena = montar(390);
  cena.disparar({ type: 'pointerdown', pointerId: 1, pointerType: 'touch',
    isPrimary: true, clientX: 8, clientY: 300, timeStamp: 0 });
  cena.disparar({ type: 'pointermove', pointerId: 1, pointerType: 'touch',
    clientX: 128, clientY: 300, timeStamp: 300 });
  assert.ok(!cena.detalhe.style.transform, 'painel não desloca: nada fica preso');
  cena.disparar({ type: 'pointercancel', pointerId: 1, pointerType: 'touch',
    clientX: 128, clientY: 300, timeStamp: 320 });
  cena.rodarTimers();
  assert.strictEqual(cena.acoes.voltar, 1);
});

test('sem detalhe, borda fecha o painel pela ação existente', () => {
  const cena = montar(390, { semDetalhe: true });
  arrastar(cena, 150, 600);
  assert.strictEqual(cena.acoes.fecharBiblioteca, 1);
  assert.strictEqual(cena.acoes.voltar, 0);
});

test('não rouba botão, rolagem vertical nem swipe fora da borda', () => {
  const a = montar(390);
  arrastar(a, 180, 500, { alvo: a.botao });
  assert.strictEqual(a.acoes.voltar, 0, 'começar no botão não vira gesto');
  const b = montar(390);
  arrastar(b, 30, 500, { dy: 220 });
  assert.strictEqual(b.acoes.voltar, 0, 'rolagem vertical continua do conteúdo');
  const c = montar(390);
  arrastar(c, 180, 500, { x: 120 });
  assert.strictEqual(c.acoes.voltar, 0, 'fora da borda é swipe da tela, não voltar');
});

test('Show e sala abertos: gesto não sai nem fecha', () => {
  const a = montar(390, { show: true });
  arrastar(a, 200, 500);
  assert.strictEqual(a.acoes.voltar, 0, 'Show intacto');
  const b = montar(390, { sala: true });
  arrastar(b, 200, 500);
  assert.strictEqual(b.acoes.voltar, 0, 'sala intacta');
  assert.strictEqual(b.acoes.fecharBiblioteca, 0, 'tela atrás da sala intacta');
});

test('contrato: origem do menu e telas com voltar mapeadas', () => {
  for (const trecho of [
    "['evento-detalhe','show',_bChamar('voltarEventos')]",
    "['biblioteca-overlay','show',_bChamar('fecharBiblioteca')]",
    "['cal-form-overlay','visivel',_bChamar('fecharFormEvento')]",
    "['modal-addmusica','show',_bChamar('fecharAddMusica')]",
    "['admin-painel','visivel'",
    "['m-drop','show'",
    'instalarGestoBordaVoltar();',
    'performance-mode',
    "'modal-sala','show'",
  ]) assert.ok(html.includes(trecho), trecho);
});

// Arrasto forte (relato dele): iOS cancela o ponteiro com o dedo ainda
// na tela, a ação roda e o touchend/clique ao soltar caía no nível
// seguinte, fechando ele também — detalhe ia direto pra tela principal.
for (const [nome, largura] of [['celular', 390], ['tablet', 820], ['PC', 1280]]) {
  test(`forte/longo ${nome}: um gesto volta um nível só, fantasma não fecha Eventos`, () => {
    const cena = montar(largura);
    // fundo da Biblioteca fecharia no touchend/clique, como no aparelho
    cena.sandbox.document.addEventListener('touchend', () => cena.acoes.fecharBiblioteca++);
    cena.sandbox.document.addEventListener('click', () => cena.acoes.fecharBiblioteca++);
    arrastar(cena, Math.round(largura * 0.85), 110, { cancel: true });
    assert.strictEqual(cena.acoes.voltar, 1, 'voltou um nível');
    // dedo solta depois da ação: fantasma tardio, sem toque novo antes
    cena.disparar({ type: 'touchend', pointerId: 1, clientX: largura - 20, clientY: 300, timeStamp: 900 });
    cena.disparar({ type: 'click', clientX: largura - 20, clientY: 300, timeStamp: 920 });
    assert.strictEqual(cena.acoes.fecharBiblioteca, 0, 'fantasma não fecha o nível seguinte');
    assert.ok(cena.overlay.classList.contains('show'), 'parou em Eventos');
  });

  test(`forte/rápido ${nome}: pointerup + clique fantasma também é um nível só`, () => {
    const cena = montar(largura);
    cena.sandbox.document.addEventListener('click', () => cena.acoes.fecharBiblioteca++);
    arrastar(cena, 300, 80);
    cena.disparar({ type: 'pointerup', pointerId: 1, pointerType: 'touch',
      clientX: 308, clientY: 300, timeStamp: 90 }); // repetição não refaz
    cena.disparar({ type: 'click', clientX: 308, clientY: 300, timeStamp: 100 });
    assert.strictEqual(cena.acoes.voltar, 1, 'uma ação só');
    assert.strictEqual(cena.acoes.fecharBiblioteca, 0);
  });
}

test('painel do menu: forte fecha o painel e o fantasma não fecha o menu que voltou', () => {
  const cena = montar(390, { semDetalhe: true });
  let cliquesMenu = 0;
  cena.sandbox.document.addEventListener('click', () => cliquesMenu++);
  arrastar(cena, 330, 100, { cancel: true });
  assert.strictEqual(cena.acoes.fecharBiblioteca, 1, 'painel fechou uma vez');
  cena.disparar({ type: 'touchend', pointerId: 1, clientX: 340, clientY: 300, timeStamp: 800 });
  cena.disparar({ type: 'click', clientX: 340, clientY: 300, timeStamp: 820 });
  assert.strictEqual(cliquesMenu, 0, 'menu lateral que voltou continua aberto');
  assert.strictEqual(cena.acoes.fecharBiblioteca, 1);
});

test('toque legítimo depois do gesto não é engolido', () => {
  const cena = montar(390);
  let cliques = 0;
  cena.sandbox.document.addEventListener('click', () => cliques++);
  arrastar(cena, 320, 100, { cancel: true });
  cena.disparar({ type: 'click', clientX: 330, clientY: 300, timeStamp: 300 });
  assert.strictEqual(cliques, 0, 'fantasma engolido');
  cena.disparar({ type: 'pointerdown', pointerId: 2, pointerType: 'touch',
    isPrimary: true, clientX: 200, clientY: 300, timeStamp: 500 });
  cena.disparar({ type: 'pointerup', pointerId: 2, pointerType: 'touch',
    clientX: 200, clientY: 300, timeStamp: 560 });
  cena.disparar({ type: 'click', clientX: 200, clientY: 300, timeStamp: 570 });
  assert.strictEqual(cliques, 1, 'toque novo passa');
});

// Relato seguinte dele: aba verde presa na esquerda e tocar qualquer
// botão voltava pra principal. Causa: interrupção do toque sem
// pointerup/pointercancel (lostpointercapture/touchcancel do sistema)
// deixava o painel deslocado com estado preso; o toque seguinte caía
// fora/atrás e fechava tudo. Limpeza total em qualquer fim/interrupção.
function comecarArrasto(cena, dx) {
  cena.disparar({ type: 'pointerdown', pointerId: 1, pointerType: 'touch',
    isPrimary: true, clientX: 8, clientY: 300, timeStamp: 0 });
  cena.disparar({ type: 'pointermove', pointerId: 1, pointerType: 'touch',
    clientX: 8 + dx, clientY: 300, timeStamp: 200 });
}
function tocarBotao(cena, id) {
  let cliques = 0;
  const ouvir = () => cliques++;
  cena.sandbox.document.addEventListener('click', ouvir);
  cena.disparar({ type: 'pointerdown', pointerId: id, pointerType: 'touch',
    isPrimary: true, clientX: 200, clientY: 300, timeStamp: 1000, target: cena.botao });
  cena.disparar({ type: 'touchend', pointerId: id, clientX: 200, clientY: 300, timeStamp: 1060, target: cena.botao });
  cena.disparar({ type: 'click', clientX: 200, clientY: 300, timeStamp: 1070, target: cena.botao });
  cena.sandbox.document.removeEventListener('click', ouvir, false);
  return cliques;
}

for (const [nome, largura] of [['celular', 390], ['tablet', 820], ['PC', 1280]]) {
  test(`interrompido ${nome}: lostpointercapture não deixa aba deslocada nem estado preso`, () => {
    const cena = montar(largura);
    comecarArrasto(cena, 90);
    assert.ok(!cena.detalhe.style.transform, 'sem deslocamento durante o arrasto');
    cena.disparar({ type: 'lostpointercapture', pointerId: 1, pointerType: 'touch', timeStamp: 250 });
    cena.rodarTimers();
    assert.strictEqual(cena.detalhe.style.transform || '', '', 'sem deslocamento preso');
    assert.strictEqual(cena.detalhe.style.opacity || '', '', 'sem fade preso');
    assert.strictEqual(tocarBotao(cena, 2), 1, 'botão seguinte funciona normal');
    assert.ok(cena.overlay.classList.contains('show'), 'não caiu pra principal');
  });

  test(`forte ${nome} e depois vários botões: todos normais, um voltar só`, () => {
    const cena = montar(largura);
    arrastar(cena, Math.round(largura * 0.85), 110, { cancel: true });
    cena.disparar({ type: 'touchend', pointerId: 1, clientX: largura - 20, clientY: 300, timeStamp: 900 });
    cena.disparar({ type: 'click', clientX: largura - 20, clientY: 300, timeStamp: 920 });
    assert.strictEqual(cena.acoes.voltar, 1);
    for (let i = 0; i < 3; i++)
      assert.strictEqual(tocarBotao(cena, 10 + i), 1, 'botão ' + (i + 1) + ' normal');
    assert.strictEqual(cena.acoes.fecharBiblioteca, 0, 'nenhum botão fechou pra principal');
    assert.ok(cena.overlay.classList.contains('show'));
  });
}

test('touchcancel do sistema limpa deslocamento e supressor', () => {
  const cena = montar(390);
  comecarArrasto(cena, 60);
  cena.disparar({ type: 'touchcancel', pointerId: 1, clientX: 68, clientY: 300, timeStamp: 250 });
  cena.rodarTimers();
  assert.strictEqual(cena.detalhe.style.transform || '', '');
  assert.strictEqual(tocarBotao(cena, 3), 1);
});

test('estado preso de gesto anterior nunca bloqueia o toque seguinte', () => {
  const cena = montar(390);
  comecarArrasto(cena, 90); // sem fim: sistema engoliu o término
  assert.strictEqual(tocarBotao(cena, 7), 1, 'botão funciona mesmo com estado preso');
  cena.rodarTimers();
  assert.strictEqual(cena.detalhe.style.transform || '', '', 'deslocamento limpo no toque novo');
  assert.ok(cena.overlay.classList.contains('show'));
});

test('painel não fica translúcido durante o arrasto (sem aba verde atrás)', () => {
  const cena = montar(390);
  comecarArrasto(cena, 120);
  assert.ok(!cena.detalhe.style.opacity || cena.detalhe.style.opacity === '1',
    'opacidade cheia: ' + cena.detalhe.style.opacity);
});

test('foto: Biblioteca deslocada com faixa verde alinha em 0 no toque novo', () => {
  const cena = montar(390, { semDetalhe: true });
  cena.overlay.style.transform = 'translateX(180px)'; // resíduo da foto
  cena.overlay.style.opacity = '0.65';
  assert.strictEqual(tocarBotao(cena, 21), 1, 'botão normal');
  assert.strictEqual(cena.overlay.style.transform, '', 'alinhado em 0');
  assert.strictEqual(cena.overlay.style.opacity, '', 'sem fade residual');
  assert.ok(cena.overlay.classList.contains('show'), 'não caiu pra principal');
});


// Causa real encontrada no relato seguinte: existia um SEGUNDO gesto de
// borda antigo (touch, indicador verde) que fechava a Biblioteca direto
// no touchend, sem passar pelo detalhe do evento — principal direto e
// faixa verde. E o touchstart do mesmo toque (pointerdown vem antes no
// iPhone) matava o estado do gesto novo. Um gesto só, sequência real.
test('contrato: gesto antigo duplicado removido, sem indicador verde', () => {
  assert.ok(!html.includes('_swX'), 'sem gesto touch antigo');
  assert.ok(!html.includes('_getFechar'), 'sem fechar direto antigo');
  assert.ok(!html.includes('linear-gradient(180deg,transparent,#0A9E6E,transparent)'), 'sem faixa verde');
});

for (const [nome, largura] of [['celular', 390], ['tablet', 820], ['PC', 1280]]) {
  test(`sequência iPhone ${nome}: pointerdown, touchstart do mesmo toque, forte, touchend e clique`, () => {
    const cena = montar(largura);
    let cliquesFundo = 0;
    cena.sandbox.document.addEventListener('click', () => cliquesFundo++);
    const x0 = 32; // zona que só o gesto antigo (40px) pegava
    cena.disparar({ type: 'pointerdown', pointerId: 1, pointerType: 'touch',
      isPrimary: true, clientX: x0, clientY: 300, timeStamp: 0 });
    cena.disparar({ type: 'touchstart', pointerId: 1, clientX: x0, clientY: 300, timeStamp: 5 });
    for (let i = 1; i <= 6; i++) {
      const x = x0 + ((largura * 0.85) * i) / 6;
      cena.disparar({ type: 'pointermove', pointerId: 1, pointerType: 'touch',
        clientX: x, clientY: 300, timeStamp: i * 18 });
      cena.disparar({ type: 'touchmove', pointerId: 1, clientX: x, clientY: 300, timeStamp: i * 18 + 2 });
    }
    // iOS cancela o ponteiro com o dedo ainda na tela; soltar vem depois
    cena.disparar({ type: 'pointercancel', pointerId: 1, pointerType: 'touch',
      clientX: x0 + largura * 0.85, clientY: 300, timeStamp: 120 });
    assert.strictEqual(cena.acoes.voltar, 1, 'voltou pro Eventos na hora');
    assert.strictEqual(cena.acoes.fecharBiblioteca, 0, 'Biblioteca não fechou');
    cena.disparar({ type: 'touchend', pointerId: 1, clientX: largura - 20, clientY: 300, timeStamp: 700 });
    cena.disparar({ type: 'click', clientX: largura - 20, clientY: 300, timeStamp: 720 });
    assert.strictEqual(cliquesFundo, 0, 'clique do mesmo dedo engolido');
    assert.ok(cena.overlay.classList.contains('show'), 'parou em Eventos');
    assert.ok(!cena.detalhe.style.transform, 'sem resíduo');
    for (let i = 0; i < 3; i++)
      assert.strictEqual(tocarBotao(cena, 30 + i), 1, 'botão seguinte normal');
    assert.strictEqual(cena.acoes.fecharBiblioteca, 0);
  });

  test(`sequência iPhone ${nome}: touchend antes do pointerup não fecha a Biblioteca`, () => {
    const cena = montar(largura);
    cena.disparar({ type: 'pointerdown', pointerId: 1, pointerType: 'touch',
      isPrimary: true, clientX: 10, clientY: 300, timeStamp: 0 });
    cena.disparar({ type: 'touchstart', pointerId: 1, clientX: 10, clientY: 300, timeStamp: 5 });
    cena.disparar({ type: 'pointermove', pointerId: 1, pointerType: 'touch',
      clientX: 220, clientY: 300, timeStamp: 90 });
    cena.disparar({ type: 'touchend', pointerId: 1, clientX: 220, clientY: 300, timeStamp: 100 });
    assert.strictEqual(cena.acoes.fecharBiblioteca, 0, 'touchend sozinho não fecha nada');
    cena.disparar({ type: 'pointerup', pointerId: 1, pointerType: 'touch',
      clientX: 220, clientY: 300, timeStamp: 105 });
    assert.strictEqual(cena.acoes.voltar, 1, 'um voltar só');
    cena.disparar({ type: 'click', clientX: 220, clientY: 300, timeStamp: 120 });
    assert.strictEqual(cena.acoes.fecharBiblioteca, 0);
    assert.ok(cena.overlay.classList.contains('show'));
  });
}

test('touchcancel antes do pointercancel: um voltar só, clique engolido', () => {
  const cena = montar(390);
  let cliques = 0;
  cena.sandbox.document.addEventListener('click', () => cliques++);
  cena.disparar({ type: 'pointerdown', pointerId: 1, pointerType: 'touch',
    isPrimary: true, clientX: 10, clientY: 300, timeStamp: 0 });
  cena.disparar({ type: 'touchstart', pointerId: 1, clientX: 10, clientY: 300, timeStamp: 5 });
  cena.disparar({ type: 'pointermove', pointerId: 1, pointerType: 'touch',
    clientX: 200, clientY: 300, timeStamp: 80 });
  cena.disparar({ type: 'touchcancel', pointerId: 1, clientX: 200, clientY: 300, timeStamp: 90 });
  cena.disparar({ type: 'pointercancel', pointerId: 1, pointerType: 'touch',
    clientX: 200, clientY: 300, timeStamp: 95 });
  cena.disparar({ type: 'click', clientX: 200, clientY: 300, timeStamp: 400 });
  assert.strictEqual(cena.acoes.voltar, 1);
  assert.strictEqual(cliques, 0);
  assert.strictEqual(tocarBotao(cena, 41), 1, 'botão depois normal');
});
