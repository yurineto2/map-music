// Bug da data ao criar evento — 2026-12-15.
// Relato do Neto: Eventos > criar evento > tocar para escolher a data
// fechava o formulário e voltava para a lista de Eventos.
// Causa: o nome ganha foco/teclado ao abrir; ao tocar em "Escolher data"
// o teclado fecha, o modal recentraliza e o clique sintetizado do iPhone
// caía no backdrop (onclick/ontouchend target===modal), fechando a
// criação. Escolher o dia também podia gerar clique fantasma no backdrop.
// Correção: seletor abre/escolhe no touchend (alvo fixo do toque),
// backdrop só fecha se o toque começou fora da caixa e clique fantasma
// logo após o seletor fechar é ignorado. Só Salvar/Cancelar/fechar
// explícito (ou Escape, um por vez) fecha o formulário.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const i = html.indexOf(inicio);
  assert.ok(i > 0, 'não achei ' + inicio);
  const j = html.indexOf(fim, i);
  assert.ok(j > i, 'não achei fim de ' + inicio);
  return html.slice(i, j);
}
function el(id) {
  return {
    id, value: '', textContent: '', innerHTML: '', style: {},
    tagName: 'DIV', type: '',
    classList: {
      _s: new Set(),
      contains(c) { return this._s.has(c); },
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, v) {
        const novo = v === undefined ? !this._s.has(c) : !!v;
        novo ? this._s.add(c) : this._s.delete(c);
        return novo;
      },
    },
    getBoundingClientRect() { return { left: 40, right: 340, top: 300, bottom: 348 }; },
    blur() { this.desfocou = true; },
    focus() {},
  };
}
function contexto() {
  const els = {};
  ['mm-picker-overlay', 'mm-picker-title', 'mm-picker-corpo',
   'evento-data-input', 'evento-data-input-label', 'evento-data-input-btn',
   'evento-nome-input', 'modal-evento', 'modal-editar-musica',
   'modal-addmusica', 'cal-form-overlay', 'cal-inp-data',
   'cal-inp-data-label', 'cal-inp-hora', 'cal-inp-hora-label',
   'cal-inp-nome',
  ].forEach(id => { els[id] = el(id); });
  els['evento-nome-input'].tagName = 'INPUT';
  els['evento-nome-input'].type = 'text';
  els['evento-data-input'].type = 'hidden';
  const ouvintes = {};
  const ctx = {
    console,
    document: {
      getElementById: id => els[id] || null,
      activeElement: els['evento-nome-input'],
      addEventListener(tipo, fn) { (ouvintes[tipo] = ouvintes[tipo] || []).push(fn); },
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(trecho('const _mmSeletores = {', '// ─── IMPORTAR CIFRA'), ctx);
  return { ctx, els, ouvintes };
}
function toque(x, y, alvo) {
  return {
    changedTouches: [{ clientX: x, clientY: y }],
    currentTarget: alvo,
    target: alvo,
    prevenido: false, parado: false,
    preventDefault() { this.prevenido = true; },
    stopPropagation() { this.parado = true; },
  };
}

test('tocar na data abre o seletor sem fechar a criação nem perder o nome', () => {
  const { ctx, els, ouvintes } = contexto();
  els['modal-evento'].classList.add('show');
  els['evento-nome-input'].value = 'Culto de Natal';
  // Toque começa dentro da caixa, no botão da data.
  ctx._ev = { target: els['evento-data-input-btn'] };
  ctx._modal = els['modal-evento'];
  vm.runInContext('_formBackdropInicio(_ev, _modal)', ctx);
  // touchstart + touchend sobre o botão (alvo fixo, mesmo se o modal se mover).
  ouvintes.touchstart.forEach(fn => fn({ touches: [{ clientX: 120, clientY: 320 }] }));
  const fim = toque(120, 320, els['evento-data-input-btn']);
  ctx._fim = fim;
  vm.runInContext("_toqueDireto(_fim, function(){ mmAbrirSeletor('evento-data-input'); })", ctx);
  assert.ok(fim.prevenido, 'touchend previne o clique sintetizado/fantasma');
  assert.ok(els['mm-picker-overlay'].classList.contains('aberto'), 'seletor de data abriu');
  assert.ok(els['modal-evento'].classList.contains('show'), 'criação continua aberta atrás');
  assert.strictEqual(els['evento-nome-input'].value, 'Culto de Natal', 'nome preservado');
  assert.ok(els['evento-nome-input'].desfocou, 'teclado fecha sem apagar o campo');
  // O clique sintetizado que cairia no backdrop não fecha o formulário.
  ctx._clique = { target: els['modal-evento'] };
  assert.strictEqual(vm.runInContext('_formBackdropDeveFechar(_clique, _modal)', ctx), false);
});

test('escolher o dia volta para a criação aberta; clique fantasma não fecha', () => {
  const { ctx, els } = contexto();
  els['modal-evento'].classList.add('show');
  els['evento-nome-input'].value = 'Ensaio';
  vm.runInContext("mmAbrirSeletor('evento-data-input')", ctx);
  assert.ok(els['mm-picker-corpo'].innerHTML.includes('mmEscolherData'), 'grade de dias renderizada');
  assert.ok(els['mm-picker-corpo'].innerHTML.includes('_toqueDireto'), 'dias respondem no touchend');
  const dia = toque(120, 320, el('dia'));
  ctx._dia = dia;
  vm.runInContext("_toqueDireto(_dia, function(){ mmEscolherData('2026-12-20'); })", ctx);
  assert.strictEqual(els['evento-data-input'].value, '2026-12-20');
  assert.strictEqual(els['evento-data-input-label'].textContent, '20/12/2026');
  assert.ok(!els['mm-picker-overlay'].classList.contains('aberto'), 'seletor fechou');
  assert.ok(els['modal-evento'].classList.contains('show'), 'criação segue aberta');
  assert.strictEqual(els['evento-nome-input'].value, 'Ensaio');
  // Clique fantasma no backdrop logo após escolher: ignorado.
  ctx._modal = els['modal-evento'];
  ctx._clique = { target: els['modal-evento'] };
  vm.runInContext('_formBackdropInicio({ target: _modal }, _modal)', ctx);
  assert.strictEqual(vm.runInContext('_formBackdropDeveFechar(_clique, _modal)', ctx), false,
    'fantasma pós-seletor não fecha');
  // Passada a janela do fantasma, tocar fora de verdade fecha (explícito).
  vm.runInContext('_mmPickerUltimoFecho = 0', ctx);
  assert.strictEqual(vm.runInContext('_formBackdropDeveFechar(_clique, _modal)', ctx), true,
    'backdrop genuíno continua fechando');
});

test('deslizar para fora ou rolar sobre o botão não abre o seletor', () => {
  const { ctx, els, ouvintes } = contexto();
  const fora = toque(20, 320, els['evento-data-input-btn']);
  ctx._fora = fora;
  vm.runInContext("_toqueDireto(_fora, function(){ mmAbrirSeletor('evento-data-input'); })", ctx);
  assert.ok(!els['mm-picker-overlay'].classList.contains('aberto'), 'soltou fora: não abre');
  assert.ok(!fora.prevenido, 'sem preventDefault ao cancelar');
  // Rolagem começando sobre o botão e terminando dentro dele: não ativa.
  ouvintes.touchstart.forEach(fn => fn({ touches: [{ clientX: 120, clientY: 260 }] }));
  const rolou = toque(120, 320, els['evento-data-input-btn']);
  ctx._rolou = rolou;
  vm.runInContext("_toqueDireto(_rolou, function(){ mmAbrirSeletor('evento-data-input'); })", ctx);
  assert.ok(!els['mm-picker-overlay'].classList.contains('aberto'), 'rolagem não vira toque');
});

test('calendário: data/hora e chips não fecham o formulário', () => {
  const { ctx, els } = contexto();
  els['cal-form-overlay'].style.display = 'flex';
  els['cal-inp-nome'].value = 'Culto dominical';
  vm.runInContext("mmAbrirSeletor('cal-inp-data')", ctx);
  vm.runInContext("mmEscolherData('2026-12-21')", ctx);
  assert.strictEqual(els['cal-inp-data'].value, '2026-12-21');
  vm.runInContext("mmAbrirSeletor('cal-inp-hora')", ctx);
  vm.runInContext('mmConfirmarHora(false)', ctx);
  assert.strictEqual(els['cal-inp-hora'].value, '19:00');
  assert.strictEqual(els['cal-form-overlay'].style.display, 'flex', 'formulário do calendário aberto');
  assert.strictEqual(els['cal-inp-nome'].value, 'Culto dominical');
  // Chips tipo/notificação respondem no touchend como os seletores.
  assert.match(html, /ontouchend="_toqueDireto\(event,function\(\)\{_calSelecionarTipo\(/);
  assert.match(html, /ontouchend="_toqueDireto\(event,function\(\)\{_calToggleNotif\(/);
  assert.match(html, /id="cal-form-overlay"[^>]*onpointerdown="_formBackdropInicio\(event,this\)"/);
});

test('Escape fecha um por vez: seletor primeiro, formulário depois', () => {
  const { ctx, els, ouvintes } = contexto();
  els['modal-evento'].classList.add('show');
  let fechouForm = 0;
  ctx.fecharModalEvento = () => { fechouForm++; els['modal-evento'].classList.remove('show'); };
  ctx.fecharEditarMusica = () => {};
  ctx.fecharAddMusica = () => {};
  vm.runInContext("mmAbrirSeletor('evento-data-input')", ctx);
  const esc = () => {
    const e = { key: 'Escape', parado: false,
      preventDefault() {}, stopImmediatePropagation() { this.parado = true; } };
    ouvintes.keydown.forEach(fn => fn(e));
    return e;
  };
  const e1 = esc();
  assert.ok(!els['mm-picker-overlay'].classList.contains('aberto'), 'Escape fechou o seletor');
  assert.ok(els['modal-evento'].classList.contains('show'), 'formulário ficou');
  assert.strictEqual(fechouForm, 0);
  assert.ok(e1.parado, 'Escape do seletor não vaza para o formulário/calendário');
  esc();
  assert.strictEqual(fechouForm, 1, 'segundo Escape fecha o formulário');
  // Calendário também respeita o seletor aberto.
  assert.match(html, /if \(typeof _mmPickerAberto === 'function' && _mmPickerAberto\(\)\) return;/);
});

test('handlers dos formulários usam a guarda de backdrop (sem ontouchend fechando)', () => {
  for (const id of ['modal-evento', 'modal-editar-musica', 'modal-addmusica']) {
    const m = html.match(new RegExp('<div[^>]*id="' + id + '"[^>]*>'));
    assert.ok(m, id + ' existe');
    assert.ok(m[0].includes('onpointerdown="_formBackdropInicio(event,this)"'), id + ' registra início do toque');
    assert.ok(m[0].includes('_formBackdropDeveFechar(event,this)'), id + ' usa a guarda');
    assert.ok(!m[0].includes('ontouchend'), id + ' sem fechamento por ontouchend');
  }
  // Botões de data/hora abrem no touchend e no clique (PC/teclado).
  for (const campo of ['evento-data-input', 'cal-inp-data', 'cal-inp-hora']) {
    assert.ok(html.includes("onclick=\"mmAbrirSeletor('" + campo + "')\" ontouchend=\"_toqueDireto(event,function(){mmAbrirSeletor('" + campo + "')})\""),
      campo + ' toque direto + clique');
  }
});
