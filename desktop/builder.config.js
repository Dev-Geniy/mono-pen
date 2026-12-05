'use strict';
const { version, notes, repo } = require('./version.js');
const [owner, name] = repo.split('/');

module.exports = {
  appId: 'io.github.devgeniy.mono',
  productName: 'MonoPen',
  copyright: '© 2026 Chernov Agency · chernov.men',
  extraMetadata: { version },
  directories: { output: 'dist' },
  files: ['main.js', 'preload.js', 'app-info.json', 'app/**/*'],
  publish: [{ provider: 'github', owner, repo: name, releaseType: 'release' }],
  releaseInfo: { releaseNotes: notes.join('\n') },
  win: { target: 'nsis' },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    artifactName: 'MonoPen-setup-${version}.${ext}',
    shortcutName: 'MonoPen',
  },
  linux: { target: 'AppImage', category: 'Development', artifactName: 'MonoPen-${version}.${ext}' },
};
