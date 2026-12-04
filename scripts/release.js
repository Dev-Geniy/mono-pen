/* Выпуск версии:  node scripts/release.js 2.1.0 "что нового" "ещё пункт"
 * Без аргументов только обновляет список файлов для офлайн-режима. */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const WEB = ['index.html', 'favicon.ico', 'manifest.webmanifest', 'css', 'js', 'vendor', 'icons', 'landing'];

function files(entry) {
  const full = path.join(root, entry);
  if (fs.statSync(full).isFile()) return [entry];
  return fs.readdirSync(full).sort().flatMap((name) => files(entry + '/' + name));
}

const assets = () => WEB.flatMap(files).filter((f) => !/LICENSE|\.md$|js\/assets\.js$/.test(f));
const assetsText = () => '// Создаётся скриптом scripts/release.js\nself.MONO_ASSETS = ' + JSON.stringify(assets(), null, 1) + ';\n';
const quote = (s) => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

function release(argv) {
  const [version, ...notes] = argv;
  const file = path.join(root, 'js/version.js');
  if (version) {
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Версия вида 2.1.0');
    if (!notes.length) throw new Error('Добавьте хотя бы одну строку «что нового»');
    let text = fs.readFileSync(file, 'utf8');
    text = text.replace(/MONO_VERSION\s*=\s*'[^']*'/, "MONO_VERSION = '" + version + "'")
      .replace(/MONO_NOTES\s*=\s*\[[\s\S]*?\];/, () => 'MONO_NOTES = [\n' + notes.map((n) => '  ' + quote(n) + ',\n').join('') + '];');
    fs.writeFileSync(file, text);
  }
  fs.writeFileSync(path.join(root, 'js/assets.js'), assetsText());
  console.log('Готово. Файлов для офлайна: ' + assets().length);
}

module.exports = { assets, assetsText, files, WEB };
if (require.main === module) release(process.argv.slice(2));
