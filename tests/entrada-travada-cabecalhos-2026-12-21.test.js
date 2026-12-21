// Regressão 2026-12-21: bloco de cabeçalhos caiu dentro da string do
// PDF e o </script> dele fechou o script principal no meio — splash
// parado em "Preparando...". O bloco tem que viver no fim do documento.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('bloco de cabeçalhos no fim, fora de qualquer string', () => {
  const bloco = html.indexOf('<!-- CABEÇALHOS PADRÃO');
  assert.ok(bloco > 0);
  // depois das funções que o bloco quebrou e colado no fim do body
  assert.ok(bloco > html.indexOf('function exportData()'));
  assert.ok(bloco > html.indexOf('function importData()'));
  // bloco cresceu (logo M, ×, gestos, ADM) e a camada do modo claro grafite vive depois dele
  assert.ok(html.length - bloco < 85000, 'bloco longe do fim do documento');
  // Exportar PDF foi removido em 2026-12-21: nenhuma string dele sobra
  assert.doesNotMatch(html, /exportarSetlistPDF|Exportar PDF/);
  // um único fechamento real de body/html depois do bloco
  const fim = html.slice(bloco);
  assert.strictEqual((fim.match(/<\/body>/g) || []).length, 1);
  assert.strictEqual((fim.match(/<\/html>/g) || []).length, 1);
});

test('todos os scripts inline compilam (sintaxe)', () => {
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map(m => m[1]).filter(s => s.trim());
  assert.ok(scripts.length >= 5);
  for (const [i, s] of scripts.entries())
    new vm.Script(s, { filename: 'inline-' + i + '.js' });
});

test('splash tem saída e login continua no documento', () => {
  assert.match(html, /_splashStep\('Preparando\.\.\.', 55\)/);
  assert.match(html, /_concluirAbertura/);
  assert.ok(html.includes('id="onboarding-overlay"'));
});
