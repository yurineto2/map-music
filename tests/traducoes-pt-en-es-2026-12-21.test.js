// Auditoria de traduções PT/EN/ES (2026-12-21): o app inteiro — entrada,
// cadastro, menu, biblioteca, eventos, ADM, chat, sala, show, pads, afinador,
// dicionário, estatísticas, mensagens e erros — precisa traduzir sem deixar
// texto fixo em português, sem traduzir dados do usuário.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function extrairObjeto(marcador) {
  const inicio = html.indexOf(marcador);
  assert.ok(inicio >= 0, 'marcador não encontrado: ' + marcador);
  const abre = html.indexOf('{', inicio);
  let profundidade = 0;
  for (let i = abre; i < html.length; i++) {
    if (html[i] === '{') profundidade++;
    else if (html[i] === '}') {
      profundidade--;
      if (profundidade === 0) return html.slice(abre, i + 1);
    }
  }
  throw new Error('objeto não fechado: ' + marcador);
}

test('chaves do dicionário têm paridade PT/EN/ES', () => {
  const textos = vm.runInNewContext('(' + extrairObjeto('var _i18nTextos') + ')');
  const pt = Object.keys(textos.pt).sort();
  assert.deepEqual(Object.keys(textos.en).sort(), pt);
  assert.deepEqual(Object.keys(textos.es).sort(), pt);
  assert.ok(pt.length >= 199);
});

test('dicionário de frases cobre o app inteiro com EN e ES', () => {
  const frases = vm.runInNewContext('(' + extrairObjeto('var _i18nFrases') + ')');
  const chaves = Object.keys(frases);
  assert.ok(chaves.length >= 1700, 'frases: ' + chaves.length);
  for (const chave of chaves) {
    assert.ok(Array.isArray(frases[chave]) && frases[chave].length === 2, chave);
    assert.ok(frases[chave][0].trim() && frases[chave][1].trim(), chave);
  }
  // Amostras de cada área do app.
  for (const amostra of [
    'Administrador', 'Chat Global', 'Sala via Wi-Fi', 'Configurações do Show',
    'Dicionário de Acordes', 'Estatísticas', 'Buscar tom', 'Notificações',
    'Enviar chave no app', 'Chave enviada pelo administrador',
    'Acesso administrativo não autorizado.', 'Verificar disponibilidade'
  ]) {
    assert.ok(frases[amostra], 'sem tradução: ' + amostra);
  }
});

test('todo texto estático da interface tem tradução ou é nome próprio', () => {
  const frases = vm.runInNewContext('(' + extrairObjeto('var _i18nFrases') + ')');
  const semScript = html.replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '');
  const textos = new Set();
  for (const m of semScript.matchAll(/>([^<>]+)</g)) {
    const t = m[1].replace(/\s+/g, ' ').trim();
    if (t && /[A-Za-zÀ-ÿ]/.test(t)) textos.add(t);
  }
  for (const attr of ['placeholder', 'title', 'aria-label', 'alt']) {
    for (const m of semScript.matchAll(new RegExp(attr + '="([^"]+)"', 'g'))) {
      textos.add(m[1].trim());
    }
  }
  // Nomes próprios, marcas, siglas e símbolos que não se traduzem.
  const proprios = new Set([
    'Map Music', 'PRO', 'Elite Edition', 'PT', 'EN', 'ES', 'BPM', 'PIN', 'ID',
    'SALA', 'PAD', 'Show', 'Pads', 'Setlist', 'Facebook', 'Instagram',
    'MAP MUSIC PRO', 'MAP MUSIC PRO · ELITE EDITION', 'A+', 'A−', 'A–Z',
    'Versão 1.4.14', '0', '—', '×', '✕', '+', '−', '·', 'OK', '&times;',
    'L', 'R', 'M', '48px', '@nomeusuario', 'instagram.com/seu_perfil',
    'Idioma / Language / Idioma'
  ]);
  const faltando = [...textos].filter(t =>
    !frases[t] && !proprios.has(t) && !/^[\d\s\W]+$/.test(t) &&
    !/^[A-G](#|b)?(m|M|maj|min|dim|aug|sus|add)?[0-9/]*$/.test(t));
  assert.deepEqual(faltando, [], 'textos sem tradução: ' + faltando.slice(0, 30).join(' | '));
});

test('motor traduz padrões dinâmicos, plural e interpolação', () => {
  const inicio = html.indexOf('var _i18nFrases');
  const fim = html.indexOf('var _i18nExcluirSel');
  const codigo = html.slice(inicio, fim);
  for (const [lang, esperado] of [
    ['en', {
      '1 música': '1 song', '6 músicas': '6 songs', '2 eventos': '2 events',
      'Tom original: D · Tom: B': 'Original key: D · Key: B',
      'Versão 1.4.14': 'Version 1.4.14', '3 de 10': '3 of 10',
      'REENVIAR EM 30S': 'RESEND IN 30S', 'Tocar pad em Bb': 'Play pad in Bb',
      'Culto Livre · 6 músicas': 'Culto Livre · 6 songs',
      'Administrador': 'Administrator', 'FECHAR': 'CLOSE'
    }],
    ['es', {
      '1 música': '1 canción', '6 músicas': '6 canciones',
      'Tom: D': 'Tono: D', 'Versão 1.4.14': 'Versión 1.4.14',
      'Administrador': 'Administrador', 'Fechar': 'Cerrar'
    }],
    ['pt', { 'Administrador': 'Administrador', '6 músicas': '6 músicas' }]
  ]) {
    const ctx = { _i18nLang: lang };
    vm.createContext(ctx);
    vm.runInContext(codigo, ctx);
    for (const [entrada, saida] of Object.entries(esperado)) {
      assert.equal(ctx._i18nTraduzirTexto(entrada), saida, lang + ': ' + entrada);
    }
  }
});

test('seletor só na entrada, observador e proteção de dados do usuário', () => {
  for (const id of ['ob-lang-pt', 'ob-lang-en', 'ob-lang-es']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
  assert.ok(!html.includes('menu-lang-'), 'seletor não pode voltar ao menu');
  assert.ok(html.includes('MutationObserver'));
  assert.ok(html.includes('_i18nTraduzirArvore(document.body)'));
  // Dados do usuário fora da tradução.
  for (const sel of ['.chord-area', '.album-name', '.chat-global-msgs',
    '#cifra-titulo', '#cifra-artista', 'input', 'textarea']) {
    assert.ok(html.includes(sel), sel);
  }
  // Datas/horas seguem o idioma (só a definição do locale guarda pt-BR).
  const ocorrencias = [...html.matchAll(/'pt-BR'/g)].length;
  assert.equal(ocorrencias, 1);
  assert.ok(html.includes('function _i18nLocale()'));
  assert.ok(html.includes("const APP_VERSION = '1.4.14';"));
});
