'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function loadI18n() {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const match = html.match(/<script>\s*(\/\/ ─── INTERNACIONALIZAÇÃO:[\s\S]*?)<\/script>/);
  assert.ok(match, 'módulo de internacionalização não encontrado');
  const values = new Map();
  const context = {
    localStorage: {
      getItem: key => values.has(key) ? values.get(key) : null,
      setItem: (key, value) => values.set(key, String(value))
    },
    document: {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => []
    }
  };
  vm.createContext(context);
  vm.runInContext(match[1], context);
  return { context, values };
}

test('idioma padrão é português e o seletor suporta PT, EN e ES', () => {
  const { context } = loadI18n();
  assert.equal(context._i18nLang, 'pt');
  assert.equal(context._i18n('login'), 'Entrar');
  context.obSelecionarIdioma('en');
  assert.equal(context._i18nLang, 'en');
  assert.equal(context._i18n('login'), 'Sign in');
  context.obSelecionarIdioma('es');
  assert.equal(context._i18nLang, 'es');
  assert.equal(context._i18n('login'), 'Entrar');
  assert.equal(context._i18n('signupTab'), 'Crear cuenta');
});

test('preferência de idioma persiste e valores inválidos são ignorados', () => {
  const { context, values } = loadI18n();
  context.obSelecionarIdioma('en');
  assert.equal(values.get('map_language_v1'), 'en');
  context.obSelecionarIdioma('fr');
  assert.equal(context._i18nLang, 'en');
  assert.equal(values.get('map_language_v1'), 'en');
});

test('o módulo mantém fallback em português para chaves ausentes', () => {
  const { context } = loadI18n();
  context.obSelecionarIdioma('es');
  assert.equal(context._i18n('key_that_does_not_exist'), 'key_that_does_not_exist');
});
