const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, session } = require('electron');
const { execSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const DIST_DIR = path.resolve(__dirname, '..', 'dist');
const ICON_PATH = path.resolve(__dirname, 'icon.png');
const PRELOAD_PATH = path.resolve(__dirname, 'preload.cjs');

const LOCK_SECRET = 'MOSTAFA-MAGIC-ERP-HARDWARE-SALT-9F3A7C21';
const TRANSFER_LOCK_PIN = '2845';

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow = null;
let whatsappWindow = null;

function getOsMachineGuid() {
  try {
    if (process.platform === 'win32') {
      const out = execSync(
        'reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid',
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
      );
      const match = out.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
      if (match && match[1]) return match[1].trim();
    } else if (process.platform === 'linux') {
      if (fs.existsSync('/etc/machine-id')) {
        return fs.readFileSync('/etc/machine-id', 'utf8').trim();
      }
    }
  } catch {
    // Fallback below
  }
  return '';
}

function computeHardwareFingerprint() {
  const guid = getOsMachineGuid();
  const cpus = os.cpus();
  const cpuSig = cpus && cpus[0] ? `${cpus[0].model}:${cpus.length}` : 'cpu';
  const netIfs = os.networkInterfaces();
  const macs = [];
  for (const name of Object.keys(netIfs)) {
    for (const iface of netIfs[name] || []) {
      if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
        macs.push(iface.mac);
      }
    }
  }
  macs.sort();
  const raw = `${guid}|${os.hostname()}|${os.platform()}|${os.arch()}|${cpuSig}|${macs[0] || ''}`;
  const hash = crypto
    .createHmac('sha256', LOCK_SECRET)
    .update(raw)
    .digest('hex')
    .toUpperCase();
  return `MM-${hash.slice(0, 4)}-${hash.slice(4, 8)}-${hash.slice(8, 12)}`;
}

function signRecord(machineId) {
  return crypto
    .createHmac('sha256', LOCK_SECRET)
    .update(`TRANSFER_LOCK::${machineId}`)
    .digest('hex');
}

function getLockFilePaths() {
  return {
    userLockPath: path.join(app.getPath('userData'), 'transfer.lock'),
    execDirLockPath: path.join(path.dirname(process.execPath), '.txp.lock'),
  };
}

/**
 * By default (before user enables "منع نقل" in Settings), NO lock exists and the app opens freely.
 * Once the user enables "منع نقل" with PIN 2845, .txp.lock & transfer.lock are written with THIS machine's ID.
 * If the installed folder is copied to another PC, .txp.lock sees machineId !== currentMachineId and locks the app.
 */
function verifyDeviceLock() {
  const currentMachineId = computeHardwareFingerprint();
  const expectedSig = signRecord(currentMachineId);
  const { userLockPath, execDirLockPath } = getLockFilePaths();

  const checkFile = (filePath) => {
    if (!fs.existsSync(filePath)) return null;
    try {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      const valid = data.machineId === currentMachineId && data.sig === expectedSig;
      return { exists: true, valid };
    } catch {
      return { exists: true, valid: false };
    }
  };

  const execRes = app.isPackaged ? checkFile(execDirLockPath) : null;
  const userRes = checkFile(userLockPath);

  if (!execRes && !userRes) {
    // Transfer lock has NOT been enabled yet -> open freely on installation!
    return {
      locked: false,
      transferLocked: false,
      licensed: true,
      machineId: currentMachineId,
    };
  }

  const isForeign =
    (execRes && !execRes.valid) || (userRes && !userRes.valid);

  return {
    locked: Boolean(isForeign),
    transferLocked: true,
    licensed: !isForeign,
    machineId: currentMachineId,
  };
}

function blockDevToolsAndSourceInspection(win) {
  win.webContents.on('before-input-event', (event, input) => {
    const key = (input.key || '').toLowerCase();
    const isInspectShortcut =
      input.key === 'F12' ||
      ((input.control || input.meta) && input.shift && (key === 'i' || key === 'j' || key === 'c')) ||
      ((input.control || input.meta) && key === 'u');
    if (isInspectShortcut) {
      event.preventDefault();
    }
  });
  win.webContents.on('devtools-opened', () => {
    win.webContents.closeDevTools();
  });
  win.webContents.on('context-menu', (e) => {
    e.preventDefault();
  });
}

