// Notificações (2026-12-21): cabeçalho simples e delicado como antes
// (só título + Limpar tudo discreto, sem logo/×/kicker — ele achou o
// padrão dos menus ridículo aqui); toda versão gera, uma vez por conta,
// "Aplicativo atualizado para a versão X" com melhorias detalhadas
// PT/EN/ES guardadas no histórico. Notas da versão são obrigatórias.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function trecho(inicio, fim) {
  const a = html.indexOf(inicio);
  const b = html.indexOf(fim, a);
  assert.ok(a >= 0 && b > a, inicio);
  return html.slice(a, b);
}

test('cabeçalho simples: só título e Limpar tudo, sem logo/×/kicker', () => {
  const painel = trecho('<div class="notif-panel" id="notif-panel">',
    '<!-- MENU DE CONTEXTO DO ÁLBUM -->');
  const cab = painel.indexOf('notif-panel-header');
  const titulo = painel.indexOf('<h3>Notificações</h3>');
  const limpar = painel.indexOf('class="notif-clear-btn"');
  assert.ok(cab >= 0 && titulo > cab && limpar > titulo,
    'ordem cabeçalho: título, depois Limpar tudo discreto');
  // Nada do padrão dos menus aqui: sem ×, sem linha extra, sem logo.
  assert.ok(!painel.includes('notif-close'), 'sem × no cabeçalho');
  assert.ok(!painel.includes('notif-clear-row'), 'sem linha extra');
  assert.ok(!painel.includes('icon-192'), 'sem logo M');
  assert.ok(!html.includes("['.notif-panel-header','h3'"),
    'fora da padronização de cabeçalhos');
  // Simples como antes: painel enxuto, título delicado de uma linha.
  assert.match(html, /\.notif-panel\{width:min\(320px,calc\(100vw - 24px\)\)!important\}/);
  assert.match(html, /\.notif-panel-header h3 \{\s*font-size: 11px; font-weight: 900; letter-spacing: 1\.5px;/);
  assert.match(html, /\.notif-panel-header h3\{white-space:nowrap\}/);
  assert.match(html, /\.notif-desc\{white-space:pre-line\}/);
  // NOTIFICACIONES (14) a 11px/900 + Limpiar todo cabem sem quebrar:
  // título ≈ 14×9.4=132px, limpar ≈ 72px, padding 32px.
  for (const tela of [320, 390, 820, 1280]) {
    const painelW = Math.min(320, tela - 24);
    assert.ok(painelW - 32 >= 132 + 72, 'tela ' + tela + ': painel ' + painelW);
  }
  // Fechar sem ×: gesto de puxar, borda esquerda, fora, Escape e sino.
  assert.ok(html.includes("instalarGesto(h,null,'.notif-panel-header')"),
    'gesto de puxar o cabeçalho mantido');
  assert.ok(html.includes("'.notif-panel-header':function(){if(typeof window.fecharNotifPanel==='function')window.fecharNotifPanel();}"));
  assert.ok(html.includes("['notif-panel','show',_bChamar('fecharNotifPanel')]"),
    'borda esquerda fecha');
  assert.ok(html.includes("e.key === 'Escape' && notifPanelOpen"), 'Escape fecha');
  assert.ok(html.includes('function toggleNotifPanel(e)'), 'sino abre/fecha');
  assert.ok(html.includes("panel.contains(e.target)"), 'tocar fora fecha');
});

test('varredura: nenhum título de cabeçalho quebra palavra no meio', () => {
  assert.match(html, /\.mm-std-title\{[^}]*overflow-wrap:normal;word-break:normal;hyphens:none/);
  assert.ok(!/\.mm-std-title\{[^}]*overflow-wrap:break-word/.test(html));
  // Títulos longos PT/EN/ES cabem na linha ou quebram entre palavras.
  for (const t of ['Configurações da cifra', 'Configurações do Show',
      'Dicionário de Acordes', 'Administración', 'Notifications',
      'Notificaciones', 'Estatísticas', 'Buscar tom']) {
    assert.ok(t.length <= 24, t);
  }
});

function contextoVersao() {
  const codigo = trecho('const APP_CHANGELOG', '// ── Init ao carregar');
  const store = new Map();
  const ctx = {
    console,
    APP_VERSION: null,
    _i18nLang: 'pt',
    _uid: null,
    _perfilLocal: {},
    _acessoOk: true,
    notificacoes: [],
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    },
    window: { addEventListener() {} },
    _uidContaLocal() { return ctx._uid; },
    _contaRawGet(k) {
      const chave = k + '::' + (ctx._uid || 'sem-conta');
      return store.has(chave) ? store.get(chave) : null;
    },
    _contaRawSet(k, v) { store.set(k + '::' + ctx._uid, String(v)); return true; },
    _contaRawRemove(k) { store.delete(k + '::' + ctx._uid); },
    _lsGet(k, padrao) { return k === 'map_perfil_v1' ? ctx._perfilLocal : padrao; },
    _acessoConfirmadoPara() { return ctx._acessoOk; },
    adicionarNotif(tipo, titulo, desc, id) {
      if (ctx.notificacoes.some(n => n.id === id)) return false;
      ctx.notificacoes.unshift({ tipo, titulo, desc, id, ts: Date.now(), lida: false });
      return true;
    },
    salvarNotifs() {}, renderNotifPanel() {}
  };
  const m = html.match(/const APP_VERSION = '([^']+)'/);
  assert.ok(m, 'APP_VERSION');
  ctx.APP_VERSION = m[1];
  vm.createContext(ctx);
  vm.runInContext(codigo + '\n;globalThis.APP_CHANGELOG = APP_CHANGELOG;', ctx);
  return { ctx, store };
}

