'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('toque simples não edita; arrastar p/ direita revela Editar e Duplicar', () => {
  assert.match(html, /toque simples não edita; arrastar p\/ direita/);
  assert.match(html, /if \(seg\.preveniu && seg\.secaoEditando && !seg\.emShow && !isViewer/);
  assert.match(html, /closest\('#notes-grid \.part-title-input'\)[\s\S]*?part\.classList\.contains\('editando-secao'\)\) return;\s+e\.preventDefault\(\);/);
  assert.match(html, /Math\.min\(limiteTotal \+ 48, base \+ util\)/);
  assert.match(html, /posicaoFinal >= 56[\s\S]*?_partDefinirAcoesEsquerda\(g\.part, true\)/);
  assert.match(html, /class="part-acao-btn part-acao-editar"[^>]*onclick="_partEditarAcao\(this\)"[\s\S]*?Editar<\/button>/);
  assert.match(html, /class="part-acao-btn part-acao-duplicar"[^>]*onclick="_partDuplicar\(this\)"[\s\S]*?Duplicar<\/button>/);
  assert.doesNotMatch(html, /part-duplicar-btn|part-editar-fundo/);
});

test('gestos vizinhos preservados: esquerda exclui, segurar nota/reordenar, pinça/rolagem', () => {
  assert.match(html, /posicaoFinal <= -_partSwipeExcluirLimite\(g\.part\)/);
  assert.match(html, /_partExcluir\(btnExcluir, true\)/);
  assert.match(html, /seg\.timer = setTimeout\(function\(\) \{ _cifraSegurandoAbrir\(seg\); \}, 450\);/);
  assert.match(html, /_partArrastarIniciar\(g\);[\s\S]*?\}, 450\);/);
  assert.match(html, /Segundo dedo \(pinça\): cancela gesto em curso sem excluir\/mover/);
  assert.match(html, /Math\.abs\(dy\) > 12 && Math\.abs\(dy\) >= Math\.abs\(dx\)[\s\S]*?_partGestoLimpar\(\); \/\/ rolagem vertical/);
  assert.match(html, /if \(!grid \|\| isViewer \|\| _partGesto \|\| _emModoShow\(\)\) return;/);
  assert.match(html, /body\.viewer-mode \.part-acoes-esquerda, body\.performance-mode \.part-acoes-esquerda/);
});

test('duplicar copia título/notas logo após a original, como rascunho', () => {
  const inicio = html.indexOf('function _partEntrarEdicao(part)');
  const fim = html.indexOf("document.addEventListener('focusin'", inicio);
  const codigo = html.slice(inicio, fim);
  const classes = () => {
    const set = new Set();
    return { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c) };
  };
  const mkPart = (title, content) => {
    const ta = { value: content, focus() { this.focado = true; }, setSelectionRange(a, b) { this.sel = [a, b]; } };
    const part = {
      classList: classes(), nextSibling: null, ta,
      querySelector(sel) {
        if (sel === '.part-title-input') return { value: title };
        if (sel === '.chord-area') return ta;
        return null;
      },
      scrollIntoView() { this.rolou = true; }
    };
    part.title = title;
    return part;
  };
  const original = mkPart('REFRÃO', 'C G Am F');
  const outra = mkPart('PONTE', 'F G');
  original.nextSibling = outra;
  const partes = [original, outra];
  const grid = {
    querySelectorAll: () => partes,
    insertBefore(nova, ref) {
      partes.splice(partes.indexOf(nova), 1);
      partes.splice(ref ? partes.indexOf(ref) : partes.length, 0, nova);
      nova.nextSibling = ref;
    }
  };
  let rascunhos = 0;
  const ctx = {
    isViewer: false,
    _emModoShow: () => false,
    _partDefinirAcoes() {}, _partDefinirAcoesEsquerda() {}, _partAgendarRolagemEdicao() {},
    _partesRascunho() { rascunhos++; },
    showToast() {},
    requestAnimationFrame: fn => fn(),
    window: { matchMedia: () => ({ matches: true }) },
    document: {
      querySelectorAll: () => partes.filter(p => p.classList.contains('editando-secao')),
      getElementById: () => grid
    },
    addPart(title, content) { partes.push(mkPart(title, content)); },
    _cifraToqueCurto: null
  };
  vm.createContext(ctx);
  vm.runInContext(codigo, ctx);
  assert.equal(ctx._partEntrarEdicao(original), true);
  assert.equal(original.classList.contains('editando-secao'), true);
  assert.equal(original.ta.focado, true);
  ctx._partDuplicar({ closest: () => original });
  assert.deepEqual(partes.map(p => p.title), ['REFRÃO', 'REFRÃO', 'PONTE']);
  assert.equal(partes[1].ta.value, 'C G Am F');
  assert.equal(partes[1].classList.contains('editando-secao'), true);
  assert.equal(original.classList.contains('editando-secao'), false);
  assert.equal(rascunhos, 1); // só marca rascunho; Salvar persiste
});
