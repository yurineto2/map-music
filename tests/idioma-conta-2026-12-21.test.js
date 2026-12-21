// Idioma da conta (2026-12-21): escolhido só na entrada/cadastro, salvo no
// perfil privado, aplicado ao entrar e sem vazar entre contas do aparelho.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const rules = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules.txt'), 'utf8');

function trecho(inicio, fim) {
  const a = html.indexOf(inicio);
  const b = html.indexOf(fim, a);
  assert.ok(a >= 0 && b > a, inicio);
  return html.slice(a, b);
}

test('seletor PT/EN/ES só na entrada, fora do menu principal', () => {
  for (const id of ['ob-lang-pt', 'ob-lang-en', 'ob-lang-es']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.ok(!html.includes('menu-lang-'));
  assert.ok(!html.includes('aria-label="Idioma / Language / Idioma"'));
  // Dentro do app a função não troca: overlay de entrada removido = sem troca.
  assert.ok(html.includes("if (!ov || ov.classList.contains('done')) return;"));
});

test('cadastro e login gravam a escolha no perfil privado da conta', () => {
  assert.ok(html.includes('idioma: _i18nEscolhaEntrada'));
  assert.ok(html.includes('_i18nRegistrarEscolhaConta(uid, idiomaEscolhidoNaEntrada)'));
  assert.ok(html.includes('async salvarIdiomaConta(uid, idioma)'));
  assert.ok(html.includes('async _setPerfilPrivado(uid, privado)'));
  assert.ok(html.includes('delete semIdioma.idioma'));
  assert.ok(html.includes("['pt','en','es'].indexOf(idioma) === -1"));
  // Público nunca recebe idioma: whitelist pública não contém o campo.
  const publico = trecho('async salvarPerfilPublico', 'async salvarPerfil(uid');
  assert.ok(!publico.includes("'idioma'"));
  // Regras: idioma só pt/en/es, no create e no update do dono.
  assert.ok(rules.includes("request.resource.data.idioma in ['pt', 'en', 'es']"));
  assert.ok(rules.includes("'email','instrumento','idioma','profileId'"));
  assert.ok(rules.includes("'nome','nomeUsuario','instrumento','idioma','profileId','foto'"));
});

test('escolha da entrada atualiza a conta; sem escolha manda o perfil salvo', async () => {
  const codigo = "function _i18nValido(l){return ['pt','en','es'].indexOf(l)!==-1?l:null;}\n" +
    trecho('function _i18nAplicar(lang)', 'function _i18nIniciarOnboarding');
  const store = new Map([['map_language_v1', 'pt']]);
  const gravados = [];
  const ctx = {
    console,
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k)
    },
    document: { body: {}, documentElement: {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    window: {
      _fb: { salvarIdiomaConta: async (uid, idioma) => { gravados.push([uid, idioma]); return true; } }
    },
    _i18nLang: 'pt', _i18nEscolhaEntrada: 'pt', _i18nContaUid: null,
    _i18nAplicarOnboarding() {}, _i18nAplicarInterface() {},
    _i18nTraduzirArvore() {}, _i18nObservar() {}
  };
  ctx.window._invalidarCachePerfil = null;
  vm.createContext(ctx);
  vm.runInContext(codigo, ctx);

  // Conta salva em ES, sem escolha pendente: abre em ES, sem regravar.
  store.set('map_perfil_v1', JSON.stringify({ uid: 'u1', idioma: 'es' }));
  await ctx._i18nSincronizarConta('u1', { idioma: 'es' });
  assert.equal(ctx._i18nLang, 'es');
  assert.deepEqual(gravados, []);

  // Saiu, escolheu EN na entrada e entrou: EN manda e atualiza o cadastro.
  ctx._i18nRegistrarEscolhaConta('u1', 'en');
  await ctx._i18nSincronizarConta('u1', { idioma: 'es' });
  assert.equal(ctx._i18nLang, 'en');
  assert.deepEqual(gravados, [['u1', 'en']]);
  assert.equal(store.has('map_idioma_escolha_v1:u1'), false);
  assert.equal(JSON.parse(store.get('map_perfil_v1')).idioma, 'en');

  // Outra conta no mesmo aparelho: escolha pendente de u1 não vaza para u2.
  ctx._i18nRegistrarEscolhaConta('u1', 'pt');
  store.set('map_perfil_v1', JSON.stringify({ uid: 'u2', idioma: 'es' }));
  await ctx._i18nSincronizarConta('u2', { idioma: 'es' });
  assert.equal(ctx._i18nLang, 'es');
  assert.equal(store.get('map_idioma_escolha_v1:u1'), 'pt');
});

test('offline/cota mantém a escolha pendente escopada por UID', async () => {
  const codigo = "function _i18nValido(l){return ['pt','en','es'].indexOf(l)!==-1?l:null;}\n" +
    trecho('function _i18nAplicar(lang)', 'function _i18nIniciarOnboarding');
  const store = new Map();
  const ctx = {
    console,
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k)
    },
    document: { body: {}, documentElement: {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    window: { _fb: { salvarIdiomaConta: async () => false } },
    _i18nLang: 'pt', _i18nEscolhaEntrada: 'pt', _i18nContaUid: null,
    _i18nAplicarOnboarding() {}, _i18nAplicarInterface() {},
    _i18nTraduzirArvore() {}, _i18nObservar() {}
  };
  vm.createContext(ctx);
  vm.runInContext(codigo, ctx);
  ctx._i18nRegistrarEscolhaConta('u9', 'en');
  const ok = await ctx._i18nSincronizarConta('u9', { idioma: 'pt' });
  assert.equal(ok, false);
  assert.equal(ctx._i18nLang, 'en');
  assert.equal(store.get('map_idioma_escolha_v1:u9'), 'en');
});

test('boot, PIN e reconfirmação aplicam o idioma da conta', () => {
  assert.ok((html.match(/_i18nSincronizarConta\(/g) || []).length >= 5);
  assert.ok(html.includes('await _i18nSincronizarConta(uid2, pf2)'));
  assert.ok(html.includes('await _i18nSincronizarConta(uid, perfilAtual)'));
  assert.ok(html.includes('await _i18nSincronizarConta(uid, pf)'));
  assert.ok(html.includes("const APP_VERSION = '1.4.18';"));
});
