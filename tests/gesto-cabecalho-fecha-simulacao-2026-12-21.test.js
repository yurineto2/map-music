// Simulação DOM real do gesto: eventos pointer despachados no cabeçalho
// da Biblioteca (celular/tablet/PC), com captura/borbulha de clique.
// Regressão: o supressor de clique fantasma interceptava o clique
// programático do botão fechar (dentro do cabeçalho) e o painel voltava.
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
  setPointerCapture() {}
  dispatch(ev) {
    ev.target = ev.target || this;
    ev.preventDefault = ev.preventDefault || (() => { ev.defaultPrevented = true; });
    ev.stopPropagation = ev.stopPropagation || (() => { ev._stop = true; });
    // captura: ancestrais de cima pra baixo; depois alvo; depois borbulha
    const pathEls = [];
    let n = this;
    while (n) { pathEls.unshift(n); n = n.parentNode; }
    const fire = (el, phase) => {
      [...el.listeners].forEach(l => {
        if (ev._stop || l.type !== ev.type) return;
        if (phase === 'capture' && !l.capture) return;
        if (phase === 'bubble' && l.capture) return;
        if (l.once) el.removeEventListener(l.type, l.fn, l.capture);
        l.fn(ev);
      });
    };
    for (const el of pathEls.slice(0, -1)) { fire(el, 'capture'); if (ev._stop) return ev; }
    fire(this, 'capture'); fire(this, 'bubble');
    for (const el of pathEls.slice(0, -1).reverse()) { if (ev._stop) break; fire(el, 'bubble'); }
    return ev;
  }
  click() { this.dispatch({ type: 'click' }); }
}

function montar(alturaPainel) {
  const body = new El('body');
  const overlay = new El('div', 'biblioteca-overlay show');
  overlay.id = 'biblioteca-overlay';
  overlay.getBoundingClientRect = () => ({ height: alturaPainel, width: 390 });
  const header = new El('div', 'biblioteca-header');
  const titulo = new El('div', 'biblioteca-titulo');
  titulo.textContent = 'Biblioteca';
  const fechar = new El('button', 'biblioteca-close');
  header.appendChild(titulo); header.appendChild(fechar);
  overlay.appendChild(header); body.appendChild(overlay);

  let fechou = 0;
  fechar.addEventListener('click', () => { fechou++; overlay.classList.remove('show'); });

  const document = {
    body, readyState: 'complete',
    createElement: t => new El(t),
    querySelectorAll: sel => body.querySelectorAll(sel),
    querySelector: sel => body.querySelector(sel),
    getElementById: id => body.querySelector('#' + id),
    addEventListener: () => {}
  };
  const timers = [];
  const sandbox = {
    document, console,
    window: null,
    getComputedStyle: () => ({ transform: 'none', opacity: '1' }),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    setInterval: () => 0, clearInterval: () => {},
    MutationObserver: undefined,
    Date
  };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(script, sandbox);
  const rodarTimers = () => { while (timers.length) timers.shift().fn(); };
  return { overlay, header, fechar, rodarTimers, fechou: () => fechou, sandbox };
}

function arrastar(cena, dy, duracaoMs) {
  const { header } = cena;
  header.dispatch({ type: 'pointerdown', pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 100, clientY: 40, timeStamp: 0 });
  const passos = 6;
  for (let i = 1; i <= passos; i++) {
    header.dispatch({ type: 'pointermove', pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 40 + (dy * i) / passos, timeStamp: (duracaoMs * i) / passos });
  }
  header.dispatch({ type: 'pointerup', pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 40 + dy, timeStamp: duracaoMs });
  cena.rodarTimers();
}

for (const [nome, altura] of [['celular', 844], ['tablet', 1024], ['PC', 800]]) {
  test(`Biblioteca ${nome}: arrastar até o meio e soltar fecha`, () => {
    const cena = montar(altura);
    arrastar(cena, Math.round(altura / 2), 600); // devagar, até o meio da tela
    assert.strictEqual(cena.fechou(), 1, 'fechar existente acionado');
    assert.ok(!cena.overlay.classList.contains('show'), 'painel fechado');
  });

  test(`Biblioteca ${nome}: puxada clara de 130px fecha; 60px devagar volta`, () => {
    const a = montar(altura);
    arrastar(a, 130, 500);
    assert.strictEqual(a.fechou(), 1, '130px fecha');
    const b = montar(altura);
    arrastar(b, 60, 600);
    assert.strictEqual(b.fechou(), 0, '60px devagar não fecha');
    assert.ok(b.overlay.classList.contains('show'), 'painel continua aberto');
  });

  test(`Biblioteca ${nome}: puxada rápida curta fecha`, () => {
    const cena = montar(altura);
    arrastar(cena, 60, 70);
    assert.strictEqual(cena.fechou(), 1, 'rápida a partir de ~48px fecha');
  });
}

test('segue o dedo 1:1 durante o arrasto', () => {
  const cena = montar(844);
  cena.header.dispatch({ type: 'pointerdown', pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 100, clientY: 40, timeStamp: 0 });
  cena.header.dispatch({ type: 'pointermove', pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 190, timeStamp: 200 });
  assert.match(cena.overlay.style.transform, /translateY\(150px\)/);
});

test('pointercancel depois do limiar fecha; antes volta', () => {
  const a = montar(844);
  a.header.dispatch({ type: 'pointerdown', pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 100, clientY: 40, timeStamp: 0 });
  a.header.dispatch({ type: 'pointermove', pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 240, timeStamp: 300 });
  a.header.dispatch({ type: 'pointercancel', pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 240, timeStamp: 320 });
  a.rodarTimers();
  assert.strictEqual(a.fechou(), 1, 'cancel após puxada clara fecha');
  const b = montar(844);
  b.header.dispatch({ type: 'pointerdown', pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 100, clientY: 40, timeStamp: 0 });
  b.header.dispatch({ type: 'pointermove', pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 90, timeStamp: 300 });
  b.header.dispatch({ type: 'pointercancel', pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 90, timeStamp: 320 });
  b.rodarTimers();
  assert.strictEqual(b.fechou(), 0, 'cancel antes do limiar volta');
});

test('botão do cabeçalho não é roubado pelo gesto', () => {
  const cena = montar(844);
  cena.fechar.dispatch({ type: 'pointerdown', pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 350, clientY: 40, timeStamp: 0 });
  cena.fechar.dispatch({ type: 'pointermove', pointerId: 1, pointerType: 'touch', clientX: 350, clientY: 300, timeStamp: 300 });
  cena.fechar.dispatch({ type: 'pointerup', pointerId: 1, pointerType: 'touch', clientX: 350, clientY: 300, timeStamp: 320 });
  cena.rodarTimers();
  assert.strictEqual(cena.fechou(), 0, 'arrasto a partir do botão não fecha pelo gesto');
  cena.fechar.click();
  assert.strictEqual(cena.fechou(), 1, 'toque no × continua fechando');
});
