// Modo claro (2026-12-21): claro meio escuro e suave, sem branco
// doendo a vista, elegante e com contraste acessível em todas as
// telas/painéis — entrada, principal, Biblioteca/Eventos, Show, chat,
// ADM, sala, Buscar tom, Estatísticas, afinador, pads, dicionário,
// calendário, perfil e notificações (celular/tablet/PC, PT/EN/ES).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const bloco = html.slice(html.indexOf('mm-modo-claro-suave'));

function luminancia(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(x => x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contraste(a, b) {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

test('paleta suave sem branco puro e contraste acessível', () => {
  for (const token of ['--bg-primary:#E9E7E1', '--bg-secondary:#DEDBD3',
      '--mm-surface:#F1EFE9', '--text-primary:#202127',
      '--text-secondary:#4B4D57', '--mm-muted:#5A5D66',
      '--accent-primary:#076B4B']) {
    assert.ok(bloco.includes(token), token);
  }
  assert.ok(!/background\s*:\s*(#fff\b|#ffffff\b|white\b)/i.test(bloco),
    'nenhuma superfície branca pura no claro novo');
  assert.ok(!bloco.includes('#FAF9F7') && !bloco.includes('#EEECEA'));
  // Texto normal >= 4.5:1 sobre fundo e superfície elevada.
  for (const fg of ['#202127', '#4B4D57', '#5A5D66', '#076B4B']) {
    for (const bg of ['#E9E7E1', '#F1EFE9']) {
      assert.ok(contraste(fg, bg) >= 4.5, fg + ' sobre ' + bg +
        ' = ' + contraste(fg, bg).toFixed(2));
    }
  }
  assert.ok(html.includes("isLight ? '#E9E7E1'"), 'barra do sistema acompanha');
});

test('todas as áreas cobertas no claro suave', () => {
  const areas = {
    entrada: ['#onboarding-overlay', '.ob-form', '.ob-input', '#pin-lock-screen',
      '#mm-ativacao-overlay'],
    principal: ['.app-header', '.song-part', '.toolbar-central', '.dropdown-menu'],
    biblioteca: ['.biblioteca-header', '.bib-card', '.evento-card', '.ctx-menu'],
    show: ['.mode-show-container', '.teleprompter-panel', '#perf-repertorio-painel'],
    chat: ['#modal-chat-global', '.chat-msg-bubble', '#chat-global-input'],
    amigosSala: ['#modal-amigos', '#modal-sala', '#sala-painel', '.rede-card'],
    adm: ['#admin-painel', '.adm-toolbar', '.adm-stat', '.adm-user-card'],
    buscarTom: ['#buscar-tom-overlay', '.bt-box', '.bt-candidato'],
    estatisticas: ['#modal-stats>div'],
    afinador: ['#tuner-panel', '.tuner-display', '.tuner-string'],
    pads: ['#pads-overlay', '.pads-local-card', '.pads-local-pad'],
    dicionario: ['#chord-dictionary-overlay', '.chdict-card', '#harmonic-popup',
      '#mapa-nota-popup'],
    calendario: ['#cal-overlay', '.cal-grade-cartao', '#cal-form-overlay>div'],
    perfil: ['.perfil-sheet', '.perfil-rodape', '#modal-perfil-publico>div'],
    notificacoes: ['.notif-panel', '.notif-item'],
    modais: ['.modal-box', '.mm-picker-box', '#modal-historico-shows>div']
  };
  for (const [area, seletores] of Object.entries(areas)) {
    for (const sel of seletores) {
      assert.ok(bloco.includes('body.theme-light ' + sel) ||
        bloco.includes(',' + sel) || bloco.includes(sel + ',') ||
        bloco.includes(sel + '{'),
        area + ': sem regra clara para ' + sel);
    }
  }
  // Cabeçalho padrão claro sem branco e × só vermelho.
  assert.match(bloco, /\.mm-std-header\{background:rgba\(241,239,233,\.97\)!important/);
  assert.match(bloco, /\.mm-std-close\{color:#C81E2B!important\}/);
});

test('claro não quebra escuro nem conteúdo do usuário', () => {
  // Toda regra nova é escopada em body.theme-light.
  const regras = bloco.match(/^[^{}]+\{/gm) || [];
  for (const r of regras) {
    const sel = r.trim();
    if (sel.startsWith('/*') || sel.startsWith('*')) continue;
    assert.ok(sel.includes('body.theme-light'), 'regra sem escopo claro: ' + sel);
  }
  // Capas de álbum/foto/banner não são repintadas pela camada nova.
  for (const proibido of ['.album-cover', '.rep-capa{', '#perfil-hero-banner{',
      '.perfil-avatar{']) {
    assert.ok(!bloco.includes(proibido), proibido);
  }
});

test('auditoria fina: Show/stats/ADM/picker/chat/sala sem meio-claro', () => {
  for (const sel of ['body.theme-light.performance-mode', '.stats-valor',
      '.stats-secao', '.mm-picker-opcao', '.adm-stat-pendentes',
      '.chat-global-send', '#sala-painel .sp-estado', '.prox-nome',
      '.chdict-quality-option.active', '.pads-local-bank.active']) {
    assert.ok(bloco.includes(sel), sel);
  }
  // Estatísticas ganham classes próprias (inline branco/neon não manda).
  for (const cls of ['stats-card', 'stats-valor', 'stats-rotulo', 'stats-btn']) {
    assert.ok(html.includes("className = '" + cls + "'"), cls);
  }
});
