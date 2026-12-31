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

test('as traduções das áreas principais existem nos três idiomas', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const { context } = loadI18n();
  const keys = ['menuProfile', 'menuLibrary', 'menuChat', 'menuCalendar',
    'menuPads', 'menuStats', 'menuClear', 'events', 'songs',
    'friends', 'pending', 'emptyLibrary', 'emptyResults'];
  for (const lang of ['pt', 'en', 'es']) {
    context.obSelecionarIdioma(lang);
    for (const key of keys) {
      assert.equal(typeof context._i18n(key), 'string', lang + ':' + key);
      assert.ok(context._i18n(key).length > 0, lang + ':' + key + ' não pode ficar vazio');
    }
  }
  for (const id of ['menu-profile', 'menu-library', 'menu-chat', 'menu-calendar',
    'menu-pads', 'menu-stats', 'menu-clear', 'biblioteca-titulo',
    'biblioteca-close', 'atab-amigos-label', 'atab-pendentes-label', 'atab-buscar-label']) {
    assert.ok(html.includes('id="' + id + '"'), 'elemento de interface ausente: ' + id);
  }
});

test('os badges das abas de amigos permanecem separados dos rótulos traduzidos', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /id="atab-amigos"[^>]*>[\s\S]*?id="atab-amigos-label"[^>]*>[\s\S]*?id="atab-amigos-badge"/);
  assert.match(html, /id="atab-pendentes"[^>]*>[\s\S]*?id="atab-pendentes-label"[^>]*>[\s\S]*?id="atab-pendentes-badge"/);
});

test('as traduções de músicas e eventos estão disponíveis nos três idiomas', () => {
  const { context } = loadI18n();
  const keys = ['tabEvents', 'tabSongs', 'editSong', 'songName', 'artist',
    'tags', 'customTag', 'newEvent', 'editEventTitle', 'eventNameExample',
    'addToEvent', 'startShow', 'shareSetlist', 'exportPdf', 'noSongs',
    'noSongsHint', 'noEvents', 'noEventsHint', 'noResults', 'emptyEvent',
    'addSongsHint', 'alreadyAdded', 'saveSong', 'saveChanges', 'deleteSongTitle',
    'deleteEventTitle', 'eventCreated', 'eventUpdated', 'songSaved',
    'changesSaved', 'eventCountSong', 'noDate', 'createEvent', 'songDeleteMessage',
    'eventDeleteMessage', 'songDeleted', 'eventDeleted', 'favoriteAdded',
    'favoriteRemoved', 'songAddedEvent'];
  for (const lang of ['pt', 'en', 'es']) {
    context.obSelecionarIdioma(lang);
    for (const key of keys) {
      const value = context._i18n(key);
      assert.equal(typeof value, 'string', lang + ':' + key);
      assert.ok(value.length > 0, lang + ':' + key + ' não pode ficar vazio');
      assert.notEqual(value, key, lang + ':' + key + ' não pode cair no fallback');
    }
  }
});

test('os formulários de músicas e eventos possuem alvos de tradução', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const ids = ['btn-save-vitro', 'tab-eventos-label', 'tab-musicas-label',
    'modal-editar-musica-title', 'editar-musica-label-nome',
    'editar-musica-label-artista', 'editar-musica-label-bpm',
    'editar-musica-label-tags', 'editar-musica-cancel', 'editar-musica-save',
    'modal-evento-cancel', 'modal-evento-save', 'modal-addmusica-title',
    'ctx-abrir-label', 'ctx-editar-musica-label', 'ctx-editar-secoes-label', 'ctx-fav-label', 'ctx-show-label',
    'ctx-remover-label', 'ctx-duplicar-label', 'ctx-compartilhar-label',
    'ctx-deletar-label'];
  for (const id of ids) assert.ok(html.includes('id="' + id + '"'), 'alvo ausente: ' + id);
});

test('calendário e compartilhamento de setlists possuem traduções completas em PT, EN e ES', () => {
  const { context } = loadI18n();
  const keys = ['calTitle', 'calNew', 'calUpcoming', 'calNoUpcoming',
    'calEventName', 'calType', 'calDate', 'calTime', 'calPlace', 'calNotes',
    'calNotify', 'calOptional', 'calSaveEvent', 'calDelete', 'calCancel',
    'calMonthNames', 'calWeekdays', 'calToday', 'calTomorrow', 'calIn',
    'calTypeShow', 'calTypeCulto', 'calTypeRehearsal', 'calTypeClass',
    'calTypeLeisure', 'calTypeHealth', 'calTypePersonal', 'calTypeOther',
    'calReminderDay', 'calReminder1', 'calReminder7', 'calNamePlaceholder',
    'calPlacePlaceholder', 'calNotesPlaceholder', 'calTypeEdit', 'calTypeNew',
    'calEnterName', 'calChooseDate', 'calSaved', 'calDeleted', 'setlistTitle',
    'setlistCopy', 'setlistShare', 'setlistShareHint', 'setlistNoSongs',
    'setlistShareError', 'calStartsAt', 'calAt', 'calRememberEvent',
    'calInSevenDays', 'calTodayPrefix', 'calTomorrowPrefix'];
  for (const lang of ['pt', 'en', 'es']) {
    context.obSelecionarIdioma(lang);
    for (const key of keys) {
      const value = context._i18n(key);
      assert.ok(value && value !== key, lang + ':' + key + ' precisa de tradução');
    }
    assert.equal(context._i18n('calMonthNames').length, 12, lang + ': meses');
    assert.equal(context._i18n('calWeekdays').length, 7, lang + ': dias da semana');
  }
});

test('calendário e modal de compartilhamento possuem alvos de tradução', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const ids = ['cal-title', 'cal-new-label', 'cal-upcoming-label',
    'cal-week-0', 'cal-week-1', 'cal-week-2', 'cal-week-3', 'cal-week-4',
    'cal-week-5', 'cal-week-6', 'cal-label-name', 'cal-label-type',
    'cal-label-date', 'cal-label-time', 'cal-label-place', 'cal-label-notes',
    'cal-label-notify', 'cal-delete-label', 'cal-save-label',
    'setlist-pub-titulo', 'setlist-copy-label', 'setlist-share-label',
    'setlist-share-hint'];
  for (const id of ids) {
    assert.ok(html.includes('id="' + id + '"'), 'alvo ausente: ' + id);
  }
  assert.match(html, /_calMeses\(\)\[_calMes\]/);
  assert.match(html, /_calTipoLabel\(t\.id\)/);
  assert.match(html, /_calNotifLabel\(n\.id\)/);
  assert.match(html, /toLocaleDateString\(locale/);
  assert.match(html, /_i18n\('setlistNoSongs'\)/);
  assert.match(html, /_calTipoLabel\(ev\.tipo\)\.split\(' '\)\[0\]/);
  assert.match(html, /_i18n\('calStartsAt'\)/);
  assert.match(html, /_i18n\('calTodayPrefix'\)/);
});
