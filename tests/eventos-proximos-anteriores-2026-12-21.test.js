// 2026-12-21: Eventos dividido em Próximos/Anteriores — hoje em
// America/Manaus fica em Próximos o dia todo, ontem cai para
// Anteriores na virada, sem data não some, busca/criar preservados.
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

function montar(eventos) {
  const grid = {
    innerHTML: '',
    classList: { _s: new Set(), add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); } },
  };
  const ctx = {
    console, Math, JSON, Intl, Date, String, Array, Object,
    eventos,
    document: { getElementById: id => id === 'biblioteca-grid' ? grid
      : { value: '' } },
    _i18n: k => ({ createEvent: 'Criar evento', noEvents: 'Nenhum evento',
      noEventsHint: 'Crie eventos', noResults: 'Nenhum resultado',
      noDate: 'Sem data', eventCountSong: 'músicas', options: 'Opções' }[k] || k),
    escapeHtml: v => String(v == null ? '' : v),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  const paletas = html.slice(html.indexOf('const ALBUM_PALETTES'),
    html.indexOf('function _mergeEventos'));
  ctx.__api = vm.runInContext(paletas +
    'var _evLastSig = null; var _evPeriodoAtivo = "proximos";\n' +
    ['_evHojeManaus', '_evDataValida', '_evPeriodo', '_evOrdenar',
     '_evTrocarPeriodo', 'renderEventos'].map(fn).join('\n') +
    '\n;({ _evHojeManaus, _evPeriodo, _evOrdenar, _evTrocarPeriodo,' +
    ' renderEventos, get periodo() { return _evPeriodoAtivo; } })', ctx);
  return { ctx, grid, api: ctx.__api };
}

test('hoje em America/Manaus: virada do dia no fuso certo', () => {
  const { api } = montar([]);
  // 2026-12-21T02:30Z = 22:30 de 20/12 em Manaus (UTC-4)
  assert.equal(api._evHojeManaus(new Date('2026-12-21T02:30:00Z')), '2026-12-20');
  // 2026-12-21T04:30Z = 00:30 de 21/12 em Manaus
  assert.equal(api._evHojeManaus(new Date('2026-12-21T04:30:00Z')), '2026-12-21');
});

test('hoje e futuro em Próximos; ontem em Anteriores; sem data não some', () => {
  const { api } = montar([]);
  const hoje = '2026-12-21';
  assert.equal(api._evPeriodo({ data: '2026-12-21' }, hoje), 'proximos');
  assert.equal(api._evPeriodo({ data: '2026-12-25' }, hoje), 'proximos');
  assert.equal(api._evPeriodo({ data: '2026-12-20' }, hoje), 'anteriores');
  assert.equal(api._evPeriodo({ data: '' }, hoje), 'proximos');
  assert.equal(api._evPeriodo({}, hoje), 'proximos');
  assert.equal(api._evPeriodo({ data: 'lixo' }, hoje), 'proximos');
});

test('ordem: próximos mais perto primeiro (sem data por último); anteriores recente primeiro', () => {
  const { api } = montar([]);
  const lista = [
    { id: 1, data: '2026-12-28' }, { id: 2, data: '' },
    { id: 3, data: '2026-12-21' }, { id: 4, data: '2026-12-10' },
    { id: 5, data: '2026-12-20' },
  ];
  assert.deepEqual(
    api._evOrdenar(lista.filter(e => e.id !== 4 && e.id !== 5), 'proximos').map(e => e.id),
    [3, 1, 2]);
  assert.deepEqual(
    api._evOrdenar(lista.filter(e => e.id === 4 || e.id === 5), 'anteriores').map(e => e.id),
    [5, 4]);
});

test('render: abinhas com contagem, busca dentro do período, criar preservado', () => {
  const hoje = new Date();
  const fmt = d => d.toISOString().slice(0, 10);
  const ontem = new Date(hoje.getTime() - 86400000);
  const amanha = new Date(hoje.getTime() + 86400000);
  // Datas relativas ao relógio real do teste em Manaus:
  const { api, grid } = montar([
    { id: 1, nome: 'Culto Hoje', data: apiHoje(), musicIds: [1, 2] },
    { id: 2, nome: 'Culto Ontem', data: deslocar(-1), musicIds: [] },
    { id: 3, nome: 'Ensaio Amanhã', data: deslocar(1), musicIds: [] },
    { id: 4, nome: 'Sem Data Algum', data: '', musicIds: [] },
  ]);
  function apiHoje() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus',
      year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function deslocar(dias) {
    const [a, m, d] = apiHoje().split('-').map(Number);
    return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
  }
  api.renderEventos('');
  assert.ok(grid.innerHTML.includes('Próximos · 3'));
  assert.ok(grid.innerHTML.includes('Anteriores · 1'));
  // Ordem das abinhas: Anteriores à esquerda, Próximos à direita,
  // mas abre nos Próximos (ativo) mesmo à direita.
  assert.ok(grid.innerHTML.indexOf('Anteriores · 1') <
    grid.innerHTML.indexOf('Próximos · 3'), 'Anteriores esquerda');
  assert.ok(/ev-periodo-tab active" aria-selected="true" onclick="_evTrocarPeriodo\('proximos'\)"/.test(grid.innerHTML),
    'Próximos ativo ao abrir');
  assert.ok(grid.innerHTML.includes('Culto Hoje'));
  assert.ok(grid.innerHTML.includes('Sem Data Algum'));
  assert.ok(!grid.innerHTML.includes('Culto Ontem'));
  assert.ok(grid.innerHTML.includes('abrirModalEvento()'), 'criar preservado');
  api._evTrocarPeriodo('anteriores');
  assert.ok(grid.innerHTML.includes('Culto Ontem'));
  assert.ok(!grid.innerHTML.includes('Culto Hoje'));
  // Busca dentro do período ativo.
  api.renderEventos('culto');
  assert.ok(grid.innerHTML.includes('Culto Ontem'));
  api.renderEventos('ensaio');
  assert.ok(!grid.innerHTML.includes('Ensaio Amanhã'), 'busca não vaza de período');
  assert.ok(grid.innerHTML.includes('Nenhum resultado'));
  void fmt; void ontem; void amanha;
});

test('salvar evento mostra na abinha do período dele; numeração interna intacta', () => {
  assert.ok(html.includes('_evPeriodoAtivo = _evPeriodo({ data: data });'));
  assert.ok(html.includes("onclick=\"_evTrocarPeriodo('proximos')\""));
  assert.ok(html.includes("onclick=\"_evTrocarPeriodo('anteriores')\""));
});
