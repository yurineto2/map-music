'use strict';

const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scriptTag = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
let match;
let checked = 0;
const failures = [];

while ((match = scriptTag.exec(html)) !== null) {
  const attrs = match[1] || '';
  const source = match[2] || '';
  if (/\bsrc\s*=/.test(attrs)) continue;
  const typeMatch = attrs.match(/\btype\s*=\s*["']?([^"'\s>]+)/i);
  const type = typeMatch ? typeMatch[1].toLowerCase() : 'text/javascript';
  if (!['text/javascript', 'application/javascript', 'text/ecmascript', 'application/ecmascript'].includes(type)) continue;
  if (!source.trim()) continue;
  try {
    new vm.Script(source, { filename: 'index.html:inline-script-' + (checked + 1) });
    checked++;
  } catch (error) {
    failures.push({
      script: checked + 1,
      line: html.slice(0, match.index).split('\n').length,
      message: error.message
    });
  }
}

for (const file of ['scripts/set-admin-claim.js', 'scripts/migrate-firestore-security.js', 'scripts/activate-emulator-user.js', 'tests/firestore.rules.test.js', 'tests/firebase-emulator.integration.js']) {
  try {
    const source = fs.readFileSync(path.join(root, file), 'utf8').replace(/^#!.*(?:\\r?\\n|$)/, '');
    new vm.Script(source, { filename: file });
  } catch (error) {
    failures.push({ file, message: 'JavaScript inválido: ' + error.message });
  }
}

const rulesPath = path.join(root, 'firestore.rules');
const rules = fs.readFileSync(rulesPath, 'utf8');
if (/allow\s+(?:read\s*,\s*write|write|read)\s*:\s*if\s+true\s*;/i.test(rules)) {
  failures.push({ file: 'firestore.rules', message: 'Permissão ampla allow read/write if true detectada.' });
}
if (!rules.includes('function isAdmin()') || !rules.includes('function activeUser()')) {
  failures.push({ file: 'firestore.rules', message: 'Faltam verificações centrais de administrador ou conta ativa.' });
}

for (const file of ['firebase.json', 'firestore.indexes.json', 'package.json']) {
  try { JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')); }
  catch (error) { failures.push({ file, message: 'JSON inválido: ' + error.message }); }
}

if (failures.length) {
  console.error(JSON.stringify({ checkedInlineScripts: checked, failures }, null, 2));
  process.exit(1);
}
console.log('Sintaxe válida: ' + checked + ' scripts inline; arquivos de configuração JSON válidos.');
