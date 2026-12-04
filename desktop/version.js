// Версия и «что нового» берутся из js/version.js, чтобы сайт и программа не расходились.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const self = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'version.js'), 'utf8'), { self });
const repo = process.env.GITHUB_REPOSITORY || 'Dev-Geniy/mono-pen';

module.exports = { version: self.MONO_VERSION, notes: Array.from(self.MONO_NOTES), repo };
