'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('todos os scripts JavaScript inline do aplicativo passam pela análise sintática', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const scripts = Array.from(html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script\\s*>/gi));
  assert.ok(scripts.length > 0, 'nenhum script inline foi encontrado');

  let checked = 0;
  scripts.forEach((match, index) => {
    const attributes = match[1] || '';
    if (/type\\s*=\\s*[\"'](?:application\\/ld\\+json|importmap)[\"']/i.test(attributes)) return;
    const source = match[2] || '';
    assert.doesNotThrow(
      () => new vm.Script(source, { filename: `index.html:inline-script-${index + 1}` }),
      `erro de sintaxe no script inline ${index + 1}`
    );
    checked++;
  });
  assert.ok(checked > 0, 'nenhum script JavaScript foi validado');
});
