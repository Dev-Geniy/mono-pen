/* Программа для ПК: то же веб-приложение из папки app, плюс обновления из релизов GitHub. */
'use strict';
const { app, BrowserWindow, protocol, shell, ipcMain, Menu, session } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const path = require('path');

const HOME = 'app://mono/';
const ROOT = path.join(__dirname, 'app');
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ttf': 'font/ttf',
};
const info = (() => { try { return require('./app-info.json'); } catch (e) { return {}; } })();
// Сами себя обновляют установщик Windows и AppImage; в остальных случаях открываем страницу загрузки.
const manual = process.platform === 'darwin' || (process.platform === 'linux' && !process.env.APPIMAGE);
let win = null;

// Папка данных осталась прежней после переименования в MonoPen: проекты не теряются.
app.setPath('userData', path.join(app.getPath('appData'), 'mono'));

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

async function serve(request) {
  const url = new URL(request.url);
  const name = decodeURIComponent(url.pathname);
  const file = path.join(ROOT, name === '/' ? 'index.html' : name);
  if (url.host !== 'mono' || !file.startsWith(ROOT + path.sep)) return new Response('', { status: 404 });
  try {
    const body = await fs.promises.readFile(file);
    return new Response(body, { headers: { 'Content-Type': (TYPES[path.extname(file)] || 'text/plain') + '; charset=utf-8' } });
  } catch (e) { return new Response('', { status: 404 }); }
}

// Страницы из предпросмотра не должны открывать браузер пачками.
let lastOpen = 0;
function openOutside(url) {
  if (!/^(https?|mailto):/i.test(url) || Date.now() - lastOpen < 1500) return;
  lastOpen = Date.now();
  shell.openExternal(url);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 380, minHeight: 480, backgroundColor: '#ffffff', title: 'MonoPen', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.webContents.setWindowOpenHandler(({ url, frameName }) => {
    // Отдельное окно предпросмотра: пустая страница, которую заполняет сам редактор.
    if (url === 'about:blank' && frameName === 'monopen-preview') {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 1100, height: 780, title: 'MonoPen — предпросмотр', autoHideMenuBar: true,
        webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false } } };
    }
    openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(HOME)) { event.preventDefault(); openOutside(url); }
  });
  win.on('closed', () => { win = null; });
  win.loadURL(HOME);
}

/* ---------- обновления ---------- */
const send = (data) => { if (win) win.webContents.send('update', data); };
const trusted = (event) => win && event.senderFrame === win.webContents.mainFrame && event.senderFrame.url.startsWith(HOME);
const lines = (notes) => String(notes || '').replace(/<\/(li|p)>/g, '\n').replace(/<[^>]*>/g, '').split('\n').map((s) => s.trim()).filter(Boolean);
const short = (error) => String((error && error.message) || error).split('\n')[0].slice(0, 200);

function setupUpdates() {
  autoUpdater.autoDownload = false;
  autoUpdater.on('update-available', (u) => send({ type: 'available', version: u.version, notes: lines(u.releaseNotes), manual }));
  autoUpdater.on('download-progress', (p) => send({ type: 'progress', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', () => { send({ type: 'ready' }); setTimeout(() => autoUpdater.quitAndInstall(), 800); });
  autoUpdater.on('error', (e) => send({ type: 'error', message: short(e) }));

  ipcMain.on('update:check', (event) => {
    if (trusted(event) && app.isPackaged) autoUpdater.checkForUpdates().catch(() => {}); // без интернета просто молчим
  });
  ipcMain.on('update:install', (event) => {
    if (!trusted(event)) return;
    if (manual) { if (info.repo) shell.openExternal('https://github.com/' + info.repo + '/releases/latest'); }
    else autoUpdater.downloadUpdate().catch((e) => send({ type: 'error', message: short(e) }));
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    protocol.handle('app', serve);
    // Коду из предпросмотра не нужны камера, геолокация и прочее: разрешено только копирование.
    const allowed = (permission) => permission === 'clipboard-sanitized-write';
    session.defaultSession.setPermissionRequestHandler((contents, permission, done) => done(allowed(permission)));
    session.defaultSession.setPermissionCheckHandler((contents, permission) => allowed(permission));
    // На macOS без меню не работают Cmd+C и Cmd+V.
    Menu.setApplicationMenu(process.platform === 'darwin'
      ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
    setupUpdates();
    createWindow();
    app.on('activate', () => { if (!win) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