test('notas da versão atual são obrigatórias e detalhadas PT/EN/ES', () => {
  const { ctx } = contextoVersao();
  const notas = ctx.APP_CHANGELOG[ctx.APP_VERSION];
  assert.ok(notas, 'sem notas para ' + ctx.APP_VERSION +
    ': toda versão precisa falar as melhorias');
  for (const lang of ['pt', 'en', 'es']) {
    assert.ok(Array.isArray(notas[lang]) && notas[lang].length >= 3,
      lang + ': pelo menos 3 melhorias detalhadas');
    for (const item of notas[lang]) assert.ok(item.trim().length >= 30, item);
  }
  const titulos = {
    pt: 'Aplicativo atualizado para a versão ' + ctx.APP_VERSION,
    en: 'App updated to version ' + ctx.APP_VERSION,
    es: 'Aplicación actualizada a la versión ' + ctx.APP_VERSION
  };
  for (const lang of ['pt', 'en', 'es']) {
    ctx._i18nLang = lang;
    const nota = ctx._notaVersaoTexto(ctx.APP_VERSION);
    assert.equal(nota.titulo, titulos[lang]);
    assert.ok(nota.desc.includes('• '), lang);
    assert.equal((nota.desc.match(/• /g) || []).length, notas[lang].length);
  }
});

test('uma vez por versão e por conta; sem conta não marca nada', () => {
  const { ctx, store } = contextoVersao();
  // Sem conta conhecida: espera, sem marcar escopo errado.
  assert.equal(ctx.verificarAtualizacoes(), false);
  assert.equal(ctx.notificacoes.length, 0);
  assert.equal(store.size, 0);

  ctx._uid = 'u1'; ctx._i18nLang = 'es';
  const lancada = ctx.APP_CHANGELOG[ctx.APP_VERSION].lancadaEm;
  const existente = { uid: 'u1', nome: 'Antigo', criadoEm: lancada - 86400000,
    ativadoEm: lancada - 3600000 };
  ctx._perfilLocal = existente;
  assert.equal(ctx.verificarAtualizacoes(existente), true);
  assert.equal(ctx.notificacoes.length, 1);
  assert.equal(ctx.notificacoes[0].titulo,
    'Aplicación actualizada a la versión ' + ctx.APP_VERSION);
  assert.equal(ctx.notificacoes[0].notaVersao, ctx.APP_VERSION);
  // De novo na mesma conta/versão: nunca duplica.
  assert.equal(ctx.verificarAtualizacoes(), false);
  assert.equal(ctx.notificacoes.length, 1);

  // Outra conta no mesmo aparelho recebe a dela, no idioma dela.
  ctx._uid = 'u2'; ctx._i18nLang = 'en'; ctx.notificacoes = [];
  const existente2 = { uid: 'u2', nome: 'Outra', criadoEm: lancada - 86400000 };
  ctx._perfilLocal = existente2;
  assert.equal(ctx.verificarAtualizacoes(existente2), true);
  assert.equal(ctx.notificacoes[0].titulo,
    'App updated to version ' + ctx.APP_VERSION);
  assert.equal(ctx.verificarAtualizacoes(), false);
});

test('nota de atualização fica no histórico, sem expirar em 24h', () => {
  const codigo = trecho('function _notifExpirada', 'function adicionarNotif');
  const ctx = {
    console, NOTIF_EXPIRY_MS: 24 * 60 * 60 * 1000,
    notificacoes: [], _lsSet() { return true; }
  };
  vm.createContext(ctx);
  vm.runInContext(codigo, ctx);
  const velho = Date.now() - 7 * 24 * 60 * 60 * 1000;
  assert.equal(ctx._notifExpirada({ tipo: 'update', ts: velho }), false);
  assert.equal(ctx._notifExpirada({ tipo: 'event', ts: velho }), true);
  // Limite de 30 preserva as notas de versão do histórico.
  ctx.notificacoes = [{ tipo: 'update', id: 'update_1', ts: velho }];
  for (let i = 0; i < 40; i++)
    ctx.notificacoes.push({ tipo: 'event', id: 'e' + i, ts: Date.now() - i });
  ctx._notifLimitar();
  assert.equal(ctx.notificacoes.length, 30);
  assert.ok(ctx.notificacoes.some(n => n.id === 'update_1'));
  // Render mostra a nota no idioma atual da conta.
  assert.ok(html.includes('_notaVersaoTexto(n.notaVersao)'));
  assert.ok(html.includes("'map_ultima_versao_v1': 1"));
  assert.ok(html.includes("window.addEventListener('mm-acesso-confirmado', function() {\n  verificarAtualizacoes();"));
});

