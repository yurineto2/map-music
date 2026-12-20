// 2026-12-20: arrastar posições no evento profissional — segurar levanta,
// vizinhos abrem espaço (FLIP), soltar encaixa e salva; cancelar volta.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function fn(nome) {
  const ini = html.indexOf('function ' + nome + '(');
  assert.ok(ini >= 0, nome);
  let i = html.indexOf('{', ini), d = 0;
  for (let j = i; j < html.length; j++) {
    if (html[j] === '{') d++;
    else if (html[j] === '}' && --d === 0) return html.slice(ini, j + 1);
  }
  throw new Error(nome);
}

class El {
  constructor(tag) {
    this.tagName = tag; this.children = []; this.parentNode = null;
    this.dataset = {}; this.style = {}; this._cls = new Set();
    const self = this;
    this.classList = {
      add: (...c) => c.forEach(x => self._cls.add(x)),
      remove: (...c) => c.forEach(x => self._cls.delete(x)),
      contains: c => self._cls.has(c)
    };
    this._listeners = {};
  }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this._cls].join(' '); }
  appendChild(c) { c.parentNode = this; this.children.push(c); return c; }
  insertBefore(c, ref) {
    if (c.parentNode) c.parentNode.children =
      c.parentNode.children.filter(x => x !== c);
    c.parentNode = this;
    const i = ref ? this.children.indexOf(ref) : -1;
    if (i === -1) this.children.push(c); else this.children.splice(i, 0, c);
    return c;
  }
  removeChild(c) { this.children = this.children.filter(x => x !== c); c.parentNode = null; }
  get nextElementSibling() {
    if (!this.parentNode) return null;
    const i = this.parentNode.children.indexOf(this);
    return this.parentNode.children[i + 1] || null;
  }
  contains(el) { let n = el; while (n) { if (n === this) return true; n = n.parentNode; } return false; }
  closest(sel) {
    let n = this;
    while (n) {
      if (sel.includes('album-card') && n._cls && n._cls.has('album-card')) return n;
      if (sel === 'button' && n.tagName === 'button') return n;
      if (sel === '.evento-detalhe' && n._cls && n._cls.has('evento-detalhe')) return n;
      n = n.parentNode;
    }
    return null;
  }
  querySelectorAll() {
    return this.children.filter(c => c._cls.has('album-card') && c._draggable);
  }
  cloneNode() {
    const c = new El(this.tagName);
    c.className = this.className; c.dataset = { ...this.dataset };
    c._draggable = this._draggable;
    this.children.forEach(ch => c.appendChild(ch.cloneNode()));
    c.textContent = this.textContent; return c;
  }
  querySelector(sel) {
    return this.children.find(c => sel.includes('evento-posicao')
      && c._cls.has('evento-posicao')) || null;
  }
  removeAttribute(n) { if (n === 'draggable') this._draggable = false; }
  addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); }
  getBoundingClientRect() {
    if (this.parentNode && this.parentNode._isGrid) {
      const i = this.parentNode.children.indexOf(this);
      return { left: 20 + (i % 2) * 160, top: 100 + Math.floor(i / 2) * 180,
        width: 145, height: 165,
        right: 20 + (i % 2) * 160 + 145, bottom: 100 + Math.floor(i / 2) * 180 + 165 };
    }
    return { left: parseFloat(this.style.left) || 0, top: parseFloat(this.style.top) || 0,
      width: parseFloat(this.style.width) || 145, height: parseFloat(this.style.height) || 165,
      right: 0, bottom: 0 };
  }
}

function montar(ids) {
  const grid = new El('div'); grid._isGrid = true;
  const cont = new El('div'); cont.className = 'evento-detalhe';
  cont.scrollTop = 0;
  cont.getBoundingClientRect = () => ({ top: 0, bottom: 800, left: 0, right: 400 });
  cont.appendChild(grid);
  ids.forEach(id => {
    const c = new El('div'); c.className = 'album-card';
    c.dataset.id = String(id); c._draggable = true;
    const selo = new El('div'); selo.className = 'evento-posicao';
    selo.textContent = ids.indexOf(id) + 1; c.appendChild(selo);
    grid.appendChild(c);
  });
  const body = new El('body');
  const win = { _l: {},
    addEventListener(t, f) { (this._l[t] = this._l[t] || []).push(f); },
    removeEventListener(t, f) { this._l[t] = (this._l[t] || []).filter(x => x !== f); },
    innerHeight: 800 };
  const estado = { salvou: 0, backup: 0, render: 0 };
  const ctx = { console, Math, Number, Array, Date, setTimeout, clearTimeout,
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
    navigator: {}, window: win,
    document: { body, scrollingElement: cont,
      elementFromPoint(x, y) {
        return grid.children.find(c => { const r = c.getBoundingClientRect();
          return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }) || null;
      } },
    eventos: [{ id: 9, musicIds: ids.slice() }], eventoAbertoId: 9,
    showSetlist: ids.slice(), showSetlistEventoId: 9,
    salvarEventos: () => estado.salvou++,
    _fbBackupEventos: () => estado.backup++,
    renderEventoDetalhe: () => estado.render++ };
  vm.createContext(ctx);
  vm.runInContext(fn('_initEventoDragDrop'), ctx);
  ctx._initEventoDragDrop(grid);
  const dispararGrid = (t, e) => (grid._listeners[t] || []).forEach(f => f(e));
  const dispararWin = (t, e) => (win._l[t] || []).slice().forEach(f => f(e));
  const ev = (card, x, y, tipo) => ({ target: card, pointerId: 1, button: 0,
    pointerType: tipo || 'mouse', clientX: x, clientY: y,
    preventDefault() {}, stopPropagation() {} });
  return { grid, body, estado, ctx, dispararGrid, dispararWin, ev,
    ordem: () => grid.children.map(c => Number(c.dataset.id)) };
}
const espera = ms => new Promise(r => setTimeout(r, ms));

