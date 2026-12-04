// Копирует веб-приложение в desktop/app перед запуском или сборкой.
'use strict';
const fs = require('fs');
const path = require('path');
const { WEB } = require('../scripts/release.js');
const { repo } = require('./version.js');

const root = path.join(__dirname, '..');
const app = path.join(__dirname, 'app');
fs.rmSync(app, { recursive: true, force: true });
for (const entry of WEB) fs.cpSync(path.join(root, entry), path.join(app, entry), { recursive: true });

const config = path.join(app, 'js', 'config.js');
fs.writeFileSync(config, fs.readFileSync(config, 'utf8').replace(/repo:\s*''/, () => 'repo: ' + JSON.stringify(repo)));
fs.writeFileSync(path.join(__dirname, 'app-info.json'), JSON.stringify({ repo }) + '\n');

fs.mkdirSync(path.join(__dirname, 'build'), { recursive: true });
fs.copyFileSync(path.join(root, 'icons', 'icon-512.png'), path.join(__dirname, 'build', 'icon.png'));
console.log('Приложение подготовлено, репозиторий обновлений: ' + repo);