test('baseline: cadastro/ativação depois do lançamento não recebe nota antiga', () => {
  const { ctx, store } = contextoVersao();
  const lancada = ctx.APP_CHANGELOG[ctx.APP_VERSION].lancadaEm;
  assert.ok(lancada > 0 && lancada <= Date.now(), 'lancadaEm real, não futuro');
  // Novo em outro aparelho: criado e ativado depois do lançamento.
  ctx._uid = 'novo1';
  const novo = { uid: 'novo1', nome: 'Novo', criadoEm: lancada + 1000,
    ativadoEm: lancada + 2000 };
  ctx._perfilLocal = novo;
  assert.equal(ctx.verificarAtualizacoes(novo), false);
  assert.equal(ctx.notificacoes.length, 0);
  assert.equal(store.get('map_ultima_versao_v1::novo1'), ctx.APP_VERSION);
  // Pendente antigo que só ativou depois: ativadoEm manda.
  ctx._uid = 'novo2';
  const pendente = { uid: 'novo2', nome: 'Pendente', criadoEm: lancada - 86400000,
    ativadoEm: lancada + 5000 };
  ctx._perfilLocal = pendente;
  assert.equal(ctx.verificarAtualizacoes(pendente), false);
  assert.equal(ctx.notificacoes.length, 0);
  // Novo neste aparelho: marcador pendente avança baseline no 1º acesso.
  ctx._uid = 'novo3'; ctx._perfilLocal = { uid: 'novo3', nome: 'Novo3' };
  store.set('map_versao_baseline_pendente_v1::novo3', '0.0.1');
  assert.equal(ctx.verificarAtualizacoes(), false);
  assert.equal(ctx.notificacoes.length, 0);
  assert.equal(store.get('map_ultima_versao_v1::novo3'), ctx.APP_VERSION);
  assert.equal(store.has('map_versao_baseline_pendente_v1::novo3'), false);
});

test('baseline: adia sem perfil, sem acesso confirmado não consome nada', () => {
  const { ctx, store } = contextoVersao();
  const lancada = ctx.APP_CHANGELOG[ctx.APP_VERSION].lancadaEm;
  ctx._uid = 'carimbo'; ctx._perfilLocal = { uid: 'carimbo', status: 'ativo' };
  assert.equal(ctx.verificarAtualizacoes(), false, 'perfil mínimo não decide');
  assert.equal(store.has('map_ultima_versao_v1::carimbo'), false);
  const novo = { uid: 'carimbo', nome: 'Novo', ativadoEm: lancada + 1000 };
  assert.equal(ctx.verificarAtualizacoes(novo), false, 'perfil novo suprime');
  assert.equal(ctx.notificacoes.length, 0);
  // Pendente/bloqueado: nem nota nem consumo do marcador pendente.
  ctx._uid = 'pend'; ctx._acessoOk = false;
  ctx._perfilLocal = { uid: 'pend', nome: 'Pend', criadoEm: lancada - 1000 };
  store.set('map_versao_baseline_pendente_v1::pend', ctx.APP_VERSION);
  assert.equal(ctx.verificarAtualizacoes(ctx._perfilLocal), false);
  assert.equal(store.has('map_versao_baseline_pendente_v1::pend'), true);
  assert.equal(ctx.notificacoes.length, 0);
  // Existente com versão anterior vista entrega mesmo sem perfil (offline).
  ctx._uid = 'off'; ctx._acessoOk = true; ctx._perfilLocal = {};
  store.set('map_ultima_versao_v1::off', '0.0.1');
  assert.equal(ctx.verificarAtualizacoes(), true);
  assert.equal(ctx.verificarAtualizacoes(), false);
});

test('baseline: fiação cadastro/ativação/login/boot/watch/PIN e lancadaEm', () => {
  assert.ok(html.includes("'map_versao_baseline_pendente_v1': 1"));
  assert.ok(html.includes("_contaRawSet('map_versao_baseline_pendente_v1', APP_VERSION)"),
    'cadastro marca baseline pendente');
  assert.ok(html.includes('perfilLocal.ativadoEm = Date.now();'), 'ativação grava ativadoEm local');
  for (const chamada of ['verificarAtualizacoes(perfilCompleto)',
      'verificarAtualizacoes(pLocal2)', 'verificarAtualizacoes(pf)',
      'verificarAtualizacoes(perfilLocal)', 'verificarAtualizacoes(Object.assign({}, perfilAtual']) {
    assert.ok(html.includes(chamada), chamada);
  }
  const { ctx } = contextoVersao();
  const versoes = Object.keys(ctx.APP_CHANGELOG).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
  let anterior = 0;
  for (const v of versoes) {
    const t = ctx.APP_CHANGELOG[v].lancadaEm;
    assert.ok(t > anterior && t <= Date.now(), v + ' lancadaEm monotônico');
    anterior = t;
  }
});
