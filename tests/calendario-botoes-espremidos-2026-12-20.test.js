// Calendário/botões espremidos — 2026-12-20: a foto do Novo Evento
// mostrou a data numa pílula baixa com o texto cortado, e o painel
// administrador tinha botão igual. Causa: sobras de CSS do Importar
// Cifra removido (corpos de regra sem seletor) formavam um prelúdio
// inválido que engolia a regra .mm-picker-btn inteira — o botão caía
// no estilo padrão do navegador. Sem CSS órfão, o seletor próprio
// volta a valer em celular, tablet e PC.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('nenhum CSS órfão engolindo a regra seguinte', () => {
  const estilos = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)];
  assert.ok(estilos.length > 0, 'há blocos de estilo');
  for (const [, bruto] of estilos) {
    const css = bruto.replace(/\/\*[\s\S]*?\*\//g, '');
    let profundidade = 0;
    let preludio = '';
    for (const ch of css) {
      if (profundidade === 0) {
        if (ch === '{') {
          assert.ok(!preludio.includes(';'),
            'prelúdio inválido (corpo sem seletor): ' + preludio.trim().slice(0, 80));
          preludio = '';
          profundidade = 1;
        } else if (ch === '}') {
          assert.fail('fecha-chaves órfão: ' + preludio.trim().slice(0, 80));
        } else {
          preludio += ch;
        }
      } else if (ch === '{') profundidade++;
      else if (ch === '}') profundidade--;
    }
  }
  assert.ok(!html.includes('MODAL IMPORTAR CIFRA'), 'sobra do importador removida');
});

test('botão seletor com altura de campo vizinho, sem espremer', () => {
  const ini = html.indexOf('.mm-picker-btn {');
  assert.ok(ini > 0, 'regra do botão seletor existe');
  const regra = html.slice(ini, html.indexOf('}', ini));
  assert.ok(/min-height:\s*48px/.test(regra), 'altura mínima de campo');
  assert.ok(/padding:\s*12px 14px/.test(regra), 'respiro igual ao campo do nome');
  assert.ok(/flex:\s*0 0 auto/.test(regra), 'não encolhe dentro de flex');
  assert.ok(/align-items:\s*center/.test(regra), 'texto centrado na vertical');
  assert.ok(/line-height|font:\s*700 14px\/1\.25/.test(regra), 'texto sem corte');
  assert.ok(/appearance:\s*none/.test(regra), 'sem cara de controle nativo');
});

test('todos os seletores usam o botão próprio, nenhum nativo visível', () => {
  for (const id of ['evento-data-input-btn', 'cal-inp-data-btn', 'cal-inp-hora-btn',
    'adm-filtro-btn', 'adm-ordenar-btn', 'adm-msg-publico-btn']) {
    const trecho = html.slice(html.indexOf('id="' + id + '"') - 80, html.indexOf('id="' + id + '"'));
    assert.ok(trecho.includes('mm-picker-btn'), id + ' usa mm-picker-btn');
  }
  assert.ok(!/<select[\s>]/.test(html), 'nenhum select nativo');
  assert.ok(!/type="(date|time|datetime-local)"/.test(html), 'nenhum date/time nativo');
});
