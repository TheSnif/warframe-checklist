// CheckFrame desktop app: a small window around the online app, so it updates itself
// and works the same for everyone (no browser needed, Firefox users included).
// If the site can't be reached and nothing is cached yet, it falls back to the bundled copy.
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

const ONLINE = 'https://thesnif.github.io/warframe-checklist/';
const LOCAL = path.join(__dirname, 'app', 'index.html');

app.setAppUserModelId('io.github.thesnif.checkframe'); // needed for Windows notifications
if (!app.requestSingleInstanceLock()) app.quit();

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1200, height: 850, minWidth: 380, minHeight: 500,
    title: 'CheckFrame', backgroundColor: '#0b0e14',
    icon: path.join(__dirname, 'app', 'icons', 'icon-512.png'),
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  Menu.setApplicationMenu(null);

  // Links to other sites open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(ONLINE)) { e.preventDefault(); shell.openExternal(url); }
  });
  win.webContents.on('did-fail-load', (e, code, desc, url, isMainFrame) => {
    if (isMainFrame && url.startsWith(ONLINE)) win.loadFile(LOCAL);
  });
  // F5 / Ctrl+R reload, Ctrl+Shift+R reload ignoring cache
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const k = input.key.toLowerCase();
    if (k === 'f5' || (input.control && k === 'r')) {
      e.preventDefault();
      if (input.shift) win.webContents.reloadIgnoringCache(); else win.webContents.reload();
    }
  });

  win.loadURL(ONLINE);
}

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
