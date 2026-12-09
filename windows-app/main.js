/* নেক্সোরা এসএমই — উইন্ডোজ ডেস্কটপ অ্যাপ
   Electron-এর ভেতরে নেক্সোরা সার্ভার চালু হয়, তারপর উইন্ডোতে দেখায়।
   ডেটা উইন্ডোজের ইউজার-ফোল্ডারে (AppData) সেভ হয় — ইন্টারনেট লাগে না। */
const { app, BrowserWindow, shell, dialog } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const http = require('http');

const PORT = process.env.NEXORA_PORT || 3017;
const URL_LOCAL = 'http://127.0.0.1:' + PORT;

const serverDir = app.isPackaged
  ? path.join(process.resourcesPath, 'server')
  : path.join(__dirname, 'server');
const dataDir = path.join(app.getPath('userData'), 'data');

let serverProc = null;
let quitting = false;

function startServer() {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
  } catch (e) { /* ঠিক আছে */ }
  serverProc = spawn(process.execPath, ['server.js'], {
    cwd: serverDir,
    env: Object.assign({}, process.env, {
      ELECTRON_RUN_AS_NODE: '1',
      PORT: String(PORT),
      NEXORA_DATA_DIR: dataDir
    }),
    stdio: 'ignore',
    windowsHide: true
  });
  serverProc.on('exit', () => { serverProc = null; });
}

function waitServer(cb, tries) {
  const left = (tries == null ? 60 : tries) - 1;
  const req = http.get(URL_LOCAL + '/api/me', (res) => {
    res.resume();
    cb();
  });
  req.on('error', () => {
    if (left <= 0) {
      dialog.showErrorBox(
        'Nexora SME',
        'সার্ভার চালু করা গেল না। অ্যাপটি বন্ধ করে আবার চালু করুন।\n\nCould not start the local server. Please restart the app.'
      );
      app.quit();
      return;
    }
    setTimeout(() => waitServer(cb, left), 300);
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 980,
    minHeight: 640,
    title: 'Nexora SME — নেক্সোরা এসএমই',
    autoHideMenuBar: true,
    backgroundColor: '#0b2a5b',
    webPreferences: { contextIsolation: true, nodeIntegration: false }
  });
  win.loadURL(URL_LOCAL);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.indexOf(URL_LOCAL) === 0) return { action: 'allow' };
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  startServer();
  waitServer(createWindow);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  quitting = true;
  if (serverProc) { try { serverProc.kill(); } catch (e) { /* ঠিক আছে */ } }
  app.quit();
});

app.on('before-quit', () => {
  if (serverProc && !quitting) { try { serverProc.kill(); } catch (e) { /* ঠিক আছে */ } }
});