function openWhatsAppWindow(targetUrl = 'https://web.whatsapp.com') {
  const safeUrl =
    typeof targetUrl === 'string' &&
    (targetUrl.startsWith('https://web.whatsapp.com') ||
      targetUrl.startsWith('https://wa.me/') ||
      targetUrl.startsWith('https://api.whatsapp.com/'))
      ? targetUrl
      : 'https://web.whatsapp.com';

  if (whatsappWindow && !whatsappWindow.isDestroyed()) {
    whatsappWindow.loadURL(safeUrl);
    whatsappWindow.focus();
    return;
  }

  whatsappWindow = new BrowserWindow({
    width: 1120,
    height: 760,
    title: 'WhatsApp — تواصل عملاء مصطفى ماجك',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      devTools: false,
    },
  });

  whatsappWindow.webContents.setUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  );
  whatsappWindow.loadURL(safeUrl);
  whatsappWindow.on('closed', () => {
    whatsappWindow = null;
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'مصطفى ماجك — نظام إدارة محل الألعاب السحرية والخدع والمقالب',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    backgroundColor: '#0b1120',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: PRELOAD_PATH,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: false,
      spellcheck: false,
    },
  });

  Menu.setApplicationMenu(null);
  blockDevToolsAndSourceInspection(mainWindow);

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (
      url.startsWith('https://wa.me/') ||
      url.startsWith('https://api.whatsapp.com/') ||
      url.startsWith('https://web.whatsapp.com')
    ) {
      openWhatsAppWindow(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('app://factory/')) {
      event.preventDefault();
      if (
        url.startsWith('https://wa.me/') ||
        url.startsWith('https://api.whatsapp.com/') ||
        url.startsWith('https://web.whatsapp.com')
      ) {
        openWhatsAppWindow(url);
      }
    }
  });

  mainWindow.loadURL('app://factory/index.html');
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const reqUrl = new URL(request.url);
    let relPath = decodeURIComponent(reqUrl.pathname || '/').replace(/^\/+/, '');
    if (!relPath) relPath = 'index.html';

    let filePath = path.resolve(DIST_DIR, relPath);
    if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(DIST_DIR, 'index.html');
    }

    return net.fetch(pathToFileURL(filePath).toString());
  });

  ipcMain.handle('txp:get-license-status', () => {
    return verifyDeviceLock();
  });

  ipcMain.handle('txp:enable-transfer-lock', (_event, pin) => {
    if (String(pin || '').trim() !== TRANSFER_LOCK_PIN) {
      return { ok: false, message: 'الرمز السري غير صحيح' };
    }
    const status = verifyDeviceLock();
    if (status.locked) {
      return { ok: false, message: 'النسخة مقفولة بالفعل على جهاز آخر' };
    }
    const currentMachineId = status.machineId;
    const payload = JSON.stringify({
      machineId: currentMachineId,
      sig: signRecord(currentMachineId),
      lockedAt: new Date().toISOString(),
    });
    const { userLockPath, execDirLockPath } = getLockFilePaths();
    try {
      fs.writeFileSync(userLockPath, payload, 'utf8');
      if (app.isPackaged) {
        fs.writeFileSync(execDirLockPath, payload, 'utf8');
      }
      return {
        ok: true,
        machineId: currentMachineId,
        message: 'تم تفعيل منع النقل وربط البرنامج بهذا الجهاز فقط بنجاح',
      };
    } catch {
      return { ok: false, message: 'تعذر كتابة ملف القفل في مجلد التثبيت' };
    }
  });

  ipcMain.handle('txp:disable-transfer-lock', (_event, pin) => {
    if (String(pin || '').trim() !== TRANSFER_LOCK_PIN) {
      return { ok: false, message: 'الرمز السري غير صحيح' };
    }
    const status = verifyDeviceLock();
    if (status.locked) {
      return { ok: false, message: 'لا يمكن فك القفل من جهاز آخر' };
    }
    const { userLockPath, execDirLockPath } = getLockFilePaths();
    try {
      if (fs.existsSync(userLockPath)) fs.unlinkSync(userLockPath);
      if (fs.existsSync(execDirLockPath)) fs.unlinkSync(execDirLockPath);
      return {
        ok: true,
        machineId: status.machineId,
        message: 'تم إلغاء قفل منع النقل بنجاح',
      };
    } catch {
      return { ok: false, message: 'تعذر حذف ملف القفل' };
    }
  });

  ipcMain.handle('txp:open-whatsapp-window', (_event, url) => {
    openWhatsAppWindow(url);
    return { ok: true };
  });

  session.defaultSession.on('will-download', (_event, item) => {
    const defaultName = item.getFilename() || 'factory_backup';
    const downloadsDir = app.getPath('downloads');
    const chosen = dialog.showSaveDialogSync(mainWindow, {
      title: 'حفظ الملف',
      defaultPath: path.join(downloadsDir, defaultName),
    });

    if (chosen) {
      item.setSavePath(chosen);
    } else {
      item.cancel();
    }
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
