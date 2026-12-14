'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function carregarHelpers({ clipboard, execCopy } = {}) {
  const inicio = html.indexOf('function _formatarProfileId(profileId)');
  const fim = html.indexOf('\nfunction _getPerfilLocal()', inicio);
  assert.ok(inicio >= 0 && fim > inicio, 'helpers de copiar ID encontrados');
  const codigo = html.slice(inicio, fim);
  const toasts = [];
  const prompts = [];
  const showToast = (msg) => toasts.push(msg);
  const navigator = clipboard ? { clipboard: { writeText: clipboard } } : {};
  const document = {
    body: { appendChild() {} },
    createElement() {
      return {
        value: '', style: {}, parentNode: { removeChild() {} },
        setAttribute() {}, focus() {}, select() {}, setSelectionRange() {},
      };
    },
    execCommand: () => !!execCopy,
  };
  const window = { prompt: (titulo, valor) => prompts.push([titulo, valor]) };
  const _getProfileId = () => '12345678';
  const fabrica = new Function(
    'navigator', 'document', 'window', 'showToast', '_getProfileId',
    codigo + '\nreturn { _formatarProfileId, _botaoCopiarIdHtml, copiarIdUsuario, copiarProfileId };'
  );
  return { helpers: fabrica(navigator, document, window, showToast, _getProfileId), toasts, prompts };
}

test('botão de dois papelzinhos no perfil próprio, público e cards de amigos/busca/pendentes', () => {
  assert.match(html, /class="mm-copiar-id-btn" onclick="copiarProfileId\(event\)"/);
  assert.match(html, /id="pp-copiar-id" class="mm-copiar-id-btn"/);
  assert.match(html, /_ppCopiar\.dataset\.profileId = pid/);
  // definição + busca, sugestões, pendentes, sugestões sem amigos e amigos
  assert.ok((html.match(/_botaoCopiarIdHtml\(/g) || []).length >= 6);
  assert.match(html, /\.mm-copiar-id-btn \{[^}]*width: 36px; height: 36px;/s);
  assert.match(html, /aria-label="Copiar ID '/);
});

test('tocar copia o ID exato, confirma e não abre o perfil do card', async () => {
  let copiado = null;
  let parou = false;
  const { helpers, toasts } = carregarHelpers({
    clipboard: async (texto) => { copiado = texto; },
  });
  const ok = await helpers.copiarIdUsuario('1234 5678', {
    preventDefault() {},
    stopPropagation() { parou = true; },
  });
  assert.equal(ok, true);
  assert.equal(copiado, '12345678');
  assert.equal(parou, true);
  assert.deepEqual(toasts, ['ID copiado: 1234 5678']);
  assert.match(helpers._botaoCopiarIdHtml('12345678'), /data-profile-id="12345678"/);
  assert.equal(helpers._botaoCopiarIdHtml(''), '');
});

test('sem Clipboard API usa a reserva e, se ela falhar, mostra o ID para copiar na mão', async () => {
  const reserva = carregarHelpers({ execCopy: true });
  assert.equal(await reserva.helpers.copiarIdUsuario('87654321'), true);
  assert.deepEqual(reserva.toasts, ['ID copiado: 8765 4321']);

  const manual = carregarHelpers({ execCopy: false });
  assert.equal(await manual.helpers.copiarIdUsuario('87654321'), false);
  assert.deepEqual(manual.prompts, [['Copie o ID:', '87654321']]);

  const semId = carregarHelpers({ execCopy: true });
  assert.equal(await semId.helpers.copiarIdUsuario(''), false);
  assert.deepEqual(semId.toasts, ['ID indisponível']);
});