test('mouse: arrastar abre espaço, soltar encaixa e salva a ordem', async () => {
  const m = montar([1, 2, 3, 4]);
  const c1 = m.grid.children[0];
  m.dispararGrid('pointerdown', m.ev(c1, 60, 160));
  m.dispararWin('pointermove', m.ev(c1, 300, 360)); // sobre o 4, metade direita
  assert.ok(c1.classList.contains('drag-placeholder'));
  assert.strictEqual(m.body.children.length, 1); // clone levantado
  assert.match(m.body.children[0].style.transform, /scale\(1\.03\)/);
  assert.deepStrictEqual(m.ordem(), [2, 3, 4, 1]); // espaço já abriu
  // Numeração acompanha ao vivo, inclusive no clone levantado.
  assert.deepStrictEqual(m.grid.children.map(c =>
    c.querySelector('.evento-posicao').textContent), [1, 2, 3, 4]);
  assert.strictEqual(m.body.children[0]
    .querySelector('.evento-posicao').textContent, 4);
  m.dispararWin('pointerup', m.ev(c1, 300, 360));
  assert.deepStrictEqual(m.ctx.eventos[0].musicIds, [2, 3, 4, 1]);
  assert.strictEqual(m.estado.salvou, 1);
  assert.strictEqual(m.estado.backup, 1);
  await espera(240);
  assert.strictEqual(m.body.children.length, 0); // clone pousou e saiu
  assert.ok(!c1.classList.contains('drag-placeholder'));
  assert.strictEqual(m.estado.render, 1);
});

test('toque: segurar levanta; toque curto não arrasta nem salva', async () => {
  const m = montar([1, 2, 3]);
  const c2 = m.grid.children[1];
  m.dispararGrid('pointerdown', m.ev(c2, 220, 160, 'touch'));
  m.dispararWin('pointerup', m.ev(c2, 220, 160, 'touch'));
  await espera(400);
  assert.strictEqual(m.body.children.length, 0);
  assert.strictEqual(m.estado.salvou, 0);
  // Segurando de verdade levanta e o clique seguinte é engolido.
  m.dispararGrid('pointerdown', m.ev(c2, 220, 160, 'touch'));
  await espera(400);
  assert.strictEqual(m.body.children.length, 1);
  assert.ok(c2.classList.contains('drag-placeholder'));
  m.dispararWin('pointerup', m.ev(c2, 220, 160, 'touch'));
  let clicou = true;
  const e = m.ev(c2, 220, 160, 'touch');
  e.preventDefault = () => { clicou = false; };
  (m.grid._listeners.click || []).forEach(f => f(e));
  assert.strictEqual(clicou, false);
  assert.strictEqual(m.estado.salvou, 0); // não mudou de lugar
  await espera(240);
});

test('Escape cancela: volta ao lugar sem salvar', async () => {
  const m = montar([1, 2, 3, 4]);
  const c1 = m.grid.children[0];
  m.dispararGrid('pointerdown', m.ev(c1, 60, 160));
  m.dispararWin('pointermove', m.ev(c1, 300, 360));
  assert.deepStrictEqual(m.ordem(), [2, 3, 4, 1]);
  m.dispararWin('keydown', { key: 'Escape' });
  assert.deepStrictEqual(m.ordem(), [1, 2, 3, 4]);
  assert.deepStrictEqual(m.grid.children.map(c =>
    c.querySelector('.evento-posicao').textContent), [1, 2, 3, 4]);
  assert.strictEqual(m.estado.salvou, 0);
  await espera(240);
  assert.strictEqual(m.body.children.length, 0);
});

test('visual: sem giro/quique/fantasma nativo; espaço tracejado e FLIP', () => {
  const css = html.slice(html.indexOf('/* ── DRAG & DROP EVENTO'),
    html.indexOf('/* ── ALBUM COVER'));
  assert.ok(!/rotate\(/.test(css));
  assert.ok(!/cubic-bezier\(0\.34,1\.56/.test(css));
  assert.match(css, /\.album-card\.drag-placeholder::after \{[^}]*border: 1\.5px dashed/);
  assert.match(css, /\.album-card\.drag-flip \{[^}]*transition: transform 0\.19s/);
  assert.ok(!html.includes('_LONG_PRESS_MS = 1000'));
  assert.ok(!html.includes('dataTransfer'));
  assert.match(html, /grid\.addEventListener\('dragstart', function\(e\) \{ e\.preventDefault\(\); \}\)/);
  assert.match(html, /autoScroll/);
});

test('numeração: selinho no álbum e repertório do Show numerado', () => {
  assert.match(html, /\.evento-posicao \{[^}]*border-radius: 999px/);
  assert.ok(html.includes("var _posicaoEv = musicIds.map(Number).indexOf(Number(s.id)) + 1;"));
  assert.ok(html.includes('class="evento-posicao"'));
  // Repertório do Show já numera pela ordem do evento (rep-pos i+1).
  assert.ok(html.includes("'<div class=\"rep-pos\">' + (i + 1) + '</div>'"));
  // Lista de eventos não reordena arrastando: sem número poluindo.
  assert.ok(!/evento-card[^>]*draggable/.test(html));
});
